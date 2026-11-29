"""Radar engine: monitors Medway, Estrategia MED, and MedEvo for residency/Revalida exams."""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup

from .catalog import (
    UF_TO_REGION,
    canonicalize_institution,
    expected_min_for,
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
    r"\b(edital|editais|gabarito|prova|resid[êe]ncia\s+m[ée]dica|revalida|enare|enamed|psu|sus[- ]|r\+|acesso\s+direto|processo\s+seletivo)\b",
    re.IGNORECASE,
)


def http_get_text(url: str, timeout: int = 25) -> str:
    req = urllib.request.Request(url, headers=HTTP_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def parse_pt_date(text: str | None) -> str | None:
    """Parse Brazilian date strings (dd/mm/yyyy, yyyy-mm-dd, '11 de dez. de 2026') -> YYYY-MM-DD."""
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
    # Look for explicit "2026/2027" -> 2027, or standalone "2027" / "2026" in title first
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


def extract_labeled_dates(text: str) -> dict[str, str | None]:
    """Extract exam date, preliminary key date, and definitive key date from article text."""
    clean = re.sub(r"\s+", " ", text or "")
    out: dict[str, str | None] = {
        "prova": None,
        "preliminar": None,
        "definitivo": None,
    }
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
    """Extract (official_edital_url, official_exam_url) ignoring news/social domains."""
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
    """Parse Medway Radar Concursos e Editais via __NEXT_DATA__ structured payload."""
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

        # Keep contests relevant to July 2026 -> current/future cycle
        relevant_by_date = any(d and d >= since_date for d in (test_date, ans_date, insc_start, insc_end))
        relevant_by_year = isinstance(year, int) and year >= 2027
        if not (relevant_by_date or relevant_by_year):
            continue

        raw_name = (c.get("name") or "").strip()
        subtitle = (c.get("subtitle") or "").strip()
        canon = canonicalize_institution(raw_name or subtitle, known_map)
        mods = detect_modalidades(f"{raw_name} {subtitle}", c.get("residency_type"))
        uf = (c.get("state") or {}).get("uf") if isinstance(c.get("state"), dict) else None
        banca = None
        ec = c.get("evaluation_committee")
        if isinstance(ec, dict):
            banca = ec.get("name")
        elif isinstance(ec, str):
            banca = ec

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
                "raw_metadata": {
                    "medway_id": c.get("id"),
                    "specialities_count": len(c.get("specialities") or []),
                    "city": c.get("city"),
                },
            }
        )
    return results


