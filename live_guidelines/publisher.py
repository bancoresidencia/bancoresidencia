"""Supabase Publisher for Official Guidelines — STRICTLY MANUAL TRIGGER ONLY (--confirm-upload).

Uploads to the dedicated private bucket `official-guidelines` (100% isolated from
`medical-knowledge`) and registers rows in:
  - public.official_guidelines
  - public.guideline_taxonomy_coverage
  - public.guideline_cascade_queue (always `parked_awaiting_materials`)
"""

from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from .config import GUIDELINES_BUCKET, load_env
from .db import get_conn, utc_now_iso


def _slug(text: str) -> str:
    plain = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-") or "geral"


def _sb_request(
    method: str,
    url: str,
    key: str,
    payload: Any = None,
    content_type: str = "application/json",
    extra_headers: dict[str, str] | None = None,
) -> tuple[int, str]:
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": content_type,
    }
    if extra_headers:
        headers.update(extra_headers)
    data = None
    if payload is not None:
        data = (
            payload
            if isinstance(payload, (bytes, bytearray))
            else json.dumps(payload, ensure_ascii=False).encode("utf-8")
        )
    last_exc: Exception | None = None
    for attempt in range(3):
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                return resp.status, resp.read().decode("utf-8", errors="ignore")
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="ignore")
            if exc.code in (500, 502, 503, 504) and attempt < 2:
                time.sleep(2 * (attempt + 1))
                continue
            return exc.code, body
        except (urllib.error.URLError, TimeoutError, ConnectionResetError, OSError) as exc:
            last_exc = exc
            if attempt < 2:
                time.sleep(2 * (attempt + 1))
                continue
            raise
    if last_exc:
        raise last_exc
    return 500, "unexpected retry exit"


def _upload_storage_object(
    sb_url: str,
    sb_key: str,
    bucket: str,
    object_path: str,
    local_file: Path,
    content_type: str,
) -> str:
    url = f"{sb_url}/storage/v1/object/{bucket}/{object_path}"
    status, body = _sb_request(
        "POST",
        url,
        sb_key,
        payload=local_file.read_bytes(),
        content_type=content_type,
        extra_headers={"x-upsert": "true"},
    )
    if status not in (200, 201):
        raise RuntimeError(f"Storage upload falhou ({object_path}): HTTP {status} {body[:180]}")
    return object_path


def _storage_paths_for(row: dict[str, Any], include_pdf: bool = False) -> dict[str, str | None]:
    prefix = f"{_slug(row['especialidade'])}/{row['checklist_id']}"
    return {
        "original_json": f"{prefix}/guideline_original.json",
        "ptbr_json": f"{prefix}/guideline_ptbr.json",
        "source_pdf": f"{prefix}/source_official.pdf" if (include_pdf and row.get("local_pdf_path")) else None,
        "images_prefix": f"{prefix}/images",
    }


