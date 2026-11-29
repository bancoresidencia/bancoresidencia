"""Gold commentary generator using gemini-4-hydrogen (MEDIUM) — STRICTLY MANUAL TRIGGER ONLY."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from .classifier import call_gemini_json
from .config import HYDROGEN_COMMENTARY_THINKING, HYDROGEN_MODEL, get_gemini_keys
from .db import get_conn, utc_now_iso

COMPETITOR_PATTERNS = [
    (re.compile(r"estrat[ée]gia\s*med", re.I), "Diretriz Clínica Oficial"),
    (re.compile(r"medcurso|medgrupo", re.I), "Referência Médica Oficial"),
    (re.compile(r"medway|medevo|sanar\s*(?:med|flix)?", re.I), "Consenso Clínico"),
]


def sanitize_commentary_text(text: str) -> str:
    clean = re.sub(r"<[^>]+>", "", str(text or "")).strip()
    for rx, repl in COMPETITOR_PATTERNS:
        clean = rx.sub(repl, clean)
    return clean


def check_commentary_readiness(staging_path: Path | None = None) -> dict[str, Any]:
    """Rule #6: Report definitive-key questions ready for commentary WITHOUT starting production."""
    conn = get_conn(staging_path)
    rows = conn.execute(
        """
        SELECT target_key, institution, year, modalidade, COUNT(*) AS ready_count
        FROM staged_questions
        WHERE gabarito_status = 'definitivo'
          AND commentary_status = 'ready_for_commentary'
          AND dedup_status = 'unique'
          AND (commentary IS NULL OR TRIM(commentary) = '')
        GROUP BY target_key, institution, year, modalidade
        ORDER BY year DESC, institution ASC
        """
    ).fetchall()
    conn.close()

    exams = [dict(r) for r in rows]
    total = sum(e["ready_count"] for e in exams)
    return {
        "total_ready_for_commentary": total,
        "model": f"{HYDROGEN_MODEL} (thinkingLevel: {HYDROGEN_COMMENTARY_THINKING})",
        "exams": exams,
        "manual_command": "python -m live_exams produce-commentaries --confirm",
    }


def produce_commentaries(
    confirm: bool = False,
    limit: int = 50,
    target_key: str | None = None,
    staging_path: Path | None = None,
) -> dict[str, Any]:
    """Generate gold commentaries ONLY when confirm=True, strictly for definitive-key questions."""
    readiness = check_commentary_readiness(staging_path)
    if not confirm:
        return {
            "executed": False,
            "message": (
                "Produção de comentários NÃO iniciada automaticamente (exige seu comando explícito com --confirm)."
            ),
            **readiness,
        }

    api_keys = get_gemini_keys(prefer_paid=True)
    if not api_keys:
        raise RuntimeError("Nenhuma GEMINI_API_KEY configurada no .env.local.")

    conn = get_conn(staging_path)
    sql = """
        SELECT * FROM staged_questions
        WHERE gabarito_status = 'definitivo'
          AND commentary_status = 'ready_for_commentary'
          AND dedup_status = 'unique'
          AND (commentary IS NULL OR TRIM(commentary) = '')
    """
    params: list[Any] = []
    if target_key:
        sql += " AND target_key = ?"
        params.append(target_key)
    sql += " ORDER BY year DESC, numero_questao ASC LIMIT ?"
    params.append(limit)

    rows = conn.execute(sql, params).fetchall()
    now = utc_now_iso()
    produced = 0
    failed = 0

    for r in rows:
        q = dict(r)
        opts = json.loads(q["options"] or "[]")
        opts_txt = "\n".join(f"{o.get('letter')}) {o.get('text')}" for o in opts)
        prompt = (
            "Você é preceptor sênior do Banco Residência (protocolo professor-questoes-medicas).\n"
            "Produza comentário padrão-ouro em pt-BR, rigorosamente alinhado às diretrizes oficiais brasileiras/internacionais.\n"
            "REGRAS OBRIGATÓRIAS:\n"
            "1. Justifique TODAS as alternativas destacando em **negrito** o ponto exato de erro ou acerto.\n"
            "2. Inclua síntese clínica objetiva, 'Armadilha da Questão:' e 'Take-Home Message:'.\n"
            "3. Zero HTML e zero menção a cursinhos comerciais.\n\n"
            f"Instituição/Ano: {q['institution']} ({q['year']}) — {q['modalidade']}\n"
            f"Taxonomia: {q.get('especialidade')} > {q.get('tema')} > {q.get('foco')}\n"
            f"Gabarito definitivo: {q.get('correct_answer')}{' (ANULADA)' if q.get('is_anulada') else ''}\n\n"
            f"ENUNCIADO:\n{q['statement']}\n\n"
            f"ALTERNATIVAS:\n{opts_txt}\n\n"
            'Retorne EXCLUSIVAMENTE JSON válido: {"finalCommentary": "<texto completo>", "optionExplanations": {"A": "...", "B": "..."}}'
        )
        try:
            res = call_gemini_json(
                prompt,
                model=HYDROGEN_MODEL,
                api_keys=api_keys,
                thinking_level=HYDROGEN_COMMENTARY_THINKING,
                max_output_tokens=3000,
            )
            comm = sanitize_commentary_text(res.get("finalCommentary") or "")
            expl_map = res.get("optionExplanations") or {}
            for opt in opts:
                ltr = str(opt.get("letter", "")).upper()
                if ltr in expl_map:
                    opt["explanation"] = sanitize_commentary_text(expl_map[ltr])
            if len(comm) < 80:
                failed += 1
                continue

            conn.execute(
                """
                UPDATE staged_questions
                SET commentary = ?,
                    options = ?,
                    commentary_tier = 'ouro_hydrogen_medium',
                    commentary_status = 'commented',
                    updated_at = ?
                WHERE id = ?
                """,
                (comm, json.dumps(opts, ensure_ascii=False), now, q["id"]),
            )
            conn.commit()
            produced += 1
        except Exception:
            failed += 1

    conn.close()
    return {
        "executed": True,
        "model": f"{HYDROGEN_MODEL} ({HYDROGEN_COMMENTARY_THINKING})",
        "produced": produced,
        "failed": failed,
    }
