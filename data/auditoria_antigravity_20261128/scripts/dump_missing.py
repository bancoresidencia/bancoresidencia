import json

with open('decisoes_4004.jsonl', encoding='utf-8') as f:
    dec = {json.loads(l)['id'] for l in f if l.strip()}
with open('eligible_4004_candidates.jsonl', encoding='utf-8') as f:
    cand = [json.loads(l) for l in f if l.strip()]

missing = [(i, c) for i, c in enumerate(cand) if c['id'] not in dec]
for b in range(0, len(missing), 60):
    fn = f'batches/miss_{b//60 + 1:02d}.txt'
    with open(fn, 'w', encoding='utf-8') as out:
        for i, c in missing[b:b+60]:
            c5 = ' || '.join(f'{k+1}:{p}' for k, p in enumerate(c.get('candidates_top10', [])[:5]))
            stmt = c.get('statement', '').replace('\n', ' ')[:300]
            out.write(f"=== #{i} ID={c['id']} ===\n")
            out.write(f"S: {stmt}\n")
            out.write(f"BKP: {c.get('backup_path', '')}\n")
            out.write(f"SUP: {c.get('supabase_path', '')}\n")
            out.write(f"C5: {c5}\n")
print(f"Dumped {len(missing)} missing items into {(len(missing)+59)//60} batches.")
