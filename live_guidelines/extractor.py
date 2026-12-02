"""Integral Guideline Extractor: extracts full sections, tables, WebP figures & RAG chunks from official PDFs/HTML."""

from __future__ import annotations

import collections
import hashlib
import io
import json
import re
from pathlib import Path
from typing import Any

import pymupdf
from bs4 import BeautifulSoup
from PIL import Image

from .config import IMAGES_WEBP_DIR, JSON_ORIGINAL_DIR, ensure_dirs
from .db import utc_now_iso

HEADING_RE = re.compile(
    r"^(?:\d+(?:\.\d+){0,3}\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ].{3,110}|[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9\s\-/:]{5,90})$"
)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _extract_pdf_images_webp(
    doc: pymupdf.Document,
    out_dir: Path,
    prefix: str,
    max_images: int = 120,
) -> list[dict[str, Any]]:
    """Extract non-decorative official figures/algorithms/flowcharts to .webp."""
    out_dir.mkdir(parents=True, exist_ok=True)
    xref_pages: dict[int, set[int]] = collections.defaultdict(set)
    for pno in range(len(doc)):
        for info in doc[pno].get_images(full=True):
            xref_pages[info[0]].add(pno)

    manifest: list[dict[str, Any]] = []
    seen_hashes: set[str] = set()

    for pno in range(len(doc)):
        if len(manifest) >= max_images:
            break
        page = doc[pno]
        page_txt = (page.get_text("text") or "")[:1200]
        caption_hits = re.findall(r"(?:Figura|Fig\.|Quadro|Fluxograma|Algoritmo|Figure)\s*\d+[^\n]{0,120}", page_txt, re.I)

        img_idx = 0
        for info in page.get_images(full=True):
            if len(manifest) >= max_images:
                break
            xref = info[0]
            if len(xref_pages[xref]) > 3:
                continue  # Repeated header/footer logo
            try:
                base = doc.extract_image(xref)
                raw = base.get("image")
                if not raw:
                    continue
                im = Image.open(io.BytesIO(raw))
                w, h = im.size
                if w < 110 or h < 80:
                    continue
                if im.mode not in ("RGB", "RGBA"):
                    im = im.convert("RGB")
                digest = sha256_bytes(raw)[:12]
                if digest in seen_hashes:
                    continue
                seen_hashes.add(digest)

                img_idx += 1
                fname = f"{prefix}_p{pno+1}_fig{img_idx}_{digest}.webp"
                dest = out_dir / fname
                im.save(str(dest), format="WEBP", quality=85, method=4)
                manifest.append(
                    {
                        "filename": fname,
                        "local_path": str(dest),
                        "page": pno + 1,
                        "width": w,
                        "height": h,
                        "sha256_12": digest,
                        "caption_hint": caption_hits[img_idx - 1].strip() if img_idx - 1 < len(caption_hits) else None,
                    }
                )
            except Exception:
                continue

    return manifest


def _extract_pdf_tables(doc: pymupdf.Document, max_tables: int = 120) -> list[dict[str, Any]]:
    tables: list[dict[str, Any]] = []
    for pno in range(len(doc)):
        if len(tables) >= max_tables:
            break
        try:
            found = doc[pno].find_tables()
            for t in (found.tables if found else []):
                if len(tables) >= max_tables:
                    break
                rows = t.extract()
                if not rows or len(rows) < 2:
                    continue
                clean_rows = [
                    [re.sub(r"\s+", " ", str(c or "")).strip() for c in r]
                    for r in rows
                ]
                if not any(any(cell for cell in r) for r in clean_rows):
                    continue
                tables.append(
                    {
                        "table_index": len(tables) + 1,
                        "page": pno + 1,
                        "headers": clean_rows[0],
                        "rows": clean_rows[1:],
                    }
                )
        except Exception:
            continue
    return tables


