"""Official Guideline Collector: semantic match gate, local PDF archiver, integral JSON + WebP + pt-BR pipeline."""

from __future__ import annotations

import json
import re
import shutil
import unicodedata
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

import pymupdf
import requests
from bs4 import BeautifulSoup

from .config import JSON_ORIGINAL_DIR, MANUAL_DROP_DIR, PDFS_DIR, ensure_dirs, is_official_guideline_url
from .db import get_conn, utc_now_iso
from .extractor import _build_rag_chunks, _extract_recommendation_lines, extract_guideline_from_html, extract_guideline_from_pdf, sha256_bytes
from .translator import build_ptbr_guideline_json, enqueue_parked_cascade

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
}

STOPWORDS_SEM = {
    "diretriz", "diretrizes", "brasileira", "brasileiras", "manual", "protocolo", "protocolos",
    "consenso", "guideline", "guidelines", "clinical", "practice", "management", "atualizacao",
    "oficial", "sociedade", "ministerio", "saude", "pcdt", "conitec", "para", "sobre", "com",
    "dos", "das", "nos", "nas", "pelo", "pela", "uma", "strategy", "global", "report", "edicao",
    "tratamento", "diagnostico", "manejo", "prevencao", "atencao", "integral", "pessoas", "doenca",
    "doencas", "sindrome", "sindromes", "adulto", "adultos", "crianca", "infancia", "brasil",
    "cancer", "rastreamento", "deteccao", "precoce",
}

PAYWALL_MARKERS = (
    "subscribe to read",
    "sign in to access",
    "acesso restrito a associados",
    "área do sócio",
    "purchase pdf",
    "buy this article",
    "cf-turnstile",
    "verify you are human",
)


def _norm(text: str) -> str:
    plain = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", plain.lower()).strip()


def verify_document_matches_guideline(
    guideline_title: str,
    guideline_tema: str,
    doc_title_and_lead: str,
) -> tuple[bool, list[str]]:
    """Semantic anchor gate preventing mismatched PDFs (e.g., Breast Cancer vs Bladder Cancer)."""
    anchor_tokens = {
        w for w in _norm(f"{guideline_title} {guideline_tema}").split()
        if len(w) >= 4 and w not in STOPWORDS_SEM and not w.isdigit()
    }
    doc_tokens = set(_norm(doc_title_and_lead).split())
    matched = sorted(anchor_tokens & doc_tokens)
    if not anchor_tokens:
        return True, []
    # Require at least 1 strong clinical topic token match (or >= 2 when title has many anchors)
    needed = 1 if len(anchor_tokens) <= 4 else 2
    return (len(matched) >= needed), matched


def _discover_pdf_link_in_official_page(page_url: str, html: str) -> str | None:
    """Find a direct official PDF download link inside an official society/MS/PMC page."""
    soup = BeautifulSoup(html or "", "html.parser")
    candidates: list[tuple[int, str]] = []

    for a in soup.find_all("a", href=True):
        href = urllib.parse.urljoin(page_url, a["href"].strip())
        if not is_official_guideline_url(href):
            continue
        label = _norm(a.get_text(" ", strip=True))
        href_low = href.lower()
        score = 0
        if href_low.endswith(".pdf") or "/pdf" in href_low or "download" in href_low:
            score += 5
        if any(k in label for k in ("pdf", "baixar", "download", "texto completo", "full text", "manual", "pcdt", "diretriz", "report")):
            score += 3
        if any(k in label for k in ("errata", "apresentacao", "slide", "resumo executivo")):
            score -= 2
        if score >= 5:
            candidates.append((score, href))

    if not candidates:
        return None
    candidates.sort(key=lambda x: x[0], reverse=True)
    return candidates[0][1]


def _save_pdf_locally(raw_pdf: bytes, priority: str, checklist_id: str, slug: str) -> Path:
    ensure_dirs()
    digest8 = sha256_bytes(raw_pdf)[:8]
    out_dir = PDFS_DIR / priority
    out_dir.mkdir(parents=True, exist_ok=True)
    dest = out_dir / f"{checklist_id}_{slug[:45]}_{digest8}.pdf"
    dest.write_bytes(raw_pdf)
    return dest


