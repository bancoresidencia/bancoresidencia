"""Official exam collector: downloads PDFs, binds booklets to gabaritos, and extracts questions + WebP images."""

from __future__ import annotations

import collections
import hashlib
import io
import json
import re
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

import pymupdf
from bs4 import BeautifulSoup
from PIL import Image

from .catalog import UF_TO_REGION, normalize_key, slugify, strip_accents
from .config import HTTP_HEADERS, IMAGES_WEBP_DIR, PDFS_DIR, SUPABASE_TABLE_BY_MODALIDADE, ensure_dirs
from .db import get_conn, utc_now_iso

ANTI_BOT_MARKERS = (
    "cf-turnstile",
    "g-recaptcha",
    "hcaptcha",
    "verify you are human",
    "just a moment",
    "attention required! | cloudflare",
)

RPLUS_PROGRAMS: list[tuple[str, str]] = [
    (r"cl[ií]nica\s+m[ée]dica", "Clínica Médica"),
    (r"cirurgia\s+geral", "Cirurgia Geral"),
    (r"pediatria", "Pediatria"),
    (r"ginecologia\s+e\s+obstetr[ií]cia|obstetr[ií]cia\s+e\s+ginecologia|\bgo\b", "Ginecologia e Obstetrícia"),
    (r"ortopedia|traumatologia", "Ortopedia e Traumatologia"),
    (r"anestesiologia", "Anestesiologia"),
    (r"radiologia", "Radiologia e Diagnóstico por Imagem"),
    (r"medicina\s+intensiva", "Medicina Intensiva"),
    (r"neurologia", "Neurologia"),
    (r"psiquiatria", "Psiquiatria"),
    (r"oftalmologia", "Oftalmologia"),
    (r"otorrinolaringologia", "Otorrinolaringologia"),
    (r"dermatologia", "Dermatologia"),
    (r"infectologia", "Infectologia"),
    (r"patologia", "Patologia"),
    (r"medicina\s+de\s+fam[ií]lia", "Medicina de Família e Comunidade"),
]

BOOKLET_PATTERNS = [
    re.compile(r"\b(caderno\s+[a-e1-5]|tipo\s+[a-e1-5]|prova\s+(?:azul|amarela|branca|verde|rosa|cinza|a|b|c|d|[1-4])|vers[ãa]o\s+[a-e1-5])\b", re.I),
]


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_text(text: str) -> str:
    norm = normalize_key(text)
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def detect_booklet_label(text: str) -> str:
    spaced = re.sub(r"[_-]+", " ", text or "")
    for rx in BOOKLET_PATTERNS:
        m = rx.search(spaced)
        if m:
            return re.sub(r"\s+", "_", strip_accents(m.group(1)).upper())
    return "UNICO"


def detect_rplus_program(text: str) -> str:
    low = strip_accents(text or "").lower()
    for pat, label in RPLUS_PROGRAMS:
        if re.search(pat, low, re.I):
            return label
    return ""


NON_EXAM_PDF_RE = re.compile(
    r"\b(local\s+de\s+prova|cartao|resultado|classificacao|edital|manual|comunicado|"
    r"horario|horarios|datas\s+e\s+horarios|recurso|recursos|regimento|aprovado|aprovados|"
    r"condicoes\s+especiais|normas|instrucoes|orientacoes|calendario|cronograma|"
    r"homologacao|inscritos|deferidos|indeferidos|convocacao|isencao|bibliografia|"
    r"retificacao\s+do\s+edital|errata|anexo|relacao\s+candidato|concorrencia|sala|ensalamento)\b",
    re.IGNORECASE,
)


def classify_pdf_link(url: str, anchor_text: str) -> str | None:
    """Return doc_type ('caderno_prova' | 'gabarito_definitivo' | 'gabarito_preliminar' | 'edital') or None."""
    blob = strip_accents(f"{anchor_text} {urllib.parse.unquote(url)}").lower()
    blob_spaced = re.sub(r"[_\-/.]+", " ", blob)
    if "gabarito" in blob_spaced:
        if any(k in blob_spaced for k in ("definitivo", "final", "pos recurso", "oficial", "retificado")):
            return "gabarito_definitivo"
        return "gabarito_preliminar"
    if NON_EXAM_PDF_RE.search(blob_spaced):
        return None
    if re.search(r"\b(caderno|prova|provas|objetiva|questoes|exame)\b", blob_spaced):
        return "caderno_prova"
    return None


