"""News-triggered Guideline Radar (Estrategia MED, Sanarmed, PEBMED, Medscape).

CRITICAL EDITORIAL POLICY:
  These 4 portals act EXCLUSIVELY as discovery triggers (detecting what new
  guideline was released, by which official society/body, and any official
  link/DOI cited). ZERO text from study platforms or news portals is stored
  as official guideline content.
"""

from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

import requests
from bs4 import BeautifulSoup

from .config import REPORTS_DIR, ensure_dirs, is_official_guideline_url
from .db import finish_run, get_conn, start_run, utc_now_iso

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
}

WP_SEARCH_QUERIES = [
    "diretriz",
    "diretrizes",
    "pcdt",
    "consenso",
    "calendario vacinal",
    "rastreamento",
    "atualizacao sbc",
    "atualizacao sbd",
    "febrasgo",
    "ministerio da saude",
    "guideline",
    "kdigo",
    "gold dpoc",
    "gina asma",
    "atls",
]

# Reject residency-exam / career / administrative posts
EXAM_NOISE_RE = re.compile(
    r"\b(edital|gabarito|inscri[çc][õo]es|concorr[êe]ncia|nota\s+de\s+corte|enare|enamed|"
    r"oab\s+da\s+medicina|vagas\s+de\s+resid[êe]ncia|processo\s+seletivo|resultado\s+final|"
    r"prova\s+de\s+t[íi]tulo|local\s+de\s+prova|bolsa\s+de\s+resid[êe]ncia|simulado|"
    r"resid[êe]ncia\s+m[ée]dica\s+202[5-7]|banca\s+organizadora)\b",
    re.IGNORECASE,
)

# Require positive clinical guideline / protocol / update signal
GUIDELINE_SIGNAL_RE = re.compile(
    r"\b(diretriz|diretrizes|guideline|guidelines|pcdt|conitec|consenso|posicionamento|"
    r"protocolo\s+cl[íi]nico|nova[s]?\s+recomenda[çc]|atualiza[çc][ãa]o|mudan[çc]as\s+na|"
    r"calend[áa]rio\s+(?:nacional\s+de\s+)?vacina|rastreamento|manual\s+do\s+minist[ée]rio|"
    r"nota\s+t[ée]cnica|recomenda[çc][õo]es\s+d[aeo]|atls|gina|gold|kdigo|ada\s+202|"
    r"esc\s+202|aha\s+202|sbc|sbd|sbp|febrasgo|sbpt|idsa|surviving\s+sepsis|figo|nccn|esmo|"
    r"who\s+guideline|oms\s+publica|minist[ée]rio\s+da\s+sa[úu]de)\b",
    re.IGNORECASE,
)

