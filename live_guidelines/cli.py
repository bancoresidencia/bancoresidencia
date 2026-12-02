"""CLI for the Live Guidelines Engine (`python -m live_guidelines <command>`)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from .collector import collect_discovered_batch, collect_single_guideline, ingest_local_pdf
from .coverage import audit_registry_coverage, seed_stage1_staging_db
from .db import get_conn
from .official_resolver import resolve_from_supabase_references, resolve_via_europepmc
from .publisher import publish_guidelines
from .radar import run_guideline_radar
from .scheduler import install_schedule, query_schedule, uninstall_schedule


def get_status(staging_path: Path | None = None) -> dict[str, Any]:
    conn = get_conn(staging_path)
    by_priority = {
        r["priority"]: r["cnt"]
        for r in conn.execute("SELECT priority, COUNT(*) AS cnt FROM official_guidelines_catalog GROUP BY priority")
    }
    by_status = {
        r["pipeline_status"]: r["cnt"]
        for r in conn.execute(
            "SELECT pipeline_status, COUNT(*) AS cnt FROM official_guidelines_catalog GROUP BY pipeline_status"
        )
    }
    by_lang = {
        r["original_language"]: r["cnt"]
        for r in conn.execute(
            "SELECT original_language, COUNT(*) AS cnt FROM official_guidelines_catalog GROUP BY original_language"
        )
    }
    radar_by_portal = {
        r["source_portal"]: r["cnt"]
        for r in conn.execute("SELECT source_portal, COUNT(*) AS cnt FROM guideline_radar_notices GROUP BY source_portal")
    }
    with_official_doc = conn.execute(
        "SELECT COUNT(*) FROM official_guidelines_catalog WHERE official_document_url IS NOT NULL"
    ).fetchone()[0]
    legacy_cnt = conn.execute("SELECT COUNT(*) FROM legacy_corpus_audit").fetchone()[0]
    cascade_parked = conn.execute(
        "SELECT COUNT(*) FROM guideline_cascade_queue WHERE status = 'parked_awaiting_materials'"
    ).fetchone()[0]
    distinct_themes = conn.execute(
        "SELECT COUNT(DISTINCT especialidade || '|' || tema) FROM guideline_taxonomy_coverage"
    ).fetchone()[0]
    distinct_focos = conn.execute(
        "SELECT COUNT(DISTINCT especialidade || '|' || tema || '|' || foco) FROM guideline_taxonomy_coverage WHERE foco != ''"
    ).fetchone()[0]
    conn.close()

    sched = query_schedule()
    return {
        "guidelines_by_priority": by_priority,
        "guidelines_by_status": by_status,
        "guidelines_by_language": by_lang,
        "guidelines_with_official_url": with_official_doc,
        "radar_notices_by_portal": radar_by_portal,
        "taxonomy_themes_covered": distinct_themes,
        "taxonomy_focos_anchored": distinct_focos,
        "legacy_books_classified": legacy_cnt,
        "cascade_queue_parked": cascade_parked,
        "schedule_15d": {"installed": sched["installed"], "task_name": sched["task_name"]},
    }


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(
        prog="live_guidelines",
        description="Banco Residência — Motor de Diretrizes Oficiais Vivas",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init", help="Inicializar banco local e semear cobertura 95/95 da Taxonomia v3 + acervo legado")
    sub.add_parser("audit-coverage", help="Auditar cobertura de 100%% dos 95 temas e 786 focos da Taxonomia v3")

    p_rad = sub.add_parser("radar", help="Varrer os 4 portais de notícias médicas (apenas gatilho -> links oficiais)")
    p_rad.add_argument("--since", default="2025-01-01", help="Data inicial (YYYY-MM-DD)")

    p_res = sub.add_parser("resolve-official", help="Resolver URLs/DOIs oficiais via manifesto interno e Europe PMC")
    p_res.add_argument("--priority", choices=["P0", "P1", "P2"], default="P0")
    p_res.add_argument("--epmc-limit", type=int, default=20)
    p_res.add_argument("--min-year", type=int, default=2024)

    p_col = sub.add_parser("collect", help="Baixar PDFs oficiais localmente e extrair JSON + WebP + pt-BR")
    p_col.add_argument("--priority", choices=["P0", "P1", "P2"], default="P0")
    p_col.add_argument("--limit", type=int, default=5)
    p_col.add_argument("--id", dest="checklist_id", default=None, help="Coletar diretriz específica (ex: DIR-P0-09)")
    p_col.add_argument("--no-llm", action="store_true", help="Pular tradução LLM (apenas extração integral)")

    p_ing = sub.add_parser("ingest-pdf", help="Ingerir PDF oficial baixado manualmente (manual_drop)")
    p_ing.add_argument("--id", dest="checklist_id", required=True, help="ID da diretriz (ex: DIR-P0-19)")
    p_ing.add_argument("--pdf", required=True, help="Caminho do PDF oficial local")
    p_ing.add_argument("--url", default=None, help="URL oficial de origem")
    p_ing.add_argument("--doi", default=None, help="DOI oficial")
    p_ing.add_argument("--no-llm", action="store_true")

    p_pub = sub.add_parser("publish", help="Subir diretrizes prontas ao Supabase (bucket privado official-guidelines)")
    p_pub.add_argument("--confirm-upload", action="store_true", help="Obrigatório para efetivar envio ao Supabase")
    p_pub.add_argument("--include-pdf", action="store_true", help="Incluir upload do PDF oficial arquivado localmente")
    p_pub.add_argument("--id", dest="checklist_id", default=None, help="Publicar apenas uma diretriz específica")

    p_cyc = sub.add_parser("run-cycle", help="Executar ciclo de 15 dias (radar -> resolve -> collect -> status, sem upload)")
    p_cyc.add_argument("--since", default="2025-01-01")
    p_cyc.add_argument("--priority", choices=["P0", "P1", "P2"], default="P0")
    p_cyc.add_argument("--collect-limit", type=int, default=5)
    p_cyc.add_argument("--no-llm", action="store_true")

    p_sch = sub.add_parser("schedule", help="Gerenciar tarefa agendada de 15 em 15 dias no Windows")
    p_sch.add_argument("action", choices=["install", "status", "uninstall"])
    p_sch.add_argument("--time", default="04:00")
    p_sch.add_argument("--days", type=int, default=15)

    sub.add_parser("status", help="Exibir status do staging de diretrizes oficiais")

    args = parser.parse_args(argv)
    if args.cmd == "init":
        res = seed_stage1_staging_db()
    elif args.cmd == "audit-coverage":
        res = audit_registry_coverage()
    elif args.cmd == "radar":
        res = run_guideline_radar(since_date=args.since)
    elif args.cmd == "resolve-official":
        r_ref = resolve_from_supabase_references(min_year=args.min_year)
        r_epmc = resolve_via_europepmc(priority=args.priority, limit=args.epmc_limit)
        res = {"supabase_references": r_ref, "europepmc": r_epmc}
    elif args.cmd == "collect":
        if args.checklist_id:
            res = collect_single_guideline(args.checklist_id, use_llm_translation=not args.no_llm)
        else:
            res = collect_discovered_batch(
                priority=args.priority,
                limit=args.limit,
                use_llm_translation=not args.no_llm,
            )
    elif args.cmd == "ingest-pdf":
        res = ingest_local_pdf(
            checklist_id=args.checklist_id,
            pdf_path=Path(args.pdf),
            official_url=args.url,
            doi=args.doi,
            use_llm_translation=not args.no_llm,
        )
    elif args.cmd == "publish":
        res = publish_guidelines(
            confirm_upload=args.confirm_upload,
            include_pdf=args.include_pdf,
            checklist_id=args.checklist_id,
        )
    elif args.cmd == "run-cycle":
        rad = run_guideline_radar(since_date=args.since)
        r_ref = resolve_from_supabase_references(min_year=2024)
        r_epmc = resolve_via_europepmc(priority=args.priority, limit=15)
        col = collect_discovered_batch(
            priority=args.priority,
            limit=args.collect_limit,
            use_llm_translation=not args.no_llm,
        )
        res = {
            "radar": rad,
            "resolve_official": {"supabase_references": r_ref, "europepmc": r_epmc},
            "collect": col,
            "status": get_status(),
        }
    elif args.cmd == "schedule":
        if args.action == "install":
            res = install_schedule(start_time=args.time, interval_days=args.days)
        elif args.action == "status":
            res = query_schedule()
        else:
            res = uninstall_schedule()
    elif args.cmd == "status":
        res = get_status()
    else:
        raise ValueError(f"Comando desconhecido: {args.cmd}")

    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
