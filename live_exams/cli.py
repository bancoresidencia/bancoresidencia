"""Unified CLI for the Live Exams Engine (`python -m live_exams <command>`)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from .catalog import sync_bank_catalog
from .classifier import classify_staged_questions
from .collector import collect_due_targets, stage_extracted_exam
from .commentary import check_commentary_readiness, produce_commentaries
from .config import DEFAULT_BACKFILL_START, REPORTS_DIR, ensure_dirs
from .db import finish_run, get_conn, start_run, utc_now_iso
from .publisher import preview_publish_plan, publish_staged
from .radar import run_radar
from .scheduler import install_schedule, query_schedule, uninstall_schedule


def build_status_report(staging_path: Path | None = None) -> dict[str, Any]:
    """Generate complete dashboard status + write Markdown report to data/live_exams/reports/latest_status.md."""
    ensure_dirs()
    conn = get_conn(staging_path)

    inst_counts = {
        r["status"]: r["cnt"]
        for r in conn.execute("SELECT status, COUNT(*) AS cnt FROM institutions_registry GROUP BY status")
    }
    radar_counts = {
        r["source_portal"]: r["cnt"]
        for r in conn.execute("SELECT source_portal, COUNT(*) AS cnt FROM radar_notices GROUP BY source_portal")
    }
    target_counts = {
        r["collection_status"]: r["cnt"]
        for r in conn.execute("SELECT collection_status, COUNT(*) AS cnt FROM exam_targets GROUP BY collection_status")
    }
    gap_counts = {
        r["gap_type"]: r["cnt"]
        for r in conn.execute("SELECT gap_type, COUNT(*) AS cnt FROM exam_targets GROUP BY gap_type")
    }
    staged_counts = {
        r["pipeline_status"]: r["cnt"]
        for r in conn.execute("SELECT pipeline_status, COUNT(*) AS cnt FROM staged_questions GROUP BY pipeline_status")
    }
    due_preview = [
        dict(r)
        for r in conn.execute(
            """
            SELECT target_key, institution_canonical, exam_year, modalidade, gap_type,
                   existing_count, data_aplicacao_prova, data_gabarito_preliminar,
                   data_gabarito_definitivo, collection_status, official_exam_url
            FROM exam_targets
            WHERE collection_status IN ('due_preliminar', 'due_definitivo', 'manual_needed')
            ORDER BY CASE WHEN gap_type = 'missing' THEN 0 ELSE 1 END, data_aplicacao_prova DESC
            LIMIT 30
            """
        )
    ]
    upcoming_preview = [
        dict(r)
        for r in conn.execute(
            """
            SELECT institution_canonical, exam_year, modalidade, data_aplicacao_prova,
                   data_gabarito_preliminar, data_gabarito_definitivo, official_exam_url
            FROM exam_targets
            WHERE collection_status = 'scheduled' AND data_aplicacao_prova IS NOT NULL
            ORDER BY data_aplicacao_prova ASC
            LIMIT 25
            """
        )
    ]
    conn.close()

    publish_plan = preview_publish_plan(staging_path=staging_path)
    commentary_alert = check_commentary_readiness(staging_path=staging_path)
    sched = query_schedule()

    report = {
        "generated_at": utc_now_iso(),
        "institutions": inst_counts,
        "radar_notices_by_portal": radar_counts,
        "targets_by_status": target_counts,
        "targets_by_gap": gap_counts,
        "staged_questions_by_status": staged_counts,
        "ready_to_upload": publish_plan,
        "commentary_readiness_alert": commentary_alert,
        "schedule_30d": {"installed": sched["installed"], "task_name": sched["task_name"]},
        "due_or_manual_top30": due_preview,
        "upcoming_scheduled_top25": upcoming_preview,
    }

    # Write human-readable Markdown summary
    lines = [
        "# Live Exams Engine — Relatório de Status",
        f"Gerado em: `{report['generated_at']}`",
        "",
        "## 1. Instituições & Portais",
        f"- Instituições no registro: `{json.dumps(inst_counts, ensure_ascii=False)}`",
        f"- Avisos capturados nos 3 portais: `{json.dumps(radar_counts, ensure_ascii=False)}`",
        "",
        "## 2. Alvos de Provas (Faltantes / Incompletas / Agendadas)",
        f"- Por tipo de lacuna: `{json.dumps(gap_counts, ensure_ascii=False)}`",
        f"- Por status de coleta: `{json.dumps(target_counts, ensure_ascii=False)}`",
        "",
        "## 3. Staging Local (Pronto para Upload sob seu Comando)",
        f"- Questões no staging: `{json.dumps(staged_counts, ensure_ascii=False)}`",
        f"- Lotes prontos para subir ao Supabase: **{publish_plan['total_batches']}** ({publish_plan['total_questions']} questões)",
        "- Comando para efetivar upload (somente sob sua autorização): `python -m live_exams publish --confirm-upload`",
        "",
        "## 4. Alerta de Comentários (Hydrogen MEDIUM — Não Iniciado Automaticamente)",
        f"- Questões com **gabarito definitivo** prontas para produção de comentários: **{commentary_alert['total_ready_for_commentary']}**",
        f"- Comando para iniciar quando desejar: `{commentary_alert['manual_command']}`",
        "",
        "## 5. Próximas Provas Agendadas (Top 25)",
        "| Instituição | Ano | Modalidade | Data Prova | Gabarito Prelim. | Gabarito Definit. |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for u in upcoming_preview:
        lines.append(
            f"| {u['institution_canonical']} | {u['exam_year']} | {u['modalidade']} | "
            f"{u['data_aplicacao_prova'] or '-'} | {u['data_gabarito_preliminar'] or '-'} | {u['data_gabarito_definitivo'] or '-'} |"
        )
    lines += [
        "",
        "## 6. Provas Vencidas / Pendentes de Coleta (Top 30)",
        "| Instituição | Ano | Modalidade | Lacuna | Qtd Atual | Prova | Status |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for d in due_preview:
        lines.append(
            f"| {d['institution_canonical']} | {d['exam_year']} | {d['modalidade']} | "
            f"{d['gap_type']} | {d['existing_count']} | {d['data_aplicacao_prova'] or '-'} | {d['collection_status']} |"
        )

    (REPORTS_DIR / "latest_status.md").write_text("\n".join(lines), encoding="utf-8")
    (REPORTS_DIR / "latest_status.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def run_cycle(
    since_date: str = DEFAULT_BACKFILL_START,
    collect_limit: int = 10,
    classify_limit: int = 200,
    use_llm: bool = True,
) -> dict[str, Any]:
    """Execute one full 30-day cycle WITHOUT auto-uploading or auto-generating commentaries."""
    conn = get_conn()
    run_id = start_run(conn, "cycle_30d")
    conn.close()

    try:
        cat = sync_bank_catalog()
        rad = run_radar(since_date=since_date)
        col = collect_due_targets(limit=collect_limit)
        cls = classify_staged_questions(limit=classify_limit, use_llm=use_llm)
        st = build_status_report()
        summary = {
            "catalog": cat,
            "radar": rad,
            "collect": {"attempted": col["attempted_targets"], "collected": col["exams_collected"], "manual_needed": col["manual_needed"]},
            "classify": cls,
            "ready_to_upload_questions": st["ready_to_upload"]["total_questions"],
            "ready_for_commentary_questions": st["commentary_readiness_alert"]["total_ready_for_commentary"],
        }
        conn = get_conn()
        finish_run(conn, run_id, "completed", summary)
        conn.close()
        return summary
    except Exception as exc:
        conn = get_conn()
        finish_run(conn, run_id, "failed", {"error": str(exc)})
        conn.close()
        raise


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(prog="live_exams", description="Banco Residência — Motor de Banco Vivo de Provas")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("sync-catalog", help="Indexar provas e instituições existentes na SSOT")

    p_rad = sub.add_parser("radar", help="Varrer Medway, Estratégia MED e MedEvo e atualizar calendário/lacunas")
    p_rad.add_argument("--since", default=DEFAULT_BACKFILL_START, help="Data inicial (YYYY-MM-DD)")
    p_rad.add_argument("--estrategia-pages", type=int, default=8)
    p_rad.add_argument("--medevo-details", type=int, default=35)

    p_col = sub.add_parser("collect", help="Coletar PDFs oficiais e gabaritos para alvos vencidos")
    p_col.add_argument("--limit", type=int, default=10)
    p_col.add_argument("--target", default=None)

    p_ing = sub.add_parser("ingest-local", help="Ingerir PDF de prova + gabarito baixados manualmente")
    p_ing.add_argument("--target-key", required=True)
    p_ing.add_argument("--exam-pdf", required=True)
    p_ing.add_argument("--gabarito-pdf", default=None)
    p_ing.add_argument("--gabarito-status", choices=["preliminar", "definitivo"], default="preliminar")
    p_ing.add_argument("--booklet", default="UNICO")
    p_ing.add_argument("--programa-rplus", default="")

    p_cls = sub.add_parser("classify", help="Classificar taxonomia (Gemini + Hydrogen LOW), dificuldade e dedup")
    p_cls.add_argument("--limit", type=int, default=200)
    p_cls.add_argument("--target", default=None)
    p_cls.add_argument("--no-llm", action="store_true")

    sub.add_parser("status", help="Gerar relatório executivo do staging e alertas")

    p_cyc = sub.add_parser("run-cycle", help="Executar ciclo completo (sem subir ao Supabase nem gerar comentários)")
    p_cyc.add_argument("--since", default=DEFAULT_BACKFILL_START)
    p_cyc.add_argument("--collect-limit", type=int, default=10)
    p_cyc.add_argument("--classify-limit", type=int, default=200)
    p_cyc.add_argument("--no-llm", action="store_true")

    p_pub = sub.add_parser("publish", help="Subir provas prontas + official_exams para o Supabase")
    p_pub.add_argument("--confirm-upload", action="store_true", help="Obrigatório para efetivar envio ao Supabase")
    p_pub.add_argument("--target", default=None)

    p_com = sub.add_parser("produce-commentaries", help="Produzir comentários com Hydrogen MEDIUM (gabarito definitivo)")
    p_com.add_argument("--confirm", action="store_true", help="Obrigatório para iniciar chamadas LLM")
    p_com.add_argument("--limit", type=int, default=50)
    p_com.add_argument("--target", default=None)

    p_sch = sub.add_parser("schedule", help="Gerenciar tarefa agendada de 30 em 30 dias no Windows")
    p_sch.add_argument("action", choices=["install", "status", "uninstall"])
    p_sch.add_argument("--time", default="03:00")
    p_sch.add_argument("--days", type=int, default=30)

    args = parser.parse_args(argv)

    if args.cmd == "sync-catalog":
        res = sync_bank_catalog()
    elif args.cmd == "radar":
        res = run_radar(
            since_date=args.since,
            max_estrategia_pages=args.estrategia_pages,
            medevo_detail_limit=args.medevo_details,
        )
    elif args.cmd == "collect":
        res = collect_due_targets(limit=args.limit, target_filter=args.target)
    elif args.cmd == "ingest-local":
        res = stage_extracted_exam(
            target_key=args.target_key,
            exam_pdf=Path(args.exam_pdf),
            gabarito_pdf=Path(args.gabarito_pdf) if args.gabarito_pdf else None,
            gabarito_status=args.gabarito_status,
            booklet_label=args.booklet,
            programa_rplus=args.programa_rplus,
        )
    elif args.cmd == "classify":
        res = classify_staged_questions(limit=args.limit, target_key=args.target, use_llm=not args.no_llm)
    elif args.cmd == "status":
        res = build_status_report()
    elif args.cmd == "run-cycle":
        res = run_cycle(
            since_date=args.since,
            collect_limit=args.collect_limit,
            classify_limit=args.classify_limit,
            use_llm=not args.no_llm,
        )
    elif args.cmd == "publish":
        res = publish_staged(confirm_upload=args.confirm_upload, target_key=args.target)
    elif args.cmd == "produce-commentaries":
        res = produce_commentaries(confirm=args.confirm, limit=args.limit, target_key=args.target)
    elif args.cmd == "schedule":
        if args.action == "install":
            res = install_schedule(start_time=args.time, interval_days=args.days)
        elif args.action == "status":
            res = query_schedule()
        else:
            res = uninstall_schedule()
    else:
        raise ValueError(f"Comando desconhecido: {args.cmd}")

    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
