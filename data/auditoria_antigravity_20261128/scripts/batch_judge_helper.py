import csv, json, os, sys, time
from collections import Counter

OUT_DIR = "C:/Users/cnath/Documents/Codex/2026-11-27/es/outputs/auditoria_antigravity_20261128"
CANDS = os.path.join(OUT_DIR, "eligible_4004_candidates.jsonl")
DECS = os.path.join(OUT_DIR, "decisoes_4004.jsonl")
EXCL = os.path.join(OUT_DIR, "excluded_4309.json")
TREE_PATH = "C:/Users/cnath/Documents/Codex/2026-11-27/es/work/tree.json"

def load_tree_sets():
    tree = json.load(open(TREE_PATH, encoding="utf-8"))
    leaves, prefixes = set(), set()
    for e in tree:
        ep = e["especialidade"]
        prefixes.add(ep)
        for t in e.get("temas", []):
            tp = f"{ep} > {t['tema']}"
            prefixes.add(tp)
            for f in t.get("focos", []):
                fp = f"{tp} > {f['foco']}"
                prefixes.add(fp)
                for s in f.get("subfocos", []):
                    sp = f"{fp} > {s['subfoco']}"
                    prefixes.add(sp)
                    for ss in s.get("sub_subfocos", []):
                        full = f"{sp} > {ss}"
                        leaves.add(full)
                        prefixes.add(full)
    return leaves, prefixes

def cmd_print(start, end):
    with open(CANDS, encoding="utf-8") as f:
        for i, line in enumerate(f):
            if i < start: continue
            if i >= end: break
            q = json.loads(line)
            print(f"=== #{i} ID={q['id']} div={q['div_lvl']} img={q['has_img']} ===")
            print("S:", q["statement"][:500])
            print("O:", " | ".join(f"{o['letter']}){o['text'][:80]}" for o in q["options"]))
            print("BKP:", " > ".join(q["backup_path"]))
            print("SUP:", " > ".join(q["supabase_path"]))
            print("C5:", " || ".join(f"{c['rank']}:{c['path']}" for c in q["candidates_top10"][:5]))

def cmd_save(json_file):
    leaves, prefixes = load_tree_sets()
    items = json.load(open(json_file, encoding="utf-8"))
    existing = {}
    if os.path.exists(DECS):
        with open(DECS, encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    d = json.loads(line)
                    existing[d["id"]] = d

    for d in items:
        dec = d["decisao"]
        cam = d["caminho_recomendado"]
        assert dec in ("MANTER_SUPABASE", "USAR_BACKUP_VIGENTE", "OUTRO_CAMINHO_OFICIAL", "PREFIXO_OFICIAL", "INCONCLUSIVO"), f"Bad dec: {dec}"
        assert d["melhor_historico"] in ("backup", "supabase", "empate", "nenhum")
        if dec in ("MANTER_SUPABASE", "USAR_BACKUP_VIGENTE", "OUTRO_CAMINHO_OFICIAL"):
            assert cam in leaves, f"Invalid leaf for {d['id']}: {cam}"
        elif dec == "PREFIXO_OFICIAL":
            assert cam in prefixes and cam not in leaves, f"Invalid prefix for {d['id']}: {cam}"
        elif dec == "INCONCLUSIVO":
            assert cam == ""
        existing[d["id"]] = d

    tmp = DECS + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        for v in existing.values():
            f.write(json.dumps(v, ensure_ascii=False) + "\n")
    os.replace(tmp, DECS)
    print(f"Saved {len(items)} items. Total judged so far: {len(existing)}/4004")

if __name__ == "__main__":
    if sys.argv[1] == "print":
        cmd_print(int(sys.argv[2]), int(sys.argv[3]))
    elif sys.argv[1] == "save":
        cmd_save(sys.argv[2])
