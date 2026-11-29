"""Catalog builder: indexes existing bank exams & institutions and detects gaps."""

from __future__ import annotations

import collections
import json
import re
import sqlite3
import unicodedata
from pathlib import Path
from typing import Any

from .config import (
    ALLOWED_MODALIDADES,
    CUSTOM_EXPECTED_MIN,
    MIN_EXPECTED_QUESTIONS,
    SOURCES_REGISTRY_PATH,
    SSOT_DB_PATH,
)
from .db import get_conn, utc_now_iso

# Curated high-frequency alias -> canonical institution name in SSOT
CANONICAL_ALIASES: dict[str, str] = {
    "usp": "USP-SP",
    "usp sp": "USP-SP",
    "uspsp": "USP-SP",
    "hcfmusp": "USP-SP",
    "fmusp": "USP-SP",
    "fuvest": "USP-SP",
    "usp ribeirao": "USP-RP",
    "usp ribeirao preto": "USP-RP",
    "usp rp": "USP-RP",
    "hcfmrp": "USP-RP",
    "fmrp": "USP-RP",
    "unicamp": "UNICAMP",
    "fcm unicamp": "UNICAMP",
    "unifesp": "UNIFESP",
    "epm unifesp": "UNIFESP",
    "unesp": "UNESP",
    "fmb unesp": "UNESP",
    "sus sp": "SUS-SP",
    "sussp": "SUS-SP",
    "sms sp": "SMS-SP",
    "smssp": "SMS-SP",
    "iamsp": "IAMSPE",
    "iamspe": "IAMSPE",
    "instituto de assistencia medica ao servidor publico estadual": "IAMSPE",
    "instituto de assistencia medica ao servidor publico estadual hspe fmo": "IAMSPE",
    "hspe": "IAMSPE",
    "santa casa sp": "ISCMSP",
    "santa casa de sao paulo": "ISCMSP",
    "iscmsp": "ISCMSP",
    "fcmscsp": "ISCMSP",
    "scm bh": "SCMBH",
    "santa casa bh": "SCMBH",
    "santa casa de belo horizonte": "SCMBH",
    "santa casa de misericordia de belo horizonte": "SCMBH",
    "scm rp": "Santa Casa - RP",
    "santa casa rp": "Santa Casa - RP",
    "santa casa de ribeirao preto": "Santa Casa - RP",
    "santa casa de misericordia de ribeirao preto": "Santa Casa - RP",
    "puccamp": "PUC-CAMPINAS",
    "ses pernambuco": "SES-PE",
    "iscml": "Santa Casa - LIMEIRA",
    "santa casa de limeira": "Santa Casa - LIMEIRA",
    "dante": "IDPC",
    "dante pazzanese": "IDPC",
    "instituto dante pazzanese": "IDPC",
    "einstein": "HIAE",
    "albert einstein": "HIAE",
    "hospital israelita albert einstein": "HIAE",
    "hevv": "HEVV",
    "hospital evangelico de vila velha": "HEVV",
    "hsja": "HSJA",
    "hospital sao jose do avai": "HSJA",
    "hvc": "Hospital Vera Cruz",
    "hospital vera cruz": "Hospital Vera Cruz",
    "hospital vera cruz de campinas": "Hospital Vera Cruz",
    "habm": "HABM",
    "hospital bezerra de menezes": "HABM",
    "hospital dr adolfo bezerra de menezes": "HABM",
    "hospital asmigo": "Hospital ASMIGO",
    "asmigo": "Hospital ASMIGO",
    "amil": "Amil",
    "amil rede total care": "Amil",
    "sms sjrp": "SMS-SJRP",
    "sao jose do rio preto": "SMS-SJRP",
    "sms jp": "SMS-JP",
    "sms joao pessoa": "SMS-JP",
    "secretaria municipal de saude de joao pessoa": "SMS-JP",
    "sms vitoria": "SMS-Vitória",
    "secretaria municipal de saude de vitoria": "SMS-Vitória",
    "hospital plantadores de cana": "Hospital Plantadores de Cana",
    "hospital dos plantadores de cana": "Hospital Plantadores de Cana",
    "vitoria apart": "Vitória Apart Hospital",
    "vitoria apart hospital": "Vitória Apart Hospital",
    "faculdade de medicina de jundiai": "FMJ",
    "faculdade de medicina de sao jose do rio preto": "FAMERP",
    "centro universitario fmabc": "FMABC",
    "centro universitario fmabc e sms pmsbc": "FMABC",
    "hospital das clinicas da faculdade de medicina de ribeirao preto": "USP-RP",
    "universidade estadual de campinas": "UNICAMP",
    "universidade federal de sao paulo": "UNIFESP",
    "associacao medica do rio grande do sul": "AMRIGS",
    "amrigs associacao medica do rio grande do sul": "AMRIGS",
    "processo seletivo unificado de minas gerais": "PSU-MG",
    "processo seletivo unificado de alagoas": "PSU-AL",
    "processo seletivo unificado de goias": "PSU-GO",
    "hospital pequeno principe": "HPP",
    "pequeno principe": "HPP",
    "hpp": "HPP",
    "iog": "IOG",
    "instituto de olhos de goiania": "IOG",
    "fbhc": "FBHC",
    "fundacao de beneficencia hospital de cirurgia": "FBHC",
    "pucpr": "PUC-PR",
    "pucsp": "PUC-SP",
    "unicesumar": "UniCesumar",
    "uninove": "UNINOVE",
    "universidade nove de julho": "UNINOVE",
    "sirio libanes": "Hospital Sírio-Libanês",
    "hospital sirio libanes": "Hospital Sírio-Libanês",
    "sirio-libanes": "Hospital Sírio-Libanês",
    "hsl": "Hospital Sírio-Libanês",
    "psu mg": "PSU-MG",
    "psumg": "PSU-MG",
    "aremg": "PSU-MG",
    "fhemig": "PSU-MG",
    "sus ba": "SUS-BA",
    "susba": "SUS-BA",
    "cerem ba": "SUS-BA",
    "strix": "SUS-BA",
    "ses pe": "SES-PE",
    "sespe": "SES-PE",
    "iaupe": "SES-PE",
    "ses rj": "SES-RJ",
    "ses df": "SES-DF",
    "ses go": "SES-GO",
    "psu go": "PSU-GO",
    "cerem go": "PSU-GO",
    "psu al": "PSU-AL",
    "psu ce": "PSU-CE",
    "surce": "PSU-CE",
    "resmed ce": "PSU-CE",
    "enare": "ENARE",
    "enamed": "ENARE",
    "ebserh": "ENARE",
    "amrigs": "AMRIGS",
    "amp": "AMP",
    "amp pr": "AMP",
    "uerj": "UERJ",
    "hupe uerj": "UERJ",
    "ufrj": "UFRJ",
    "revalida": "REVALIDA INEP",
    "revalida inep": "REVALIDA INEP",
    "inep": "REVALIDA INEP",
    "ufpa": "UFPA",
    "ceps ufpa": "UFPA",
    "famerp": "FAMERP",
    "famema": "FAMEMA",
    "puc sp": "PUC-SP",
    "puc campinas": "PUC-CAMPINAS",
    "puc rs": "PUC-RS",
    "puc pr": "PUC-PR",
    "hcpa": "HCPA",
    "ufpr": "UFPR",
    "ufmg": "UFMG",
    "ufg": "UFG",
    "ufgd": "UFGD",
    "ufes": "UFES",
    "ufsc": "UFSC",
    "ufc": "UFC",
    "ufba": "UFBA",
    "ufpe": "UFPE",
    "ufrn": "UFRN",
    "ufpb": "UFPB",
    "ufpi": "UFPI",
    "ufma": "UFMA",
    "ufam": "UFAM",
    "ufmt": "UFMT",
    "ufms": "UFMS",
    "hfa": "HFA",
    "hnmd": "HNMD",
    "into": "INTO",
    "inca": "INCA",
    "unirio": "UNIRIO",
    "uff": "UFF",
    "fmabc": "FMABC",
    "fmj": "FMJ",
    "fcm mg": "FCM-MG",
    "feluma": "FCM-MG",
    "scmbh": "SCMBH",
    "hujbb": "UFPA",
    "sms rj": "SMS-RJ",
    "ses sc": "SES-SC",
    "ses mt": "SES-MT",
    "ses ms": "SES-MS",
    "ses pa": "SES-PA",
    "ses am": "SES-AM",
}

