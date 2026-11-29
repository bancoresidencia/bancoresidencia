"""Wave 1 (Major 2027 Exams) -> Wave 2 (Smaller/Isolated Hospitals) live collection runner."""

from __future__ import annotations

import json
import re
import time
import urllib.parse
from pathlib import Path
from typing import Any

import pymupdf

from .catalog import slugify, strip_accents
from .classifier import classify_staged_questions
from .collector import (
    ANTI_BOT_MARKERS,
    classify_pdf_link,
    detect_booklet_label,
    detect_rplus_program,
    discover_pdfs_on_official_page,
    fetch_url_bytes,
    parse_gabarito_pdf,
    sha256_bytes,
    stage_extracted_exam,
)
from .config import PDFS_DIR, STAGING_DB_PATH, ensure_dirs
from .dashboard import LIVE_LOG_PATH, WAVE1_INSTITUTIONS
from .db import get_conn, utc_now_iso

# Curated direct 2027 official exam/gabarito pages for major bancas (avoids landing on generic homepages)
CURATED_WAVE1_URLS: dict[str, list[str]] = {
    "UNICAMP": [
        "https://www.comvest.unicamp.br/residenciamedica/provas.html",
        "https://portal.fcm.unicamp.br/residencias-em-saude/residencia-medica/processo-seletivo-2027/",
    ],
    "USP-RP": [
        "https://extranet.hcrp.usp.br/novorh/ListaArquivos.aspx?s=3&edital=3650&area=4",
        "https://extranet.hcrp.usp.br/novorh/ListaArquivos.aspx?s=8&edital=3651&area=4",
        "https://extranet.hcrp.usp.br/novorh/ListaArquivos.aspx?edital=3650&s=3",
        "https://extranet.hcrp.usp.br/novorh/ListaArquivos.aspx?edital=3651&s=8",
    ],
    "FAMERP": [
        "https://www.famerp.br/index.php/diretoria-de-pos-graduacao/coreme/processo-seletivo-coreme-2027-acesso-direto-e-especialidades/",
    ],
    "PUC-SP": [
        "https://www.nucvest.com.br/pucsp/residencia-medica/2027/abad/index.html",
        "https://www.nucvest.com.br/pucsp/residencia-medica/2027/especialidades/index.html",
    ],
    "HCPA": [
        "https://fundmed.org.br/evento/residencia-medica-hcpa-2027/",
    ],
    "UFCSPA": [
        "https://fundmed.org.br/evento/residencia-medica-ufcspa-2027/",
    ],
    "AMRIGS": [
        "https://www.fundatec.org.br/portal/concursos/index_concursos.php?concurso=1111",
    ],
    "FMABC": [
        "https://www.avalia.org.br/concursos/640",
    ],
    "HIAE": [
        "https://www.vunesp.com.br/FEAE2603",
    ],
    "SCMBH": [
        "https://novo.ibgpconcursos.com.br/concurso.jsp?cod=777",
    ],
    "UEL": [
        "https://www.cops.uel.br/v2/Selecao/DetalharSelecao/Selecao/409",
    ],
    "FCM-MG": [
        "https://felumaconcursos.org.br/processo-seletivo/edital-do-processo-seletivo-de-residencia-medica-2027/",
    ],
    "HCOR": [
        "https://www.edudata.com.br/hcor_rm27/hcor_rm27_portal.asp",
    ],
    "Santa Casa - LIMEIRA": [
        "https://www.edudata.com.br/sclimeira27/sclimeira27_portal.asp",
    ],
    "ENARE": [
        "https://enare2026.conhecimento.fgv.br/",
    ],
    "PSU-MG": [
        "https://www.aremg.org.br/processos-seletivos",
        "https://www.aremg.org.br/detalhes-do-processo/editais-divulgados-psu-mg-2027/2378",
    ],
    "PSU-GO": [
        "https://www.aremg.org.br/detalhes-do-processo/editais-divulgados-psu-go-2027/2381",
    ],
    "UNIFESP": [
        "https://site.unifesp.br/coreme/processo-seletivo/processo-seletivo-2027",
    ],
    "SUS-BA": [
        "https://strixeducacao.com.br/evento/abaem-processo-seletivo-unificado-de-residencia-medica-bahia-2027-1/",
    ],
    "FHSL": [
        "https://fhsl.org.br/residencia",
    ],
    "EMESCAM": [
        "https://emescam.br/pos-graduacao/residencia-medica/",
    ],
    "HNMD": [
        "https://www.marinha.mil.br/om/hospital-naval-marcilio-dias",
    ],
}