def fetch_url_bytes(url: str, timeout: int = 30) -> tuple[bytes, str]:
    req = urllib.request.Request(url, headers=HTTP_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        ctype = (resp.headers.get("Content-Type") or "").lower()
        return resp.read(), ctype


def discover_pdfs_on_official_page(
    page_url: str,
    exam_year: int,
    modalidade: str,
    max_subpages: int = 4,
) -> dict[str, Any]:
    """Discover exam and gabarito PDF links on an official banca page (never bypasses CAPTCHA/auth)."""
    if not page_url or not page_url.startswith("http"):
        return {"blocked": False, "reason": "no_url", "docs": []}

    visited: set[str] = set()
    to_visit: list[str] = [page_url]
    base_host = urllib.parse.urlsplit(page_url).netloc.lower()
    found_docs: list[dict[str, Any]] = []
    seen_pdf_urls: set[str] = set()

    while to_visit and len(visited) <= max_subpages:
        cur_url = to_visit.pop(0)
        if cur_url in visited:
            continue
        visited.add(cur_url)

        try:
            raw, ctype = fetch_url_bytes(cur_url, timeout=20)
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403, 429):
                return {"blocked": True, "reason": f"http_{exc.code}", "docs": found_docs}
            continue
        except Exception:
            continue

        if "application/pdf" in ctype or cur_url.lower().endswith(".pdf"):
            doc_type = classify_pdf_link(cur_url, cur_url) or "edital"
            if cur_url not in seen_pdf_urls:
                seen_pdf_urls.add(cur_url)
                found_docs.append(
                    {
                        "url": cur_url,
                        "label": Path(urllib.parse.urlsplit(cur_url).path).name,
                        "doc_type": doc_type,
                        "booklet_label": detect_booklet_label(cur_url),
                        "programa_rplus": detect_rplus_program(cur_url),
                    }
                )
            continue

        html = raw.decode("utf-8", errors="ignore")
        low_html = html.lower()
        if any(m in low_html for m in ANTI_BOT_MARKERS):
            return {"blocked": True, "reason": "anti_bot_or_captcha", "docs": found_docs}

        soup = BeautifulSoup(html, "html.parser")
        for a in soup.find_all("a", href=True):
            href = urllib.parse.urljoin(cur_url, a["href"].strip())
            if not href.startswith("http"):
                continue
            anchor = a.get_text(" ", strip=True)
            blob = strip_accents(f"{anchor} {href}").lower()

            # Direct PDF link
            if ".pdf" in href.lower():
                doc_type = classify_pdf_link(href, anchor)
                if not doc_type:
                    continue
                # Year guard: if another year is explicitly mentioned and target year is absent, skip
                years_in_link = set(re.findall(r"\b(202[0-9])\b", blob))
                if years_in_link and str(exam_year) not in years_in_link and str(exam_year - 1) not in years_in_link:
                    continue
                if href not in seen_pdf_urls:
                    seen_pdf_urls.add(href)
                    found_docs.append(
                        {
                            "url": href,
                            "label": anchor or Path(urllib.parse.urlsplit(href).path).name,
                            "doc_type": doc_type,
                            "booklet_label": detect_booklet_label(f"{anchor} {href}"),
                            "programa_rplus": detect_rplus_program(f"{anchor} {href}"),
                        }
                    )
            else:
                # Candidate subpage on same host mentioning prova/gabarito/residencia/year
                host = urllib.parse.urlsplit(href).netloc.lower()
                if host == base_host and href not in visited and len(to_visit) < max_subpages:
                    if any(k in blob for k in ("prova", "gabarito", "residencia", "caderno", str(exam_year))):
                        to_visit.append(href)

    return {"blocked": False, "reason": "ok", "docs": found_docs}


