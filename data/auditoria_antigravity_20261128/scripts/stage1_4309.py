import csv, json, os, sqlite3, time
from collections import Counter

IDS_CSV = "C:/Users/cnath/Documents/Codex/2026-11-27/es/outputs/ids_4309_antigravity.csv"
OUT_DIR = "C:/Users/cnath/Documents/Codex/2026-11-27/es/outputs/auditoria_antigravity_20261128"
CENSO_JSONL = os.path.join(OUT_DIR, "censo_identidade.jsonl")
DIRETO_DB = "C:/Users/cnath/Documents/Codex/2026-11-27/es/work/questions_direto.sqlite"

import sys
sys.path.append(os.path.join(OUT_DIR, "scripts"))
from stage1_censo import norm_text, extract_options

def main():
    t0 = time.time()
    target = {}
    with open(IDS_CSV, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            target[r["id"].strip()] = r["primeiro_nivel_divergente"].strip()

    censo_map = {}
    with open(CENSO_JSONL, encoding="utf-8") as f:
        for line in f:
            d = json.loads(line)
            if d["id"] in target:
                censo_map[d["id"]] = d

    con_d = sqlite3.connect(f"file:{DIRETO_DB}?mode=ro", uri=True)
    direto_map = {}
    for qid in target:
        row = con_d.execute("SELECT data FROM q WHERE id = ?", (qid,)).fetchone()
        if row:
            direto_map[qid] = json.loads(row[0])
    con_d.close()

    stats = Counter()
    eligible = []
    excluded = []
    for qid, div_lvl in target.items():
        c = censo_map.get(qid)
        if not c:
            stats["missing_in_censo"] += 1
            excluded.append({"id": qid, "div_lvl": div_lvl, "status": "MISSING_IN_CENSO"})
            continue
        stats[f"status_{c['status']}"] += 1
        if c["status"] != "ELEGIVEL":
            excluded.append({
                "id": qid,
                "div_lvl": div_lvl,
                "status": c["status"],
                "reason": c.get("reason", ""),
                "backup_path": c.get("backup_path", []),
                "supabase_path": c.get("supabase_path", []),
            })
            continue
        d_obj = direto_map[qid]
        d_opts, _ = extract_options(d_obj.get("options"))
        eligible.append({
            "id": qid,
            "div_lvl": div_lvl,
            "source": "questions_direto.sqlite",
            "status": c["status"],
            "has_img": c["has_img"],
            "content_hash": c["content_hash"],
            "statement": norm_text(d_obj.get("statement")),
            "options": d_opts,
            "backup_path": c["backup_path"],
            "supabase_path": c["supabase_path"],
        })

    with open(os.path.join(OUT_DIR, "eligible_4309.json"), "w", encoding="utf-8") as f:
        json.dump(eligible, f, ensure_ascii=False)
    with open(os.path.join(OUT_DIR, "excluded_4309.json"), "w", encoding="utf-8") as f:
        json.dump(excluded, f, ensure_ascii=False, indent=2)

    summary = {"elapsed_sec": round(time.time() - t0, 2), "total_target": len(target), "eligible": len(eligible), "excluded": len(excluded), "stats": dict(stats)}
    with open(os.path.join(OUT_DIR, "censo_4309_summary.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)
    print(json.dumps(summary, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