def scrape_estrategia(
    known_map: dict[str, str],
    since_date: str,
    max_pages: int = 8,
) -> list[dict[str, Any]]:
    """Fetch Estrategia MED news articles via WordPress REST API from since_date onward."""
    results: list[dict[str, Any]] = []
    after_iso = f"{since_date}T00:00:00"

    for page in range(1, max_pages + 1):
        qs = urllib.parse.urlencode(
            {
                "categories": 300,  # Noticias
                "per_page": 100,
                "page": page,
                "after": after_iso,
                "_fields": "id,date,link,title,content,excerpt",
            }
        )
        url = f"{RADAR_URLS['estrategia_api']}?{qs}"
        try:
            raw = http_get_text(url, timeout=25)
            posts = json.loads(raw)
        except urllib.error.HTTPError as exc:
            if exc.code == 400:  # Past last page in WP REST API
                break
            raise
        if not posts:
            break

        for p in posts:
            title_html = (p.get("title") or {}).get("rendered") or ""
            title = BeautifulSoup(title_html, "html.parser").get_text(" ", strip=True)
            if not RELEVANT_POST_RE.search(title):
                continue
            if "título de especialista" in title.lower():
                continue

            content_html = (p.get("content") or {}).get("rendered") or ""
            soup = BeautifulSoup(content_html, "html.parser")
            plain = soup.get_text(" ", strip=True)

            exam_year = extract_exam_year_self_defined(title, plain[:600])
            if not exam_year or exam_year < 2026:
                continue

            # Extract clean institution name from Estrategia news headline
            title_head = re.split(r"[:–—|;]", title)[0]
            # Strip leading promotional clauses like "Com 20 vagas em MFC, ..."
            title_head = re.sub(r"^(com\s+\d+[^,]{0,60},\s*|confira\s+o\s+|veja\s+o\s+|saiu\s+o\s+)", "", title_head, flags=re.IGNORECASE)
            # Split before headline action verbs ("HRPP convoca...", "HEAA oferta...", "UESPI publica...")
            title_head = re.split(
                r"\b(abre|abriu|divulga|divulgou|publica|publicou|republica|oferta|oferece|convoca|seleciona|re[úu]ne|lan[çc]a|libera|anuncia|encerra|prorroga|realiza|recebe|aplica|tem|ter[áa]|est[áa]|entra|passa|suspende|retifica|disponibiliza)\b",
                title_head,
                maxsplit=1,
                flags=re.IGNORECASE,
            )[0]
            inst_raw = re.sub(
                r"^(edital|editais|gabarito|gabaritos|prova|provas|resultado|inscri[çc][õo]es|concurso|processo\s+seletivo|resid[êe]ncia\s+m[ée]dica)\s*(do|da|de|dos|das|para|em)?\s*",
                "",
                title_head,
                flags=re.IGNORECASE,
            ).strip(" -–—,.")
            if not inst_raw or len(inst_raw) < 2 or len(inst_raw) > 85:
                continue
            canon = canonicalize_institution(inst_raw, known_map)
            dates = extract_labeled_dates(f"{title}. {plain[:5000]}")
            edital_url, exam_url = extract_official_links(soup)
            mods = detect_modalidades(f"{title} {plain[:1500]}", title=title)

            results.append(
                {
                    "source_portal": "estrategia",
                    "external_id": str(p.get("id") or ""),
                    "url": p.get("link") or "",
                    "title": title,
                    "published_at": (p.get("date") or "")[:10] or None,
                    "institution_raw": inst_raw or title_head,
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
                    "raw_metadata": {"wp_post_id": p.get("id")},
                }
            )

        if len(posts) < 100:
            break
        time.sleep(0.25)

    return results


def scrape_medevo(
    known_map: dict[str, str],
    enrich_details_limit: int = 35,
) -> list[dict[str, Any]]:
    """Scrape MedEvo Editais de Residencia Medica listing and enrich top due/upcoming detail pages."""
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

        parts = [p.strip() for p in art.get_text(" | ", strip=True).split(" | ") if p.strip()]
        joined = " | ".join(parts)

        # Typical card: SIGLA | 2027 | R1 + R+ | Institution Name | Subtitle · City · UF | Inscrições | ... | Prova | DATE
        year = extract_exam_year_self_defined(joined)
        mods = detect_modalidades(joined)
        m_uf = re.search(r"·\s*([A-Z]{2})\b", joined)
        uf = m_uf.group(1) if m_uf else None

        # Extract dates labeled Prova / Inscrições
        prova_date = None
        insc_start = None
        insc_end = None
        for idx, tok in enumerate(parts):
            t_low = strip_accents(tok).lower()
            if t_low == "prova" and idx + 1 < len(parts):
                prova_date = parse_pt_date(parts[idx + 1])
            elif t_low == "inscricoes" and idx + 1 < len(parts):
                seg = parts[idx + 1]
                segs = re.split(r"\s*[–—-]\s*", seg)
                if segs:
                    insc_start = parse_pt_date(segs[0])
                if len(segs) > 1:
                    insc_end = parse_pt_date(segs[1])

        # Institution display name (ignore MedEvo's 4-letter avatar prefix like HOSP/SANT/IAMS)
        heading = art.find(["h2", "h3", "h4"])
        inst_raw = heading.get_text(" ", strip=True) if heading else (parts[3] if len(parts) > 3 else parts[0])
        sigla = parts[0] if parts else ""
        is_truncated_badge = bool(
            sigla and normalize_key(inst_raw).startswith(normalize_key(sigla))
        )
        candidate_name = inst_raw if (is_truncated_badge or len(sigla) > 8 or not sigla) else sigla
        canon = canonicalize_institution(candidate_name, known_map)
        if canon == "Desconhecida" or len(canon) < 2:
            canon = canonicalize_institution(inst_raw, known_map)

        results.append(
            {
                "source_portal": "medevo",
                "external_id": rel.rstrip("/").split("/")[-1],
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
                "raw_metadata": {"sigla_card": sigla},
            }
        )

    # Enrich detail pages for exams already applied or closest to today (to get official edital/banca URLs & gabarito dates)
    today_iso = date.today().isoformat()
    candidates = [
        r for r in results if r["data_aplicacao_prova"] and r["data_aplicacao_prova"] <= today_iso
    ]
    candidates.sort(key=lambda r: r["data_aplicacao_prova"] or "9999-99-99", reverse=True)
    for item in candidates[:enrich_details_limit]:
        try:
            det_html = http_get_text(item["url"], timeout=15)
            det_soup = BeautifulSoup(det_html, "html.parser")
            ed_url, ex_url = extract_official_links(det_soup)
            dates = extract_labeled_dates(det_soup.get_text(" ", strip=True)[:8000])
            item["official_edital_url"] = ed_url or item["official_edital_url"]
            item["official_exam_url"] = ex_url or item["official_exam_url"]
            item["data_gabarito_preliminar"] = dates["preliminar"] or item["data_gabarito_preliminar"]
            item["data_gabarito_definitivo"] = dates["definitivo"] or item["data_gabarito_definitivo"]
            time.sleep(0.15)
        except Exception:
            continue

    return results


