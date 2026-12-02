"""Central configuration for the Live Guidelines Engine (`live_guidelines/`)."""

from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
GUIDELINES_DIR = DATA_DIR / "live_guidelines"
STAGING_DB_PATH = GUIDELINES_DIR / "live_guidelines_staging.db"
TAXONOMY_PATH = DATA_DIR / "taxonomia_autoral_v3_completa.json"
LEGACY_CATALOG_PATH = ROOT_DIR / "src" / "data" / "medicalKnowledgeCatalog.json"
CHECKLIST_JSON_PATH = DATA_DIR / "checklists" / "checklist_plataforma_viva.json"
CHECKLIST_MD_PATH = ROOT_DIR / "docs" / "CHECKLIST_PLATAFORMA_VIVA.md"

PDFS_DIR = GUIDELINES_DIR / "pdfs"
JSON_ORIGINAL_DIR = GUIDELINES_DIR / "json_original"
JSON_PTBR_DIR = GUIDELINES_DIR / "json_ptbr"
IMAGES_WEBP_DIR = GUIDELINES_DIR / "images_webp"
MANUAL_DROP_DIR = GUIDELINES_DIR / "manual_drop"
REPORTS_DIR = GUIDELINES_DIR / "reports"

# Dedicated private Supabase Storage bucket (100% isolated from `medical-knowledge`)
GUIDELINES_BUCKET = "official-guidelines"
LEGACY_BUCKET = "medical-knowledge"

# Radar configuration (discovery triggers ONLY — never copied as official guideline text)
RADAR_INTERVAL_DAYS = 15
NEWS_RADAR_PORTALS = {
    "estrategia": "https://med.estrategia.com/portal/wp-json/wp/v2/posts",
    "sanarmed": "https://sanarmed.com/",
    "pebmed": "https://pebmed.com.br/",
    "medscape_pt": "https://portugues.medscape.com/",
}

# Domains explicitly FORBIDDEN as official guideline sources (study platforms / news portals)
FORBIDDEN_GUIDELINE_DOMAINS = (
    "estrategia.com",
    "estrategiaeducacional.com.br",
    "sanarmed.com",
    "sanarflix.com.br",
    "pebmed.com.br",
    "whitebook.com.br",
    "medscape.com",
    "medway.com.br",
    "medevo.com.br",
    "medgrupo.com.br",
    "medcurso.com.br",
    "aristo.com.br",
    "jaleko.com.br",
)

# Trusted official society, Ministry of Health, and peer-reviewed journal/guideline domains
TRUSTED_OFFICIAL_DOMAINS = (
    ".gov.br",
    "scielo.br",
    "cardiol.br",
    "febrasgo.org.br",
    "sbp.com.br",
    "diabetes.org.br",
    "sbpt.org.br",
    "sbn.org.br",
    "endocrino.org.br",
    "reumatologia.org.br",
    "abneuro.org.br",
    "abhh.org.br",
    "abp.org.br",
    "sbd.org.br",
    "sboc.org.br",
    "sbhepatologia.org.br",
    "amib.org.br",
    "sbot.org.br",
    "cbc.org.br",
    "cfm.org.br",
    "sbacv.org.br",
    "sbcbm.org.br",
    "sbahq.org",
    "aborlccf.org.br",
    "cbo.net.br",
    "asbai.org.br",
    "sbgg.org.br",
    "paliativo.org.br",
    "abto.org.br",
    "braspen.org",
    "sobed.org.br",
    "fbg.org.br",
    "sbu.org.br",
    "sbq.org.br",
    "sbcp.org.br",
    "sbn.com.br",
    "sbct.org.br",
    "sbccp.org.br",
    "escardio.org",
    "heart.org",
    "ahajournals.org",
    "acc.org",
    "diabetesjournals.org",
    "ginasthma.org",
    "goldcopd.org",
    "kdigo.org",
    "idsociety.org",
    "who.int",
    "paho.org",
    "facs.org",
    "sccm.org",
    "uroweb.org",
    "auanet.org",
    "wses.org.uk",
    "acog.org",
    "figo.org",
    "nccn.org",
    "esmo.org",
    "gi.org",
    "easl.eu",
    "aasld.org",
    "eular.org",
    "rheumatology.org",
    "hematology.org",
    "psychiatry.org",
    "ilae.org",
    "ihs-headache.org",
    "espghan.org",
    "espen.org",
    "aap.org",
    "uspreventiveservicestaskforce.org",
    "cdc.gov",
    "pmc.ncbi.nlm.nih.gov",
    "pubmed.ncbi.nlm.nih.gov",
    "ncbi.nlm.nih.gov",
    "doi.org",
    "thelancet.com",
    "nejm.org",
    "jamanetwork.com",
    "bmj.com",
    "equator-network.org",
    "gradeworkinggroup.org",
)

# Model routing aligned with platform policy
GEMINI_SIMPLE_MODEL = "gemini-3.5-flash-lite"
HYDROGEN_MODEL = "gemini-4-hydrogen"
HYDROGEN_TAXONOMY_THINKING = "LOW"
HYDROGEN_TRANSLATION_DIFF_THINKING = "MEDIUM"


def ensure_dirs() -> None:
    for d in (
        GUIDELINES_DIR,
        PDFS_DIR,
        JSON_ORIGINAL_DIR,
        JSON_PTBR_DIR,
        IMAGES_WEBP_DIR,
        MANUAL_DROP_DIR,
        REPORTS_DIR,
    ):
        d.mkdir(parents=True, exist_ok=True)


def is_official_guideline_url(url: str) -> bool:
    """Strictly validate that URL belongs to an official society/health body and NEVER a study platform."""
    if not url or not url.startswith("http"):
        return False
    host = (urlsplit(url).hostname or "").lower()
    if not host:
        return False
    if any(host == f or host.endswith("." + f) or f in host for f in FORBIDDEN_GUIDELINE_DOMAINS):
        return False
    return any(host == d.lstrip(".") or host.endswith(d) or host.endswith("." + d.lstrip(".")) for d in TRUSTED_OFFICIAL_DOMAINS)


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT_DIR / ".env.local"
    if p.exists():
        for raw in p.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = raw.strip()
            if s and not s.startswith("#") and "=" in s:
                k, v = s.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    for k, v in os.environ.items():
        if k not in env and v:
            env[k] = v
    return env