def _split_into_sections(pages_text: list[tuple[int, str]]) -> list[dict[str, Any]]:
    sections: list[dict[str, Any]] = []
    cur_title = "Introdução / Cabeçalho Oficial"
    cur_start = 1
    cur_lines: list[str] = []

    for pno, text in pages_text:
        for raw_line in (text or "").splitlines():
            line = raw_line.strip()
            if not line:
                continue
            if len(line) <= 115 and HEADING_RE.match(line) and not line.endswith("."):
                if cur_lines:
                    sections.append(
                        {
                            "section_index": len(sections) + 1,
                            "title": cur_title,
                            "page_start": cur_start,
                            "page_end": pno,
                            "content": "\n".join(cur_lines).strip(),
                        }
                    )
                cur_title = line
                cur_start = pno
                cur_lines = []
            else:
                cur_lines.append(line)

    if cur_lines:
        last_page = pages_text[-1][0] if pages_text else cur_start
        sections.append(
            {
                "section_index": len(sections) + 1,
                "title": cur_title,
                "page_start": cur_start,
                "page_end": last_page,
                "content": "\n".join(cur_lines).strip(),
            }
        )

    return sections


def _build_rag_chunks(sections: list[dict[str, Any]], max_chars: int = 1600, overlap: int = 200) -> list[dict[str, Any]]:
    chunks: list[dict[str, Any]] = []
    for sec in sections:
        txt = sec["content"]
        if not txt:
            continue
        start = 0
        while start < len(txt):
            end = min(len(txt), start + max_chars)
            piece = txt[start:end].strip()
            if len(piece) >= 60:
                chunks.append(
                    {
                        "chunk_index": len(chunks) + 1,
                        "section_index": sec["section_index"],
                        "section_title": sec["title"],
                        "page_start": sec["page_start"],
                        "page_end": sec["page_end"],
                        "text": piece,
                    }
                )
            if end >= len(txt):
                break
            start = max(end - overlap, start + 1)
    return chunks


def _extract_recommendation_lines(full_text: str, max_items: int = 80) -> list[dict[str, Any]]:
    """Deterministically capture explicit graded recommendation statements (Class I/II/III, Level A/B/C, Forte/Fraca)."""
    recs: list[dict[str, Any]] = []
    rx = re.compile(
        r"([^\n.]{20,280}?\b(?:Classe\s+(?:I|IIa|IIb|III)|Class\s+(?:I|IIa|IIb|III)|"
        r"N[íi]vel\s+de\s+evid[êe]ncia\s+[A-D]|Level\s+of\s+Evidence\s+[A-D]|"
        r"Recomenda[çc][ãa]o\s+(?:forte|fraca|condicional)|Strong\s+recommendation|Grade\s+[12][A-C])[^\n.]{0,180}\.)",
        re.IGNORECASE,
    )
    seen: set[str] = set()
    for m in rx.finditer(full_text or ""):
        snippet = re.sub(r"\s+", " ", m.group(1)).strip()
        key = snippet[:80].lower()
        if key not in seen:
            seen.add(key)
            recs.append({"index": len(recs) + 1, "statement": snippet})
            if len(recs) >= max_items:
                break
    return recs