def parse_gabarito_pdf(
    pdf_path: Path,
    booklet_label: str = "UNICO",
) -> dict[int, dict[str, Any]]:
    """Extract {question_number: {'answer': 'A'..'E'|'ANULADA', 'is_anulada': bool}} from an official gabarito PDF."""
    doc = pymupdf.open(str(pdf_path))
    full_text = "\n".join(page.get_text("text", sort=True) or "" for page in doc)
    doc.close()

    # If a specific booklet is requested and appears as a section header inside a multi-booklet PDF, slice it
    search_text = full_text
    if booklet_label and booklet_label != "UNICO":
        readable = booklet_label.replace("_", " ")
        m_sec = re.search(re.escape(readable), full_text, re.IGNORECASE)
        if m_sec:
            next_sec = re.search(
                r"\b(CADERNO\s+[A-E1-5]|TIPO\s+[A-E1-5]|PROVA\s+(?:AZUL|AMARELA|BRANCA|VERDE|ROSA))\b",
                full_text[m_sec.end() + 10 :],
                re.IGNORECASE,
            )
            end_pos = m_sec.end() + 10 + next_sec.start() if next_sec else len(full_text)
            sliced = full_text[m_sec.start() : end_pos]
            if len(sliced) > 80:
                search_text = sliced

    answers: dict[int, dict[str, Any]] = {}

    # Pattern 1: Inline pairs like "01 A", "1 - B", "12: ANULADA", "15 *", "Q01 C"
    inline_re = re.compile(
        r"(?:^|[\s|;])(?:Q\.?\s*)?0*(\d{1,3})\s*[-–—:.)]?\s*(ANULADA|ANULADO|[A-E]|\*|X|#)(?=$|[\s|,;])",
        re.IGNORECASE | re.MULTILINE,
    )
    for m in inline_re.finditer(search_text):
        qnum = int(m.group(1))
        val = m.group(2).upper()
        if 1 <= qnum <= 250 and qnum not in answers:
            is_anul = val in ("ANULADA", "ANULADO", "*", "X", "#")
            answers[qnum] = {"answer": "ANULADA" if is_anul else val, "is_anulada": is_anul}

    # Pattern 2: Row-aligned tabular grid (row of numbers followed by row of letters)
    if len(answers) < 15:
        lines = [ln.strip() for ln in search_text.splitlines() if ln.strip()]
        for i in range(len(lines) - 1):
            nums = re.findall(r"\b\d{1,3}\b", lines[i])
            vals = re.findall(r"\b(ANULADA|[A-E]|\*|X|#)\b", lines[i + 1], re.IGNORECASE)
            if len(nums) >= 4 and len(nums) == len(vals):
                for n_str, v_str in zip(nums, vals):
                    qnum = int(n_str)
                    val = v_str.upper()
                    if 1 <= qnum <= 250:
                        is_anul = val in ("ANULADA", "*", "X", "#")
                        answers[qnum] = {"answer": "ANULADA" if is_anul else val, "is_anulada": is_anul}

    return answers


def _extract_images_by_page(
    doc: pymupdf.Document,
    out_dir: Path,
    prefix: str,
) -> dict[int, list[dict[str, Any]]]:
    """Extract non-decorative PDF images to WebP, keyed by 0-based page index."""
    out_dir.mkdir(parents=True, exist_ok=True)
    # Count image xref occurrences across pages to filter repeated header/footer logos
    xref_pages: dict[int, set[int]] = collections.defaultdict(set)
    for pno in range(len(doc)):
        for info in doc[pno].get_images(full=True):
            xref_pages[info[0]].add(pno)

    page_images: dict[int, list[dict[str, Any]]] = collections.defaultdict(list)
    seen_hashes: set[str] = set()

    for pno in range(len(doc)):
        page = doc[pno]
        img_idx = 0
        for info in page.get_images(full=True):
            xref = info[0]
            if len(xref_pages[xref]) > 3:
                continue  # Repeated logo/watermark header
            try:
                base = doc.extract_image(xref)
                raw_bytes = base.get("image")
                if not raw_bytes:
                    continue
                im = Image.open(io.BytesIO(raw_bytes))
                w, h = im.size
                if w < 90 or h < 70:
                    continue
                if im.mode not in ("RGB", "RGBA"):
                    im = im.convert("RGB")
                img_hash = sha256_bytes(raw_bytes)[:12]
                if img_hash in seen_hashes:
                    continue
                seen_hashes.add(img_hash)

                img_idx += 1
                fname = f"{prefix}_p{pno+1}_img{img_idx}_{img_hash}.webp"
                dest = out_dir / fname
                im.save(str(dest), format="WEBP", quality=85, method=4)

                rects = page.get_image_rects(xref)
                y0 = float(rects[0].y0) if rects else 0.0
                page_images[pno].append(
                    {
                        "local_path": str(dest),
                        "filename": fname,
                        "width": w,
                        "height": h,
                        "page": pno + 1,
                        "y0": y0,
                    }
                )
            except Exception:
                continue

    return page_images