def run_radar(
    since_date: str = DEFAULT_BACKFILL_START,
    staging_path: Path | None = None,
    max_estrategia_pages: int = 8,
    medevo_detail_limit: int = 35,
) -> dict[str, Any]:
    """Run all 3 portals, persist radar_notices, update institution status, and refresh exam_targets."""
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

    # 1. Persist radar_notices and mark institutions as seen_in_radar (auto-cataloging new ones!)
    seen_portals_by_inst: dict[str, set[str]] = {}
    new_institutions = 0

    for n in all_notices:
        canon = n["institution_canonical"]
        if not canon or canon == "Desconhecida":
            continue
        seen_portals_by_inst.setdefault(canon, set()).add(n["source_portal"])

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

        # Register or update institution in institutions_registry
        existing = conn.execute(
            "SELECT id, radar_portals_json, official_url FROM institutions_registry WHERE canonical_name = ?",
            (canon,),
        ).fetchone()
        if existing:
            prev_p = set(json.loads(existing["radar_portals_json"] or "[]"))
            prev_p.add(n["source_portal"])
            conn.execute(
                """
                UPDATE institutions_registry
                SET seen_in_radar = 1,
                    radar_portals_json = ?,
                    official_url = COALESCE(official_url, ?),
                    uf = COALESCE(uf, ?),
                    banca_padrao = COALESCE(banca_padrao, ?),
                    status = CASE WHEN status = 'inativa' THEN 'ativa' ELSE status END,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    json.dumps(sorted(prev_p), ensure_ascii=False),
                    n.get("official_exam_url") or n.get("official_edital_url"),
                    n.get("uf"),
                    n.get("banca"),
                    now,
                    existing["id"],
                ),
            )
        else:
            slug = slugify(canon)
            if conn.execute("SELECT 1 FROM institutions_registry WHERE slug = ?", (slug,)).fetchone():
                slug = f"{slug}-{abs(hash(canon)) % 10000}"
            conn.execute(
                """
                INSERT INTO institutions_registry (
                    canonical_name, slug, aliases_json, uf, macrorregiao, banca_padrao,
                    official_url, modalidades_json, seen_in_radar, radar_portals_json,
                    is_new_institution, status, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, 'nova_descoberta', ?)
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
        "new_institutions_discovered": new_institutions,
        **target_summary,
    }