def _extract_guideline_from_jats_xml(xml_text: str, source_url: str, metadata: dict[str, Any]) -> dict[str, Any]:
    """Extract official open-access JATS XML from Europe PMC API into canonical JSON."""
    ensure_dirs()
    doc_sha = sha256_bytes(xml_text.encode("utf-8", errors="ignore"))
    checklist_id = metadata["checklist_id"]
    slug = metadata["slug"]
    root = ET.fromstring(xml_text)

    art_title = "".join(root.find(".//article-title").itertext()).strip() if root.find(".//article-title") is not None else metadata["title"]
    abstract = " ".join("".join(p.itertext()).strip() for p in root.findall(".//abstract//p"))

    sections: list[dict[str, Any]] = []
    if abstract:
        sections.append({"section_index": 1, "title": "Resumo / Abstract", "page_start": 1, "page_end": 1, "content": abstract})

    for sec in root.findall(".//body//sec"):
        stitle_el = sec.find("title")
        stitle = "".join(stitle_el.itertext()).strip() if stitle_el is not None else "Seção"
        paras = [re.sub(r"\s+", " ", "".join(p.itertext())).strip() for p in sec.findall("p")]
        content = "\n".join(p for p in paras if p)
        if content:
            sections.append(
                {
                    "section_index": len(sections) + 1,
                    "title": stitle[:140],
                    "page_start": 1,
                    "page_end": 1,
                    "content": content,
                }
            )

    tables: list[dict[str, Any]] = []
    for tw in root.findall(".//table-wrap")[:80]:
        rows = []
        for tr in tw.findall(".//tr"):
            cells = [re.sub(r"\s+", " ", "".join(c.itertext())).strip() for c in tr.findall("./*")]
            if any(cells):
                rows.append(cells)
        if len(rows) >= 2:
            tables.append({"table_index": len(tables) + 1, "page": 1, "headers": rows[0], "rows": rows[1:]})

    full_text = "\n\n".join(s["content"] for s in sections)
    chunks = _build_rag_chunks(sections)
    recommendations = _extract_recommendation_lines(full_text)

    payload = {
        "schema_version": "1.0.0",
        "extracted_at": utc_now_iso(),
        "source_type": "official_europepmc_jats_xml",
        "document_sha256": doc_sha,
        "page_count": 1,
        "character_count": len(full_text),
        "metadata": {
            "id": metadata["id"],
            "checklist_id": checklist_id,
            "slug": slug,
            "title": art_title or metadata["title"],
            "organization": metadata["organization"],
            "category": metadata["category"],
            "priority": metadata["priority"],
            "target_edition": metadata["target_edition"],
            "original_language": metadata.get("original_language", "en"),
            "official_url": source_url,
            "doi": metadata.get("doi"),
            "especialidade": metadata["especialidade"],
            "tema": metadata["tema"],
            "local_pdf_path": None,
        },
        "sections": sections,
        "tables": tables,
        "recommendations": recommendations,
        "images": [],
        "chunks": chunks,
    }

    out_path = JSON_ORIGINAL_DIR / f"{checklist_id}_{slug[:50]}_original.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "document_sha256": doc_sha,
        "local_original_json_path": str(out_path),
        "page_count": 1,
        "character_count": len(full_text),
        "sections_count": len(sections),
        "tables_count": len(tables),
        "recommendations_count": len(recommendations),
        "images_count": 0,
        "chunks_count": len(chunks),
        "images_manifest": [],
        "payload": payload,
        "lead_text": f"{art_title} {abstract[:1200]}",
    }