def preview_publish_plan(
    checklist_id: str | None = None,
    include_pdf: bool = False,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Summarize all staged guidelines ready for Supabase upload without mutating anything."""
    conn = get_conn(staging_path)
    sql = "SELECT * FROM official_guidelines_catalog WHERE pipeline_status = 'ready_to_upload'"
    params: list[Any] = []
    if checklist_id:
        sql += " AND checklist_id = ?"
        params.append(checklist_id)
    sql += " ORDER BY priority ASC, checklist_id ASC"
    rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
    conn.close()

    items = []
    for r in rows:
        paths = _storage_paths_for(r, include_pdf=include_pdf)
        items.append(
            {
                "checklist_id": r["checklist_id"],
                "priority": r["priority"],
                "title": r["title"],
                "organization": r["organization"],
                "edition": r["target_edition"],
                "original_language": r["original_language"],
                "has_local_pdf": bool(r.get("local_pdf_path") and Path(r["local_pdf_path"]).exists()),
                "include_pdf_in_upload": bool(paths["source_pdf"]),
                "sections": r["sections_count"],
                "tables": r["tables_count"],
                "images_webp": r["images_count"],
                "chunks": r["chunks_count"],
                "target_bucket": GUIDELINES_BUCKET,
                "storage_paths": paths,
            }
        )

    return {
        "target_bucket": GUIDELINES_BUCKET,
        "include_pdf": include_pdf,
        "total_ready": len(items),
        "total_images_webp": sum(i["images_webp"] for i in items),
        "total_chunks": sum(i["chunks"] for i in items),
        "items": items,
    }


def publish_guidelines(
    confirm_upload: bool = False,
    include_pdf: bool = False,
    checklist_id: str | None = None,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Upload staged official guidelines to Supabase ONLY when confirm_upload=True."""
    plan = preview_publish_plan(
        checklist_id=checklist_id,
        include_pdf=include_pdf,
        staging_path=staging_path,
    )
    if not confirm_upload:
        return {
            "uploaded": False,
            "message": (
                "Dry-run concluído. Nenhum arquivo ou registro foi enviado ao Supabase. "
                "Use `python -m live_guidelines publish --confirm-upload` (opcional: `--include-pdf`) para efetivar."
            ),
            **plan,
        }

    env = load_env()
    sb_url = (env.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
    sb_key = env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not sb_url or not sb_key:
        raise RuntimeError("NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY/SERVICE_ROLE_KEY ausentes no .env.local.")

    conn = get_conn(staging_path)
    sql = "SELECT * FROM official_guidelines_catalog WHERE pipeline_status = 'ready_to_upload'"
    params: list[Any] = []
    if checklist_id:
        sql += " AND checklist_id = ?"
        params.append(checklist_id)
    sql += " ORDER BY priority ASC, checklist_id ASC"
    rows = [dict(r) for r in conn.execute(sql, params).fetchall()]

    now = utc_now_iso()
    uploaded_count = 0
    errors: list[str] = []

    for r in rows:
        cid = r["checklist_id"]
        paths = _storage_paths_for(r, include_pdf=include_pdf)
        try:
            # 1. Upload original JSON + pt-BR JSON to private bucket `official-guidelines`
            orig_file = Path(r["local_original_json_path"])
            ptbr_file = Path(r["local_ptbr_json_path"])
            _upload_storage_object(sb_url, sb_key, GUIDELINES_BUCKET, paths["original_json"], orig_file, "application/json")
            _upload_storage_object(sb_url, sb_key, GUIDELINES_BUCKET, paths["ptbr_json"], ptbr_file, "application/json")

            # 2. Optional official PDF upload (when user passes --include-pdf)
            pdf_storage_path = None
            if include_pdf and r.get("local_pdf_path") and Path(r["local_pdf_path"]).exists():
                pdf_storage_path = _upload_storage_object(
                    sb_url,
                    sb_key,
                    GUIDELINES_BUCKET,
                    paths["source_pdf"],
                    Path(r["local_pdf_path"]),
                    "application/pdf",
                )

            # 3. Upload WebP figures
            remote_images: list[dict[str, Any]] = []
            for img in json.loads(r["images_manifest_json"] or "[]"):
                lp = Path(img["local_path"])
                if not lp.exists():
                    continue
                obj_path = f"{paths['images_prefix']}/{lp.name}"
                _upload_storage_object(sb_url, sb_key, GUIDELINES_BUCKET, obj_path, lp, "image/webp")
                remote_images.append(
                    {
                        "filename": lp.name,
                        "storage_path": obj_path,
                        "page": img.get("page"),
                        "width": img.get("width"),
                        "height": img.get("height"),
                        "caption_hint": img.get("caption_hint"),
                    }
                )

            # 4. Upsert canonical row in `public.official_guidelines`
            row_payload = {
                "id": r["id"],
                "checklist_id": cid,
                "slug": r["slug"],
                "title": r["title"],
                "title_ptbr": r["title_ptbr"],
                "organization": r["organization"],
                "category": r["category"],
                "priority": r["priority"],
                "edition_year": r["target_edition"],
                "publication_date": r.get("publication_date"),
                "original_language": r["original_language"],
                "has_ptbr_translation": True,
                "official_url": r.get("official_document_url") or r["official_portal_url"],
                "doi": r.get("doi"),
                "document_sha256": r.get("document_sha256"),
                "is_official_verified": True,
                "especialidade": r["especialidade"],
                "tema": r["tema"],
                "foco": r.get("foco"),
                "subfoco": r.get("subfoco"),
                "sub_subfoco": r.get("sub_subfoco"),
                "covered_temas": json.loads(r["covered_temas_json"] or "[]"),
                "covered_focos": json.loads(r["covered_focos_json"] or "[]"),
                "storage_bucket": GUIDELINES_BUCKET,
                "storage_original_json_path": paths["original_json"],
                "storage_ptbr_json_path": paths["ptbr_json"],
                "storage_source_pdf_path": pdf_storage_path,
                "images_manifest": remote_images,
                "images_count": len(remote_images),
                "sections_count": r["sections_count"],
                "tables_count": r["tables_count"],
                "recommendations_count": r["recommendations_count"],
                "chunks_count": r["chunks_count"],
                "is_current": True,
                "supersedes_id": r.get("supersedes_id"),
                "clinical_diff_json": json.loads(r["clinical_diff_json"] or "{}"),
                "status": "vigente",
            }
            st, body = _sb_request(
                "POST",
                f"{sb_url}/rest/v1/official_guidelines?on_conflict=id",
                sb_key,
                payload=[row_payload],
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            if st not in (200, 201, 204):
                raise RuntimeError(f"official_guidelines upsert HTTP {st}: {body[:200]}")

            # 5. Upsert 1:N taxonomy coverage links
            cov_rows = [
                {
                    "guideline_id": r["id"],
                    "especialidade": c["especialidade"],
                    "tema": c["tema"],
                    "foco": c["foco"],
                    "coverage_role": c["coverage_role"],
                }
                for c in conn.execute(
                    "SELECT especialidade, tema, foco, coverage_role FROM guideline_taxonomy_coverage WHERE guideline_id = ?",
                    (r["id"],),
                )
            ]
            if cov_rows:
                _sb_request(
                    "POST",
                    f"{sb_url}/rest/v1/guideline_taxonomy_coverage?on_conflict=guideline_id,especialidade,tema,foco",
                    sb_key,
                    payload=cov_rows,
                    extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
                )

            # 6. Mirror dormant cascade queue row (`parked_awaiting_materials`)
            q_rows = [
                {
                    "guideline_id": r["id"],
                    "previous_guideline_id": q["previous_guideline_id"],
                    "affected_especialidade": q["affected_especialidade"],
                    "affected_tema": q["affected_tema"],
                    "affected_focos": json.loads(q["affected_focos_json"] or "[]"),
                    "summary_of_changes": json.loads(q["summary_of_changes_json"] or "[]"),
                    "status": "parked_awaiting_materials",
                }
                for q in conn.execute(
                    "SELECT * FROM guideline_cascade_queue WHERE guideline_id = ? AND status = 'parked_awaiting_materials'",
                    (r["id"],),
                )
            ]
            if q_rows:
                _sb_request(
                    "POST",
                    f"{sb_url}/rest/v1/guideline_cascade_queue",
                    sb_key,
                    payload=q_rows,
                    extra_headers={"Prefer": "return=minimal"},
                )

            conn.execute(
                "UPDATE official_guidelines_catalog SET pipeline_status = 'uploaded', uploaded_at = ?, updated_at = ? WHERE id = ?",
                (now, now, r["id"]),
            )
            conn.commit()
            uploaded_count += 1
        except Exception as exc:
            errors.append(f"{cid}: {str(exc)[:220]}")

    conn.close()
    return {
        "uploaded": len(errors) == 0,
        "uploaded_count": uploaded_count,
        "errors": errors,
    }
