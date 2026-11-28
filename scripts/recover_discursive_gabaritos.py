#!/usr/bin/env python3
"""
Recovers official textual answer keys (`correct_answer`) for discursive questions
from the original expansion tables in `supabase_tables.db` into `questions_curated_staging`
(SSOT) and syncs them to Supabase canonical tables (`questions_direto`, `questions_rplus`,
`questions_revalida`) using `SUPABASE_SECRET_KEY`.
"""

import argparse
import json
import os
import re
import sqlite3
import urllib.error
import urllib.request

DB_PATH = 'data/supabase_tables/supabase_tables.db'

UNAVAILABLE_EXACT = {
    'resposta',
    'resposta:',
    'sem gabarito',
    'sem gabarito.',
    'gabarito não disponibilizado',
    'gabarito nao disponibilizado',
    'padrão de resposta não disponível',
    'padrao de resposta nao disponivel',
}

UNAVAILABLE_SUBSTRINGS = (
    'não disponibilizado pela banca',
    'nao disponibilizado pela banca',
    'padrão de resposta não disponível',
    'padrao de resposta nao disponivel',
    'gabarito não disponível',
    'gabarito nao disponivel',
)

ANNULLED_EXACT = {'anulada', 'anulada.', 'questão anulada', 'questao anulada'}

PREFIX_RE = re.compile(
    r'^(?:GABARITO(?:\s+OFICIAL)?(?:\s+(?:UNIFESP|USP-SP|USP|UNICAMP|SUS-BA|SUS\s*-\s*BA|UNESP|FAMEMA|IAMSPE))?\s*:\s*|RESPOSTA(?:\s+ESPERADA)?\s*:\s*)',
    re.IGNORECASE,
)