def _finalize_guideline_staging(
    conn,
    row: dict[str, Any],
    ext: dict[str, Any],
    local_pdf_path: Path | None,
    use_llm_translation: bool = True,
) -> dict[str, Any]:
    """Translate (if international), persist staged paths/counts, and park cascade event."""
    tr = build_ptbr_guideline_json(ext["payload"], use_llm=use_llm_translation)
    now = utc_now_iso()

    diff_summary = [
        f"Diretriz oficial ({row['organization']} — {row['target_edition']}) extraída integralmente "
        f"({ext['sections_count']} seções, {ext['tables_count']} tabelas, {ext['images_count']} figuras WebP, "
        f"{ext['chunks_count']} chunks)."
    ]
    diff_json = {
        "edition": row["target_edition"],
        "extracted_at": now,
        "summary": diff_summary,
        "translation_mode": tr["translation_mode"],
    }

    conn.execute(
        """
        UPDATE official_guidelines_catalog
        SET title_ptbr = COALESCE(?, title_ptbr),
            document_sha256 = ?,
            local_pdf_path = COALESCE(?, local_pdf_path),
            local_original_json_path = ?,
            local_ptbr_json_path = ?,
            images_manifest_json = ?,
            images_count = ?,
            sections_count = ?,
            tables_count = ?,
            recommendations_count = ?,
            chunks_count = ?,
            clinical_diff_json = ?,
            pipeline_status = 'ready_to_upload',
            updated_at = ?
        WHERE id = ?
        """,
        (
            tr.get("title_ptbr"),
            ext["document_sha256"],
            str(local_pdf_path) if local_pdf_path else None,
            ext["local_original_json_path"],
            tr["local_ptbr_json_path"],
            json.dumps(ext["images_manifest"], ensure_ascii=False),
            ext["images_count"],
            ext["sections_count"],
            ext["tables_count"],
            ext["recommendations_count"],
            ext["chunks_count"],
            json.dumps(diff_json, ensure_ascii=False),
            now,
            row["id"],
        ),
    )

    covered_focos = json.loads(row.get("covered_focos_json") or "[]")
    enqueue_parked_cascade(
        conn,
        guideline_id=row["id"],
        especialidade=row["especialidade"],
        tema=row["tema"],
        covered_focos=covered_focos,
        summary_changes=diff_summary,
        previous_guideline_id=row.get("supersedes_id"),
    )
    conn.commit()

    return {
        "checklist_id": row["checklist_id"],
        "status": "ready_to_upload",
        "local_pdf_path": str(local_pdf_path) if local_pdf_path else None,
        "local_original_json_path": ext["local_original_json_path"],
        "local_ptbr_json_path": tr["local_ptbr_json_path"],
        "translation_mode": tr["translation_mode"],
        "sections": ext["sections_count"],
        "tables": ext["tables_count"],
        "images_webp": ext["images_count"],
        "chunks": ext["chunks_count"],
        "cascade_status": "parked_awaiting_materials",
    }


