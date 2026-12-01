import hashlib
import html
import json
import os
import re
import sqlite3
import time
from collections import Counter

BACKUP_DB = "C:/bancoresidencia/bancoresidencia/data/questoes_132k_backup_20261108.db"
DIRETO_DB = "C:/Users/cnath/Documents/Codex/2026-11-27/es/work/questions_direto.sqlite"
TREE_JSON = "C:/Users/cnath/Documents/Codex/2026-11-27/es/work/tree.json"
OUT_DIR = "C:/Users/cnath/Documents/Codex/2026-11-27/es/outputs/auditoria_antigravity_20261128"

os.makedirs(OUT_DIR, exist_ok=True)


def norm_text(s: str | None) -> str:
    if not s:
        return ""
    s = html.unescape(str(s))
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def extract_options(raw_opts) -> tuple[list[dict], list[str]]:
    """Extract only letter and text; ignore explanation/is_correct/etc."""
    issues = []
    if raw_opts is None:
        return [], ["NO_OPTIONS"]
    if isinstance(raw_opts, str):
        try:
            parsed = json.loads(raw_opts)
        except Exception:
            return [], ["INVALID_OPTIONS_JSON"]
    elif isinstance(raw_opts, list):
        parsed = raw_opts
    else:
        return [], ["UNKNOWN_OPTIONS_TYPE"]

    cleaned = []
    letters = []
    for item in parsed:
        if not isinstance(item, dict):
            issues.append("NON_DICT_OPTION")
            continue
        letter = str(item.get("letter", "")).strip().upper()
        text = norm_text(item.get("text", ""))
        if not letter:
            issues.append("MISSING_LETTER")
        letters.append(letter)
        cleaned.append({"letter": letter, "text": text})

    if len(letters) != len(set(letters)):
        issues.append("DUPLICATE_LETTER")
    if len(cleaned) < 2:
        issues.append("TOO_FEW_OPTIONS")
    return cleaned, issues


def clean_path(parts: list) -> list[str]:
    res = []
    for p in parts:
        if p is None:
            break
        s = str(p).strip()
        if not s or s.lower() in ("null", "none", "n/a"):
            break
        res.append(s)
    return res