def _parse_options_from_block(block_text: str) -> tuple[str, list[dict[str, str]]]:
    """Split question body into clean statement and list of {letter, text} options."""
    opt_re = re.compile(r"(?:^|\n)\s*\(?([A-E])\)\s+|(?:^|\n)\s*([A-E])\s*[-–.)]\s+", re.MULTILINE)
    matches = list(opt_re.finditer(block_text))
    if len(matches) < 2:
        return re.sub(r"\s+", " ", block_text).strip(), []

    # Find the earliest sequential A -> B ... run
    start_idx = None
    for idx, m in enumerate(matches):
        letter = (m.group(1) or m.group(2) or "").upper()
        if letter == "A":
            # Verify B follows
            if idx + 1 < len(matches):
                nxt = (matches[idx + 1].group(1) or matches[idx + 1].group(2) or "").upper()
                if nxt == "B":
                    start_idx = idx
                    break

    if start_idx is None:
        return re.sub(r"\s+", " ", block_text).strip(), []

    stmt = block_text[: matches[start_idx].start()].strip()
    stmt = re.sub(r"[ \t]+", " ", stmt)
    stmt = re.sub(r"\n{3,}", "\n\n", stmt)

    opts: list[dict[str, str]] = []
    seen_letters: set[str] = set()
    relevant = matches[start_idx:]
    for i, m in enumerate(relevant):
        letter = (m.group(1) or m.group(2) or "").upper()
        if letter in seen_letters:
            break
        seen_letters.add(letter)
        end = relevant[i + 1].start() if i + 1 < len(relevant) else len(block_text)
        opt_txt = block_text[m.end() : end].strip()
        opt_txt = re.sub(r"\s+", " ", opt_txt)
        opts.append({"letter": letter, "text": opt_txt})

    return stmt, opts


def extract_questions_from_pdf(
    pdf_path: Path,
    images_out_dir: Path,
    prefix: str,
) -> list[dict[str, Any]]:
    """Extract all questions and WebP images integrally from an official exam PDF."""
    doc = pymupdf.open(str(pdf_path))
    page_images = _extract_images_by_page(doc, images_out_dir, prefix)

    # Concatenate pages while tracking page boundary offsets to associate images with questions
    page_chunks: list[tuple[int, int, int]] = []  # (page_idx, start_char, end_char)
    parts: list[str] = []
    cursor = 0
    for pno in range(len(doc)):
        txt = doc[pno].get_text("text", sort=True) or ""
        # Strip common page-number footers
        txt = re.sub(r"(?m)^\s*(?:P[áa]gina\s+\d+\s*(?:de\s+\d+)?|\d+\s*/\s*\d+)\s*$", "", txt)
        parts.append(txt)
        end = cursor + len(txt)
        page_chunks.append((pno, cursor, end))
        cursor = end + 1
    doc.close()

    full_text = "\n".join(parts)

    # Locate question starts: "QUESTÃO 01", "Questão 1", or line-start "01." / "1 -" followed by uppercase/text
    q_re = re.compile(
        r"(?:^|\n)\s*(?:QUEST[ÃA]O\s+0*(\d{1,3})\b[\s.:–—-]*|0*(\d{1,3})\s*[.)–—-]\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ(\"“0-9]))",
        re.IGNORECASE,
    )
    raw_matches = list(q_re.finditer(full_text))

    # Keep monotonically increasing valid question numbers (1..250)
    filtered: list[tuple[int, int, int]] = []  # (qnum, start, body_start)
    last_num = 0
    for m in raw_matches:
        num = int(m.group(1) or m.group(2))
        if 1 <= num <= 250 and (num > last_num) and (num <= last_num + 15):
            filtered.append((num, m.start(), m.end()))
            last_num = num

    def pages_for_span(s_pos: int, e_pos: int) -> list[int]:
        return [pno for (pno, cs, ce) in page_chunks if ce >= s_pos and cs <= e_pos]

    questions: list[dict[str, Any]] = []
    for i, (qnum, s_pos, body_start) in enumerate(filtered):
        e_pos = filtered[i + 1][1] if i + 1 < len(filtered) else len(full_text)
        block = full_text[body_start:e_pos].strip()
        if len(block) < 25:
            continue

        stmt, opts = _parse_options_from_block(block)
        if len(stmt) < 15:
            continue

        # Attach images from the page(s) where this question sits when statement references image or sole question on page
        span_pages = pages_for_span(s_pos, e_pos)
        refs_image = bool(
            re.search(
                r"\b(imagem|figura|radiografia|tomografia|resson[âa]ncia|eletrocardiograma|\becg\b|ultrassonografia|tabela|gr[áa]fico|foto|abaixo|a\s+seguir|ilustra[çc][ãa]o|esquema|l[âa]mina)\b",
                stmt,
                re.IGNORECASE,
            )
        )
        attached: list[dict[str, Any]] = []
        if refs_image:
            for pno in span_pages:
                for img in page_images.get(pno, []):
                    if not img.get("_assigned"):
                        img["_assigned"] = True
                        attached.append(img)

        if attached:
            tags = " ".join(f"[IMAGEM {idx+1}]" for idx in range(len(attached)))
            if "[IMAGEM 1]" not in stmt:
                stmt = f"{stmt}\n\n{tags}"

        questions.append(
            {
                "numero_questao": qnum,
                "statement": stmt,
                "options": opts,
                "type": "Múltipla escolha" if len(opts) >= 2 else "Discursiva",
                "images": [img["local_path"] for img in attached],
                "has_images": 1 if attached else 0,
            }
        )

    return questions


