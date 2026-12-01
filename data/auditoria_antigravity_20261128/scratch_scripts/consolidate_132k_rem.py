"""
Consolida dec_132k_r1_w1.txt, dec_132k_r1_w2.txt, dec_132k_r1_w3.txt
em decisoes_132k.jsonl, validando contra tree_paths_5n.txt.
"""
import glob, json, os

BASE = r'C:\Users\cnath\Documents\Codex\2026-11-27\es\outputs\auditoria_antigravity_20261128'
BATCH_DIR = os.path.join(BASE, 'batches_132k_rem')
TREE_PATHS = os.path.join(BASE, 'tree_paths_5n.txt')
OUT_JSONL = os.path.join(BASE, 'decisoes_132k.jsonl')
DEC_FILES = [
    os.path.join(BASE, 'dec_132k_r1_w1.txt'),
    os.path.join(BASE, 'dec_132k_r1_w2.txt'),
    os.path.join(BASE, 'dec_132k_r1_w3.txt'),
]

with open(TREE_PATHS, encoding='utf-8') as f:
    valid_paths = {l.strip() for l in f if l.strip()}

batch_meta = {}
for bf in sorted(glob.glob(os.path.join(BATCH_DIR, 'b132k_*.txt'))):
    with open(bf, encoding='utf-8') as f:
        cur_sup = ''
        cur_id = None
        cur_top = {}
        for line in f:
            line = line.rstrip('\n')
            if line.startswith('=== GRP SUP='):
                cur_sup = line.split('SUP=', 1)[1].split(' | BKP=', 1)[0].strip()
            elif line.startswith('ID: '):
                cur_id = line[4:].strip()
                cur_top = {}
            elif line.startswith('1: '):
                cur_top['1'] = line[3:].strip()
            elif line.startswith('2: '):
                cur_top['2'] = line[3:].strip()
            elif line.startswith('3: '):
                cur_top['3'] = line[3:].strip()
            elif line == '---' and cur_id:
                batch_meta[cur_id] = {'sup': cur_sup, 'top': cur_top}
                cur_id = None

existing_ids = set()
with open(OUT_JSONL, encoding='utf-8') as f:
    for line in f:
        existing_ids.add(json.loads(line)['id'])

added = 0
counts = {'M': 0, '1': 0, '2': 0, '3': 0, 'O': 0}
invalid = 0

with open(OUT_JSONL, 'a', encoding='utf-8') as out_f:
    for df in DEC_FILES:
        with open(df, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line or '|' not in line:
                    continue
                parts = [p.strip() for p in line.split('|')]
                qid = parts[0]
                code = parts[1].upper()
                if qid in existing_ids or qid not in batch_meta:
                    continue
                meta = batch_meta[qid]
                if code == 'M':
                    tipo = 'MANTER_SUPABASE'
                    caminho = meta['sup']
                    counts['M'] += 1
                elif code in ('1', '2', '3'):
                    tipo = 'OUTRO_CAMINHO_OFICIAL'
                    caminho = meta['top'].get(code, '')
                    counts[code] += 1
                elif code == 'O' and len(parts) >= 3:
                    tipo = 'OUTRO_CAMINHO_OFICIAL'
                    caminho = parts[2]
                    counts['O'] += 1
                else:
                    continue
                if tipo == 'OUTRO_CAMINHO_OFICIAL' and caminho not in valid_paths:
                    invalid += 1
                out_f.write(json.dumps({
                    'id': qid,
                    'tipo': tipo,
                    'caminho': caminho,
                    'sup_original': meta['sup'],
                    'origem': 'auditoria_132k_rem_r1',
                }, ensure_ascii=False) + '\n')
                existing_ids.add(qid)
                added += 1

print(f"Consolidado R1: +{added} | {counts} | invalidos={invalid} | Total decisoes_132k.jsonl={len(existing_ids)}")
