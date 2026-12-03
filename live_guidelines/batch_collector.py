"""Resumable batch runner to resolve and collect all P0, P1, and P2 official guidelines into local staging."""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any

from .collector import collect_single_guideline
from .config import REPORTS_DIR, ensure_dirs
from .db import finish_run, get_conn, start_run, utc_now_iso
from .official_resolver import resolve_from_supabase_references, resolve_via_europepmc
from .translator import build_ptbr_guideline_json


def run_all_priorities(
    priorities: tuple[str, ...] = ("P0", "P1", "P2"),
    translate_en: bool = True,
    skip_resolve: bool = False,
    trust_verified: bool = False,
) -> dict[str, Any]:
    ensure_dirs()
    conn = get_conn()
    run_id = start_run(conn, "batch_collect_p0_p1_p2")

    # 1. Re-queue any PMC URLs that previously hit NCBI HTML 403 so they now use official Europe PMC fullTextXML API
    cur = conn.execute(
        """
        UPDATE official_guidelines_catalog
        SET pipeline_status = 'discovered', notes = 'Reenfileirada para API oficial Europe PMC fullTextXML', updated_at = ?
        WHERE pipeline_status = 'paywall_manual' AND official_document_url LIKE '%PMC%'
        """,
        (utc_now_iso(),),
    )
    requeued_pmc = cur.rowcount
    conn.commit()
    conn.close()
    print(f"[INIT] Reenfileiradas {requeued_pmc} diretrizes PMC para API oficial Europe PMC.", flush=True)

    # 2. Resolve official URLs/DOIs across all requested priorities (unless already resolved by official_discovery)
    ref_res: dict[str, Any] = {"skipped": True}
    epmc_summary: dict[str, Any] = {"skipped": True}
    if not skip_resolve:
        ref_res = resolve_from_supabase_references(min_year=2023)
        print(f"[RESOLVE REFS] {json.dumps(ref_res, ensure_ascii=False)}", flush=True)

        epmc_summary = {}
        for prio in priorities:
            r = resolve_via_europepmc(priority=prio, limit=50)
            epmc_summary[prio] = r
            print(f"[RESOLVE EPMC {prio}] {json.dumps(r, ensure_ascii=False)}", flush=True)

    # 3. Collect all `discovered` guidelines in priority order P0 -> P1 -> P2
    per_priority: dict[str, dict[str, int]] = {}
    for prio in priorities:
        conn = get_conn()
        targets = [
            r["checklist_id"]
            for r in conn.execute(
                """
                SELECT checklist_id FROM official_guidelines_catalog
                WHERE priority = ? AND pipeline_status = 'discovered' AND official_document_url IS NOT NULL
                ORDER BY checklist_id ASC
                """,
                (prio,),
            ).fetchall()
        ]
        conn.close()

        counts = {"attempted": len(targets), "ready_to_upload": 0, "paywall_manual": 0, "rejected_mismatch": 0, "other": 0}
        print(f"\n--- COLETANDO {prio}: {len(targets)} diretrizes com URL oficial ---", flush=True)
        for cid in targets:
            # First extract integrally (fast & resilient); translate EN -> pt-BR right after if requested
            res = collect_single_guideline(cid, use_llm_translation=False, trust_verified_url=trust_verified)
            st = res.get("status", "other")
            if st == "ready_to_upload":
                counts["ready_to_upload"] += 1
                print(
                    f"  [OK] {cid}: {res.get('sections')} sec | {res.get('tables')} tab | "
                    f"{res.get('images_webp')} webp | {res.get('chunks')} chunks | pdf={bool(res.get('local_pdf_path'))}",
                    flush=True,
                )
            elif st == "paywall_manual":
                counts["paywall_manual"] += 1
                print(f"  [MANUAL] {cid}: {res.get('reason')} ({res.get('url', '')[:70]})", flush=True)
            elif st == "rejected_topic_mismatch":
                counts["rejected_mismatch"] += 1
                print(f"  [MISMATCH] {cid}: URL rejeitada ({res.get('url', '')[:70]})", flush=True)
            else:
                counts["other"] += 1
                print(f"  [OTHER] {cid}: {st}", flush=True)
        per_priority[prio] = counts

    # 4. High-reliability pt-BR translation pass for collected international guidelines (en -> pt-BR via Hydrogen MEDIUM)
    translated_en = 0
    if translate_en:
        conn = get_conn()
        en_rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, checklist_id, local_original_json_path, local_ptbr_json_path
                FROM official_guidelines_catalog
                WHERE pipeline_status = 'ready_to_upload' AND original_language != 'pt-BR'
                ORDER BY priority ASC, checklist_id ASC
                """
            ).fetchall()
        ]
        conn.close()
        print(f"\n--- TRADUÇÃO MÉDICA PT-BR (Hydrogen MEDIUM): {len(en_rows)} diretrizes internacionais ---", flush=True)
        for r in en_rows:
            pt_path = Path(r["local_ptbr_json_path"]) if r.get("local_ptbr_json_path") else None
            if pt_path and pt_path.exists():
                cur_pt = json.loads(pt_path.read_text(encoding="utf-8"))
                if (cur_pt.get("translation_info") or {}).get("fidelity_verified"):
                    continue
            orig = json.loads(Path(r["local_original_json_path"]).read_text(encoding="utf-8"))
            t0 = time.time()
            try:
                tr = build_ptbr_guideline_json(orig, use_llm=True, max_sections_llm=25)
                conn = get_conn()
                conn.execute(
                    "UPDATE official_guidelines_catalog SET title_ptbr = COALESCE(?, title_ptbr), local_ptbr_json_path = ?, updated_at = ? WHERE id = ?",
                    (tr.get("title_ptbr"), tr["local_ptbr_json_path"], utc_now_iso(), r["id"]),
                )
                conn.commit()
                conn.close()
                translated_en += 1
                print(f"  [PT-BR OK] {r['checklist_id']} ({tr['translated_sections']} seções em {time.time()-t0:.1f}s)", flush=True)
            except Exception as exc:
                print(f"  [PT-BR WARN] {r['checklist_id']}: {exc}", flush=True)

    # Final totals
    conn = get_conn()
    final_breakdown = [
        dict(r)
        for r in conn.execute(
            "SELECT priority, pipeline_status, COUNT(*) AS cnt FROM official_guidelines_catalog GROUP BY priority, pipeline_status ORDER BY priority, pipeline_status"
        )
    ]
    summary = {
        "requeued_pmc": requeued_pmc,
        "resolve_refs": ref_res,
        "resolve_epmc": epmc_summary,
        "collected_by_priority": per_priority,
        "international_translated_ptbr": translated_en,
        "final_breakdown": final_breakdown,
    }
    finish_run(conn, run_id, "completed", summary)
    conn.close()

    (REPORTS_DIR / "latest_batch_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n=== RESUMO FINAL DA COLETA P0/P1/P2 ===", flush=True)
    print(json.dumps(summary, ensure_ascii=False, indent=2), flush=True)
    return summary


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    p.add_argument("--no-translate", action="store_true")
    p.add_argument("--skip-resolve", action="store_true")
    p.add_argument("--trust-verified", action="store_true")
    p.add_argument("--priorities", default="P0,P1,P2")
    args = p.parse_args()
    prios = tuple(x.strip() for x in args.priorities.split(",") if x.strip())
    run_all_priorities(
        priorities=prios,
        translate_en=not args.no_translate,
        skip_resolve=args.skip_resolve,
        trust_verified=args.trust_verified,
    )