def load_env(path: str = '.env.local') -> dict[str, str]:
    env: dict[str, str] = {}
    if not os.path.exists(path):
        return env
    with open(path, 'r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            k, v = line.split('=', 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def clean_official_answer(raw_text: str, is_anulada: bool) -> tuple[str, bool]:
    txt = (raw_text or '').strip()
    low = txt.lower()

    if is_anulada or low in ANNULLED_EXACT or re.search(r'gabarito\s+p[oó]s[-\s]*(?:unifesp|oficial)?\s*:\s*anulada\.?$', low) or re.match(r'^gabarito\s+oficial\s+(?:unifesp\s*)?:\s*anulada\.?$', low):
        return 'ANULADA', True

    if not txt or low in UNAVAILABLE_EXACT or any(sub in low for sub in UNAVAILABLE_SUBSTRINGS):
        return '', False

    cleaned = PREFIX_RE.sub('', txt).strip()
    if cleaned.lower() in ANNULLED_EXACT:
        return 'ANULADA', True
    if not cleaned or cleaned.lower() in UNAVAILABLE_EXACT:
        return '', False
    return cleaned, False


def target_supabase_table(modalidade: str) -> str | None:
    m = (modalidade or '').strip()
    if m in ('Acesso Direto', 'Residência Médica'):
        return 'questions_direto'
    if m == 'R+':
        return 'questions_rplus'
    if m == 'Revalida':
        return 'questions_revalida'
    if m == 'Título de Especialista':
        return 'questions_titulo'
    return None


def patch_supabase(url: str, key: str, table: str, clean_id: str, payload: dict, max_retries: int = 4) -> tuple[bool, str]:
    import time
    for attempt in range(1, max_retries + 1):
        req = urllib.request.Request(
            f'{url}/rest/v1/{table}?id=eq.{urllib.parse.quote(clean_id)}',
            data=json.dumps(payload).encode('utf-8'),
            method='PATCH',
            headers={
                'apikey': key,
                'Authorization': f'Bearer {key}',
                'Content-Type': 'application/json',
                'Prefer': 'return=minimal',
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                if 200 <= resp.status < 300:
                    return True, ''
        except urllib.error.HTTPError as e:
            msg = f'HTTP {e.code}: {e.read().decode("utf-8", errors="ignore")[:120]}'
            if attempt == max_retries:
                return False, msg
        except Exception as e:
            if attempt == max_retries:
                return False, str(e)
        time.sleep(0.5 * attempt)
    return False, 'max retries exceeded'


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--apply', action='store_true', help='Apply updates to SQLite SSOT')
    parser.add_argument('--sync-supabase', action='store_true', help='Sync updates to live Supabase')
    parser.add_argument('--force-sync-all', action='store_true', help='Sync all SSOT discursive rows to Supabase even if SSOT already updated')
    args = parser.parse_args()

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    ssot_rows = cur.execute("""
        SELECT id, code, modalidade, type, is_anulada, correct_answer, commentary
        FROM questions_curated_staging
        WHERE LOWER(TRIM(COALESCE(type,''))) IN ('discursiva', 'dissertativa')
    """).fetchall()

    # Load primary mapping ssot_id -> clean_ids
    mapping: dict[str, list[str]] = {}
    for m in cur.execute("SELECT ssot_id, clean_id FROM ssot_id_mapping WHERE is_primary = 1"):
        mapping.setdefault(m['ssot_id'], []).append(m['clean_id'])

    # Load original options from expansion tables
    orig_texts: dict[str, str] = {}
    for tbl in ('questions_expansion_direto', 'questions_expansion_r_plus', 'questions_expansion_revalida'):
        prefix = tbl + '_'
        for r in cur.execute(f"SELECT id, options FROM {tbl} WHERE options IS NOT NULL AND TRIM(options) NOT IN ('','[]','null')"):
            try:
                opts = json.loads(r['options'])
                if isinstance(opts, list) and len(opts) == 1:
                    first = opts[0]
                    txt = first.get('text', '') if isinstance(first, dict) else str(first)
                    orig_texts[prefix + r['id']] = txt
            except Exception:
                pass

    stats = {
        'total_ssot': len(ssot_rows),
        'recovered_text': 0,
        'annulled': 0,
        'cleared_unavailable': 0,
        'unchanged': 0,
    }
    updates: list[tuple[str, int, str, str, list[str]]] = []

    for row in ssot_rows:
        sid = row['id']
        raw_orig = orig_texts.get(sid, '')
        new_ca, new_anul = clean_official_answer(raw_orig, bool(row['is_anulada']))

        if new_anul:
            stats['annulled'] += 1
        elif new_ca:
            stats['recovered_text'] += 1
        else:
            stats['cleared_unavailable'] += 1

        old_ca = (row['correct_answer'] or '').strip()
        old_anul = int(bool(row['is_anulada']))
        if old_ca != new_ca or old_anul != int(new_anul) or row['type'] != 'Dissertativa' or args.force_sync_all:
            updates.append((new_ca, int(new_anul), sid, row['modalidade'], mapping.get(sid, [])))
        else:
            stats['unchanged'] += 1

    print('=== PLANO DE RESGATE SSOT ===')
    print(json.dumps(stats, indent=2, ensure_ascii=False))
    print(f'Linhas a atualizar na SSOT: {len(updates)}')

    # Show 5 samples of recovered text
    samples = [u for u in updates if u[0] and u[0] != 'ANULADA'][:5]
    for s in samples:
        print(f'  Sample {s[2]} -> CA="{s[0][:120]}" (anul={s[1]}, clean_ids={s[4]})')

    if args.apply:
        cur.executemany(
            "UPDATE questions_curated_staging SET correct_answer = ?, is_anulada = ?, type = 'Dissertativa' WHERE id = ?",
            [(u[0], u[1], u[2]) for u in updates],
        )
        conn.commit()
        print(f'✅ SSOT atualizada: {len(updates)} registros gravados em {DB_PATH}.')

    if args.sync_supabase:
        import urllib.parse
        from concurrent.futures import ThreadPoolExecutor, as_completed

        env = load_env()
        url = env.get('NEXT_PUBLIC_SUPABASE_URL')
        key = env.get('SUPABASE_SECRET_KEY') or env.get('SUPABASE_SERVICE_ROLE_KEY')
        if not url or not key:
            raise SystemExit('❌ NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SECRET_KEY ausentes no .env.local')

        tasks = []
        for new_ca, new_anul, sid, mod, clean_ids in updates:
            tbl = target_supabase_table(mod)
            if not tbl:
                continue
            payload = {
                'correct_answer': new_ca,
                'is_anulada': bool(new_anul),
                'type': 'Dissertativa',
                'has_gabarito': True,
            }
            for cid in clean_ids:
                tasks.append((tbl, cid, payload))

        ok = 0
        fail = 0
        errs = []
        with ThreadPoolExecutor(max_workers=20) as pool:
            futs = [pool.submit(patch_supabase, url, key, t, cid, p) for t, cid, p in tasks]
            for fut in as_completed(futs):
                success, msg = fut.result()
                if success:
                    ok += 1
                else:
                    fail += 1
                    if len(errs) < 10:
                        errs.append(msg)
        print(f'✅ Sync Supabase concluído: {ok} OK | {fail} erros')
        if errs:
            print('Amostra de erros:', errs)

    conn.close()


if __name__ == '__main__':
    main()