def main():
    t0 = time.time()
    con_b = sqlite3.connect(f"file:{BACKUP_DB}?mode=ro", uri=True)
    con_d = sqlite3.connect(f"file:{DIRETO_DB}?mode=ro", uri=True)

    backup_rows = con_b.execute(
        """
        SELECT id, statement, options, images,
               especialidade, tema, foco, subfoco, novo_sub_subfoco
        FROM questions
        """
    ).fetchall()

    direto_map = {}
    for qid, data_str in con_d.execute("SELECT id, data FROM q"):
        direto_map[qid] = data_str

    con_b.close()
    con_d.close()

    stats = Counter()
    eligible = []
    content_hashes = Counter()

    censo_path = os.path.join(OUT_DIR, "censo_identidade.jsonl")
    with open(censo_path, "w", encoding="utf-8") as out_f:
        for row in backup_rows:
            qid, b_stmt, b_opts_raw, b_imgs, b_esp, b_tema, b_foco, b_sub, b_subsub = row
            stats["backup_total"] += 1

            if qid not in direto_map:
                stats["not_in_direto"] += 1
                out_f.write(json.dumps({"id": qid, "status": "FORA_ESCOPO_NAO_DIRETO"}, ensure_ascii=False) + "\n")
                continue

            stats["in_both_backup_and_direto"] += 1
            d_obj = json.loads(direto_map[qid])

            b_stmt_n = norm_text(b_stmt)
            d_stmt_n = norm_text(d_obj.get("statement"))

            b_opts, b_opt_issues = extract_options(b_opts_raw)
            d_opts, d_opt_issues = extract_options(d_obj.get("options"))

            b_path = clean_path([b_esp, b_tema, b_foco, b_sub, b_subsub])
            d_path = clean_path([
                d_obj.get("especialidade"),
                d_obj.get("tema"),
                d_obj.get("foco"),
                d_obj.get("subfoco"),
                d_obj.get("sub_subfoco"),
            ])

            has_img = bool(b_imgs and str(b_imgs).strip() not in ("", "[]", "null", "None")) or bool(
                d_obj.get("images") and str(d_obj.get("images")).strip() not in ("", "[]", "null", "None")
            )

            # Identity check
            b_opt_map = [(o["letter"], o["text"]) for o in b_opts]
            d_opt_map = [(o["letter"], o["text"]) for o in d_opts]

            if not d_stmt_n or not d_opts:
                status = "PENDENTE_IDENTIDADE"
                reason = "empty_statement_or_options"
            elif b_stmt_n != d_stmt_n or b_opt_map != d_opt_map:
                status = "SEM_CLASSIFICAR_DIVERGENCIA"
                reason = "statement_diff" if b_stmt_n != d_stmt_n else "options_diff"
            elif b_opt_issues or d_opt_issues:
                status = "PENDENTE_IDENTIDADE"
                reason = ",".join(sorted(set(b_opt_issues + d_opt_issues)))
            else:
                status = "ELEGIVEL"
                reason = "exact_match"

            stats[f"status_{status}"] += 1
            if has_img:
                stats["has_images_flag"] += 1

            c_hash = hashlib.sha256(
                json.dumps({"s": d_stmt_n, "o": d_opt_map}, ensure_ascii=False).encode("utf-8")
            ).hexdigest()[:16]
            if status == "ELEGIVEL":
                content_hashes[c_hash] += 1

            rec = {
                "id": qid,
                "status": status,
                "reason": reason,
                "has_img": has_img,
                "content_hash": c_hash,
                "backup_path": b_path,
                "supabase_path": d_path,
            }
            out_f.write(json.dumps(rec, ensure_ascii=False) + "\n")

            if status == "ELEGIVEL":
                is_tax_diff = b_path[:4] != d_path[:4]
                missing_5th = len(d_path) < 5
                is_hard = (is_tax_diff or missing_5th) and not has_img
                eligible.append({
                    "id": qid,
                    "source": "questions_direto.sqlite",
                    "status": status,
                    "has_img": has_img,
                    "content_hash": c_hash,
                    "statement": d_stmt_n,
                    "options": d_opts,
                    "backup_path": b_path,
                    "supabase_path": d_path,
                    "is_tax_diff": is_tax_diff,
                    "missing_5th": missing_5th,
                    "is_hard": is_hard,
                    "id_hash": hashlib.sha256(str(qid).encode("utf-8")).hexdigest(),
                })

    # Reproducible pilot selection: 60 by id_hash, 40 distinct hard cases (preferring no image, tax_diff)
    eligible.sort(key=lambda x: x["id_hash"])
    pilot_60 = eligible[:60]
    used_ids = {x["id"] for x in pilot_60}
    used_content = {x["content_hash"] for x in pilot_60}

    hard_pool = [
        x for x in eligible
        if x["id"] not in used_ids
        and x["content_hash"] not in used_content
        and x["is_tax_diff"]
        and not x["has_img"]
    ]
    hard_pool.sort(key=lambda x: hashlib.sha256(f"hard:{x['id']}".encode("utf-8")).hexdigest())
    pilot_40 = []
    for x in hard_pool:
        if x["content_hash"] in used_content:
            continue
        pilot_40.append(x)
        used_content.add(x["content_hash"])
        if len(pilot_40) == 40:
            break

    pilot = []
    for x in pilot_60:
        x["pilot_group"] = "hash_60"
        pilot.append(x)
    for x in pilot_40:
        x["pilot_group"] = "hard_40"
        pilot.append(x)

    pilot_path = os.path.join(OUT_DIR, "pilot_100.json")
    with open(pilot_path, "w", encoding="utf-8") as pf:
        json.dump(pilot, pf, ensure_ascii=False, indent=2)

    summary = {
        "elapsed_sec": round(time.time() - t0, 2),
        "stats": dict(stats),
        "distinct_eligible_contents": len(content_hashes),
        "pilot_total": len(pilot),
        "pilot_60_hash": len(pilot_60),
        "pilot_40_hard": len(pilot_40),
        "pilot_selection_seed": "sha256(id) for 60; sha256('hard:'+id) with is_tax_diff=True and has_img=False and distinct content_hash for 40",
    }
    with open(os.path.join(OUT_DIR, "censo_summary.json"), "w", encoding="utf-8") as sf:
        json.dump(summary, sf, ensure_ascii=False, indent=2)

    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