ORG_DETECTORS: list[tuple[str, re.Pattern[str]]] = [
    ("Ministério da Saúde / CONITEC / PNI", re.compile(r"minist[ée]rio\s+da\s+sa[úu]de|\bpcdt\b|conitec|\bpni\b|calend[áa]rio\s+nacional\s+de\s+vacina|\banvisa\b|\binca\b", re.I)),
    ("SBC", re.compile(r"sociedade\s+brasileira\s+de\s+cardiologia|\bsbc\b|arq\s*bras\s*cardiol", re.I)),
    ("ESC", re.compile(r"\besc\b|european\s+society\s+of\s+cardiology", re.I)),
    ("AHA / ACC", re.compile(r"\baha\b|\bacc\b|american\s+heart\s+association|acls|pals", re.I)),
    ("SBD", re.compile(r"sociedade\s+brasileira\s+de\s+diabetes|\bsbd\b", re.I)),
    ("ADA", re.compile(r"\bada\b|standards\s+of\s+care\s+in\s+diabetes|american\s+diabetes", re.I)),
    ("FEBRASGO", re.compile(r"febrasgo", re.I)),
    ("ACOG / FIGO", re.compile(r"\bacog\b|\bfigo\b", re.I)),
    ("SBP", re.compile(r"sociedade\s+brasileira\s+de\s+pediatria|\bsbp\b", re.I)),
    ("GINA / GOLD / SBPT", re.compile(r"\bgina\b|\bgold\b|\bsbpt\b", re.I)),
    ("KDIGO / SBN", re.compile(r"\bkdigo\b|\bsbn\b|nefrologia", re.I)),
    ("ATLS / ACS / WSES / CBC", re.compile(r"\batls\b|\bwses\b|\bcbc\b|american\s+college\s+of\s+surgeons", re.I)),
    ("Surviving Sepsis / AMIB / ILAS", re.compile(r"surviving\s+sepsis|\bamib\b|\bilas\b", re.I)),
    ("IDSA / SBI", re.compile(r"\bidsa\b|\bsbi\b|infectologia", re.I)),
    ("WHO / OMS", re.compile(r"\bwho\b|\boms\b|organiza[çc][ãa]o\s+mundial\s+da\s+sa[úu]de", re.I)),
    ("SBR / EULAR / ACR", re.compile(r"\bsbr\b|\beular\b|\bacr\b|reumatologia", re.I)),
    ("ABN / AAN", re.compile(r"\babn\b|neurologia|\bavc\b", re.I)),
    ("SBOC / NCCN / ESMO", re.compile(r"\bsboc\b|\bnccn\b|\besmo\b", re.I)),
    ("SBEM / ATA / ABESO", re.compile(r"\bsbem\b|\bata\b|\babeso\b", re.I)),
    ("SBU / EAU / AUA", re.compile(r"\bsbu\b|\beau\b|\baua\b", re.I)),
    ("CFM", re.compile(r"\bcfm\b|conselho\s+federal\s+de\s+medicina", re.I)),
]

DOI_RE = re.compile(r"\b(10\.\d{4,9}/[-._;()/:A-Z0-9]+)\b", re.IGNORECASE)


def _norm(text: str) -> str:
    plain = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", plain.lower()).strip()


def detect_organization(text: str) -> str | None:
    for label, rx in ORG_DETECTORS:
        if rx.search(text or ""):
            return label
    return None


def detect_year(text: str, published_at: str | None = None) -> int | None:
    years = [int(y) for y in re.findall(r"\b(202[3-7])\b", text or "")]
    if years:
        return max(years)
    if published_at and len(published_at) >= 4 and published_at[:4].isdigit():
        return int(published_at[:4])
    return None


def extract_official_urls_from_html(html: str) -> list[str]:
    """Extract ONLY official guideline/society/DOI links from a news page (never study platforms)."""
    soup = BeautifulSoup(html or "", "html.parser")
    found: list[str] = []
    seen: set[str] = set()

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        if is_official_guideline_url(href) and href not in seen:
            seen.add(href)
            found.append(href)

    # Also harvest explicit DOIs mentioned in article references
    plain = soup.get_text(" ", strip=True)
    for m in DOI_RE.finditer(plain):
        doi_clean = m.group(1).rstrip(".,;)]")
        doi_url = f"https://doi.org/{doi_clean}"
        if doi_url not in seen:
            seen.add(doi_url)
            found.append(doi_url)

    return found[:12]


def _match_checklist_guideline(
    title: str,
    detected_org: str | None,
    catalog_rows: list[dict[str, Any]],
) -> tuple[str | None, str | None]:
    """Match a discovered news trigger to one of our 115 canonical guidelines by token + org score."""
    t_tokens = {w for w in _norm(title).split() if len(w) >= 4}
    org_low = _norm(detected_org or "")
    best_id: str | None = None
    best_esp: str | None = None
    best_score = 0.0

    for row in catalog_rows:
        g_tokens = {w for w in _norm(f"{row['title']} {row['tema']} {row['organization']}").split() if len(w) >= 4}
        overlap = len(t_tokens & g_tokens)
        if overlap == 0:
            continue
        score = float(overlap)
        if org_low and any(part in _norm(row["organization"]) for part in org_low.split() if len(part) >= 3):
            score += 2.0
        if score > best_score and score >= 3.0:
            best_score = score
            best_id = row["checklist_id"]
            best_esp = row["especialidade"]

    return best_id, best_esp


