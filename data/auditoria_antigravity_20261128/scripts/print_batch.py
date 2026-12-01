import json, sys, time

CANDS = "C:/Users/cnath/Documents/Codex/2026-11-27/es/outputs/auditoria_antigravity_20261128/pilot_100_candidates.json"
TREE = "C:/Users/cnath/Documents/Codex/2026-11-27/es/work/tree.json"

def print_batch(start, end):
    p = json.load(open(CANDS, encoding="utf-8"))
    print("TS:", round(time.time(), 2))
    for i in range(start, min(end, len(p))):
        q = p[i]
        print(f"=== #{i} ID={q['id']} grp={q['pilot_group']} img={q['has_img']} ===")
        print("STMT:", q["statement"])
        print("OPTS:", " | ".join(f"{o['letter']}) {o['text']}" for o in q["options"]))
        print("BKP:", " > ".join(q["backup_path"]), f"[valid={q['backup_valid_in_tree']}, leaf={q['backup_is_leaf']}]")
        print("SUP:", " > ".join(q["supabase_path"]), f"[valid={q['supabase_valid_in_tree']}, leaf={q['supabase_is_leaf']}]")
        print("TOP10:")
        for c in q["candidates_top20"][:10]:
            print(f"  {c['rank']}. {c['path']}")

def search_tree(query):
    tree = json.load(open(TREE, encoding="utf-8"))
    ql = query.lower()
    hits = []
    for e in tree:
        for t in e.get("temas", []):
            for f in t.get("focos", []):
                for s in f.get("subfocos", []):
                    for ss in s.get("sub_subfocos", []):
                        full = f"{e['especialidade']} > {t['tema']} > {f['foco']} > {s['subfoco']} > {ss}"
                        if ql in full.lower():
                            hits.append(full)
    for h in hits[:30]:
        print(h)

if __name__ == "__main__":
    if sys.argv[1] == "batch":
        print_batch(int(sys.argv[2]), int(sys.argv[3]))
    elif sys.argv[1] == "search":
        search_tree(" ".join(sys.argv[2:]))