def extract_guideline_from_pdf(
    pdf_path: Path,
    metadata: dict[str, Any],
) -> dict[str, Any]:
    """Extract an official guideline PDF integrally into canonical JSON + local WebP images."""
    ensure_dirs()
    raw_bytes = pdf_path.read_bytes()
    doc_sha = sha256_bytes(raw_bytes)
    checklist_id = metadata["checklist_id"]
    slug = metadata["slug"]

    doc = pymupdf.open(str(pdf_path))
    page_count = len(doc)
    pages_text: list[tuple[int, str]] = []
    for pno in range(page_count):
        txt = doc[pno].get_text("text", sort=True) or ""
        pages_text.append((pno + 1, txt))

    img_dir = IMAGES_WEBP_DIR / checklist_id
    images_manifest = _extract_pdf_images_webp(doc, img_dir, checklist_id.lower())
    tables = _extract_pdf_tables(doc)
    doc.close()

    full_text = "\n\n".join(t for _, t in pages_text)
    sections = _split_into_sections(pages_text)
    chunks = _build_rag_chunks(sections)
    recommendations = _extract_recommendation_lines(full_text)

    payload = {
        "schema_version": "1.0.0",
        "extracted_at": utc_now_iso(),
        "source_type": "official_pdf",
        "document_sha256": doc_sha,
        "page_count": page_count,
        "character_count": len(full_text),
        "metadata": {
            "id": metadata["id"],
            "checklist_id": checklist_id,
            "slug": slug,
            "title": metadata["title"],
            "organization": metadata["organization"],
            "category": metadata["category"],
            "priority": metadata["priority"],
            "target_edition": metadata["target_edition"],
            "original_language": metadata.get("original_language", "pt-BR"),
            "official_url": metadata.get("official_document_url") or metadata.get("official_portal_url"),
            "doi": metadata.get("doi"),
            "especialidade": metadata["especialidade"],
            "tema": metadata["tema"],
            "local_pdf_path": str(pdf_path),
        },
        "sections": sections,
        "tables": tables,
        "recommendations": recommendations,
        "images": images_manifest,
        "chunks": chunks,
    }

    out_path = JSON_ORIGINAL_DIR / f"{checklist_id}_{slug[:50]}_original.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "document_sha256": doc_sha,
        "local_original_json_path": str(out_path),
        "page_count": page_count,
        "character_count": len(full_text),
        "sections_count": len(sections),
        "tables_count": len(tables),
        "recommendations_count": len(recommendations),
        "images_count": len(images_manifest),
        "chunks_count": len(chunks),
        "images_manifest": images_manifest,
        "payload": payload,
    }


def extract_guideline_from_html(
    html: str,
    source_url: str,
    metadata: dict[str, Any],
) -> dict[str, Any]:
    """Extract an official web-native guideline HTML (e.g., MS/PNI/PMC open-access) into canonical JSON."""
    ensure_dirs()
    doc_sha = sha256_bytes(html.encode("utf-8", errors="ignore"))
    checklist_id = metadata["checklist_id"]
    slug = metadata["slug"]

    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header", "aside", "noscript"]):
        tag.decompose()

    main_el = soup.find("main") or soup.find("article") or soup.body or soup
    sections: list[dict[str, Any]] = []
    cur_title = metadata["title"]
    cur_paras: list[str] = []

    for el in main_el.find_all(["h1", "h2", "h3", "h4", "p", "li"]):
        txt = re.sub(r"\s+", " ", el.get_text(" ", strip=True)).strip()
        if not txt:
            continue
        if el.name in ("h1", "h2", "h3", "h4"):
            if cur_paras:
                sections.append(
                    {
                        "section_index": len(sections) + 1,
                        "title": cur_title,
                        "page_start": 1,
                        "page_end": 1,
                        "content": "\n".join(cur_paras),
                    }
                )
            cur_title = txt[:140]
            cur_paras = []
        else:
            cur_paras.append(txt)
    if cur_paras:
        sections.append(
            {
                "section_index": len(sections) + 1,
                "title": cur_title,
                "page_start": 1,
                "page_end": 1,
                "content": "\n".join(cur_paras),
            }
        )

    tables: list[dict[str, Any]] = []
    for tbl in main_el.find_all("table")[:80]:
        rows = []
        for tr in tbl.find_all("tr"):
            cells = [re.sub(r"\s+", " ", c.get_text(" ", strip=True)) for c in tr.find_all(["th", "td"])]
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
        "source_type": "official_html",
        "document_sha256": doc_sha,
        "page_count": 1,
        "character_count": len(full_text),
        "metadata": {
            "id": metadata["id"],
            "checklist_id": checklist_id,
            "slug": slug,
            "title": metadata["title"],
            "organization": metadata["organization"],
            "category": metadata["category"],
            "priority": metadata["priority"],
            "target_edition": metadata["target_edition"],
            "original_language": metadata.get("original_language", "pt-BR"),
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
    }