def _scrape_wp_portal(
    portal_name: str,
    api_url: str,
    since_date: str,
    per_query: int = 12,
) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    after_iso = f"{since_date}T00:00:00"

    for q in WP_SEARCH_QUERIES:
        params = {
            "search": q,
            "per_page": per_query,
            "after": after_iso,
            "_fields": "id,date,link,title,content",
        }
        try:
            resp = requests.get(api_url, params=params, headers=HTTP_HEADERS, timeout=20)
            if resp.status_code != 200:
                continue
            posts = resp.json()
        except Exception:
            continue

        for p in posts:
            link = (p.get("link") or "").strip()
            if not link or link in seen_urls:
                continue
            title_html = (p.get("title") or {}).get("rendered") or ""
            title = BeautifulSoup(title_html, "html.parser").get_text(" ", strip=True)
            if EXAM_NOISE_RE.search(title) or not GUIDELINE_SIGNAL_RE.search(title):
                continue

            seen_urls.add(link)
            content_html = (p.get("content") or {}).get("rendered") or ""
            pub = (p.get("date") or "")[:10] or None
            official_urls = extract_official_urls_from_html(content_html)
            org = detect_organization(f"{title} {content_html[:1500]}")
            yr = detect_year(title, pub)

            items.append(
                {
                    "source_portal": portal_name,
                    "url": link,
                    "title": title,
                    "published_at": pub,
                    "detected_org": org,
                    "detected_year": yr,
                    "candidate_official_urls": official_urls,
                }
            )
        time.sleep(0.15)
    return items


def _scrape_medscape() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    seen: set[str] = set()

    # 1. Medscape Medical News RSS (global high-impact clinical updates & guidelines)
    for feed_url in (
        "https://www.medscape.com/cx/rssfeeds/2700.xml",
        "https://www.medscape.com/cx/rssfeeds/2684.xml",
    ):
        try:
            r = requests.get(feed_url, headers=HTTP_HEADERS, timeout=18)
            if r.status_code != 200:
                continue
            root = ET.fromstring(r.text)
            for el in root.findall(".//item"):
                title = (el.findtext("title") or "").strip()
                link = (el.findtext("link") or "").strip()
                pub_raw = (el.findtext("pubDate") or "").strip()
                desc = (el.findtext("description") or "").strip()
                if not link or link in seen:
                    continue
                if not GUIDELINE_SIGNAL_RE.search(f"{title} {desc}"):
                    continue
                seen.add(link)
                items.append(
                    {
                        "source_portal": "medscape_pt",
                        "url": link,
                        "title": title,
                        "published_at": pub_raw[:16] or None,
                        "detected_org": detect_organization(f"{title} {desc}"),
                        "detected_year": detect_year(f"{title} {pub_raw}"),
                        "candidate_official_urls": extract_official_urls_from_html(desc),
                    }
                )
        except Exception:
            continue

    # 2. Medscape Português landing headlines (guideline-filtered)
    try:
        r_pt = requests.get("https://portugues.medscape.com/", headers=HTTP_HEADERS, timeout=20)
        if r_pt.status_code == 200:
            soup = BeautifulSoup(r_pt.text, "html.parser")
            for a in soup.find_all("a", href=True):
                href = urllib.parse.urljoin("https://portugues.medscape.com/", a["href"].strip())
                title = a.get_text(" ", strip=True)
                if len(title) < 25 or href in seen or "/verartigo/" not in href:
                    continue
                if not GUIDELINE_SIGNAL_RE.search(title):
                    continue
                seen.add(href)
                items.append(
                    {
                        "source_portal": "medscape_pt",
                        "url": href,
                        "title": title,
                        "published_at": None,
                        "detected_org": detect_organization(title),
                        "detected_year": detect_year(title),
                        "candidate_official_urls": [],
                    }
                )
    except Exception:
        pass

    return items


