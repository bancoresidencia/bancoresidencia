"""Stage 1 Seeder & 95/95 Taxonomy v3 Coverage Auditor for `live_guidelines`."""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

from .catalog_registry import MASTER_GUIDELINES_REGISTRY
from .config import LEGACY_CATALOG_PATH, TAXONOMY_PATH
from .db import get_conn, utc_now_iso


def _slugify(text: str) -> str:
    plain = "".join(c for c in unicodedata.normalize("NFD", text or "") if unicodedata.category(c) != "Mn")
    clean = re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")
    return clean[:90] or "diretriz"


def load_taxonomy_v3(tax_path: Path | None = None) -> dict[tuple[str, str], list[str]]:
    """Return {(especialidade, tema): [foco1, foco2, ...]} for all 95 themes in Taxonomy v3."""
    path = tax_path or TAXONOMY_PATH
    data = json.loads(path.read_text(encoding="utf-8"))
    mapping: dict[tuple[str, str], list[str]] = {}
    for esp_node in data.get("hierarquia", []):
        esp = esp_node["especialidade"]
        for t_node in esp_node.get("temas", []):
            tema = t_node["tema"]
            focos = [f["foco"] for f in t_node.get("focos", [])]
            mapping[(esp, tema)] = focos
    return mapping


def audit_registry_coverage(tax_path: Path | None = None) -> dict[str, Any]:
    """Verify that 100% of Taxonomy v3 themes & focuses have at least one official guideline mapped."""
    tax_map = load_taxonomy_v3(tax_path)
    invalid_entries: list[dict[str, Any]] = []
    covered_themes: set[tuple[str, str]] = set()
    covered_focus_count = 0

    for g in MASTER_GUIDELINES_REGISTRY:
        key = (g["especialidade"], g["tema"])
        if key not in tax_map:
            invalid_entries.append({"id": g["id"], "especialidade": g["especialidade"], "tema": g["tema"]})
        else:
            covered_themes.add(key)

    missing_themes = [
        {"especialidade": esp, "tema": tema, "focos_count": len(focos)}
        for (esp, tema), focos in tax_map.items()
        if (esp, tema) not in covered_themes
    ]
    for k in covered_themes:
        covered_focus_count += len(tax_map[k])

    total_focos = sum(len(v) for v in tax_map.values())
    return {
        "total_registry_guidelines": len(MASTER_GUIDELINES_REGISTRY),
        "taxonomy_total_themes": len(tax_map),
        "covered_themes": len(covered_themes),
        "missing_themes_count": len(missing_themes),
        "missing_themes": missing_themes,
        "invalid_taxonomy_entries": invalid_entries,
        "taxonomy_total_focos": total_focos,
        "anchored_focos": covered_focus_count,
        "coverage_percent": round((len(covered_themes) / max(len(tax_map), 1)) * 100.0, 2),
    }