UF_TO_REGION = {
    "AC": "Norte", "AP": "Norte", "AM": "Norte", "PA": "Norte", "RO": "Norte", "RR": "Norte", "TO": "Norte",
    "AL": "Nordeste", "BA": "Nordeste", "CE": "Nordeste", "MA": "Nordeste", "PB": "Nordeste",
    "PE": "Nordeste", "PI": "Nordeste", "RN": "Nordeste", "SE": "Nordeste",
    "DF": "Centro-Oeste", "GO": "Centro-Oeste", "MT": "Centro-Oeste", "MS": "Centro-Oeste",
    "ES": "Sudeste", "MG": "Sudeste", "RJ": "Sudeste", "SP": "Sudeste",
    "PR": "Sul", "RS": "Sul", "SC": "Sul",
}


def strip_accents(text: str) -> str:
    if not text:
        return ""
    return "".join(
        c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn"
    )


def normalize_key(text: str) -> str:
    clean = strip_accents(text or "").lower()
    clean = re.sub(r"[^a-z0-9]+", " ", clean)
    return re.sub(r"\s+", " ", clean).strip()


def slugify(text: str) -> str:
    return normalize_key(text).replace(" ", "-") or "desconhecida"


def is_acronym_of(short_name: str, long_name: str) -> bool:
    """Return True if short_name (e.g. 'HEVV' or 'HSJA') is an acronym of long_name."""
    a = re.sub(r"[^a-z]", "", normalize_key(short_name))
    if not (2 <= len(a) <= 7):
        return False
    stop = {"de", "da", "do", "dos", "das", "e", "em", "dr", "dra", "prof"}
    words = [w for w in normalize_key(long_name).split() if w and w not in stop]
    if len(words) < 2:
        return False
    initials_all = "".join(w[0] for w in words)
    initials_raw = "".join(w[0] for w in normalize_key(long_name).split() if w)
    return a == initials_all or a == initials_raw or initials_all.startswith(a) and len(a) >= 3


