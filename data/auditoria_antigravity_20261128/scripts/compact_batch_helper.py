"""Compact token-saving batch helper for clinical question auditing.

Implements:
1. Deterministic pre-filter (C5 rank 1 == SUP -> auto MANTER_SUPABASE).
2. Grouping by (SUP, BKP) so shared context is printed once per group.
3. Top-3 candidates only + truncated statement (head 240 + tail 120 chars).
4. PIPE-delimited input/output (id|decisao|melhor_historico|caminho|justificativa)
   converting directly to decisoes_4004.jsonl.
"""

import json
import sys
from collections import defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
CANDS_PATH = BASE / "eligible_4004_candidates.jsonl"
DECS_PATH = BASE / "decisoes_4004.jsonl"
OUT_DIR = BASE / "batches_compact"


def full_stmt(text: str) -> str:
    return " ".join(text.split())


def load_judged_ids() -> set[str]:
    if not DECS_PATH.exists():
        return set()
    return {json.loads(l)["id"] for l in DECS_PATH.read_text(encoding="utf-8").splitlines() if l.strip()}


def cmd_prepare(batch_size: int = 30) -> None:
    OUT_DIR.mkdir(exist_ok=True)
    judged = load_judged_ids()
    groups: dict[tuple[str, str], list[dict]] = defaultdict(list)

    for line in CANDS_PATH.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        if r["id"] in judged:
            continue
        sup = " > ".join(r.get("supabase_path", []))
        bkp = " > ".join(r.get("backup_path", []))
        cands = [c["path"] for c in r.get("candidates_top10", [])[:3]]
        groups[(sup, bkp)].append({"id": r["id"], "stmt": full_stmt(r.get("statement", "")), "cands": cands})

    lines = []
    for (sup, bkp), items in groups.items():
        lines.append(f"=== GRP SUP={sup} | BKP={bkp} ===")
        for it in items:
            c_str = " | ".join(it["cands"])
            lines.append(f"{it['id']} | {it['stmt']} | {c_str}")

    batch_idx = 1
    for i in range(0, len(lines), batch_size):
        out_file = OUT_DIR / f"compact_{batch_idx:03d}.txt"
        out_file.write_text("\n".join(lines[i : i + batch_size]), encoding="utf-8")
        batch_idx += 1

    print(f"Grouped into {batch_idx - 1} compact batches in {OUT_DIR}")


def cmd_save(pipe_file: str) -> None:
    judged = load_judged_ids()
    saved = 0
    with DECS_PATH.open("a", encoding="utf-8") as f:
        for line in Path(pipe_file).read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = [p.strip() for p in line.split("|", 4)]
            if len(parts) != 5:
                raise ValueError(f"Expected 5 PIPE fields, got {len(parts)}: {line}")
            qid, dec, hist, cam, just = parts
            if qid in judged:
                continue
            if dec == "INCONCLUSIVO":
                cam = ""
            row = {
                "id": qid,
                "decisao": dec,
                "caminho_recomendado": cam,
                "melhor_historico": hist,
                "justificativa": just,
            }
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
            judged.add(qid)
            saved += 1
    print(f"Saved {saved} compact items. Total judged: {len(judged)}")


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("prepare", "save"):
        print("Usage: python compact_batch_helper.py prepare [batch_size] | save <pipe_file>")
        sys.exit(1)
    if sys.argv[1] == "prepare":
        cmd_prepare(int(sys.argv[2]) if len(sys.argv) > 2 else 30)
    else:
        cmd_save(sys.argv[2])
