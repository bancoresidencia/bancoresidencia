"""Supabase publisher — STRICTLY MANUAL TRIGGER ONLY (--confirm-upload).

Uploads staged exams into `questions_*` AND simultaneously registers the complete
exam booklet in `public.official_exams`, tagging `gabarito_status` ('preliminar' | 'definitivo')
and applying definitive rectifications/annulments when updating previously preliminary exams.
"""

from __future__ import annotations

import collections
import json
import sqlite3
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from .catalog import slugify
from .config import SSOT_DB_PATH, SUPABASE_TABLE_BY_MODALIDADE, load_env
from .db import get_conn, utc_now_iso

MODALITY_KEY_MAP = {
    "Acesso Direto": "acesso_direto",
    "R+": "rplus",
    "Revalida": "revalida",
    "Título de Especialista": "titulo",
}


def _supabase_request(
    method: str,
    url: str,
    key: str,
    payload: Any = None,
    extra_headers: dict[str, str] | None = None,
    content_type: str = "application/json",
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
        data = payload if isinstance(payload, (bytes, bytearray)) else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, resp.read().decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", errors="ignore")


def _upload_webp_to_storage(
    local_path: Path,
    base_url: str,
    key: str,
    bucket: str = "question-images",
) -> str:
    rel_key = f"live_exams/{local_path.parent.name}/{local_path.name}"
    upload_url = f"{base_url}/storage/v1/object/{bucket}/{rel_key}"
    status, body = _supabase_request(
        "POST",
        upload_url,
        key,
        payload=local_path.read_bytes(),
        extra_headers={"x-upsert": "true"},
        content_type="image/webp",
    )
    if status not in (200, 201):
        raise RuntimeError(f"Falha ao subir imagem {local_path.name}: HTTP {status} {body[:160]}")
    return f"{base_url}/storage/v1/object/public/{bucket}/{rel_key}"


def preview_publish_plan(
    target_key: str | None = None,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Summarize exams ready for Supabase upload or definitive patch without mutating anything."""
    conn = get_conn(staging_path)
    where = "WHERE pipeline_status IN ('ready_to_upload', 'needs_definitivo_patch') AND dedup_status = 'unique'"
    params: list[Any] = []
    if target_key:
        where += " AND target_key = ?"
        params.append(target_key)

    rows = conn.execute(
        f"""
        SELECT target_key, institution, banca, year, modalidade, programa_rplus,
               booklet_label, titulo_caderno, gabarito_status, pipeline_status,
               supabase_table, COUNT(*) AS q_count,
               SUM(has_images) AS img_questions,
               SUM(is_anulada) AS anuladas
        FROM staged_questions
        {where}
        GROUP BY target_key, booklet_label, gabarito_status, pipeline_status
        ORDER BY year DESC, institution ASC
        """,
        params,
    ).fetchall()
    conn.close()

    batches = [dict(r) for r in rows]
    return {
        "total_batches": len(batches),
        "total_questions": sum(b["q_count"] for b in batches),
        "batches": batches,
    }


def publish_staged(
    confirm_upload: bool = False,
    target_key: str | None = None,
    staging_path: Path | None = None,
    ssot_path: Path | None = None,
) -> dict[str, Any]:
    """Upload ready staged questions + official_exams to Supabase ONLY when confirm_upload=True."""
    plan = preview_publish_plan(target_key=target_key, staging_path=staging_path)
    if not confirm_upload:
        return {
            "uploaded": False,
            "message": "Dry-run concluído. Nenhum dado foi enviado ao Supabase. Use --confirm-upload para efetivar.",
            **plan,
        }

    env = load_env()
    sb_url = (env.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
    sb_key = env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not sb_url or not sb_key:
        raise RuntimeError("NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY/SERVICE_ROLE_KEY ausentes no .env.local.")

    conn = get_conn(staging_path)
    sql = """
        SELECT * FROM staged_questions
        WHERE pipeline_status IN ('ready_to_upload', 'needs_definitivo_patch')
          AND dedup_status = 'unique'
    """
    params: list[Any] = []
    if target_key:
        sql += " AND target_key = ?"
        params.append(target_key)
    sql += " ORDER BY target_key, booklet_label, numero_questao ASC"
    rows = [dict(r) for r in conn.execute(sql, params).fetchall()]

    if not rows:
        conn.close()
        return {"uploaded": True, "questions_upserted": 0, "official_exams_upserted": 0}

    grouped: dict[tuple[str, str], list[dict[str, Any]]] = collections.defaultdict(list)
    for r in rows:
        grouped[(r["target_key"], r["booklet_label"] or "UNICO")].append(r)

    now = utc_now_iso()
    q_upserted = 0
    exams_upserted = 0
    errors: list[str] = []

    for (tkey, booklet), qlist in grouped.items():
        sample = qlist[0]
        table = sample["supabase_table"] or SUPABASE_TABLE_BY_MODALIDADE.get(sample["modalidade"], "questions_direto")
        payloads: list[dict[str, Any]] = []
        uploaded_ids: list[str] = []

        for q in qlist:
            # Upload local WebP images to Supabase Storage when needed
            imgs = json.loads(q["images"] or "[]")
            remote_imgs: list[str] = []
            for img_ref in imgs:
                if isinstance(img_ref, str) and img_ref.startswith("http"):
                    remote_imgs.append(img_ref)
                elif isinstance(img_ref, str) and Path(img_ref).exists():
                    remote_imgs.append(_upload_webp_to_storage(Path(img_ref), sb_url, sb_key))

            payloads.append(
                {
                    "id": q["id"],
                    "code": q["code"],
                    "institution": q["institution"],
                    "banca": q["banca"] or q["institution"],
                    "banca_organizadora": q["banca_organizadora"] or q["banca"] or q["institution"],
                    "year": int(q["year"]),
                    "tipo_prova": q["tipo_prova"] or q["modalidade"],
                    "modalidade": q["modalidade"],
                    "programa_rplus": q["programa_rplus"],
                    "uf": q["uf"],
                    "macrorregiao": q["macrorregiao"],
                    "especialidade": q["especialidade"],
                    "tema": q["tema"],
                    "foco": q["foco"],
                    "subfoco": q["subfoco"],
                    "sub_subfoco": q["sub_subfoco"],
                    "difficulty": q["difficulty"] or "Médio",
                    "type": q["type"] or "Múltipla escolha",
                    "is_anulada": bool(q["is_anulada"]),
                    "statement": q["statement"],
                    "options": json.loads(q["options"] or "[]"),
                    "correct_answer": q["correct_answer"],
                    "gabarito_status": q["gabarito_status"] or "preliminar",
                    "commentary": q["commentary"],
                    "commentary_tier": q["commentary_tier"] or "sem_comentario",
                    "images": remote_imgs,
                    "has_images": len(remote_imgs) > 0,
                    "image_types": json.loads(q["image_types"] or "[]"),
                    "multi_tags": json.loads(q["multi_tags"] or "[]"),
                    "has_gabarito": bool(q["correct_answer"]) or bool(q["is_anulada"]),
                }
            )
            uploaded_ids.append(q["id"])

        # Upsert questions in chunks of 50
        batch_ok = True
        for i in range(0, len(payloads), 50):
            chunk = payloads[i : i + 50]
            st, body = _supabase_request(
                "POST",
                f"{sb_url}/rest/v1/{table}?on_conflict=id",
                sb_key,
                payload=chunk,
                extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            )
            if st not in (200, 201, 204):
                batch_ok = False
                errors.append(f"{tkey} ({table}): HTTP {st} {body[:200]}")
                break

        if not batch_ok:
            continue

        q_upserted += len(payloads)

        # Rule #7: Simultaneously upsert complete exam into `public.official_exams`
        exam_slug = f"{slugify(sample['institution'])}-{sample['year']}-{slugify(sample['modalidade'])}"
        if sample.get("programa_rplus"):
            exam_slug += f"-{slugify(sample['programa_rplus'])}"
        if booklet and booklet != "UNICO":
            exam_slug += f"-{slugify(booklet)}"

        gab_statuses = {q["gabarito_status"] for q in qlist}
        exam_gab_status = "preliminar" if "preliminar" in gab_statuses else "definitivo"
        official_exam_row = {
            "id": f"exam_{exam_slug}",
            "slug": exam_slug,
            "title": sample["titulo_caderno"] or f"{sample['institution']} {sample['year']} - {sample['modalidade']}",
            "institution_slug": slugify(sample["institution"]),
            "institution_name": sample["institution"],
            "banca": sample["banca"] or sample["institution"],
            "year": int(sample["year"]),
            "modality": sample["modalidade"],
            "modality_key": MODALITY_KEY_MAP.get(sample["modalidade"], "acesso_direto"),
            "booklet": booklet if booklet != "UNICO" else None,
            "total_questions": len(uploaded_ids),
            "duration_minutes": 240 if len(uploaded_ids) >= 80 else 180,
            "question_ids": uploaded_ids,
            "is_certified": True,
            "status": "integral_certificada" if exam_gab_status == "definitivo" else "integral_gabarito_preliminar",
            "gabarito_status": exam_gab_status,
        }
        st_ex, body_ex = _supabase_request(
            "POST",
            f"{sb_url}/rest/v1/official_exams?on_conflict=id",
            sb_key,
            payload=[official_exam_row],
            extra_headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
        )
        if st_ex in (200, 201, 204):
            exams_upserted += 1
        else:
            errors.append(f"official_exams ({exam_slug}): HTTP {st_ex} {body_ex[:200]}")

        # Mark staged rows as uploaded
        for qid in uploaded_ids:
            conn.execute(
                "UPDATE staged_questions SET pipeline_status = 'uploaded', uploaded_at = ?, updated_at = ? WHERE id = ?",
                (now, now, qid),
            )
        conn.commit()

        # Mirror into local SSOT `questions_curated_staging`
        _mirror_to_local_ssot(payloads, sample["titulo_caderno"], ssot_path=ssot_path)

    conn.close()
    return {
        "uploaded": len(errors) == 0,
        "questions_upserted": q_upserted,
        "official_exams_upserted": exams_upserted,
        "errors": errors,
    }


def _mirror_to_local_ssot(
    payloads: list[dict[str, Any]],
    titulo_caderno: str | None,
    ssot_path: Path | None = None,
) -> None:
    path = ssot_path or SSOT_DB_PATH
    if not path.exists():
        return
    conn = sqlite3.connect(str(path), timeout=30.0)
    now = utc_now_iso()
    try:
        for p in payloads:
            conn.execute(
                """
                INSERT INTO questions_curated_staging (
                    id, code, institution, banca, banca_organizadora, year, tipo_prova,
                    modalidade, programa_rplus, uf, macrorregiao,
                    especialidade, tema, foco, subfoco, sub_subfoco,
                    difficulty, type, is_anulada, statement, options, correct_answer,
                    commentary, commentary_tier, images, has_images, image_types, multi_tags,
                    titulo_caderno, source_tables, curation_status, curation_notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    correct_answer = excluded.correct_answer,
                    is_anulada = excluded.is_anulada,
                    commentary = COALESCE(excluded.commentary, questions_curated_staging.commentary),
                    curation_notes = excluded.curation_notes
                """,
                (
                    p["id"],
                    p["code"],
                    p["institution"],
                    p["banca"],
                    p["banca_organizadora"],
                    p["year"],
                    p["tipo_prova"],
                    p["modalidade"],
                    p["programa_rplus"],
                    p["uf"],
                    p["macrorregiao"],
                    p["especialidade"],
                    p["tema"],
                    p["foco"],
                    p["subfoco"],
                    p["sub_subfoco"],
                    p["difficulty"],
                    p["type"],
                    1 if p["is_anulada"] else 0,
                    p["statement"],
                    json.dumps(p["options"], ensure_ascii=False),
                    p["correct_answer"],
                    p["commentary"],
                    p["commentary_tier"],
                    json.dumps(p["images"], ensure_ascii=False),
                    1 if p["has_images"] else 0,
                    json.dumps(p["image_types"], ensure_ascii=False),
                    json.dumps(p["multi_tags"], ensure_ascii=False),
                    titulo_caderno,
                    "live_exams_engine",
                    "live_published",
                    f"gabarito_status={p['gabarito_status']}",
                    now,
                ),
            )
        conn.commit()
    finally:
        conn.close()