def collect_single_guideline(
    checklist_id: str,
    use_llm_translation: bool = True,
    staging_path: Path | None = None,
    trust_verified_url: bool = False,
) -> dict[str, Any]:
    """Download official PDF (or official HTML), verify topic match, extract JSON + WebP, and stage."""
    conn = get_conn(staging_path)
    row_obj = conn.execute(
        "SELECT * FROM official_guidelines_catalog WHERE checklist_id = ?",
        (checklist_id,),
    ).fetchone()
    if not row_obj:
        conn.close()
        raise ValueError(f"Diretriz não encontrada no catálogo: {checklist_id}")

    row = dict(row_obj)
    url = row.get("official_document_url")
    now = utc_now_iso()
    bypass_topic_gate = trust_verified_url or ("URL oficial verificada" in (row.get("notes") or ""))

    if not url or not is_official_guideline_url(url):
        conn.close()
        return {"checklist_id": checklist_id, "status": "skipped", "reason": "no_verified_official_url"}

    # Case 0: Official Open-Access Europe PMC fullTextXML API for PMC articles (avoids NCBI HTML 403)
    m_pmc = re.search(r"\b(PMC\d+)\b", url, re.I)
    if m_pmc:
        pmcid = m_pmc.group(1).upper()
        epmc_xml_url = f"https://www.ebi.ac.uk/europepmc/webservices/rest/{pmcid}/fullTextXML"
        try:
            r_xml = requests.get(epmc_xml_url, headers=HTTP_HEADERS, timeout=25)
            if r_xml.status_code == 200 and "<article" in r_xml.text[:2000]:
                ext_xml = _extract_guideline_from_jats_xml(r_xml.text, url, row)
                lead = ext_xml["lead_text"]
                ok_match, matched_kw = verify_document_matches_guideline(row["title"], row["tema"], lead)
                if not ok_match and not bypass_topic_gate:
                    conn.execute(
                        "UPDATE official_guidelines_catalog SET official_document_url = NULL, pipeline_status = 'pending', notes = ?, updated_at = ? WHERE id = ?",
                        (f"Artigo PMC rejeitado pelo validador semântico ({pmcid}): {url}", now, row["id"]),
                    )
                    conn.commit()
                    conn.close()
                    return {"checklist_id": checklist_id, "status": "rejected_topic_mismatch", "url": url}

                # Also attempt to archive official PDF from Europe PMC if openly available
                local_pdf_pmc: Path | None = None
                try:
                    r_pdf = requests.get(
                        f"https://europepmc.org/backend/ptpmcrender.fcgi?accid={pmcid}&blobtype=pdf",
                        headers=HTTP_HEADERS,
                        timeout=30,
                    )
                    if r_pdf.status_code == 200 and r_pdf.content[:4] == b"%PDF":
                        local_pdf_pmc = _save_pdf_locally(r_pdf.content, row["priority"], checklist_id, row["slug"])
                except Exception:
                    pass

                result = _finalize_guideline_staging(conn, row, ext_xml, local_pdf_pmc, use_llm_translation=use_llm_translation)
                conn.close()
                return {**result, "source_api": "europepmc_fullTextXML", "pmcid": pmcid, "matched_keywords": matched_kw}
        except Exception:
            pass

    try:
        resp = requests.get(url, headers=HTTP_HEADERS, timeout=30, allow_redirects=True)
    except Exception as exc:
        conn.execute(
            "UPDATE official_guidelines_catalog SET notes = ?, updated_at = ? WHERE id = ?",
            (f"Erro de rede ao baixar URL oficial: {str(exc)[:140]}", now, row["id"]),
        )
        conn.commit()
        conn.close()
        return {"checklist_id": checklist_id, "status": "network_error", "error": str(exc)[:140]}

    if resp.status_code in (401, 403):
        conn.execute(
            "UPDATE official_guidelines_catalog SET pipeline_status = 'paywall_manual', notes = ?, updated_at = ? WHERE id = ?",
            (f"HTTP {resp.status_code} (paywall/login) — baixar manualmente e usar ingest-pdf ({url})", now, row["id"]),
        )
        conn.commit()
        conn.close()
        return {"checklist_id": checklist_id, "status": "paywall_manual", "reason": f"http_{resp.status_code}", "url": url}

    if resp.status_code != 200:
        conn.close()
        return {"checklist_id": checklist_id, "status": "http_error", "code": resp.status_code}

    ctype = (resp.headers.get("Content-Type") or "").lower()
    raw_bytes = resp.content
    local_pdf: Path | None = None

    # Case 1: Direct PDF response
    if "application/pdf" in ctype or raw_bytes[:4] == b"%PDF":
        pdf_doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
        lead_text = "\n".join((pdf_doc[i].get_text("text") or "")[:1500] for i in range(min(3, len(pdf_doc))))
        pdf_doc.close()

        ok_match, matched_kw = verify_document_matches_guideline(row["title"], row["tema"], lead_text)
        if not ok_match and not bypass_topic_gate:
            conn.execute(
                "UPDATE official_guidelines_catalog SET official_document_url = NULL, pipeline_status = 'pending', notes = ?, updated_at = ? WHERE id = ?",
                (f"URL rejeitada pelo validador semântico (assunto divergente): {url}", now, row["id"]),
            )
            conn.commit()
            conn.close()
            return {"checklist_id": checklist_id, "status": "rejected_topic_mismatch", "url": url}

        local_pdf = _save_pdf_locally(raw_bytes, row["priority"], checklist_id, row["slug"])
        ext = extract_guideline_from_pdf(local_pdf, row)
        result = _finalize_guideline_staging(conn, row, ext, local_pdf, use_llm_translation=use_llm_translation)
        conn.close()
        return {**result, "matched_keywords": matched_kw}

    # Case 2: Official HTML page -> check paywall, check semantic match, hunt for embedded official PDF first!
    html = resp.text
    low_html = html.lower()
    if any(m in low_html for m in PAYWALL_MARKERS):
        conn.execute(
            "UPDATE official_guidelines_catalog SET pipeline_status = 'paywall_manual', notes = ?, updated_at = ? WHERE id = ?",
            (f"Paywall/área restrita detectada — baixar PDF e usar ingest-pdf ({url})", now, row["id"]),
        )
        conn.commit()
        conn.close()
        return {"checklist_id": checklist_id, "status": "paywall_manual", "reason": "paywall_marker", "url": url}

    soup = BeautifulSoup(html, "html.parser")
    page_lead = (soup.title.get_text(" ", strip=True) if soup.title else "") + " " + soup.get_text(" ", strip=True)[:2500]
    ok_match, matched_kw = verify_document_matches_guideline(row["title"], row["tema"], page_lead)
    if not ok_match and not bypass_topic_gate:
        conn.execute(
            "UPDATE official_guidelines_catalog SET official_document_url = NULL, pipeline_status = 'pending', notes = ?, updated_at = ? WHERE id = ?",
            (f"Página oficial rejeitada pelo validador semântico: {url}", now, row["id"]),
        )
        conn.commit()
        conn.close()
        return {"checklist_id": checklist_id, "status": "rejected_topic_mismatch", "url": url}

    pdf_link = _discover_pdf_link_in_official_page(resp.url, html)
    if pdf_link:
        try:
            r_pdf = requests.get(pdf_link, headers=HTTP_HEADERS, timeout=40, allow_redirects=True)
            if r_pdf.status_code == 200 and (r_pdf.content[:4] == b"%PDF" or "application/pdf" in (r_pdf.headers.get("Content-Type") or "").lower()):
                local_pdf = _save_pdf_locally(r_pdf.content, row["priority"], checklist_id, row["slug"])
                ext = extract_guideline_from_pdf(local_pdf, row)
                result = _finalize_guideline_staging(conn, row, ext, local_pdf, use_llm_translation=use_llm_translation)
                conn.close()
                return {**result, "pdf_discovered_from_page": pdf_link, "matched_keywords": matched_kw}
        except Exception:
            pass

    # Fallback: official web-native HTML guideline
    if len(page_lead) < 400:
        conn.execute(
            "UPDATE official_guidelines_catalog SET pipeline_status = 'paywall_manual', notes = ?, updated_at = ? WHERE id = ?",
            (f"Conteúdo HTML insuficiente e sem PDF direto — baixar manualmente ({url})", now, row["id"]),
        )
        conn.commit()
        conn.close()
        return {"checklist_id": checklist_id, "status": "paywall_manual", "reason": "short_html_no_pdf", "url": url}

    ext = extract_guideline_from_html(html, resp.url, row)
    result = _finalize_guideline_staging(conn, row, ext, None, use_llm_translation=use_llm_translation)
    conn.close()
    return {**result, "matched_keywords": matched_kw}