def canonicalize_institution(raw_name: str, known_map: dict[str, str] | None = None) -> str:
    """Resolve raw institution/contest name to canonical bank institution name."""
    raw = (raw_name or "").strip()
    if not raw:
        return "Desconhecida"

    # Strip year suffixes, R+/R1 tags, "Residência Médica", etc.
    cleaned = re.sub(r"\b(20\d{2}(?:/20\d{2})?)\b", " ", raw)
    cleaned = re.sub(
        r"\b(resid[êe]ncia\s+m[ée]dica|processo\s+seletivo|concurso|edital|acesso\s+direto|r\+|r1|prova|gabarito)\b",
        " ",
        cleaned,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"\s*[-–—·|:/]+\s*", " ", cleaned).strip()
    key = normalize_key(cleaned) or normalize_key(raw)

    # 1. Explicit curated aliases
    if key in CANONICAL_ALIASES:
        return CANONICAL_ALIASES[key]

    # Try prefix token (e.g., "usp sp 2027 ..." -> "usp sp")
    tokens = key.split()
    for n in (3, 2, 1):
        if len(tokens) >= n:
            sub = " ".join(tokens[:n])
            if sub in CANONICAL_ALIASES:
                return CANONICAL_ALIASES[sub]

    # 2. Existing SSOT institution exact normalized match
    if known_map:
        if key in known_map:
            return known_map[key]
        raw_key = normalize_key(raw)
        if raw_key in known_map:
            return known_map[raw_key]

    # 3. Clean display fallback
    return re.sub(r"\s+", " ", cleaned or raw).strip()


def expected_min_for(institution: str, modalidade: str) -> int:
    inst_up = (institution or "").upper().replace(" - ", "-")
    for (k_inst, k_mod), val in CUSTOM_EXPECTED_MIN.items():
        if k_inst in inst_up and k_mod == modalidade:
            return val
    return MIN_EXPECTED_QUESTIONS.get(modalidade, 50)


def load_sources_registry() -> dict[str, dict[str, Any]]:
    if not SOURCES_REGISTRY_PATH.exists():
        return {}
    items = json.loads(SOURCES_REGISTRY_PATH.read_text(encoding="utf-8"))
    out: dict[str, dict[str, Any]] = {}
    for item in items:
        canon = canonicalize_institution(item.get("sigla") or item.get("nome_instituicao") or "")
        out[normalize_key(canon)] = item
    return out


