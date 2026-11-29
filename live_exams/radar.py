"""Radar engine: monitors Medway, Estrategia MED, and MedEvo for residency/Revalida exams."""

from __future__ import annotations

import concurrent.futures
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup

from .catalog import (
    UF_TO_REGION,
    canonicalize_institution,
    expected_min_for,
    is_acronym_of,
    load_known_institution_map,
    normalize_key,
    slugify,
    strip_accents,
)
from .config import ALLOWED_MODALIDADES, DEFAULT_BACKFILL_START, HTTP_HEADERS, RADAR_URLS
from .db import get_conn, utc_now_iso

PT_MONTHS = {
    "jan": 1, "janeiro": 1,
    "fev": 2, "fevereiro": 2,
    "mar": 3, "marco": 3,
    "abr": 4, "abril": 4,
    "mai": 5, "maio": 5,
    "jun": 6, "junho": 6,
    "jul": 7, "julho": 7,
    "ago": 8, "agosto": 8,
    "set": 9, "setembro": 9,
    "out": 10, "outubro": 10,
    "nov": 11, "novembro": 11,
    "dez": 12, "dezembro": 12,
}

OFFICIAL_HOST_EXCLUDES = (
    "estrategia.com",
    "estrategiaeducacional.com.br",
    "medway.com.br",
    "medevo.com.br",
    "instagram.com",
    "youtube.com",
    "youtu.be",
    "facebook.com",
    "twitter.com",
    "x.com",
    "linkedin.com",
    "whatsapp.com",
    "t.me",
    "spotify.com",
    "apple.com",
    "google.com",
)

RELEVANT_POST_RE = re.compile(
    r"\b(edital|editais|gabarito|prova|resid[êe]ncia\s+m[ée]dica|revalida|enare|enamed|psu|sus[- ]|acesso\s+direto|processo\s+seletivo)\b|(?<!\w)r\+(?!\w)",
    re.IGNORECASE,
)

# Reject non-exam journalism / political / general articles on Estrategia MED
NOISE_HEADLINE_RE = re.compile(
    r"\b(lei\s+do\s+enamed|lula\s+sanciona|senado\s+aprova|c[âa]mara\s+aprova|oab\s+da\s+medicina|"
    r"concorr[êe]ncia|nota[s]?\s+de\s+corte|escolha\s+de\s+vagas|banca\s+definida|confirmada\s+na\s+organiza|"
    r"entenda\s+como\s+funciona|calend[áa]rio\s+de\s+provas|principais\s+editais|o\s+que\s+muda|"
    r"bolsa\s+de\s+resid|guia\s+definitivo|tudo\s+sobre|mais\s+concorrid|melhores\s+hospitais|"
    r"recurso[s]?\s+para|como\s+estudar|dicas\s+para|ranking|vagas\s+remanescentes\s+do\s+enare|"
    r"t[íi]tulo\s+de\s+especialista|medcurso|curso\s+de\s+medicina|faculdades?\s+de\s+medicina)\b",
    re.IGNORECASE,
)

UNIFIED_EXAM_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(exame\s+amrigs|prova\s+objetiva\s+amrigs|prova\s+da\s+amrigs|sele[çc][ãa]o\s+amrigs|classifica[çc][ãa]o\s+amrigs|combina\s+exame\s+amrigs)\b", re.I), "AMRIGS"),
    (re.compile(r"\b(usar[áa]\s+(?:a\s+)?nota\s+do\s+(?:enare|enamed)|notas?\s+do\s+(?:enare|enamed)|sele[çc][ãa]o\s+(?:via|pelo)\s+(?:enare|enamed)|ades[ãa]o\s+ao\s+(?:enare|enamed)|utilizar[áa]\s+(?:o\s+)?(?:enare|enamed)|por\s+meio\s+do\s+(?:enare|enamed))\b", re.I), "ENARE"),
    (re.compile(r"\b(exame\s+(?:da\s+)?amp|prova\s+(?:objetiva\s+)?da\s+amp|sele[çc][ãa]o\s+via\s+amp)\b", re.I), "AMP"),
    (re.compile(r"\b(integrado\s+ao\s+psu[- ]?mg|via\s+psu[- ]?mg|participa\s+do\s+psu[- ]?mg)\b", re.I), "PSU-MG"),
]

UNIFIED_HOSTS = {"AMRIGS", "ENARE", "AMP", "PSU-MG", "PSU-GO", "PSU-CE", "PSU-AL", "SUS-SP", "SUS-BA"}


