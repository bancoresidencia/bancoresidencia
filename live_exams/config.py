"""Central configuration for the Live Exams Engine."""

from __future__ import annotations

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
LIVE_EXAMS_DIR = DATA_DIR / "live_exams"
STAGING_DB_PATH = LIVE_EXAMS_DIR / "live_exams_staging.db"
SSOT_DB_PATH = DATA_DIR / "supabase_tables" / "supabase_tables.db"
TAXONOMY_PATH = DATA_DIR / "taxonomia_autoral_v3_completa.json"
SOURCES_REGISTRY_PATH = ROOT_DIR / "coletor_gabaritos" / "discovery" / "sources_registry.json"

PDFS_DIR = LIVE_EXAMS_DIR / "pdfs"
IMAGES_WEBP_DIR = LIVE_EXAMS_DIR / "images_webp"
MANUAL_DROP_DIR = LIVE_EXAMS_DIR / "manual_drop"
REPORTS_DIR = LIVE_EXAMS_DIR / "reports"

# Radar portals monitored by the engine
RADAR_URLS = {
    "medway": "https://www.medway.com.br/radar-concursos-e-editais",
    "estrategia_api": "https://med.estrategia.com/portal/wp-json/wp/v2/posts",
    "estrategia_web": "https://med.estrategia.com/portal/noticias/",
    "medevo": "https://www.medevo.com.br/residencia-medica/editais",
}

DEFAULT_BACKFILL_START = "2026-07-01"
ALLOWED_MODALIDADES = ("Acesso Direto", "R+", "Revalida")

# Model routing (User specification):
# - Simple taxonomy: Gemini API (flash-lite)
# - Complex taxonomy: gemini-4-hydrogen (thinkingLevel: LOW)
# - Gold commentaries (manual trigger ONLY, definitive gabarito ONLY): gemini-4-hydrogen (thinkingLevel: MEDIUM)
GEMINI_SIMPLE_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash-lite",
]
HYDROGEN_MODEL = "gemini-4-hydrogen"
HYDROGEN_COMPLEX_TAXONOMY_THINKING = "LOW"
HYDROGEN_COMMENTARY_THINKING = "MEDIUM"
VISION_EXTRACTION_MODELS = [
    "gemini-3.5-flash",
    "gemini-4-hydrogen",
]

# Expected minimum question counts to flag incomplete exams
MIN_EXPECTED_QUESTIONS = {
    "Acesso Direto": 80,
    "R+": 40,
    "Revalida": 80,
}

# Institutions with known smaller Acesso Direto exam counts (avoid false positives)
CUSTOM_EXPECTED_MIN = {
    ("UNICAMP", "Acesso Direto"): 70,
    ("PSU-MG", "Acesso Direto"): 75,
    ("UNESP", "Acesso Direto"): 75,
    ("SUS-BA", "Acesso Direto"): 45,
}

SUPABASE_TABLE_BY_MODALIDADE = {
    "Acesso Direto": "questions_direto",
    "R+": "questions_rplus",
    "Revalida": "questions_revalida",
    "Título de Especialista": "questions_titulo",
}

HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
}


def ensure_dirs() -> None:
    for d in (LIVE_EXAMS_DIR, PDFS_DIR, IMAGES_WEBP_DIR, MANUAL_DROP_DIR, REPORTS_DIR):
        d.mkdir(parents=True, exist_ok=True)


def load_env() -> dict[str, str]:
    """Load key-value pairs from .env.local merged with os.environ (never logs values)."""
    env: dict[str, str] = {}
    env_path = ROOT_DIR / ".env.local"
    if env_path.exists():
        for raw in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    for k, v in os.environ.items():
        if k not in env and v:
            env[k] = v
    return env


def get_gemini_keys(env: dict[str, str] | None = None, prefer_paid: bool = False) -> list[str]:
    """Return deduplicated list of configured Gemini API keys."""
    cfg = env if env is not None else load_env()
    ordered_names = (
        ["GEMINI_API_KEY_PAID", "GEMINI_API_KEY_ON_DEMAND", "GEMINI_API_KEY"]
        if prefer_paid
        else ["GEMINI_API_KEY", "GEMINI_API_KEY_PAID", "GEMINI_API_KEY_ON_DEMAND"]
    )
    ordered_names += [f"GEMINI_API_KEY_{i}" for i in range(1, 20)]
    seen: set[str] = set()
    keys: list[str] = []
    for name in ordered_names:
        val = (cfg.get(name) or "").strip()
        if val and val not in seen:
            seen.add(val)
            keys.append(val)
    return keys
