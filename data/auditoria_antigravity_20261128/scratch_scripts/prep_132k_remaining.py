"""
Gera 30 lotes de 30 questoes (= 900 questoes) das questoes restantes de questoes_132k.db
que ainda nao estao em decisoes_132k.jsonl nem em decisoes_2022plus_fora_132k.jsonl,
no formato do PLANO_EXECUCAO_COMPACTO.md (agrupado por SUP/BKP, enunciado completo, GAB, Top-3 BM25).
"""
import json, math, os, re, sqlite3
from collections import Counter, defaultdict

DB_132K = r'C:\bancoresidencia\bancoresidencia\data\questoes_132k.db'
BASE = r'C:\Users\cnath\Documents\Codex\2026-11-27\es\outputs\auditoria_antigravity_20261128'
JSONL_132K = os.path.join(BASE, 'decisoes_132k.jsonl')
JSONL_EXTRA = os.path.join(BASE, 'decisoes_2022plus_fora_132k.jsonl')
TREE_PATHS = os.path.join(BASE, 'tree_paths_5n.txt')
OUT_DIR = os.path.join(BASE, 'batches_132k_rem')

STOPWORDS = {
    'de','da','do','das','dos','a','o','as','os','e','em','no','na','nos','nas',
    'um','uma','uns','umas','para','por','com','sem','sob','sobre','entre','que',
    'se','ao','aos','à','às','é','são','foi','foram','ser','estar','ter','há',
    'mais','menos','muito','pouco','qual','quais','como','quando','onde','não',
    'sim','ou','mas','nem','também','apenas','somente','paciente','anos','idade',
    'sexo','feminino','masculino','apresenta','refere','relata','quadro','clinico',
    'clínico','exame','fisico','físico','alternativa','correta','incorreta','assinale',
}

def tokenize(text):
    return [t for t in re.findall(r'[a-zà-ÿ0-9]+', (text or '').lower()) if len(t) > 2 and t not in STOPWORDS]

# 1. Carregar arvore vigente (5 niveis)
with open(TREE_PATHS, encoding='utf-8') as f:
    paths = [l.strip() for l in f if l.strip()]
N_PATHS = len(paths)
path_tokens = [set(tokenize(p.replace('›', ' '))) for p in paths]
df = Counter()
for toks in path_tokens:
    for t in toks:
        df[t] += 1

def top3_bm25(text):
    q_toks = set(tokenize(text))
    scores = defaultdict(float)
    for t in q_toks:
        if t not in df:
            continue
        idf = math.log((N_PATHS - df[t] + 0.5) / (df[t] + 0.5) + 1.0)
        for idx, ptoks in enumerate(path_tokens):
            if t in ptoks:
                scores[idx] += idf
    ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:3]
    res = [paths[idx] for idx, _ in ranked]
    while len(res) < 3:
        res.append(paths[len(res)])
    return res

# 2. Carregar IDs ja decididos
decididos = set()
for p in (JSONL_132K, JSONL_EXTRA):
    with open(p, encoding='utf-8') as f:
        for line in f:
            decididos.add(json.loads(line)['id'])

# 3. Buscar 900 questoes restantes no DB 132k (priorizando year DESC)
con = sqlite3.connect(DB_132K)
con.row_factory = sqlite3.Row
cur = con.cursor()
rows = cur.execute("""
    SELECT id, statement, options, correct_answer, year, banca,
           especialidade, tema, foco, subfoco, novo_sub_subfoco,
           antigo_tema, antigo_foco, antigo_subfoco
    FROM questions
    ORDER BY year DESC, id ASC
""").fetchall()
con.close()

pending = [r for r in rows if r['id'] not in decididos][:900]
print(f"Selecionadas {len(pending)} questoes pendentes para esta rodada (30 lotes de 30).", flush=True)

os.makedirs(OUT_DIR, exist_ok=True)
# Limpar lotes antigos se houver
for fn in os.listdir(OUT_DIR):
    if fn.startswith('b132k_'):
        os.remove(os.path.join(OUT_DIR, fn))

BATCH_SIZE = 30
for b_idx in range(0, len(pending), BATCH_SIZE):
    chunk = pending[b_idx:b_idx+BATCH_SIZE]
    out_path = os.path.join(OUT_DIR, f"b132k_{(b_idx//BATCH_SIZE)+1:03d}.txt")
    lines = []
    last_grp = None
    for r in chunk:
        sup = ' › '.join(x.strip() for x in [r['especialidade'] or '', r['tema'] or '', r['foco'] or '', r['subfoco'] or '', r['novo_sub_subfoco'] or ''] if x and x.strip())
        bkp = ' › '.join(x.strip() for x in [r['especialidade'] or '', r['antigo_tema'] or '', r['antigo_foco'] or '', r['antigo_subfoco'] or ''] if x and x.strip())
        grp = (sup, bkp)
        if grp != last_grp:
            lines.append(f"=== GRP SUP={sup} | BKP={bkp} ===")
            last_grp = grp

        stmt = (r['statement'] or '').strip().replace('\n', ' ')
        opts = r['options'] or {}
        if isinstance(opts, str):
            try:
                opts = json.loads(opts)
            except Exception:
                opts = {}
        gab = (r['correct_answer'] or '').strip().upper()
        gab_text = ''
        if isinstance(opts, dict):
            gab_text = opts.get(gab, '') or opts.get(gab.lower(), '') or ''
        elif isinstance(opts, list):
            for o in opts:
                if isinstance(o, dict) and str(o.get('letter', '')).upper() == gab:
                    gab_text = o.get('text', '')
                    break

        t3 = top3_bm25(f"{stmt} {gab_text}")
        lines.append(f"ID: {r['id']}")
        lines.append(f"ENUN: {stmt}")
        lines.append(f"GAB ({gab}): {gab_text}")
        lines.append(f"1: {t3[0]}")
        lines.append(f"2: {t3[1]}")
        lines.append(f"3: {t3[2]}")
        lines.append("---")

    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')

print(f"Gerados { (len(pending) + BATCH_SIZE - 1) // BATCH_SIZE } lotes em {OUT_DIR}", flush=True)
