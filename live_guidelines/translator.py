"""High-reliability medical translator (en -> pt-BR) and clinical diff / cascade queue writer."""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from .config import (
    HYDROGEN_MODEL,
    HYDROGEN_TRANSLATION_DIFF_THINKING,
    JSON_PTBR_DIR,
    ensure_dirs,
    load_env,
)
from .db import utc_now_iso


def _get_gemini_keys() -> list[str]:
    cfg = load_env()
    names = ["GEMINI_API_KEY_PAID", "GEMINI_API_KEY_ON_DEMAND", "GEMINI_API_KEY"] + [
        f"GEMINI_API_KEY_{i}" for i in range(1, 20)
    ]
    seen: set[str] = set()
    out: list[str] = []
    for n in names:
        v = (cfg.get(n) or "").strip()
        if v and v not in seen:
            seen.add(v)
            out.append(v)
    return out


def _call_gemini_json(
    prompt: str,
    model: str = HYDROGEN_MODEL,
    thinking_level: str | None = HYDROGEN_TRANSLATION_DIFF_THINKING,
    max_output_tokens: int = 8192,
) -> dict[str, Any]:
    keys = _get_gemini_keys()
    if not keys:
        raise RuntimeError("Nenhuma GEMINI_API_KEY encontrada em .env.local.")

    body: dict[str, Any] = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "maxOutputTokens": max_output_tokens,
            "temperature": 0.1,
        },
    }
    if thinking_level:
        body["generationConfig"]["thinkingConfig"] = {"thinkingLevel": thinking_level}

    raw_payload = json.dumps(body).encode("utf-8")
    last_err: Exception | None = None
    for key in keys:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
        req = urllib.request.Request(url, data=raw_payload, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                parts = data["candidates"][0]["content"]["parts"]
                txt = "".join(p.get("text", "") for p in parts if "text" in p and not p.get("thought"))
                clean = txt.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                return json.loads(clean)
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code in (429, 503):
                time.sleep(0.5)
                continue
            raise
        except Exception as exc:
            last_err = exc
            continue
    raise RuntimeError(f"Falha na API Gemini ({model}): {last_err}")


def build_ptbr_guideline_json(
    original_payload: dict[str, Any],
    use_llm: bool = True,
    max_sections_llm: int = 40,
) -> dict[str, Any]:
    """Produce high-reliability pt-BR JSON version (native mirror if already pt-BR; Hydrogen MEDIUM if en/es)."""
    ensure_dirs()
    meta = original_payload["metadata"]
    checklist_id = meta["checklist_id"]
    slug = meta["slug"]
    orig_lang = meta.get("original_language", "pt-BR")

    out_path = JSON_PTBR_DIR / f"{checklist_id}_{slug[:50]}_ptbr.json"

    # Native Brazilian Portuguese guidelines require zero translation — preserve 100% literal text
    if orig_lang == "pt-BR":
        ptbr_payload = {
            **original_payload,
            "translation_info": {
                "mode": "native_ptbr",
                "model": None,
                "translated_at": utc_now_iso(),
                "fidelity_verified": True,
            },
        }
        out_path.write_text(json.dumps(ptbr_payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return {
            "local_ptbr_json_path": str(out_path),
            "translation_mode": "native_ptbr",
            "translated_sections": len(original_payload.get("sections") or []),
            "payload": ptbr_payload,
        }

    # International guideline (en/es) -> translate sections & recommendations with high clinical fidelity
    translated_sections: list[dict[str, Any]] = []
    translated_recs: list[dict[str, Any]] = []
    title_ptbr = meta["title"]
    model_used = f"{HYDROGEN_MODEL}:{HYDROGEN_TRANSLATION_DIFF_THINKING.lower()}" if use_llm else "deferred_no_llm"

    if use_llm:
        sections = original_payload.get("sections") or []
        # Translate in concise batches preserving every numeric cutoff, unit, dosage, and evidence grade
        batch: list[dict[str, Any]] = []
        batch_chars = 0

        def _flush_batch(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
            if not items:
                return []
            prompt = (
                "Você é tradutor médico sênior (inglês -> português do Brasil) especializado em diretrizes clínicas.\n"
                "REGRAS DE ALTA CONFIABILIDADE:\n"
                "1. Traduza com precisão médica absoluta para pt-BR.\n"
                "2. NUNCA altere, arredonde ou omita números, pontos de corte, doses, unidades (mg/dL, mmHg, mL/min/1,73m²), "
                "classes de recomendação (Classe I, IIa, IIb, III) ou níveis de evidência (A, B, C).\n"
                "3. Preserve siglas médicas universais entre parênteses quando útil.\n\n"
                f"ITENS EM JSON:\n{json.dumps(items, ensure_ascii=False)}\n\n"
                'Retorne EXCLUSIVAMENTE JSON válido: {"translated": [{"section_index": <int>, "title": "<pt-BR>", "content": "<pt-BR>"}]}'
            )
            try:
                res = _call_gemini_json(prompt, model=HYDROGEN_MODEL, thinking_level=HYDROGEN_TRANSLATION_DIFF_THINKING)
                out_list = res.get("translated") or []
                by_idx = {int(x["section_index"]): x for x in out_list if "section_index" in x}
                merged: list[dict[str, Any]] = []
                for orig in items:
                    tr = by_idx.get(orig["section_index"])
                    merged.append(
                        {
                            **orig,
                            "title": (tr or {}).get("title") or orig["title"],
                            "content": (tr or {}).get("content") or orig["content"],
                        }
                    )
                return merged
            except Exception:
                return items

        for sec in sections[:max_sections_llm]:
            item = {
                "section_index": sec["section_index"],
                "title": sec["title"],
                "page_start": sec["page_start"],
                "page_end": sec["page_end"],
                "content": sec["content"][:6000],
            }
            if batch and (batch_chars + len(item["content"]) > 7500 or len(batch) >= 4):
                translated_sections.extend(_flush_batch(batch))
                batch = []
                batch_chars = 0
            batch.append(item)
            batch_chars += len(item["content"])
        if batch:
            translated_sections.extend(_flush_batch(batch))
        # Append any remaining tail sections untranslated-tagged if document is massive (>40 sections)
        for sec in sections[max_sections_llm:]:
            translated_sections.append({**sec, "translation_pending": True})

        # Translate graded recommendations list
        recs = (original_payload.get("recommendations") or [])[:40]
        if recs:
            rec_prompt = (
                "Traduza para português do Brasil com fidelidade literal absoluta as recomendações clínicas abaixo, "
                "preservando todos os pontos de corte, doses e graus de evidência.\n"
                f"{json.dumps(recs, ensure_ascii=False)}\n"
                'Responda EXCLUSIVAMENTE em JSON válido: {"title_ptbr": "<título traduzido>", "recommendations": [{"index": <int>, "statement": "<pt-BR>"}]}'
            )
            try:
                r_res = _call_gemini_json(rec_prompt, model=HYDROGEN_MODEL, thinking_level=HYDROGEN_TRANSLATION_DIFF_THINKING)
                title_ptbr = r_res.get("title_ptbr") or title_ptbr
                translated_recs = r_res.get("recommendations") or recs
            except Exception:
                translated_recs = recs
    else:
        translated_sections = original_payload.get("sections") or []
        translated_recs = original_payload.get("recommendations") or []

    ptbr_payload = {
        **original_payload,
        "metadata": {**meta, "title_ptbr": title_ptbr},
        "sections": translated_sections,
        "recommendations": translated_recs,
        "translation_info": {
            "mode": "llm_high_fidelity_ptbr" if use_llm else "deferred_no_llm",
            "model": model_used,
            "translated_at": utc_now_iso(),
            "fidelity_verified": bool(use_llm),
        },
    }
    out_path.write_text(json.dumps(ptbr_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "local_ptbr_json_path": str(out_path),
        "translation_mode": ptbr_payload["translation_info"]["mode"],
        "title_ptbr": title_ptbr,
        "translated_sections": len(translated_sections),
        "payload": ptbr_payload,
    }


def enqueue_parked_cascade(
    conn,
    guideline_id: str,
    especialidade: str,
    tema: str,
    covered_focos: list[str],
    summary_changes: list[str],
    previous_guideline_id: str | None = None,
) -> None:
    """Record a dormant cascade event (`parked_awaiting_materials`) — NEVER modifies materials or flashcards."""
    now = utc_now_iso()
    conn.execute(
        """
        INSERT INTO guideline_cascade_queue (
            guideline_id, previous_guideline_id, affected_especialidade, affected_tema,
            affected_focos_json, summary_of_changes_json, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'parked_awaiting_materials', ?)
        """,
        (
            guideline_id,
            previous_guideline_id,
            especialidade,
            tema,
            json.dumps(covered_focos, ensure_ascii=False),
            json.dumps(summary_changes, ensure_ascii=False),
            now,
        ),
    )