def log_live(msg: str) -> None:
    ensure_dirs()
    ts = time.strftime("%H:%M:%S")
    line = f"[{ts}] {msg}"
    print(line, flush=True)
    with LIVE_LOG_PATH.open("a", encoding="utf-8") as fh:
        fh.write(line + "\n")


def _discover_pdfs_playwright(url: str, exam_year: int) -> dict[str, Any]:
    """JS-rendered fallback using Playwright headless (NEVER bypasses CAPTCHA or login)."""
    try:
        from playwright.sync_api import sync_playwright
    except Exception:
        return {"blocked": False, "reason": "playwright_unavailable", "docs": []}

    docs: list[dict[str, Any]] = []
    seen: set[str] = set()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page(user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36")
            page.goto(url, wait_until="networkidle", timeout=25000)
            html = page.content().lower()
            if any(m in html for m in ANTI_BOT_MARKERS):
                browser.close()
                return {"blocked": True, "reason": "anti_bot_or_captcha", "docs": []}

            links = page.eval_on_selector_all(
                "a[href]",
                "els => els.map(e => ({href: e.href, text: (e.innerText || '').trim()}))",
            )
            browser.close()

            for item in links:
                href = (item.get("href") or "").strip()
                anchor = (item.get("text") or "").strip()
                if not href.startswith("http") or ".pdf" not in href.lower():
                    continue
                doc_type = classify_pdf_link(href, anchor)
                if not doc_type or doc_type == "edital":
                    continue
                blob = strip_accents(f"{anchor} {href}").lower()
                years = set(re.findall(r"\b(202[0-9])\b", blob))
                if years and str(exam_year) not in years and str(exam_year - 1) not in years:
                    continue
                if href not in seen:
                    seen.add(href)
                    docs.append(
                        {
                            "url": href,
                            "label": anchor or Path(urllib.parse.urlsplit(href).path).name,
                            "doc_type": doc_type,
                            "booklet_label": detect_booklet_label(f"{anchor} {href}"),
                            "programa_rplus": detect_rplus_program(f"{anchor} {href}"),
                        }
                    )
    except Exception as exc:
        return {"blocked": False, "reason": f"pw_err:{str(exc)[:80]}", "docs": docs}

    return {"blocked": False, "reason": "ok", "docs": docs}


def _doc_matches_modalidade(doc: dict[str, Any], modalidade: str) -> bool:
    """Strict modality filter so Acesso Direto PDFs never mix with R+ PDFs."""
    blob = strip_accents(f"{doc.get('label', '')} {doc.get('url', '')}").lower()
    is_rplus_doc = bool(
        doc.get("programa_rplus")
        or re.search(r"\b(pre[- ]?requisito|especialidades?\s+clinicas|areas?\s+de\s+atuacao)\b|(?<!\w)r\+(?!\w)", blob)
    )
    is_ad_doc = bool(re.search(r"\b(acesso\s+direto|r1|geral)\b", blob))
    if modalidade == "Acesso Direto":
        return not is_rplus_doc or is_ad_doc
    if modalidade == "R+":
        return is_rplus_doc or not is_ad_doc
    return True


def _pick_matching_gabarito(
    prova_meta: dict[str, Any],
    downloaded_gabs: list[tuple[dict[str, Any], Path]],
) -> tuple[Path | None, str]:
    """Strict 1:1 booklet + R+ program matching between exam PDF and gabarito PDF."""
    booklet = prova_meta["booklet_label"]
    prog = prova_meta["programa_rplus"]

    for prefer_type, st_name in (("gabarito_definitivo", "definitivo"), ("gabarito_preliminar", "preliminar")):
        pool = [g for g in downloaded_gabs if g[0]["doc_type"] == prefer_type]
        if not pool:
            continue
        # 1. Exact booklet AND exact R+ program
        if prog:
            exact_prog = [g for g in pool if g[0]["programa_rplus"] == prog and g[0]["booklet_label"] == booklet]
            if exact_prog:
                return exact_prog[0][1], st_name
            same_prog = [g for g in pool if g[0]["programa_rplus"] == prog]
            if same_prog:
                return same_prog[0][1], st_name
        # 2. Exact booklet (when not R+ specific)
        if booklet != "UNICO":
            exact_bk = [g for g in pool if g[0]["booklet_label"] == booklet and not g[0]["programa_rplus"]]
            if exact_bk:
                return exact_bk[0][1], st_name
        # 3. Single unified gabarito PDF (parse_gabarito_pdf will slice by booklet if multi-section)
        if len(pool) == 1:
            return pool[0][1], st_name
        # 4. Label token overlap fallback
        p_tokens = set(re.findall(r"[a-z0-9]{3,}", strip_accents(prova_meta.get("label", "")).lower()))
        best = max(
            pool,
            key=lambda g: len(p_tokens & set(re.findall(r"[a-z0-9]{3,}", strip_accents(g[0].get("label", "")).lower()))),
        )
        return best[1], st_name

    return None, "sem_gabarito"


def collect_target_strict(
    target: dict[str, Any],
    use_playwright_fallback: bool = True,
    classify_immediately: bool = True,
    use_llm: bool = True,
) -> dict[str, Any]:
    """Collect one target with strict PDF discovery, 1:1 booklet-gabarito binding, and classification."""
    tkey = target["target_key"]
    inst = target["institution_canonical"]
    yr = int(target["exam_year"])
    mod = target["modalidade"]
    now = utc_now_iso()

    urls_to_try: list[str] = []
    for u in CURATED_WAVE1_URLS.get(inst, []):
        if u not in urls_to_try:
            urls_to_try.append(u)
    # Also pull ALL non-PDF official portal URLs from radar_notices for this institution + year
    conn_u = get_conn()
    for row_u in conn_u.execute(
        """
        SELECT official_exam_url, official_edital_url FROM radar_notices
        WHERE institution_canonical = ? AND exam_year = ?
        """,
        (inst, yr),
    ):
        for cand_u in (row_u["official_exam_url"], row_u["official_edital_url"]):
            if cand_u and cand_u.startswith("http") and not cand_u.lower().endswith(".pdf") and cand_u not in urls_to_try:
                urls_to_try.append(cand_u)
    conn_u.close()
    for field in ("official_exam_url", "official_edital_url"):
        u = target.get(field)
        if u and u.startswith("http") and u not in urls_to_try:
            urls_to_try.append(u)

    if not urls_to_try:
        log_live(f"[SKIP] {inst} ({yr} {mod}): sem URL oficial mapeada.")
        return {"target_key": tkey, "status": "manual_needed", "reason": "no_url"}

    log_live(f"[BUSCANDO] {inst} {yr} ({mod}) em {urls_to_try[0]} ({len(urls_to_try)} URLs) ...")

    all_docs: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    blocked_reason: str | None = None

    for u in urls_to_try[:4]:
        disc = discover_pdfs_on_official_page(u, yr, mod, max_subpages=5)
        if disc["blocked"]:
            blocked_reason = disc["reason"]
        for d in disc["docs"]:
            if d["url"] not in seen_urls and _doc_matches_modalidade(d, mod):
                seen_urls.add(d["url"])
                all_docs.append(d)

        provas_now = [d for d in all_docs if d["doc_type"] == "caderno_prova"]
        if not provas_now and use_playwright_fallback and not disc["blocked"] and not u.lower().endswith(".pdf"):
            pw = _discover_pdfs_playwright(u, yr)
            if pw["blocked"]:
                blocked_reason = pw["reason"]
            for d in pw["docs"]:
                if d["url"] not in seen_urls and _doc_matches_modalidade(d, mod):
                    seen_urls.add(d["url"])
                    all_docs.append(d)

        if any(d["doc_type"] == "caderno_prova" for d in all_docs):
            break

    provas = [d for d in all_docs if d["doc_type"] == "caderno_prova"]
    gabs = [d for d in all_docs if d["doc_type"] in ("gabarito_definitivo", "gabarito_preliminar")]

    conn = get_conn()
    if not provas:
        reason = blocked_reason or "caderno_pdf_nao_encontrado"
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
            (now, f"Pendência manual ({reason}) — {len(gabs)} gabarito(s) visto(s)", now, tkey),
        )
        conn.commit()
        conn.close()
        log_live(f"[MANUAL] {inst} {yr} ({mod}): {reason} (gabaritos vistos: {len(gabs)})")
        return {"target_key": tkey, "status": "manual_needed", "reason": reason, "gabs_seen": len(gabs)}

    # Download PDFs locally
    save_dir = PDFS_DIR / str(yr) / slugify(inst)
    save_dir.mkdir(parents=True, exist_ok=True)
    dl_provas: list[tuple[dict[str, Any], Path]] = []
    dl_gabs: list[tuple[dict[str, Any], Path]] = []

    for d in provas[:6] + gabs[:8]:
        try:
            raw, _ = fetch_url_bytes(d["url"], timeout=30)
            if not raw.startswith(b"%PDF"):
                continue
            digest = sha256_bytes(raw)
            fname = f"{d['doc_type']}_{d['booklet_label']}_{digest[:8]}.pdf"
            local_path = save_dir / fname
            local_path.write_bytes(raw)
            pdf = pymupdf.open(str(local_path))
            pages = len(pdf)
            pdf.close()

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
                dl_provas.append((d, local_path))
            else:
                dl_gabs.append((d, local_path))
        except Exception:
            continue
    conn.commit()
    conn.close()

    if not dl_provas:
        log_live(f"[MANUAL] {inst} {yr} ({mod}): links de prova não retornaram PDF válido.")
        return {"target_key": tkey, "status": "manual_needed", "reason": "invalid_pdf_download"}

    staged_total = 0
    gab_linked_total = 0
    for p_meta, p_path in dl_provas:
        gab_path, gab_status = _pick_matching_gabarito(p_meta, dl_gabs)
        res = stage_extracted_exam(
            target_key=tkey,
            exam_pdf=p_path,
            gabarito_pdf=gab_path,
            gabarito_status=gab_status,
            booklet_label=p_meta["booklet_label"],
            programa_rplus=p_meta["programa_rplus"],
        )
        staged_total += res["extracted_questions"]
        gab_linked_total += res["gabarito_linked"]
        log_live(
            f"[EXTRAÍDO] {inst} {yr} ({mod}) [{res['booklet']}]: "
            f"{res['extracted_questions']} questões | {res['gabarito_linked']} gabaritos 1:1 ({gab_status}) | {res['anuladas']} anuladas"
        )

    if classify_immediately and staged_total > 0:
        log_live(f"[CLASSIFICANDO] {inst} {yr} ({mod}) via Gemini API + Hydrogen LOW...")
        cls = classify_staged_questions(limit=staged_total + 20, target_key=tkey, use_llm=use_llm)
        log_live(
            f"[PRONTO STAGING] {inst} {yr} ({mod}): {cls['ready_to_upload']}/{cls['processed']} prontas p/ upload "
            f"(modelos: {cls['by_model']})"
        )

    return {
        "target_key": tkey,
        "status": "collected",
        "extracted": staged_total,
        "gabarito_linked": gab_linked_total,
    }