def sync_bank_catalog(
    ssot_path: Path | None = None,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Read SSOT `questions_curated_staging` and populate bank_exam_catalog & institutions_registry."""
    src_path = ssot_path or SSOT_DB_PATH
    if not src_path.exists():
        raise FileNotFoundError(f"SSOT SQLite não encontrado em {src_path}")

    now = utc_now_iso()
    src_conn = sqlite3.connect(f"file:{src_path}?mode=ro", uri=True)
    src_conn.row_factory = sqlite3.Row
    dst_conn = get_conn(staging_path)
    sources_reg = load_sources_registry()

    try:
        # 1. Aggregate all exams in SSOT
        exam_rows = src_conn.execute(
            """
            SELECT
                TRIM(COALESCE(institution, '')) AS institution,
                MAX(TRIM(COALESCE(banca_organizadora, banca, ''))) AS banca,
                year,
                TRIM(COALESCE(modalidade, '')) AS modalidade,
                MAX(TRIM(COALESCE(programa_rplus, ''))) AS programa_rplus,
                TRIM(COALESCE(titulo_caderno, '')) AS titulo_caderno,
                COUNT(*) AS q_count,
                SUM(CASE WHEN correct_answer IS NOT NULL AND TRIM(correct_answer) != ''
                              AND UPPER(TRIM(correct_answer)) != 'SEM_GABARITO' THEN 1 ELSE 0 END) AS with_gab,
                SUM(CASE WHEN is_anulada = 1 OR UPPER(TRIM(COALESCE(correct_answer, ''))) = 'ANULADA'
                         THEN 1 ELSE 0 END) AS anuladas,
                MAX(TRIM(COALESCE(uf, ''))) AS uf,
                MAX(TRIM(COALESCE(macrorregiao, ''))) AS macrorregiao
            FROM questions_curated_staging
            WHERE institution IS NOT NULL AND TRIM(institution) != '' AND year IS NOT NULL
            GROUP BY TRIM(institution), year, TRIM(COALESCE(modalidade, '')), TRIM(COALESCE(titulo_caderno, ''))
            """
        ).fetchall()

        # Also aggregate per (institution, year, modalidade) to judge completeness cleanly
        total_by_inst_year_mod: dict[tuple[str, int, str], int] = collections.defaultdict(int)
        inst_stats: dict[str, dict[str, Any]] = {}

        for r in exam_rows:
            inst = r["institution"]
            year = int(r["year"])
            mod = r["modalidade"] or "Acesso Direto"
            q_count = int(r["q_count"])
            total_by_inst_year_mod[(inst, year, mod)] += q_count

            st = inst_stats.setdefault(
                inst,
                {
                    "bancas": collections.Counter(),
                    "ufs": collections.Counter(),
                    "regions": collections.Counter(),
                    "modalidades": set(),
                    "years": set(),
                    "total_q": 0,
                },
            )
            if r["banca"]:
                st["bancas"][r["banca"]] += q_count
            if r["uf"]:
                st["ufs"][r["uf"]] += q_count
            if r["macrorregiao"]:
                st["regions"][r["macrorregiao"]] += q_count
            st["modalidades"].add(mod)
            st["years"].add(year)
            st["total_q"] += q_count

        dst_conn.execute("DELETE FROM bank_exam_catalog")
        incomplete_exams = 0
        for r in exam_rows:
            inst = r["institution"]
            year = int(r["year"])
            mod = r["modalidade"] or "Acesso Direto"
            q_count = int(r["q_count"])
            with_gab = int(r["with_gab"] or 0)
            exp_min = expected_min_for(inst, mod)
            tot_exam = total_by_inst_year_mod[(inst, year, mod)]
            is_inc = int(
                mod in ALLOWED_MODALIDADES
                and year >= 2024
                and (tot_exam < exp_min or (q_count > 0 and with_gab < q_count))
            )
            if is_inc:
                incomplete_exams += 1

            dst_conn.execute(
                """
                INSERT INTO bank_exam_catalog (
                    institution, banca, year, modalidade, programa_rplus, titulo_caderno,
                    question_count, with_gabarito, anuladas_count, expected_min, is_incomplete, synced_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    inst,
                    r["banca"] or None,
                    year,
                    mod,
                    r["programa_rplus"] or None,
                    r["titulo_caderno"] or "",
                    q_count,
                    with_gab,
                    int(r["anuladas"] or 0),
                    exp_min,
                    is_inc,
                    now,
                ),
            )

        # 2. Upsert institutions_registry preserving radar observations
        existing_radar: dict[str, sqlite3.Row] = {}
        for row in dst_conn.execute(
            "SELECT canonical_name, seen_in_radar, radar_portals_json, official_url, aliases_json, notes FROM institutions_registry"
        ):
            existing_radar[row["canonical_name"]] = row

        seen_slugs: set[str] = set()
        for inst, st in sorted(inst_stats.items()):
            slug = slugify(inst)
            if slug in seen_slugs:
                slug = f"{slug}-{abs(hash(inst)) % 10000}"
            seen_slugs.add(slug)

            prev = existing_radar.get(inst)
            seen_in_radar = int(prev["seen_in_radar"]) if prev else 0
            radar_portals = prev["radar_portals_json"] if prev else "[]"
            prev_aliases = json.loads(prev["aliases_json"]) if prev else []

            reg_match = sources_reg.get(normalize_key(inst))
            official_url = (prev["official_url"] if prev and prev["official_url"] else None) or (
                reg_match.get("url_oficial") if reg_match else None
            )
            banca = st["bancas"].most_common(1)[0][0] if st["bancas"] else (
                reg_match.get("banca") if reg_match else None
            )
            uf = st["ufs"].most_common(1)[0][0] if st["ufs"] else (
                reg_match.get("uf") if reg_match else None
            )
            region = st["regions"].most_common(1)[0][0] if st["regions"] else UF_TO_REGION.get(uf or "", None)

            years = st["years"]
            had_2025 = int(2025 in years)
            had_2026 = int(2026 in years)
            had_2027 = int(2027 in years)
            last_year = max(years) if years else None

            # Rule #7: inactive ONLY if NOT in 2025/2026/2027 AND NOT seen in any of the 3 radar portals
            status = "ativa" if (had_2025 or had_2026 or had_2027 or seen_in_radar) else "inativa"

            dst_conn.execute(
                """
                INSERT INTO institutions_registry (
                    canonical_name, slug, aliases_json, uf, macrorregiao, banca_padrao,
                    official_url, modalidades_json, last_year_in_bank,
                    had_2025, had_2026, had_2027, seen_in_radar, radar_portals_json,
                    is_new_institution, status, notes, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
                ON CONFLICT(canonical_name) DO UPDATE SET
                    uf = COALESCE(excluded.uf, institutions_registry.uf),
                    macrorregiao = COALESCE(excluded.macrorregiao, institutions_registry.macrorregiao),
                    banca_padrao = COALESCE(excluded.banca_padrao, institutions_registry.banca_padrao),
                    official_url = COALESCE(institutions_registry.official_url, excluded.official_url),
                    modalidades_json = excluded.modalidades_json,
                    last_year_in_bank = excluded.last_year_in_bank,
                    had_2025 = excluded.had_2025,
                    had_2026 = excluded.had_2026,
                    had_2027 = excluded.had_2027,
                    status = CASE
                        WHEN excluded.had_2025 = 1 OR excluded.had_2026 = 1 OR excluded.had_2027 = 1
                             OR institutions_registry.seen_in_radar = 1 THEN 'ativa'
                        ELSE 'inativa'
                    END,
                    updated_at = excluded.updated_at
                """,
                (
                    inst,
                    slug,
                    json.dumps(sorted(set(prev_aliases)), ensure_ascii=False),
                    uf,
                    region,
                    banca,
                    official_url,
                    json.dumps(sorted(st["modalidades"]), ensure_ascii=False),
                    last_year,
                    had_2025,
                    had_2026,
                    had_2027,
                    seen_in_radar,
                    radar_portals,
                    status,
                    prev["notes"] if prev else None,
                    now,
                ),
            )

        dst_conn.commit()
        active_cnt = dst_conn.execute(
            "SELECT COUNT(*) FROM institutions_registry WHERE status IN ('ativa', 'nova_descoberta')"
        ).fetchone()[0]
        inactive_cnt = dst_conn.execute(
            "SELECT COUNT(*) FROM institutions_registry WHERE status = 'inativa'"
        ).fetchone()[0]

        return {
            "catalog_rows": len(exam_rows),
            "total_institutions": len(inst_stats),
            "active_institutions": active_cnt,
            "inactive_institutions": inactive_cnt,
            "incomplete_exams_ge_2024": incomplete_exams,
        }
    finally:
        src_conn.close()
        dst_conn.close()


def load_known_institution_map(conn: sqlite3.Connection) -> dict[str, str]:
    """Return normalized_name -> canonical_name lookup from institutions_registry."""
    mapping: dict[str, str] = {}
    for row in conn.execute("SELECT canonical_name, aliases_json FROM institutions_registry"):
        canon = row["canonical_name"]
        mapping[normalize_key(canon)] = canon
        for alias in json.loads(row["aliases_json"] or "[]"):
            if alias:
                mapping[normalize_key(alias)] = canon
    return mapping