def seed_stage1_staging_db(
    staging_path: Path | None = None,
    tax_path: Path | None = None,
    legacy_path: Path | None = None,
) -> dict[str, Any]:
    """Seed `official_guidelines_catalog`, `guideline_taxonomy_coverage` (95/95), and `legacy_corpus_audit` (341 books)."""
    tax_map = load_taxonomy_v3(tax_path)
    coverage_report = audit_registry_coverage(tax_path)
    if coverage_report["invalid_taxonomy_entries"]:
        raise ValueError(f"Entradas fora da Taxonomia v3: {coverage_report['invalid_taxonomy_entries']}")

    conn = get_conn(staging_path)
    now = utc_now_iso()

    # 1. Upsert all canonical official guidelines and their 1:N coverage over themes & focuses
    seeded_guidelines = 0
    coverage_rows = 0
    for g in MASTER_GUIDELINES_REGISTRY:
        gid = f"gl_{g['id'].lower().replace('-', '_')}"
        slug = f"{g['id'].lower()}-{_slugify(g['title'])}"
        orig_lang = "en" if g["lang"].startswith("en") else "pt-BR"
        req_ptbr = 1 if orig_lang != "pt-BR" else 0
        focos = tax_map.get((g["especialidade"], g["tema"]), [])

        conn.execute(
            """
            INSERT INTO official_guidelines_catalog (
                id, checklist_id, slug, title, title_ptbr, organization, category,
                priority, target_edition, original_language, requires_ptbr_translation,
                official_portal_url, especialidade, tema, covered_temas_json,
                covered_focos_json, pipeline_status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
            ON CONFLICT(checklist_id) DO UPDATE SET
                title = excluded.title,
                title_ptbr = excluded.title_ptbr,
                organization = excluded.organization,
                category = excluded.category,
                priority = excluded.priority,
                target_edition = excluded.target_edition,
                original_language = excluded.original_language,
                requires_ptbr_translation = excluded.requires_ptbr_translation,
                official_portal_url = excluded.official_portal_url,
                especialidade = excluded.especialidade,
                tema = excluded.tema,
                covered_temas_json = excluded.covered_temas_json,
                covered_focos_json = excluded.covered_focos_json,
                updated_at = excluded.updated_at
            """,
            (
                gid,
                g["id"],
                slug,
                g["title"],
                g["title"],
                g["org"],
                g["category"],
                g["priority"],
                g["target_edition"],
                orig_lang,
                req_ptbr,
                g["official_portal"],
                g["especialidade"],
                g["tema"],
                json.dumps([g["tema"]], ensure_ascii=False),
                json.dumps(focos, ensure_ascii=False),
                now,
                now,
            ),
        )
        seeded_guidelines += 1

        # Theme-level primary anchor + all focuses inside that theme
        conn.execute(
            """
            INSERT OR IGNORE INTO guideline_taxonomy_coverage (
                guideline_id, especialidade, tema, foco, coverage_role, created_at
            ) VALUES (?, ?, ?, '', 'primary', ?)
            """,
            (gid, g["especialidade"], g["tema"], now),
        )
        coverage_rows += 1
        for foco in focos:
            conn.execute(
                """
                INSERT OR IGNORE INTO guideline_taxonomy_coverage (
                    guideline_id, especialidade, tema, foco, coverage_role, created_at
                ) VALUES (?, ?, ?, ?, 'primary', ?)
                """,
                (gid, g["especialidade"], g["tema"], foco, now),
            )
            coverage_rows += 1

    # 2. Classify all 341 legacy books from medical-knowledge as `acervo_base_legado`
    leg_file = legacy_path or LEGACY_CATALOG_PATH
    legacy_seeded = 0
    if leg_file.exists():
        leg_data = json.loads(leg_file.read_text(encoding="utf-8"))
        for sp_name, sp_obj in (leg_data.get("specialties") or {}).items():
            for book in sp_obj.get("books") or []:
                spath = book.get("storagePath") or f"{sp_name}/{book.get('fileName', '')}"
                conn.execute(
                    """
                    INSERT INTO legacy_corpus_audit (
                        bucket_name, specialty, theme, storage_path, total_chunks,
                        classification, needs_official_guideline_replacement, audited_at
                    ) VALUES ('medical-knowledge', ?, ?, ?, ?, 'acervo_base_legado', 1, ?)
                    ON CONFLICT(storage_path) DO UPDATE SET
                        total_chunks = excluded.total_chunks,
                        classification = 'acervo_base_legado',
                        audited_at = excluded.audited_at
                    """,
                    (sp_name, book.get("theme") or "", spath, int(book.get("totalChunks") or 0), now),
                )
                legacy_seeded += 1

    conn.commit()
    conn.close()

    return {
        "seeded_guidelines": seeded_guidelines,
        "coverage_links_created": coverage_rows,
        "legacy_books_classified": legacy_seeded,
        "coverage_audit": coverage_report,
    }
