"""Official Source Resolver: resolves direct official URLs & DOIs from official APIs & vetted references."""

from __future__ import annotations

import json
import re
import unicodedata
import urllib.request
from pathlib import Path
from typing import Any

import requests

from .config import is_official_guideline_url, load_env
from .db import get_conn, utc_now_iso


def _norm(text: str) -> str:
    plain = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", plain.lower()).strip()


def resolve_from_supabase_references(
    staging_path: Path | None = None,
    min_year: int = 2024,
) -> dict[str, Any]:
    """Harvest verified official URLs (>= min_year) from `todas_referencias_unificadas.json` (read-only)."""
    env = load_env()
    sb_url = (env.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
    sb_key = env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not sb_url or not sb_key:
        return {"resolved": 0, "error": "supabase_credentials_missing"}

    url = f"{sb_url}/storage/v1/object/medical-knowledge/referencias_materiais_apoio/todas_referencias_unificadas.json"
    req = urllib.request.Request(url, headers={"apikey": sb_key, "Authorization": f"Bearer {sb_key}"})
    data = json.loads(urllib.request.urlopen(req, timeout=25).read().decode("utf-8", errors="ignore"))
    refs = data.get("referencias") or []

    # Filter strictly to official domains & recent editions (>= min_year)
    official_refs: list[dict[str, Any]] = []
    for r in refs:
        if not isinstance(r, dict):
            continue
        u = (r.get("url") or "").strip()
        if not is_official_guideline_url(u):
            continue
        blob = f"{r.get('titulo', '')} {u}"
        yrs = [int(y) for y in re.findall(r"\b(202[0-7])\b", blob)]
        best_yr = max(yrs) if yrs else 0
        if best_yr < min_year:
            continue
        official_refs.append({"url": u, "titulo": r.get("titulo") or "", "year": best_yr, "tokens": set(_norm(blob).split())})

    conn = get_conn(staging_path)
    pending = conn.execute(
        "SELECT id, checklist_id, title, organization, tema FROM official_guidelines_catalog WHERE official_document_url IS NULL"
    ).fetchall()

    now = utc_now_iso()
    matched = 0
    for row in pending:
        g_tokens = {w for w in _norm(f"{row['title']} {row['tema']} {row['organization']}").split() if len(w) >= 4}
        best_ref = None
        best_score = 0
        for ref in official_refs:
            sc = len(g_tokens & ref["tokens"])
            if ref["url"].lower().endswith(".pdf"):
                sc += 1
            if sc > best_score and sc >= 4:
                best_score = sc
                best_ref = ref
        if best_ref:
            conn.execute(
                """
                UPDATE official_guidelines_catalog
                SET official_document_url = ?,
                    pipeline_status = CASE WHEN pipeline_status = 'pending' THEN 'discovered' ELSE pipeline_status END,
                    notes = COALESCE(notes, ?),
                    updated_at = ?
                WHERE id = ?
                """,
                (best_ref["url"], f"URL oficial ({best_ref['year']}) resolvida via manifesto de referências", now, row["id"]),
            )
            matched += 1

    conn.commit()
    conn.close()
    return {
        "official_recent_refs_pool": len(official_refs),
        "pending_guidelines_checked": len(pending),
        "resolved_official_urls": matched,
    }


def resolve_via_europepmc(
    priority: str = "P0",
    limit: int = 20,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Query Europe PMC open-access API in parallel to resolve DOIs & official PMC links."""
    import concurrent.futures

    conn = get_conn(staging_path)
    rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT id, checklist_id, title, organization, target_edition
            FROM official_guidelines_catalog
            WHERE priority = ? AND (official_document_url IS NULL OR doi IS NULL)
            ORDER BY checklist_id ASC
            LIMIT ?
            """,
            (priority, limit),
        ).fetchall()
    ]

    def _lookup(row: dict[str, Any]) -> tuple[str, str | None, str | None]:
        q_clean = re.sub(r"[()/:+—–-]+", " ", f"{row['title']} {row['organization']}")
        words = [w for w in q_clean.split() if len(w) >= 3][:7]
        query = " ".join(words) + " AND OPEN_ACCESS:Y AND (PUB_YEAR:[2023 TO 2026])"
        try:
            resp = requests.get(
                "https://www.ebi.ac.uk/europepmc/webservices/rest/search",
                params={"query": query, "format": "json", "pageSize": 5, "resultType": "lite"},
                timeout=10,
            )
            if resp.status_code != 200:
                return row["id"], None, None
            hits = (resp.json().get("resultList") or {}).get("result") or []
            for top in hits:
                pmcid = top.get("pmcid")
                doi = top.get("doi")
                if not pmcid:
                    continue
                official_url = f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/"
                if is_official_guideline_url(official_url):
                    return row["id"], official_url, doi
        except Exception:
            pass
        return row["id"], None, None

    now = utc_now_iso()
    resolved = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for row_id, official_url, doi in pool.map(_lookup, rows):
            if official_url:
                conn.execute(
                    """
                    UPDATE official_guidelines_catalog
                    SET official_document_url = COALESCE(official_document_url, ?),
                        doi = COALESCE(doi, ?),
                        pipeline_status = CASE WHEN pipeline_status = 'pending' THEN 'discovered' ELSE pipeline_status END,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (official_url, doi, now, row_id),
                )
                resolved += 1

    conn.commit()
    conn.close()
    return {"checked": len(rows), "resolved_via_europepmc": resolved}