def stage_extracted_exam(
    target_key: str,
    exam_pdf: Path,
    gabarito_pdf: Path | None,
    gabarito_status: str,
    booklet_label: str = "UNICO",
    programa_rplus: str = "",
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Extract an exam PDF + bind its booklet gabarito and persist into staged_questions."""
    ensure_dirs()
    conn = get_conn(staging_path)
    now = utc_now_iso()

    target = conn.execute("SELECT * FROM exam_targets WHERE target_key = ?", (target_key,)).fetchone()
    if not target:
        conn.close()
        raise ValueError(f"Target não encontrado: {target_key}")

    inst = target["institution_canonical"]
    yr = int(target["exam_year"])
    mod = target["modalidade"]
    banca = target["banca"] or inst
    uf = target["uf"]
    region = UF_TO_REGION.get(uf or "", None)
    prog = programa_rplus or target["programa_rplus"] or detect_rplus_program(exam_pdf.name)
    booklet = booklet_label if booklet_label != "UNICO" else detect_booklet_label(exam_pdf.name)
    titulo_caderno = f"{inst} {yr} - {mod}" + (f" ({prog})" if prog else "") + (f" [{booklet}]" if booklet != "UNICO" else "")

    exam_sha = sha256_bytes(exam_pdf.read_bytes())
    img_dir = IMAGES_WEBP_DIR / f"{slugify(inst)}_{yr}_{slugify(booklet)}"
    extracted = extract_questions_from_pdf(exam_pdf, img_dir, f"{slugify(inst)}_{yr}_{slugify(booklet)}")

    # Strict Quality Gate: reject administrative PDFs (comunicados, regimentos) that aren't real exam booklets
    valid_mcq = sum(1 for q in extracted if len(q.get("options") or []) >= 2)
    if len(extracted) < 15 or (valid_mcq < 10 and len(extracted) < 20):
        conn.close()
        return {
            "target_key": target_key,
            "booklet": booklet,
            "programa_rplus": prog,
            "extracted_questions": 0,
            "inserted_staged": 0,
            "updated_to_definitivo": 0,
            "gabarito_linked": 0,
            "anuladas": 0,
            "gabarito_status": "rejected_non_exam_pdf",
        }

    gab_map: dict[int, dict[str, Any]] = {}
    if gabarito_pdf and gabarito_pdf.exists():
        gab_map = parse_gabarito_pdf(gabarito_pdf, booklet_label=booklet)

    inserted = 0
    updated_definitivo = 0
    linked_gab = 0
    anuladas = 0
    sb_table = SUPABASE_TABLE_BY_MODALIDADE.get(mod, "questions_direto")

    for q in extracted:
        qnum = q["numero_questao"]
        g_info = gab_map.get(qnum)
        ans = g_info["answer"] if g_info else None
        is_anul = 1 if (g_info and g_info["is_anulada"]) else 0
        q_gab_status = gabarito_status if g_info else "sem_gabarito"
        if g_info:
            linked_gab += 1
        if is_anul:
            anuladas += 1

        stmt_hash = sha256_text(q["statement"])
        code = f"LIVE-{slugify(inst).upper()[:12]}-{yr}-{slugify(booklet).upper()[:8]}-Q{qnum:03d}"

        existing = conn.execute(
            "SELECT id, pipeline_status, gabarito_status, correct_answer FROM staged_questions WHERE code = ?",
            (code,),
        ).fetchone()

        if existing:
            # Update gabarito (e.g., preliminar -> definitivo patch!)
            if q_gab_status == "definitivo" and existing["gabarito_status"] != "definitivo":
                new_pipe = (
                    "needs_definitivo_patch"
                    if existing["pipeline_status"] == "uploaded"
                    else existing["pipeline_status"]
                )
                conn.execute(
                    """
                    UPDATE staged_questions
                    SET correct_answer = ?,
                        definitivo_answer = ?,
                        is_anulada = ?,
                        gabarito_status = 'definitivo',
                        commentary_status = CASE WHEN commentary IS NULL OR commentary = '' THEN 'ready_for_commentary' ELSE commentary_status END,
                        pipeline_status = ?,
                        curation_notes = ?,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        ans,
                        ans,
                        is_anul,
                        new_pipe,
                        f"Retificado para gabarito definitivo (anterior: {existing['correct_answer']})",
                        now,
                        existing["id"],
                    ),
                )
                updated_definitivo += 1
            continue

        qid = str(uuid.uuid5(uuid.NAMESPACE_URL, f"bancoresidencia:live:{code}"))
        c_status = "ready_for_commentary" if q_gab_status == "definitivo" else "pending_definitivo"
        p_status = "gabarito_linked" if g_info else "extracted"

        conn.execute(
            """
            INSERT INTO staged_questions (
                id, code, target_key, institution, banca, banca_organizadora, year,
                tipo_prova, modalidade, programa_rplus, uf, macrorregiao,
                type, is_anulada, statement, options, correct_answer,
                gabarito_status, preliminar_answer, definitivo_answer,
                commentary_status, images, has_images, numero_questao,
                titulo_caderno, booklet_label, statement_hash, source_pdf_sha256,
                pipeline_status, supabase_table, curation_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                qid,
                code,
                target_key,
                inst,
                banca,
                banca,
                yr,
                mod,
                mod,
                prog or None,
                uf,
                region,
                q["type"],
                is_anul,
                q["statement"],
                json.dumps(q["options"], ensure_ascii=False),
                ans,
                q_gab_status,
                ans if q_gab_status == "preliminar" else None,
                ans if q_gab_status == "definitivo" else None,
                c_status,
                json.dumps(q["images"], ensure_ascii=False),
                q["has_images"],
                qnum,
                titulo_caderno,
                booklet,
                stmt_hash,
                exam_sha,
                p_status,
                sb_table,
                "Gabarito preliminar" if q_gab_status == "preliminar" else "Gabarito definitivo",
                now,
                now,
            ),
        )
        inserted += 1

    new_target_status = "definitivo_collected" if gabarito_status == "definitivo" else "preliminar_collected"
    conn.execute(
        "UPDATE exam_targets SET collection_status = ?, last_attempt_at = ?, updated_at = ? WHERE target_key = ?",
        (new_target_status, now, now, target_key),
    )
    conn.commit()
    conn.close()

    return {
        "target_key": target_key,
        "booklet": booklet,
        "programa_rplus": prog,
        "extracted_questions": len(extracted),
        "inserted_staged": inserted,
        "updated_to_definitivo": updated_definitivo,
        "gabarito_linked": linked_gab,
        "anuladas": anuladas,
        "gabarito_status": gabarito_status,
    }


def collect_due_targets(
    limit: int = 10,
    target_filter: str | None = None,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Attempt automated PDF collection on due targets from official banca portals."""
    ensure_dirs()
    conn = get_conn(staging_path)
    now = utc_now_iso()

    if target_filter:
        rows = conn.execute(
            "SELECT * FROM exam_targets WHERE target_key = ? OR LOWER(institution_canonical) LIKE ?",
            (target_filter, f"%{target_filter.lower()}%"),
        ).fetchall()
    else:
        rows = conn.execute(
            """
            SELECT * FROM exam_targets
            WHERE collection_status IN ('due_preliminar', 'due_definitivo')
              AND official_exam_url IS NOT NULL AND TRIM(official_exam_url) != ''
            ORDER BY
                CASE WHEN gap_type = 'missing' THEN 0 ELSE 1 END,
                data_aplicacao_prova DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()

    results: list[dict[str, Any]] = []
    manual_needed = 0
    collected = 0

    for t in rows:
        tkey = t["target_key"]
        inst = t["institution_canonical"]
        yr = int(t["exam_year"])
        mod = t["modalidade"]
        url = t["official_exam_url"] or t["official_edital_url"]

        disc = discover_pdfs_on_official_page(url, yr, mod)
        docs = disc["docs"]
        provas = [d for d in docs if d["doc_type"] == "caderno_prova"]
        gabs_def = [d for d in docs if d["doc_type"] == "gabarito_definitivo"]
        gabs_prel = [d for d in docs if d["doc_type"] == "gabarito_preliminar"]

        if disc["blocked"] or not provas:
            reason = disc["reason"] if disc["blocked"] else "no_exam_pdf_found_automatically"
            conn.execute(
                """
                UPDATE exam_targets
                SET collection_status = 'manual_needed',
                    last_attempt_at = ?,
                    attempts = attempts + 1,
                    notes = ?,
                    updated_at = ?
                WHERE target_key = ?
                """,
                (now, f"Pendência manual ({reason}) — URL: {url}", now, tkey),
            )
            conn.commit()
            manual_needed += 1
            results.append({"target_key": tkey, "status": "manual_needed", "reason": reason, "url": url})
            continue

        # Download discovered PDFs
        save_dir = PDFS_DIR / str(yr) / slugify(inst)
        save_dir.mkdir(parents=True, exist_ok=True)
        downloaded_provas: list[tuple[dict[str, Any], Path]] = []
        downloaded_gabs: list[tuple[dict[str, Any], Path]] = []

        for d in provas + gabs_def + gabs_prel:
            try:
                raw, _ = fetch_url_bytes(d["url"], timeout=35)
                if not raw.startswith(b"%PDF"):
                    continue
                digest = sha256_bytes(raw)
                fname = f"{d['doc_type']}_{d['booklet_label']}_{digest[:8]}.pdf"
                local_path = save_dir / fname
                local_path.write_bytes(raw)
                doc_pdf = pymupdf.open(str(local_path))
                pages = len(doc_pdf)
                doc_pdf.close()

                conn.execute(
                    """
                    INSERT OR IGNORE INTO exam_documents (
                        target_key, doc_type, booklet_label, programa_rplus,
                        source_url, local_path, sha256, page_count, downloaded_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (tkey, d["doc_type"], d["booklet_label"], d["programa_rplus"], d["url"], str(local_path), digest, pages, now),
                )
                if d["doc_type"] == "caderno_prova":
                    downloaded_provas.append((d, local_path))
                else:
                    downloaded_gabs.append((d, local_path))
            except Exception:
                continue
        conn.commit()

        # Match each downloaded exam PDF to its booklet-specific gabarito (preferring definitivo)
        for p_meta, p_path in downloaded_provas:
            booklet = p_meta["booklet_label"]
            best_gab = None
            gab_status = "sem_gabarito"
            for prefer_type, st_name in (("gabarito_definitivo", "definitivo"), ("gabarito_preliminar", "preliminar")):
                # Exact booklet match first, then UNICO fallback
                exact = [g for g in downloaded_gabs if g[0]["doc_type"] == prefer_type and g[0]["booklet_label"] == booklet]
                fallback = [g for g in downloaded_gabs if g[0]["doc_type"] == prefer_type]
                chosen = exact[0] if exact else (fallback[0] if fallback else None)
                if chosen:
                    best_gab = chosen[1]
                    gab_status = st_name
                    break

            res = stage_extracted_exam(
                target_key=tkey,
                exam_pdf=p_path,
                gabarito_pdf=best_gab,
                gabarito_status=gab_status,
                booklet_label=booklet,
                programa_rplus=p_meta["programa_rplus"],
                staging_path=staging_path,
            )
            results.append(res)
            collected += 1

    conn.close()
    return {
        "attempted_targets": len(rows),
        "exams_collected": collected,
        "manual_needed": manual_needed,
        "details": results,
    }