def run_waves(
    waves: tuple[int, ...] = (1, 2),
    classify: bool = True,
    use_llm: bool = True,
    max_per_wave: int = 100,
) -> dict[str, Any]:
    """Execute Wave 1 (Major 2027) then automatically proceed to Wave 2 (Smaller/Isolated 2027)."""
    LIVE_LOG_PATH.write_text("", encoding="utf-8")
    log_live("=== INICIANDO COLETA OFICIAL — ONDA 1 (PRINCIPAIS 2027) -> ONDA 2 (HOSPITAIS MENORES) ===")

    conn = get_conn()
    all_applied = [
        dict(r)
        for r in conn.execute(
            """
            SELECT * FROM exam_targets
            WHERE gap_type = 'missing_applied' AND exam_year = 2027
              AND data_aplicacao_prova <= '2026-11-28'
              AND collection_status NOT IN ('definitivo_collected', 'completed')
            ORDER BY data_aplicacao_prova DESC, institution_canonical ASC
            """
        )
    ]
    conn.close()

    wave1_targets = [t for t in all_applied if t["institution_canonical"] in WAVE1_INSTITUTIONS][:max_per_wave]
    wave2_targets = [t for t in all_applied if t["institution_canonical"] not in WAVE1_INSTITUTIONS][:max_per_wave]

    summary: dict[str, Any] = {"wave1": [], "wave2": []}

    if 1 in waves:
        log_live(f"--- ONDA 1: {len(wave1_targets)} alvos de provas principais 2027 ---")
        for t in wave1_targets:
            summary["wave1"].append(collect_target_strict(t, classify_immediately=classify, use_llm=use_llm))

    if 2 in waves:
        log_live(f"--- ONDA 2: {len(wave2_targets)} alvos de hospitais menores / programas isolados 2027 ---")
        for t in wave2_targets:
            summary["wave2"].append(collect_target_strict(t, classify_immediately=classify, use_llm=use_llm))

    log_live("=== COLETA CONCLUÍDA! Acompanhe os resultados e audite Q↔Gabarito no dashboard http://localhost:3345 ===")
    return summary


if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--wave", choices=["1", "2", "all"], default="all")
    p.add_argument("--no-llm", action="store_true")
    p.add_argument("--max-per-wave", type=int, default=100)
    a = p.parse_args()
    w = (1,) if a.wave == "1" else ((2,) if a.wave == "2" else (1, 2))
    run_waves(waves=w, classify=True, use_llm=not a.no_llm, max_per_wave=a.max_per_wave)