def rebuild_exam_targets(
    conn,
    since_date: str = DEFAULT_BACKFILL_START,
    today_iso: str | None = None,
) -> dict[str, Any]:
    """Cross radar_notices + bank_exam_catalog to populate/update exam_targets."""
    today = today_iso or date.today().isoformat()
    now = utc_now_iso()

    # Existing counts in bank by (normalized_institution, year, modalidade)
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

    # Consolidate radar_notices by (institution_canonical, exam_year, modalidade)
    merged: dict[tuple[str, int, str], dict[str, Any]] = {}
    for row in conn.execute(
        """
        SELECT * FROM radar_notices
        WHERE institution_canonical IS NOT NULL AND exam_year >= 2026
        ORDER BY scraped_at DESC
        """
    ):
        inst = row["institution_canonical"]
        yr = int(row["exam_year"])
        # Filter window: either exam_year >= 2027 OR exam/gabarito date >= since_date
        prova_d = row["data_aplicacao_prova"]
        if yr == 2026 and prova_d and prova_d < since_date:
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
                is_stale = lambda u: bool(re.search(r"encerrados|202[0-4]", u or "", re.I))
                if not cur or (is_stale(cur) and not is_stale(cand)) or (str(yr) in cand and str(yr) not in cur):
                    entry[url_field] = cand

    # Lookup institution official URLs as fallback
    inst_meta = {
        r["canonical_name"]: dict(r)
        for r in conn.execute("SELECT canonical_name, uf, banca_padrao, official_url FROM institutions_registry")
    }

    due_cnt = 0
    scheduled_cnt = 0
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
        nonlocal due_cnt, scheduled_cnt, incomplete_cnt
        tkey = f"{slugify(inst)}|{yr}|{slugify(mod)}"
        im = inst_meta.get(inst) or {}
        banca_f = banca or im.get("banca_padrao")
        uf_f = uf or im.get("uf")
        exam_url_f = exam_url or im.get("official_url")

        # Earliest date when exam + gabarito are actually available on banca website
        first_release = d_prel or d_prova
        if gap_type == "incomplete":
            incomplete_cnt += 1
            status = "due_preliminar"
            next_chk = today
        elif first_release and first_release > today:
            scheduled_cnt += 1
            status = "scheduled"
            next_chk = first_release
        elif d_def and d_def <= today:
            due_cnt += 1
            status = "due_definitivo"
            next_chk = today
        elif first_release and first_release <= today:
            due_cnt += 1
            status = "due_preliminar"
            next_chk = today
        else:
            # Date not yet announced on portal — wait for next radar check
            scheduled_cnt += 1
            status = "scheduled"
            next_chk = None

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
                existing_count = excluded.existing_count,
                official_exam_url = COALESCE(excluded.official_exam_url, exam_targets.official_exam_url),
                official_edital_url = COALESCE(excluded.official_edital_url, exam_targets.official_edital_url),
                source_portals_json = excluded.source_portals_json,
                data_aplicacao_prova = COALESCE(excluded.data_aplicacao_prova, exam_targets.data_aplicacao_prova),
                data_gabarito_preliminar = COALESCE(excluded.data_gabarito_preliminar, exam_targets.data_gabarito_preliminar),
                data_gabarito_definitivo = COALESCE(excluded.data_gabarito_definitivo, exam_targets.data_gabarito_definitivo),
                collection_status = CASE
                    WHEN exam_targets.collection_status IN ('preliminar_collected', 'definitivo_collected', 'completed')
                        AND excluded.data_gabarito_definitivo IS NOT NULL
                        AND excluded.data_gabarito_definitivo <= ?
                        AND exam_targets.collection_status = 'preliminar_collected'
                        THEN 'due_definitivo'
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

    # Insert radar-discovered missing or incomplete exams
    for (inst, yr, mod), item in merged.items():
        existing_q = bank_counts.get((normalize_key(inst), yr, mod), 0)
        exp_min = expected_min_for(inst, mod)
        if existing_q >= exp_min:
            continue  # Already complete in bank!
        gap_type = "incomplete" if existing_q > 0 else "missing"
        upsert_target(
            inst=inst,
            yr=yr,
            mod=mod,
            gap_type=gap_type,
            existing_q=existing_q,
            exp_min=exp_min,
            banca=item["banca"],
            uf=item["uf"],
            exam_url=item["official_exam_url"],
            edital_url=item["official_edital_url"],
            portals=list(item["portals"]),
            d_prova=item["data_aplicacao_prova"],
            d_prel=item["data_gabarito_preliminar"],
            d_def=item["data_gabarito_definitivo"],
        )

    # Rule #7: Also include incomplete exams already present in bank (>= 2024)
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
    total_targets = conn.execute("SELECT COUNT(*) FROM exam_targets").fetchone()[0]
    return {
        "total_targets": total_targets,
        "due_now": due_cnt,
        "scheduled_future": scheduled_cnt,
        "incomplete_detected": incomplete_cnt,
    }