def http_get_text(url: str, timeout: int = 22) -> str:
    req = urllib.request.Request(url, headers=HTTP_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def parse_pt_date(text: str | None) -> str | None:
    if not text:
        return None
    s = str(text).strip()
    if not s or "confirmar" in s.lower():
        return None

    m_iso = re.search(r"\b(20\d{2})-(\d{2})-(\d{2})\b", s)
    if m_iso:
        return f"{m_iso.group(1)}-{m_iso.group(2)}-{m_iso.group(3)}"

    m_br = re.search(r"\b(\d{1,2})/(\d{1,2})/(20\d{2})\b", s)
    if m_br:
        d, m, y = int(m_br.group(1)), int(m_br.group(2)), int(m_br.group(3))
        if 1 <= m <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{m:02d}-{d:02d}"

    s_norm = strip_accents(s).lower()
    m_ext = re.search(r"\b(\d{1,2})\s+de\s+([a-z]{3,10})\.?\s+de\s+(20\d{2})\b", s_norm)
    if m_ext:
        d = int(m_ext.group(1))
        mon = PT_MONTHS.get(m_ext.group(2))
        y = int(m_ext.group(3))
        if mon and 1 <= d <= 31:
            return f"{y:04d}-{mon:02d}-{d:02d}"
    return None


def extract_exam_year_self_defined(title: str, fallback_text: str = "") -> int | None:
    """Rule #1: Adopt the exam year exactly as self-defined by the institution/edital."""
    for txt in (title or "", fallback_text or ""):
        m_slash = re.search(r"\b202\d/(202[6-9])\b", txt)
        if m_slash:
            return int(m_slash.group(1))
        m_single = re.search(r"\b(202[6-9])\b", txt)
        if m_single:
            return int(m_single.group(1))
    return None


def detect_modalidades(text: str, residency_type: int | None = None, title: str = "") -> list[str]:
    low = strip_accents(text or "").lower()
    title_low = strip_accents(title or text or "").lower()
    mods: list[str] = []
    if "revalida" in title_low or "exame nacional de revalidacao" in low[:400]:
        mods.append("Revalida")
    if residency_type == 0:
        mods.append("Acesso Direto")
    elif residency_type == 1:
        mods.append("R+")
    else:
        if re.search(r"\b(acesso\s+direto|r1)\b", low):
            mods.append("Acesso Direto")
        if re.search(r"(?<!\w)r\+(?!\w)|\b(pre[- ]?requisito|especialidades?\s+clinicas|areas?\s+de\s+atuacao)\b", low):
            mods.append("R+")
    if not mods and "titulo de especialista" not in low:
        mods.append("Acesso Direto")
    return [m for m in ALLOWED_MODALIDADES if m in mods]


def detect_unified_exam(institution_canonical: str, text: str) -> str | None:
    """Return unified exam host ('AMRIGS', 'ENARE', 'AMP', 'PSU-MG') if this institution delegates its exam."""
    if institution_canonical in UNIFIED_HOSTS:
        return None
    for rx, host in UNIFIED_EXAM_PATTERNS:
        if rx.search(text or ""):
            return host
    return None


def extract_labeled_dates(text: str) -> dict[str, str | None]:
    clean = re.sub(r"\s+", " ", text or "")
    out: dict[str, str | None] = {"prova": None, "preliminar": None, "definitivo": None}
    patterns = {
        "definitivo": [
            r"gabarito\s+(?:definitivo|final|p[óo]s[- ]?recursos?)[^.\n]{0,90}?(\d{1,2}/\d{1,2}/20\d{2}|\d{1,2}\s+de\s+[a-zçãéó]+\.?\s+de\s+20\d{2})",
        ],
        "preliminar": [
            r"gabarito\s+preliminar[^.\n]{0,90}?(\d{1,2}/\d{1,2}/20\d{2}|\d{1,2}\s+de\s+[a-zçãéó]+\.?\s+de\s+20\d{2})",
            r"divulga[çc][ãa]o\s+do\s+gabarito[^.\n]{0,90}?(\d{1,2}/\d{1,2}/20\d{2}|\d{1,2}\s+de\s+[a-zçãéó]+\.?\s+de\s+20\d{2})",
        ],
        "prova": [
            r"(?:prova\s+objetiva|aplica[çc][ãa]o\s+da\s+prova|1[ªa]\s+fase|exame\s+escrito)[^.\n]{0,90}?(\d{1,2}/\d{1,2}/20\d{2}|\d{1,2}\s+de\s+[a-zçãéó]+\.?\s+de\s+20\d{2})",
        ],
    }
    for key, regexes in patterns.items():
        for rx in regexes:
            m = re.search(rx, clean, re.IGNORECASE)
            if m:
                parsed = parse_pt_date(m.group(1))
                if parsed:
                    out[key] = parsed
                    break
    return out


def extract_official_links(soup: BeautifulSoup) -> tuple[str | None, str | None]:
    edital_url: str | None = None
    exam_url: str | None = None
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if not href.startswith("http"):
            continue
        host = urllib.parse.urlsplit(href).netloc.lower()
        if any(ex in host for ex in OFFICIAL_HOST_EXCLUDES):
            continue
        label = strip_accents(a.get_text(" ", strip=True)).lower()
        href_low = href.lower()
        if not edital_url and ("edital" in label or "edital" in href_low or href_low.endswith(".pdf")):
            edital_url = href
        elif not exam_url and any(
            kw in (label + " " + href_low)
            for kw in ("site", "banca", "inscric", "processo", "residencia", "prova", "gabarito", "concurso", "portal")
        ):
            exam_url = href
        elif not exam_url:
            exam_url = href
    return edital_url, exam_url


def scrape_medway(known_map: dict[str, str], since_date: str) -> list[dict[str, Any]]:
    html = http_get_text(RADAR_URLS["medway"])
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if not m:
        return []
    nd = json.loads(m.group(1))
    queries = nd.get("props", {}).get("pageProps", {}).get("dehydratedState", {}).get("queries", [])
    contests: list[dict[str, Any]] = []
    for q in queries:
        if q.get("queryKey") == ["useAllContests"]:
            contests = q.get("state", {}).get("data") or []
            break

    results: list[dict[str, Any]] = []
    for c in contests:
        year = c.get("year")
        test_date = parse_pt_date(c.get("test_date"))
        ans_date = parse_pt_date(c.get("answer_sheet_date"))
        insc_start = parse_pt_date(c.get("inscriptions_start"))
        insc_end = parse_pt_date(c.get("inscriptions_end"))

        relevant_by_date = any(d and d >= since_date for d in (test_date, ans_date, insc_start, insc_end))
        relevant_by_year = isinstance(year, int) and year >= 2027
        if not (relevant_by_date or relevant_by_year):
            continue

        raw_name = (c.get("name") or "").strip()
        subtitle = (c.get("subtitle") or "").strip()
        canon = canonicalize_institution(raw_name or subtitle, known_map)
        mods = detect_modalidades(f"{raw_name} {subtitle}", c.get("residency_type"), title=raw_name)
        uf = (c.get("state") or {}).get("uf") if isinstance(c.get("state"), dict) else None
        ec = c.get("evaluation_committee")
        banca = ec.get("name") if isinstance(ec, dict) else (ec if isinstance(ec, str) else None)
        inst_obj = c.get("institution") if isinstance(c.get("institution"), dict) else {}
        official_url = inst_obj.get("site") or inst_obj.get("url") or c.get("notice_url")

        def_date = None
        for st in (c.get("stages") or []):
            if isinstance(st, dict):
                st_txt = json.dumps(st, ensure_ascii=False)
                if "definitivo" in st_txt.lower():
                    def_date = parse_pt_date(st.get("date") or st_txt)

        results.append(
            {
                "source_portal": "medway",
                "external_id": str(c.get("id") or ""),
                "url": f"{RADAR_URLS['medway']}#contest-{c.get('id')}",
                "title": f"{raw_name} {year or ''} — {subtitle}".strip(),
                "published_at": insc_start or test_date,
                "institution_raw": raw_name,
                "institution_canonical": canon,
                "exam_year": int(year) if year else extract_exam_year_self_defined(f"{raw_name} {subtitle}"),
                "modalidades": mods,
                "banca": banca,
                "uf": uf,
                "official_edital_url": c.get("notice_url"),
                "official_exam_url": official_url,
                "data_inscricao_inicio": insc_start,
                "data_inscricao_fim": insc_end,
                "data_aplicacao_prova": test_date,
                "data_gabarito_preliminar": ans_date,
                "data_gabarito_definitivo": def_date,
                "raw_metadata": {"medway_id": c.get("id"), "city": c.get("city"), "uses_unified_exam": None},
            }
        )
    return results


def scrape_estrategia(
    known_map: dict[str, str],
    since_date: str,
    max_pages: int = 10,
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    after_iso = f"{since_date}T00:00:00"

    for page in range(1, max_pages + 1):
        qs = urllib.parse.urlencode(
            {
                "categories": 300,
                "per_page": 100,
                "page": page,
                "after": after_iso,
                "_fields": "id,date,link,title,content",
            }
        )
        url = f"{RADAR_URLS['estrategia_api']}?{qs}"
        try:
            posts = json.loads(http_get_text(url, timeout=25))
        except urllib.error.HTTPError as exc:
            if exc.code == 400:
                break
            raise
        if not posts:
            break

        for p in posts:
            title_html = (p.get("title") or {}).get("rendered") or ""
            title = BeautifulSoup(title_html, "html.parser").get_text(" ", strip=True)
            if not RELEVANT_POST_RE.search(title) or NOISE_HEADLINE_RE.search(title):
                continue

            content_html = (p.get("content") or {}).get("rendered") or ""
            soup = BeautifulSoup(content_html, "html.parser")
            plain = soup.get_text(" ", strip=True)

            exam_year = extract_exam_year_self_defined(title, plain[:500])
            if not exam_year or exam_year < 2026 or exam_year > 2027:
                continue

            # Extract clean institution name from Estrategia headline
            title_head = re.split(r"[:–—|;]", title)[0]
            title_head = re.sub(
                r"^(?:com\s+\d+[^,]{0,60},\s*|confira\s+o\s+|veja\s+o\s+|saiu\s+o\s+)",
                "",
                title_head,
                flags=re.IGNORECASE,
            )
            title_head = re.split(
                r"\b(?:abre|abriu|divulga|divulgou|publica|publicou|republica|oferta|oferece|convoca|seleciona|re[úu]ne|lan[çc]a|libera|anuncia|encerra|prorroga|realiza|recebe|aplica|define|inicia|tem|ter[áa]|est[áa]|entra|passa|suspende|retifica|disponibiliza|usar[áa])\b",
                title_head,
                maxsplit=1,
                flags=re.IGNORECASE,
            )[0]
            # Strip ONLY complete leading keywords + preposition (never mid-word like 'Da' in 'Dante'!)
            inst_raw = re.sub(
                r"^(?:edital|editais|gabarito|gabaritos|prova|provas|resultado|inscri[çc][õo]es|concurso|processo\s+seletivo|resid[êe]ncia\s+m[ée]dica)(?:\s+(?:do|da|de|dos|das|para|em))?\s+",
                "",
                title_head.strip(),
                flags=re.IGNORECASE,
            ).strip(" -–—,.")
            if not inst_raw or len(inst_raw) < 2 or len(inst_raw) > 70 or len(inst_raw.split()) > 8:
                continue

            canon = canonicalize_institution(inst_raw, known_map)
            unified = detect_unified_exam(canon, f"{title}. {plain[:1800]}")
            dates = extract_labeled_dates(f"{title}. {plain[:5000]}")
            edital_url, exam_url = extract_official_links(soup)
            # Detect modalities ONLY from title + opening paragraph (ignore boilerplate footers!)
            mods = detect_modalidades(f"{title}. {plain[:600]}", title=title)

            results.append(
                {
                    "source_portal": "estrategia",
                    "external_id": str(p.get("id") or ""),
                    "url": p.get("link") or "",
                    "title": title,
                    "published_at": (p.get("date") or "")[:10] or None,
                    "institution_raw": inst_raw,
                    "institution_canonical": canon,
                    "exam_year": exam_year,
                    "modalidades": mods,
                    "banca": None,
                    "uf": None,
                    "official_edital_url": edital_url,
                    "official_exam_url": exam_url,
                    "data_inscricao_inicio": None,
                    "data_inscricao_fim": None,
                    "data_aplicacao_prova": dates["prova"],
                    "data_gabarito_preliminar": dates["preliminar"],
                    "data_gabarito_definitivo": dates["definitivo"],
                    "raw_metadata": {"wp_post_id": p.get("id"), "uses_unified_exam": unified},
                }
            )

        if len(posts) < 100:
            break
        time.sleep(0.2)

    return results


def _enrich_medevo_item(item: dict[str, Any]) -> dict[str, Any]:
    try:
        det_html = http_get_text(item["url"], timeout=15)
        det_soup = BeautifulSoup(det_html, "html.parser")
        plain = det_soup.get_text(" ", strip=True)
        ed_url, ex_url = extract_official_links(det_soup)
        dates = extract_labeled_dates(plain[:8000])
        unified = detect_unified_exam(item["institution_canonical"], plain[:6000])
        item["official_edital_url"] = ed_url or item["official_edital_url"]
        item["official_exam_url"] = ex_url or item["official_exam_url"]
        item["data_gabarito_preliminar"] = dates["preliminar"] or item["data_gabarito_preliminar"]
        item["data_gabarito_definitivo"] = dates["definitivo"] or item["data_gabarito_definitivo"]
        item["raw_metadata"]["uses_unified_exam"] = unified
    except Exception:
        pass
    return item


def scrape_medevo(
    known_map: dict[str, str],
    enrich_details_limit: int = 160,
) -> list[dict[str, Any]]:
    html = http_get_text(RADAR_URLS["medevo"])
    soup = BeautifulSoup(html, "html.parser")
    results: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    for art in soup.find_all("article"):
        a = art.find("a", href=re.compile(r"/residencia-medica/editais/"))
        if not a:
            continue
        rel = a["href"].strip()
        full_url = urllib.parse.urljoin("https://www.medevo.com.br", rel)
        if full_url in seen_urls:
            continue
        seen_urls.add(full_url)

        slug_id = rel.rstrip("/").split("/")[-1]
        parts = [p.strip() for p in art.get_text(" | ", strip=True).split(" | ") if p.strip()]
        joined = " | ".join(parts)

        year = extract_exam_year_self_defined(joined)
        mods = detect_modalidades(joined)
        m_uf = re.search(r"·\s*([A-Z]{2})\b", joined)
        uf = m_uf.group(1) if m_uf else None

        prova_date = None
        insc_start = None
        insc_end = None
        for idx, tok in enumerate(parts):
            t_low = strip_accents(tok).lower()
            if t_low == "prova" and idx + 1 < len(parts):
                prova_date = parse_pt_date(parts[idx + 1])
            elif t_low == "inscricoes" and idx + 1 < len(parts):
                segs = re.split(r"\s*[–—-]\s*", parts[idx + 1])
                if segs:
                    insc_start = parse_pt_date(segs[0])
                if len(segs) > 1:
                    insc_end = parse_pt_date(segs[1])

        # NEVER use MedEvo's 4-char avatar badge (parts[0]); derive cleanly from heading or slug!
        heading = art.find(["h2", "h3", "h4"])
        inst_raw = heading.get_text(" ", strip=True) if heading else (parts[3] if len(parts) > 3 else slug_id)
        # Try matching slug prefix (e.g. 'iamspe-hspe-fmo-...' -> 'iamspe', 'fmabc-...' -> 'fmabc')
        slug_clean = re.sub(r"-(?:residencia-medica|acesso-direto|pre-requisito|oftalmologia|psiquiatria|cardiologia|202\d).*", "", slug_id)
        slug_readable = slug_clean.replace("-", " ").strip()

        canon_from_slug = canonicalize_institution(slug_readable, known_map)
        canon_from_heading = canonicalize_institution(inst_raw, known_map)
        if normalize_key(canon_from_slug) in known_map or canon_from_slug != slug_readable:
            canon = canon_from_slug
        else:
            canon = canon_from_heading

        results.append(
            {
                "source_portal": "medevo",
                "external_id": slug_id,
                "url": full_url,
                "title": f"{inst_raw} ({year or ''})".strip(),
                "published_at": insc_start,
                "institution_raw": inst_raw,
                "institution_canonical": canon,
                "exam_year": year or 2027,
                "modalidades": mods,
                "banca": None,
                "uf": uf,
                "official_edital_url": None,
                "official_exam_url": None,
                "data_inscricao_inicio": insc_start,
                "data_inscricao_fim": insc_end,
                "data_aplicacao_prova": prova_date,
                "data_gabarito_preliminar": None,
                "data_gabarito_definitivo": None,
                "raw_metadata": {"slug": slug_id, "uses_unified_exam": None},
            }
        )

    # Parallel detail enrichment for ALL applied cards (<= today) + nearest upcoming cards
    today_iso = date.today().isoformat()
    applied = [r for r in results if r["data_aplicacao_prova"] and r["data_aplicacao_prova"] <= today_iso]
    upcoming = [r for r in results if r["data_aplicacao_prova"] and r["data_aplicacao_prova"] > today_iso]
    upcoming.sort(key=lambda r: r["data_aplicacao_prova"] or "9999-99-99")
    to_enrich = (applied + upcoming)[:enrich_details_limit]

    if to_enrich:
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(_enrich_medevo_item, to_enrich))

    return results


def run_radar(
    since_date: str = DEFAULT_BACKFILL_START,
    staging_path: Path | None = None,
    max_estrategia_pages: int = 10,
    medevo_detail_limit: int = 160,
) -> dict[str, Any]:
    conn = get_conn(staging_path)
    now = utc_now_iso()
    today_iso = date.today().isoformat()
    known_map = load_known_institution_map(conn)

    portal_counts: dict[str, int] = {}
    errors: dict[str, str] = {}
    all_notices: list[dict[str, Any]] = []

    for name, fn in (
        ("medway", lambda: scrape_medway(known_map, since_date)),
        ("estrategia", lambda: scrape_estrategia(known_map, since_date, max_pages=max_estrategia_pages)),
        ("medevo", lambda: scrape_medevo(known_map, enrich_details_limit=medevo_detail_limit)),
    ):
        try:
            rows = fn()
            portal_counts[name] = len(rows)
            all_notices.extend(rows)
        except Exception as exc:
            portal_counts[name] = 0
            errors[name] = str(exc)[:250]

    new_institutions = 0
    unified_skipped = 0

    for n in all_notices:
        canon = n["institution_canonical"]
        if not canon or canon == "Desconhecida":
            continue
        unified_host = (n.get("raw_metadata") or {}).get("uses_unified_exam")
        if unified_host:
            unified_skipped += 1

        conn.execute(
            """
            INSERT INTO radar_notices (
                source_portal, external_id, url, title, published_at,
                institution_raw, institution_canonical, exam_year, modalidades_json,
                banca, uf, official_edital_url, official_exam_url,
                data_inscricao_inicio, data_inscricao_fim,
                data_aplicacao_prova, data_gabarito_preliminar, data_gabarito_definitivo,
                raw_metadata_json, scraped_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(source_portal, url) DO UPDATE SET
                title = excluded.title,
                institution_canonical = excluded.institution_canonical,
                exam_year = COALESCE(excluded.exam_year, radar_notices.exam_year),
                modalidades_json = excluded.modalidades_json,
                banca = COALESCE(excluded.banca, radar_notices.banca),
                uf = COALESCE(excluded.uf, radar_notices.uf),
                official_edital_url = COALESCE(excluded.official_edital_url, radar_notices.official_edital_url),
                official_exam_url = COALESCE(excluded.official_exam_url, radar_notices.official_exam_url),
                data_aplicacao_prova = COALESCE(excluded.data_aplicacao_prova, radar_notices.data_aplicacao_prova),
                data_gabarito_preliminar = COALESCE(excluded.data_gabarito_preliminar, radar_notices.data_gabarito_preliminar),
                data_gabarito_definitivo = COALESCE(excluded.data_gabarito_definitivo, radar_notices.data_gabarito_definitivo),
                raw_metadata_json = excluded.raw_metadata_json,
                scraped_at = excluded.scraped_at
            """,
            (
                n["source_portal"],
                n.get("external_id"),
                n["url"],
                n["title"],
                n.get("published_at"),
                n.get("institution_raw"),
                canon,
                n.get("exam_year"),
                json.dumps(n.get("modalidades") or [], ensure_ascii=False),
                n.get("banca"),
                n.get("uf"),
                n.get("official_edital_url"),
                n.get("official_exam_url"),
                n.get("data_inscricao_inicio"),
                n.get("data_inscricao_fim"),
                n.get("data_aplicacao_prova"),
                n.get("data_gabarito_preliminar"),
                n.get("data_gabarito_definitivo"),
                json.dumps(n.get("raw_metadata") or {}, ensure_ascii=False),
                now,
            ),
        )

        # Register / update institution in institutions_registry
        existing = conn.execute(
            "SELECT id, radar_portals_json FROM institutions_registry WHERE canonical_name = ?",
            (canon,),
        ).fetchone()
        if existing:
            prev_p = set(json.loads(existing["radar_portals_json"] or "[]"))
            prev_p.add(n["source_portal"])
            new_status = "migrada_unificado" if unified_host else "ativa"
            conn.execute(
                """
                UPDATE institutions_registry
                SET seen_in_radar = 1,
                    radar_portals_json = ?,
                    official_url = COALESCE(official_url, ?),
                    uf = COALESCE(uf, ?),
                    banca_padrao = COALESCE(banca_padrao, ?),
                    status = CASE WHEN ? = 'migrada_unificado' THEN 'migrada_unificado'
                                  WHEN status = 'inativa' THEN 'ativa'
                                  ELSE status END,
                    notes = COALESCE(?, notes),
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    json.dumps(sorted(prev_p), ensure_ascii=False),
                    n.get("official_exam_url") or n.get("official_edital_url"),
                    n.get("uf"),
                    n.get("banca"),
                    new_status,
                    f"Usa prova unificada: {unified_host}" if unified_host else None,
                    now,
                    existing["id"],
                ),
            )
        else:
            # Only register brand-new institution when it has an exam date or comes from structured portal (Medway/MedEvo)
            if n["source_portal"] == "estrategia" and not n.get("data_aplicacao_prova"):
                continue
            slug = slugify(canon)
            if conn.execute("SELECT 1 FROM institutions_registry WHERE slug = ?", (slug,)).fetchone():
                slug = f"{slug}-{abs(hash(canon)) % 10000}"
            conn.execute(
                """
                INSERT INTO institutions_registry (
                    canonical_name, slug, aliases_json, uf, macrorregiao, banca_padrao,
                    official_url, modalidades_json, seen_in_radar, radar_portals_json,
                    is_new_institution, status, notes, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?, ?)
                """,
                (
                    canon,
                    slug,
                    json.dumps([n.get("institution_raw")] if n.get("institution_raw") else [], ensure_ascii=False),
                    n.get("uf"),
                    UF_TO_REGION.get(n.get("uf") or "", None),
                    n.get("banca"),
                    n.get("official_exam_url") or n.get("official_edital_url"),
                    json.dumps(n.get("modalidades") or [], ensure_ascii=False),
                    json.dumps([n["source_portal"]], ensure_ascii=False),
                    "migrada_unificado" if unified_host else "nova_descoberta",
                    f"Usa prova unificada: {unified_host}" if unified_host else None,
                    now,
                ),
            )
            new_institutions += 1

    conn.commit()
    target_summary = rebuild_exam_targets(conn, since_date=since_date, today_iso=today_iso)
    conn.close()

    return {
        "since_date": since_date,
        "portal_counts": portal_counts,
        "portal_errors": errors,
        "unified_exam_notices_filtered": unified_skipped,
        "new_institutions_discovered": new_institutions,
        **target_summary,
    }


def _deduplicate_same_date_entries(
    merged: dict[tuple[str, int, str], dict[str, Any]],
) -> dict[tuple[str, int, str], dict[str, Any]]:
    """Collapse cross-portal duplicates sharing exact exam_date + year + modalidade via acronym/name overlap."""
    items = list(merged.values())
    # Sort so multi-portal / shorter canonical acronyms come first as primary representative
    items.sort(key=lambda x: (-len(x["portals"]), len(x["institution"])))
    kept: list[dict[str, Any]] = []

    for cand in items:
        matched_target = None
        for existing in kept:
            if existing["year"] != cand["year"] or existing["modalidade"] != cand["modalidade"]:
                continue
            if not existing["data_aplicacao_prova"] or existing["data_aplicacao_prova"] != cand["data_aplicacao_prova"]:
                continue
            n1, n2 = normalize_key(existing["institution"]), normalize_key(cand["institution"])
            if (
                n1 == n2
                or is_acronym_of(existing["institution"], cand["institution"])
                or is_acronym_of(cand["institution"], existing["institution"])
                or (len(n1) >= 6 and (n1 in n2 or n2 in n1))
            ):
                matched_target = existing
                break

        if matched_target is not None:
            matched_target["portals"].update(cand["portals"])
            for f in (
                "banca",
                "uf",
                "official_exam_url",
                "official_edital_url",
                "data_gabarito_preliminar",
                "data_gabarito_definitivo",
            ):
                if not matched_target[f] and cand[f]:
                    matched_target[f] = cand[f]
        else:
            kept.append(cand)

    return {(x["institution"], x["year"], x["modalidade"]): x for x in kept}


def rebuild_exam_targets(
    conn,
    since_date: str = DEFAULT_BACKFILL_START,
    today_iso: str | None = None,
) -> dict[str, Any]:
    """Cross radar_notices + bank_exam_catalog to populate deduplicated, accurately categorized exam_targets."""
    today = today_iso or date.today().isoformat()
    now = utc_now_iso()

    # Unified-exam institutions (do NOT create duplicate exam targets!)
    unified_insts = {
        r["canonical_name"]
        for r in conn.execute("SELECT canonical_name FROM institutions_registry WHERE status = 'migrada_unificado'")
    }

    bank_counts: dict[tuple[str, int, str], int] = {}
    bank_incomplete: list[dict[str, Any]] = []
    for row in conn.execute(
        """
        SELECT institution, MAX(banca) AS banca, year, modalidade,
               SUM(question_count) AS total_q, MIN(expected_min) AS exp_min,
               MAX(is_incomplete) AS is_inc
        FROM bank_exam_catalog
        WHERE modalidade IN ('Acesso Direto', 'R+', 'Revalida')
        GROUP BY institution, year, modalidade
        """
    ):
        key = (normalize_key(row["institution"]), int(row["year"]), row["modalidade"])
        bank_counts[key] = int(row["total_q"])
        if int(row["is_inc"] or 0) == 1 and int(row["year"]) >= 2024:
            bank_incomplete.append(dict(row))

    merged: dict[tuple[str, int, str], dict[str, Any]] = {}
    for row in conn.execute(
        """
        SELECT * FROM radar_notices
        WHERE institution_canonical IS NOT NULL AND exam_year BETWEEN 2026 AND 2027
        ORDER BY scraped_at DESC
        """
    ):
        inst = row["institution_canonical"]
        meta = json.loads(row["raw_metadata_json"] or "{}")
        if inst in unified_insts or meta.get("uses_unified_exam"):
            continue
        yr = int(row["exam_year"])
        prova_d = row["data_aplicacao_prova"]
        if yr == 2026 and prova_d and prova_d < since_date:
            continue
        # Ignore undated pure-news Estrategia posts if not corroborated by exam date
        if row["source_portal"] == "estrategia" and not prova_d:
            continue

        mods = json.loads(row["modalidades_json"] or "[]") or ["Acesso Direto"]
        for mod in mods:
            if mod not in ALLOWED_MODALIDADES:
                continue
            k = (inst, yr, mod)
            entry = merged.setdefault(
                k,
                {
                    "institution": inst,
                    "year": yr,
                    "modalidade": mod,
                    "banca": None,
                    "uf": None,
                    "official_exam_url": None,
                    "official_edital_url": None,
                    "portals": set(),
                    "data_aplicacao_prova": None,
                    "data_gabarito_preliminar": None,
                    "data_gabarito_definitivo": None,
                },
            )
            entry["portals"].add(row["source_portal"])
            for field in (
                "banca",
                "uf",
                "data_aplicacao_prova",
                "data_gabarito_preliminar",
                "data_gabarito_definitivo",
            ):
                if not entry[field] and row[field]:
                    entry[field] = row[field]
            for url_field in ("official_exam_url", "official_edital_url"):
                cand = row[url_field]
                if not cand:
                    continue
                cur = entry[url_field]
                stale = lambda u: bool(re.search(r"encerrados|202[0-4]", u or "", re.I))
                if not cur or (stale(cur) and not stale(cand)) or (str(yr) in cand and str(yr) not in cur):
                    entry[url_field] = cand

    merged = _deduplicate_same_date_entries(merged)

    inst_meta = {
        r["canonical_name"]: dict(r)
        for r in conn.execute("SELECT canonical_name, uf, banca_padrao, official_url FROM institutions_registry")
    }

    conn.execute("DELETE FROM exam_targets WHERE collection_status NOT IN ('preliminar_collected', 'definitivo_collected', 'completed')")

    applied_missing = 0
    applied_insts: set[str] = set()
    future_scheduled = 0
    incomplete_cnt = 0

    def upsert_target(
        inst: str,
        yr: int,
        mod: str,
        gap_type: str,
        existing_q: int,
        exp_min: int,
        banca: str | None,
        uf: str | None,
        exam_url: str | None,
        edital_url: str | None,
        portals: list[str],
        d_prova: str | None,
        d_prel: str | None,
        d_def: str | None,
    ) -> None:
        nonlocal applied_missing, future_scheduled, incomplete_cnt
        tkey = f"{slugify(inst)}|{yr}|{slugify(mod)}"
        im = inst_meta.get(inst) or {}
        banca_f = banca or im.get("banca_padrao")
        uf_f = uf or im.get("uf")
        exam_url_f = exam_url or im.get("official_url")

        first_release = d_prel or d_prova
        if gap_type == "incomplete":
            incomplete_cnt += 1
            status = "due_preliminar"
            next_chk = today
        elif gap_type == "scheduled_future":
            future_scheduled += 1
            status = "scheduled"
            next_chk = first_release
        else:
            applied_missing += 1
            applied_insts.add(inst)
            if d_def and d_def <= today:
                status = "due_definitivo"
                next_chk = today
            elif first_release and first_release > today:
                status = "scheduled"
                next_chk = first_release
            else:
                status = "due_preliminar"
                next_chk = today

        conn.execute(
            """
            INSERT INTO exam_targets (
                target_key, institution_canonical, banca, uf, exam_year, modalidade,
                programa_rplus, gap_type, existing_count, expected_min,
                official_exam_url, official_edital_url, source_portals_json,
                data_aplicacao_prova, data_gabarito_preliminar, data_gabarito_definitivo,
                collection_status, next_check_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(target_key) DO UPDATE SET
                banca = COALESCE(excluded.banca, exam_targets.banca),
                uf = COALESCE(excluded.uf, exam_targets.uf),
                gap_type = excluded.gap_type,
                existing_count = excluded.existing_count,
                official_exam_url = COALESCE(excluded.official_exam_url, exam_targets.official_exam_url),
                official_edital_url = COALESCE(excluded.official_edital_url, exam_targets.official_edital_url),
                source_portals_json = excluded.source_portals_json,
                data_aplicacao_prova = COALESCE(excluded.data_aplicacao_prova, exam_targets.data_aplicacao_prova),
                data_gabarito_preliminar = COALESCE(excluded.data_gabarito_preliminar, exam_targets.data_gabarito_preliminar),
                data_gabarito_definitivo = COALESCE(excluded.data_gabarito_definitivo, exam_targets.data_gabarito_definitivo),
                collection_status = CASE
                    WHEN exam_targets.collection_status = 'preliminar_collected'
                         AND excluded.data_gabarito_definitivo IS NOT NULL
                         AND excluded.data_gabarito_definitivo <= ? THEN 'due_definitivo'
                    WHEN exam_targets.collection_status IN ('preliminar_collected', 'definitivo_collected', 'completed')
                        THEN exam_targets.collection_status
                    ELSE excluded.collection_status
                END,
                next_check_at = COALESCE(excluded.next_check_at, exam_targets.next_check_at),
                updated_at = excluded.updated_at
            """,
            (
                tkey,
                inst,
                banca_f,
                uf_f,
                yr,
                mod,
                gap_type,
                existing_q,
                exp_min,
                exam_url_f,
                edital_url,
                json.dumps(sorted(portals), ensure_ascii=False),
                d_prova,
                d_prel,
                d_def,
                status,
                next_chk,
                now,
                today,
            ),
        )

    for (inst, yr, mod), item in merged.items():
        existing_q = bank_counts.get((normalize_key(inst), yr, mod), 0)
        exp_min = expected_min_for(inst, mod)
        if existing_q >= exp_min:
            continue

        d_prova = item["data_aplicacao_prova"]
        if existing_q > 0:
            gtype = "incomplete"
        elif d_prova and since_date <= d_prova <= today:
            gtype = "missing_applied"
        else:
            gtype = "scheduled_future"

        upsert_target(
            inst=inst,
            yr=yr,
            mod=mod,
            gap_type=gtype,
            existing_q=existing_q,
            exp_min=exp_min,
            banca=item["banca"],
            uf=item["uf"],
            exam_url=item["official_exam_url"],
            edital_url=item["official_edital_url"],
            portals=list(item["portals"]),
            d_prova=d_prova,
            d_prel=item["data_gabarito_preliminar"],
            d_def=item["data_gabarito_definitivo"],
        )

    for row in bank_incomplete:
        inst = row["institution"]
        yr = int(row["year"])
        mod = row["modalidade"]
        if (inst, yr, mod) in merged:
            continue
        upsert_target(
            inst=inst,
            yr=yr,
            mod=mod,
            gap_type="incomplete",
            existing_q=int(row["total_q"]),
            exp_min=int(row["exp_min"]),
            banca=row["banca"],
            uf=None,
            exam_url=None,
            edital_url=None,
            portals=["bank_audit"],
            d_prova=None,
            d_prel=None,
            d_def=None,
        )

    conn.commit()
    return {
        "missing_applied_jul_to_now_booklets": applied_missing,
        "missing_applied_jul_to_now_institutions": len(applied_insts),
        "scheduled_future_booklets": future_scheduled,
        "incomplete_in_bank_ge_2024": incomplete_cnt,
        "unified_exam_institutions_skipped": len(unified_insts),
    }
