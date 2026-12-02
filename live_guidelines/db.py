"""Local SQLite staging database (`data/live_guidelines/live_guidelines_staging.db`)."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .config import STAGING_DB_PATH, ensure_dirs

SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS official_guidelines_catalog (
    id TEXT PRIMARY KEY,
    checklist_id TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    title_ptbr TEXT NOT NULL,
    organization TEXT NOT NULL,
    category TEXT NOT NULL, -- sociedade_br | ministerio_saude | sociedade_internacional
    priority TEXT NOT NULL, -- P0 | P1 | P2
    target_edition TEXT NOT NULL,
    publication_date TEXT,
    original_language TEXT NOT NULL DEFAULT 'pt-BR', -- pt-BR | en | es
    requires_ptbr_translation INTEGER NOT NULL DEFAULT 0,
    official_portal_url TEXT NOT NULL,
    official_document_url TEXT,
    doi TEXT,
    document_sha256 TEXT,

    -- Vínculo primário na Taxonomia v3 (5 níveis)
    especialidade TEXT NOT NULL,
    tema TEXT NOT NULL,
    foco TEXT,
    subfoco TEXT,
    sub_subfoco TEXT,
    covered_temas_json TEXT NOT NULL DEFAULT '[]',
    covered_focos_json TEXT NOT NULL DEFAULT '[]',

    -- Caminhos locais de staging
    local_pdf_path TEXT,
    local_original_json_path TEXT,
    local_ptbr_json_path TEXT,
    images_manifest_json TEXT NOT NULL DEFAULT '[]',
    images_count INTEGER NOT NULL DEFAULT 0,
    sections_count INTEGER NOT NULL DEFAULT 0,
    tables_count INTEGER NOT NULL DEFAULT 0,
    recommendations_count INTEGER NOT NULL DEFAULT 0,
    chunks_count INTEGER NOT NULL DEFAULT 0,

    -- Versionamento & funil de staging (upload SOMENTE sob comando explícito)
    is_current INTEGER NOT NULL DEFAULT 1,
    supersedes_id TEXT,
    clinical_diff_json TEXT NOT NULL DEFAULT '{}',
    pipeline_status TEXT NOT NULL DEFAULT 'pending',
        -- pending | discovered | downloaded | extracted | translated_ptbr | ready_to_upload | uploaded | paywall_manual
    storage_bucket TEXT NOT NULL DEFAULT 'official-guidelines',
    uploaded_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gl_cat_priority ON official_guidelines_catalog(priority, pipeline_status);
CREATE INDEX IF NOT EXISTS idx_gl_cat_tax ON official_guidelines_catalog(especialidade, tema);

CREATE TABLE IF NOT EXISTS guideline_taxonomy_coverage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guideline_id TEXT NOT NULL REFERENCES official_guidelines_catalog(id) ON DELETE CASCADE,
    especialidade TEXT NOT NULL,
    tema TEXT NOT NULL,
    foco TEXT NOT NULL DEFAULT '',
    coverage_role TEXT NOT NULL DEFAULT 'primary', -- primary | secondary
    created_at TEXT NOT NULL,
    UNIQUE(guideline_id, especialidade, tema, foco)
);

CREATE INDEX IF NOT EXISTS idx_gl_cov_tax ON guideline_taxonomy_coverage(especialidade, tema, foco);

CREATE TABLE IF NOT EXISTS guideline_radar_notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_portal TEXT NOT NULL, -- estrategia | sanarmed | pebmed | medscape_pt
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    published_at TEXT,
    detected_org TEXT,
    detected_year INTEGER,
    detected_specialty TEXT,
    candidate_official_urls_json TEXT NOT NULL DEFAULT '[]',
    matched_checklist_id TEXT,
    triage_status TEXT NOT NULL DEFAULT 'new', -- new | matched_existing | queued_collection | ignored
    scraped_at TEXT NOT NULL,
    UNIQUE(source_portal, url)
);

CREATE TABLE IF NOT EXISTS guideline_cascade_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guideline_id TEXT NOT NULL REFERENCES official_guidelines_catalog(id) ON DELETE CASCADE,
    previous_guideline_id TEXT,
    affected_especialidade TEXT NOT NULL,
    affected_tema TEXT NOT NULL,
    affected_focos_json TEXT NOT NULL DEFAULT '[]',
    summary_of_changes_json TEXT NOT NULL DEFAULT '[]',
    target_artifacts_json TEXT NOT NULL DEFAULT '["study_materials","flashcards","historical_questions"]',
    status TEXT NOT NULL DEFAULT 'parked_awaiting_materials',
    created_at TEXT NOT NULL,
    processed_at TEXT
);

CREATE TABLE IF NOT EXISTS legacy_corpus_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bucket_name TEXT NOT NULL DEFAULT 'medical-knowledge',
    specialty TEXT NOT NULL,
    theme TEXT NOT NULL,
    storage_path TEXT NOT NULL UNIQUE,
    total_chunks INTEGER NOT NULL DEFAULT 0,
    classification TEXT NOT NULL DEFAULT 'acervo_base_legado',
    matched_guideline_ids_json TEXT NOT NULL DEFAULT '[]',
    needs_official_guideline_replacement INTEGER NOT NULL DEFAULT 1,
    audited_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pipeline_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_type TEXT NOT NULL,
    started_at TEXT NOT NULL,
    finished_at TEXT,
    status TEXT NOT NULL DEFAULT 'running',
    summary_json TEXT NOT NULL DEFAULT '{}'
);
"""


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def get_conn(db_path: Path | None = None) -> sqlite3.Connection:
    ensure_dirs()
    path = db_path or STAGING_DB_PATH
    conn = sqlite3.connect(str(path), timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA_SQL)
    return conn


def start_run(conn: sqlite3.Connection, run_type: str) -> int:
    cur = conn.execute(
        "INSERT INTO pipeline_runs (run_type, started_at, status) VALUES (?, ?, 'running')",
        (run_type, utc_now_iso()),
    )
    conn.commit()
    return int(cur.lastrowid)


def finish_run(conn: sqlite3.Connection, run_id: int, status: str, summary: dict[str, Any]) -> None:
    conn.execute(
        "UPDATE pipeline_runs SET finished_at = ?, status = ?, summary_json = ? WHERE id = ?",
        (utc_now_iso(), status, json.dumps(summary, ensure_ascii=False), run_id),
    )
    conn.commit()
