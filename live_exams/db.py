"""SQLite persistence layer for the Live Exams staging database."""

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

CREATE TABLE IF NOT EXISTS institutions_registry (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    canonical_name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    aliases_json TEXT NOT NULL DEFAULT '[]',
    uf TEXT,
    macrorregiao TEXT,
    banca_padrao TEXT,
    official_url TEXT,
    modalidades_json TEXT NOT NULL DEFAULT '[]',
    last_year_in_bank INTEGER,
    had_2025 INTEGER NOT NULL DEFAULT 0,
    had_2026 INTEGER NOT NULL DEFAULT 0,
    had_2027 INTEGER NOT NULL DEFAULT 0,
    seen_in_radar INTEGER NOT NULL DEFAULT 0,
    radar_portals_json TEXT NOT NULL DEFAULT '[]',
    is_new_institution INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'ativa', -- ativa | inativa | nova_descoberta | migrada_unificado
    notes TEXT,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inst_status ON institutions_registry(status);

CREATE TABLE IF NOT EXISTS bank_exam_catalog (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    institution TEXT NOT NULL,
    banca TEXT,
    year INTEGER NOT NULL,
    modalidade TEXT NOT NULL,
    programa_rplus TEXT,
    titulo_caderno TEXT,
    question_count INTEGER NOT NULL DEFAULT 0,
    with_gabarito INTEGER NOT NULL DEFAULT 0,
    anuladas_count INTEGER NOT NULL DEFAULT 0,
    expected_min INTEGER NOT NULL DEFAULT 80,
    is_incomplete INTEGER NOT NULL DEFAULT 0,
    synced_at TEXT NOT NULL,
    UNIQUE(institution, year, modalidade, titulo_caderno)
);

CREATE INDEX IF NOT EXISTS idx_bank_cat_inst_year ON bank_exam_catalog(institution, year, modalidade);

CREATE TABLE IF NOT EXISTS radar_notices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_portal TEXT NOT NULL, -- medway | estrategia | medevo
    external_id TEXT,
    url TEXT NOT NULL,
    title TEXT NOT NULL,
    published_at TEXT,
    institution_raw TEXT,
    institution_canonical TEXT,
    exam_year INTEGER,
    modalidades_json TEXT NOT NULL DEFAULT '[]',
    banca TEXT,
    uf TEXT,
    official_edital_url TEXT,
    official_exam_url TEXT,
    data_inscricao_inicio TEXT,
    data_inscricao_fim TEXT,
    data_aplicacao_prova TEXT,
    data_gabarito_preliminar TEXT,
    data_gabarito_definitivo TEXT,
    raw_metadata_json TEXT NOT NULL DEFAULT '{}',
    scraped_at TEXT NOT NULL,
    UNIQUE(source_portal, url)
);

CREATE INDEX IF NOT EXISTS idx_radar_inst_year ON radar_notices(institution_canonical, exam_year);
CREATE INDEX IF NOT EXISTS idx_radar_exam_date ON radar_notices(data_aplicacao_prova);

CREATE TABLE IF NOT EXISTS exam_targets (
    target_key TEXT PRIMARY KEY, -- slug(institution)|year|modalidade|programa_rplus
    institution_canonical TEXT NOT NULL,
    banca TEXT,
    uf TEXT,
    exam_year INTEGER NOT NULL,
    modalidade TEXT NOT NULL, -- Acesso Direto | R+ | Revalida
    programa_rplus TEXT NOT NULL DEFAULT '',
    gap_type TEXT NOT NULL, -- missing | incomplete | refresh_definitivo
    existing_count INTEGER NOT NULL DEFAULT 0,
    expected_min INTEGER NOT NULL DEFAULT 80,
    official_exam_url TEXT,
    official_edital_url TEXT,
    source_portals_json TEXT NOT NULL DEFAULT '[]',
    data_aplicacao_prova TEXT,
    data_gabarito_preliminar TEXT,
    data_gabarito_definitivo TEXT,
    collection_status TEXT NOT NULL DEFAULT 'scheduled',
        -- scheduled | due_preliminar | preliminar_collected | due_definitivo | definitivo_collected | manual_needed | completed
    next_check_at TEXT,
    last_attempt_at TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_targets_status ON exam_targets(collection_status, next_check_at);

CREATE TABLE IF NOT EXISTS exam_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_key TEXT NOT NULL,
    doc_type TEXT NOT NULL, -- caderno_prova | gabarito_preliminar | gabarito_definitivo | edital
    booklet_label TEXT NOT NULL DEFAULT 'UNICO',
    programa_rplus TEXT NOT NULL DEFAULT '',
    source_url TEXT,
    local_path TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    page_count INTEGER,
    downloaded_at TEXT NOT NULL,
    UNIQUE(target_key, sha256)
);

CREATE TABLE IF NOT EXISTS staged_questions (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    target_key TEXT NOT NULL,
    institution TEXT NOT NULL,
    banca TEXT,
    banca_organizadora TEXT,
    year INTEGER NOT NULL,
    tipo_prova TEXT,
    modalidade TEXT NOT NULL,
    programa_rplus TEXT,
    uf TEXT,
    macrorregiao TEXT,
    especialidade TEXT,
    tema TEXT,
    foco TEXT,
    subfoco TEXT,
    sub_subfoco TEXT,
    difficulty TEXT DEFAULT 'Médio',
    type TEXT DEFAULT 'Múltipla escolha',
    is_anulada INTEGER NOT NULL DEFAULT 0,
    statement TEXT NOT NULL,
    options TEXT NOT NULL DEFAULT '[]',
    correct_answer TEXT,
    gabarito_status TEXT NOT NULL DEFAULT 'preliminar', -- preliminar | definitivo | sem_gabarito
    preliminar_answer TEXT,
    definitivo_answer TEXT,
    commentary TEXT,
    commentary_tier TEXT,
    commentary_status TEXT NOT NULL DEFAULT 'pending_definitivo',
        -- pending_definitivo | ready_for_commentary | commented | skipped
    images TEXT NOT NULL DEFAULT '[]',
    has_images INTEGER NOT NULL DEFAULT 0,
    image_types TEXT,
    multi_tags TEXT,
    numero_questao INTEGER,
    titulo_caderno TEXT,
    booklet_label TEXT NOT NULL DEFAULT 'UNICO',
    statement_hash TEXT NOT NULL,
    source_pdf_sha256 TEXT,
    taxonomy_model TEXT,
    taxonomy_confidence REAL,
    taxonomy_complexity TEXT, -- simple | complex
    dedup_status TEXT NOT NULL DEFAULT 'pending', -- pending | unique | duplicate_in_bank | duplicate_in_batch
    dedup_match_id TEXT,
    pipeline_status TEXT NOT NULL DEFAULT 'extracted',
        -- extracted | gabarito_linked | classified | ready_to_upload | uploaded | needs_definitivo_patch
    supabase_table TEXT,
    uploaded_at TEXT,
    curation_notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staged_target ON staged_questions(target_key, pipeline_status);
CREATE INDEX IF NOT EXISTS idx_staged_hash ON staged_questions(statement_hash);
CREATE INDEX IF NOT EXISTS idx_staged_commentary ON staged_questions(gabarito_status, commentary_status);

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


def finish_run(
    conn: sqlite3.Connection,
    run_id: int,
    status: str,
    summary: dict[str, Any],
) -> None:
    conn.execute(
        "UPDATE pipeline_runs SET finished_at = ?, status = ?, summary_json = ? WHERE id = ?",
        (utc_now_iso(), status, json.dumps(summary, ensure_ascii=False), run_id),
    )
    conn.commit()