def _scrape_pebmed(since_date: str) -> tuple[list[dict[str, Any]], str | None]:
    """Attempt PEBMED / Portal Afya gracefully; NEVER bypass WAF/403."""
    for candidate in (
        "https://portal.afya.com.br/wp-json/wp/v2/posts",
        "https://pebmed.com.br/wp-json/wp/v2/posts",
    ):
        try:
            r = requests.get(
                candidate,
                params={"search": "diretriz", "per_page": 5, "after": f"{since_date}T00:00:00"},
                headers=HTTP_HEADERS,
                timeout=12,
            )
            if r.status_code == 200:
                return _scrape_wp_portal("pebmed", candidate, since_date=since_date), None
            if r.status_code == 403:
                return [], f"blocked_waf_403 ({candidate})"
        except Exception as exc:
            last_err = str(exc)[:120]
    return [], "unavailable_or_waf_blocked"


def run_guideline_radar(
    since_date: str = "2025-01-01",
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Run the 4-portal guideline discovery radar and match official URLs to the 115 canonical guidelines."""
    ensure_dirs()
    conn = get_conn(staging_path)
    run_id = start_run(conn, "guideline_radar_15d")
    now = utc_now_iso()

    catalog_rows = [
        dict(r)
        for r in conn.execute(
            "SELECT id, checklist_id, title, organization, especialidade, tema, official_document_url FROM official_guidelines_catalog"
        )
    ]

    portal_counts: dict[str, int] = {}
    portal_notes: dict[str, str] = {}
    all_notices: list[dict[str, Any]] = []

    # 1. Estratégia MED
    try:
        est = _scrape_wp_portal("estrategia", "https://med.estrategia.com/portal/wp-json/wp/v2/posts", since_date)
        portal_counts["estrategia"] = len(est)
        all_notices.extend(est)
    except Exception as exc:
        portal_counts["estrategia"] = 0
        portal_notes["estrategia"] = str(exc)[:160]

    # 2. Sanarmed
    try:
        san = _scrape_wp_portal("sanarmed", "https://sanarmed.com/wp-json/wp/v2/posts", since_date)
        portal_counts["sanarmed"] = len(san)
        all_notices.extend(san)
    except Exception as exc:
        portal_counts["sanarmed"] = 0
        portal_notes["sanarmed"] = str(exc)[:160]

    # 3. PEBMED / Afya
    peb, peb_note = _scrape_pebmed(since_date)
    portal_counts["pebmed"] = len(peb)
    if peb_note:
        portal_notes["pebmed"] = peb_note
    all_notices.extend(peb)

    # 4. Medscape
    try:
        med = _scrape_medscape()
        portal_counts["medscape_pt"] = len(med)
        all_notices.extend(med)
    except Exception as exc:
        portal_counts["medscape_pt"] = 0
        portal_notes["medscape_pt"] = str(exc)[:160]

    # Persist notices & promote matched pending guidelines when official links are found
    with_official_links = 0
    matched_to_catalog = 0
    catalog_promoted = 0

    for n in all_notices:
        matched_id, matched_esp = _match_checklist_guideline(n["title"], n["detected_org"], catalog_rows)
        off_urls = n.get("candidate_official_urls") or []
        if off_urls:
            with_official_links += 1
        if matched_id:
            matched_to_catalog += 1

        triage_status = "queued_collection" if (matched_id and off_urls) else ("matched_existing" if matched_id else "new")
        conn.execute(
            """
            INSERT INTO guideline_radar_notices (
                source_portal, url, title, published_at, detected_org, detected_year,
                detected_specialty, candidate_official_urls_json, matched_checklist_id,
                triage_status, scraped_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(source_portal, url) DO UPDATE SET
                title = excluded.title,
                detected_org = COALESCE(excluded.detected_org, guideline_radar_notices.detected_org),
                detected_year = COALESCE(excluded.detected_year, guideline_radar_notices.detected_year),
                candidate_official_urls_json = excluded.candidate_official_urls_json,
                matched_checklist_id = COALESCE(excluded.matched_checklist_id, guideline_radar_notices.matched_checklist_id),
                triage_status = excluded.triage_status,
                scraped_at = excluded.scraped_at
            """,
            (
                n["source_portal"],
                n["url"],
                n["title"],
                n.get("published_at"),
                n.get("detected_org"),
                n.get("detected_year"),
                matched_esp,
                json.dumps(off_urls, ensure_ascii=False),
                matched_id,
                triage_status,
                now,
            ),
        )

        # Attach discovered official document URL / DOI to catalog entry (NEVER study platform URL!)
        if matched_id and off_urls:
            best_url = next((u for u in off_urls if u.lower().endswith(".pdf")), off_urls[0])
            doi_url = next((u for u in off_urls if "doi.org/" in u.lower()), None)
            doi_val = doi_url.split("doi.org/", 1)[1] if doi_url else None
            cur = conn.execute(
                """
                UPDATE official_guidelines_catalog
                SET official_document_url = COALESCE(official_document_url, ?),
                    doi = COALESCE(doi, ?),
                    pipeline_status = CASE WHEN pipeline_status = 'pending' THEN 'discovered' ELSE pipeline_status END,
                    updated_at = ?
                WHERE checklist_id = ?
                """,
                (best_url, doi_val, now, matched_id),
            )
            if cur.rowcount:
                catalog_promoted += 1

    conn.commit()
    summary = {
        "since_date": since_date,
        "portal_counts": portal_counts,
        "portal_notes": portal_notes,
        "total_notices_stored": len(all_notices),
        "notices_with_official_urls": with_official_links,
        "matched_to_115_catalog": matched_to_catalog,
        "catalog_promoted_to_discovered": catalog_promoted,
    }
    finish_run(conn, run_id, "completed", summary)
    _write_radar_report(conn, summary)
    conn.close()
    return summary


def _write_radar_report(conn, summary: dict[str, Any]) -> None:
    rows = conn.execute(
        """
        SELECT source_portal, published_at, detected_org, detected_year, matched_checklist_id,
               title, candidate_official_urls_json
        FROM guideline_radar_notices
        ORDER BY CASE WHEN candidate_official_urls_json != '[]' THEN 0 ELSE 1 END,
                 published_at DESC
        LIMIT 60
        """
    ).fetchall()
    lines = [
        "# Radar de Diretrizes Oficiais — Última Varredura (15 em 15 dias)",
        f"Gerado em: `{utc_now_iso()}`",
        "",
        f"- **Avisos por portal:** `{json.dumps(summary['portal_counts'], ensure_ascii=False)}`",
        f"- **Observações de portais:** `{json.dumps(summary['portal_notes'], ensure_ascii=False)}`",
        f"- **Avisos com links oficiais validados:** **{summary['notices_with_official_urls']}**",
        f"- **Pareados com as 115 diretrizes do Checklist Mestre:** **{summary['matched_to_115_catalog']}**",
        "",
        "| Portal | Data | Órgão | Ano | Match Checklist | Título (Gatilho) | Links Oficiais Extraídos |",
        "| :--- | :---: | :--- | :---: | :---: | :--- | :---: |",
    ]
    for r in rows:
        urls = json.loads(r["candidate_official_urls_json"] or "[]")
        lines.append(
            f"| {r['source_portal']} | {r['published_at'] or '—'} | {r['detected_org'] or '—'} | "
            f"{r['detected_year'] or '—'} | `{r['matched_checklist_id'] or 'nova'}` | "
            f"{r['title'][:75]} | {len(urls)} |"
        )
    (REPORTS_DIR / "latest_radar.md").write_text("\n".join(lines), encoding="utf-8")