def ingest_local_pdf(
    checklist_id: str,
    pdf_path: Path,
    official_url: str | None = None,
    doi: str | None = None,
    use_llm_translation: bool = True,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Ingest a manually downloaded official PDF (e.g., from manual_drop/) into the full Stage 3 pipeline."""
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF não encontrado: {pdf_path}")

    conn = get_conn(staging_path)
    row_obj = conn.execute(
        "SELECT * FROM official_guidelines_catalog WHERE checklist_id = ?",
        (checklist_id,),
    ).fetchone()
    if not row_obj:
        conn.close()
        raise ValueError(f"Diretriz não encontrada no catálogo: {checklist_id}")

    row = dict(row_obj)
    now = utc_now_iso()
    if official_url and is_official_guideline_url(official_url):
        conn.execute(
            "UPDATE official_guidelines_catalog SET official_document_url = ?, doi = COALESCE(?, doi), updated_at = ? WHERE id = ?",
            (official_url, doi, now, row["id"]),
        )
        row["official_document_url"] = official_url
        row["doi"] = doi or row.get("doi")

    # Archive PDF locally in standardized folder (`data/live_guidelines/pdfs/<priority>/...`)
    archived_pdf = _save_pdf_locally(pdf_path.read_bytes(), row["priority"], checklist_id, row["slug"])
    ext = extract_guideline_from_pdf(archived_pdf, row)
    result = _finalize_guideline_staging(conn, row, ext, archived_pdf, use_llm_translation=use_llm_translation)
    conn.close()
    return result


def collect_discovered_batch(
    priority: str = "P0",
    limit: int = 5,
    use_llm_translation: bool = True,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Collect a batch of `discovered` official guidelines by priority into local staging."""
    conn = get_conn(staging_path)
    rows = conn.execute(
        """
        SELECT checklist_id FROM official_guidelines_catalog
        WHERE priority = ? AND pipeline_status = 'discovered' AND official_document_url IS NOT NULL
        ORDER BY checklist_id ASC
        LIMIT ?
        """,
        (priority, limit),
    ).fetchall()
    conn.close()

    details = [
        collect_single_guideline(
            r["checklist_id"],
            use_llm_translation=use_llm_translation,
            staging_path=staging_path,
        )
        for r in rows
    ]
    return {
        "priority": priority,
        "attempted": len(rows),
        "ready_to_upload": sum(1 for d in details if d.get("status") == "ready_to_upload"),
        "paywall_manual": sum(1 for d in details if d.get("status") == "paywall_manual"),
        "rejected_mismatch": sum(1 for d in details if d.get("status") == "rejected_topic_mismatch"),
        "details": details,
    }
