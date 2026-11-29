"""High-precision 5-level taxonomy classifier (Gemini API + Hydrogen LOW), difficulty & deduplication."""

from __future__ import annotations

import collections
import json
import math
import re
import sqlite3
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from .catalog import normalize_key, strip_accents
from .config import (
    GEMINI_SIMPLE_MODELS,
    HYDROGEN_COMPLEX_TAXONOMY_THINKING,
    HYDROGEN_MODEL,
    SSOT_DB_PATH,
    TAXONOMY_PATH,
    get_gemini_keys,
)
from .db import get_conn, utc_now_iso

STOPWORDS = {
    "a", "o", "as", "os", "um", "uma", "de", "do", "da", "dos", "das", "em", "no", "na",
    "nos", "nas", "por", "pelo", "pela", "para", "com", "sem", "sobre", "entre", "ate",
    "apos", "e", "ou", "mas", "que", "se", "como", "quando", "onde", "qual", "quais",
    "este", "esta", "esse", "essa", "seu", "sua", "foi", "sao", "ser", "esta", "tem",
    "pode", "deve", "mais", "menos", "nao", "sim", "ao", "aos", "paciente", "anos",
    "idade", "apresenta", "exame", "fisico", "conduta", "diagnostico", "tratamento",
    "assinale", "alternativa", "correta", "incorreta", "questao", "abaixo", "seguir",
    "quadro", "clinico", "principal", "provavel", "melhor", "adequada", "indicada",
}
TOKEN_RE = re.compile(r"[a-z0-9]{2,}")

IMAGE_TYPE_RULES: list[tuple[str, str]] = [
    (r"\becg\b|eletrocardiogram", "ECG"),
    (r"radiografia|\braio[- ]?x\b|\brx\b", "Radiografia"),
    (r"tomografia|\btc\b", "Tomografia"),
    (r"resson[âa]ncia|\brm\b|\brnm\b", "Ressonância Magnética"),
    (r"ultrassonograf|\busg\b|ecocardiogram", "Ultrassonografia"),
    (r"endoscopi|colonoscopi|broncoscopi", "Endoscopia"),
    (r"les[ãa]o|pele|dermatol|eritema|p[áa]pula|ves[íi]cula|exantema", "Dermatologia/Foto Clínica"),
    (r"l[âa]mina|histol|bi[óo]psia|esfrega[çc]o|hematoscopi|gram", "Microscopia/Patologia"),
    (r"gr[áa]fico|curva|tabela|fluxograma|partograma|cardiotocograf", "Gráfico/Tabela"),
]


def tokenize(text: str) -> list[str]:
    norm = strip_accents(text or "").lower()
    raw = TOKEN_RE.findall(norm)
    return [w for w in raw if w not in STOPWORDS and not (w.isdigit() and len(w) < 4)]


class TaxonomyIndex:
    """In-memory inverted index over the closed 5-level canonical tree (5,116 leaves)."""

    def __init__(self, tree_path: Path | None = None) -> None:
        path = tree_path or TAXONOMY_PATH
        data = json.loads(path.read_text(encoding="utf-8"))
        self.leaves: list[dict[str, Any]] = []
        self.valid_tuples: set[tuple[str, str, str, str, str]] = set()
        self.inv_index: dict[str, list[tuple[int, float]]] = collections.defaultdict(list)
        self.idf: dict[str, float] = {}

        df: collections.Counter[str] = collections.Counter()
        for esp_node in data.get("hierarquia", []):
            esp = esp_node["especialidade"]
            for t_node in esp_node.get("temas", []):
                tema = t_node["tema"]
                for f_node in t_node.get("focos", []):
                    foco = f_node["foco"]
                    f_kw = " ".join(f_node.get("keywords") or [])
                    for sf_node in f_node.get("subfocos", []):
                        subfoco = sf_node["subfoco"]
                        sf_kw = " ".join(sf_node.get("keywords") or [])
                        sub_subs = sf_node.get("sub_subfocos") or [{"sub_subfoco": subfoco, "keywords": []}]
                        for ssf_node in sub_subs:
                            ssf = ssf_node["sub_subfoco"]
                            ssf_kw = " ".join(ssf_node.get("keywords") or [])
                            idx = len(self.leaves)
                            leaf = {
                                "idx": idx,
                                "especialidade": esp,
                                "tema": tema,
                                "foco": foco,
                                "subfoco": subfoco,
                                "sub_subfoco": ssf,
                            }
                            self.leaves.append(leaf)
                            self.valid_tuples.add((esp, tema, foco, subfoco, ssf))

                            # Weighted lexical signature per leaf
                            weights: collections.Counter[str] = collections.Counter()
                            for tok in tokenize(f"{esp} {tema}"):
                                weights[tok] += 1.0
                            for tok in tokenize(f"{foco} {f_kw}"):
                                weights[tok] += 2.2
                            for tok in tokenize(f"{subfoco} {sf_kw}"):
                                weights[tok] += 3.0
                            for tok in tokenize(f"{ssf} {ssf_kw}"):
                                weights[tok] += 3.8

                            for tok, w in weights.items():
                                self.inv_index[tok].append((idx, w))
                                df[tok] += 1

        n_docs = max(len(self.leaves), 1)
        for tok, freq in df.items():
            self.idf[tok] = math.log((n_docs + 1) / (freq + 1)) + 1.0

    def top_candidates(
        self,
        statement: str,
        options: list[dict[str, Any]],
        correct_answer: str | None,
        programa_rplus: str | None = None,
        top_k: int = 18,
    ) -> list[tuple[dict[str, Any], float]]:
        q_weights: collections.Counter[str] = collections.Counter()
        stmt = statement or ""
        body, cmd = (stmt[:-220], stmt[-220:]) if len(stmt) > 220 else ("", stmt)
        for t in tokenize(body):
            q_weights[t] += 1.2
        for t in tokenize(cmd):
            q_weights[t] += 2.6

        gab = (correct_answer or "").strip().upper()
        for opt in options:
            if str(opt.get("letter", "")).upper() == gab:
                for t in tokenize(opt.get("text", "")):
                    q_weights[t] += 4.0

        scores: dict[int, float] = collections.defaultdict(float)
        for tok, qw in q_weights.items():
            postings = self.inv_index.get(tok)
            if not postings:
                continue
            idf = self.idf.get(tok, 1.0)
            for leaf_idx, lw in postings:
                scores[leaf_idx] += qw * lw * idf

        # Soft prior if R+ pre-requisite program matches specialty
        if programa_rplus:
            p_low = strip_accents(programa_rplus).lower()
            for leaf_idx in list(scores.keys()):
                esp_low = strip_accents(self.leaves[leaf_idx]["especialidade"]).lower()
                if p_low in esp_low or ("ginecologia" in p_low and esp_low in ("ginecologia", "obstetricia")):
                    scores[leaf_idx] *= 1.15

        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:top_k]
        if not ranked:
            return [(self.leaves[i], 0.0) for i in range(min(top_k, len(self.leaves)))]
        return [(self.leaves[i], round(sc, 3)) for i, sc in ranked]


def assess_complexity(
    q: dict[str, Any],
    candidates: list[tuple[dict[str, Any], float]],
) -> tuple[str, list[str]]:
    """Decide 'simple' (Gemini Flash Lite) vs 'complex' (gemini-4-hydrogen LOW)."""
    reasons: list[str] = []
    stmt = q.get("statement") or ""
    if int(q.get("has_images") or 0) == 1:
        reasons.append("possui_imagem")
    if (q.get("modalidade") or "") == "R+":
        reasons.append("subespecialidade_rplus")
    if (q.get("type") or "").lower().startswith("discurs"):
        reasons.append("discursiva")
    if len(stmt) >= 650:
        reasons.append("vinheta_longa")
    if re.search(r"\b(incorreta|exceto|falsa|errada|n[ãa]o\s+se\s+aplica)\b", stmt, re.I):
        reasons.append("enunciado_negativo")
    if re.search(r"\b(I|II|III|IV)\b", stmt) and re.search(r"(I\s*[.)–-]|verdadeiro\s+ou\s+falso)", stmt, re.I):
        reasons.append("assertivas_multiplas")

    if len(candidates) >= 2:
        c1, s1 = candidates[0]
        c2, s2 = candidates[1]
        if s1 <= 0 or (s2 / max(s1, 1e-6)) >= 0.78:
            reasons.append("baixa_margem_candidatos")
        if c1["especialidade"] != c2["especialidade"]:
            reasons.append("fronteira_especialidades")

    return ("complex" if reasons else "simple"), reasons


def detect_image_types(statement: str, has_images: int) -> list[str]:
    if not has_images:
        return []
    found: list[str] = []
    for pat, label in IMAGE_TYPE_RULES:
        if re.search(pat, statement or "", re.I):
            found.append(label)
    return found or ["Imagem Clínica"]


def heuristic_difficulty(statement: str, modalidade: str, has_images: int) -> str:
    s_len = len(statement or "")
    s_low = (statement or "").lower()
    has_labs = any(k in s_low for k in ("gasometria", "pco2", "hco3", "lactato", "ecg", "troponina", "creatinina"))
    has_urgent = any(k in s_low for k in ("choque", "intubação", "sepse", "glasgow", "refratári"))
    if modalidade == "R+" and (has_labs or s_len > 500):
        return "Difícil"
    if s_len < 220 and not has_labs and not has_urgent and not has_images:
        return "Fácil"
    if s_len > 750 or (has_labs and has_urgent):
        return "Difícil"
    return "Médio"


def call_gemini_json(
    prompt: str,
    model: str,
    api_keys: list[str],
    thinking_level: str | None = None,
    max_output_tokens: int = 1024,
) -> dict[str, Any]:
    """Call Gemini API generateContent returning parsed JSON, rotating keys on 429."""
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

    payload = json.dumps(body).encode("utf-8")
    last_err: Exception | None = None

    for key in api_keys:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                parts = data["candidates"][0]["content"]["parts"]
                text = "".join(p.get("text", "") for p in parts if "text" in p and not p.get("thought"))
                clean = text.strip().removeprefix("```json").removeprefix("```").removesuffix("```").strip()
                return json.loads(clean)
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code in (429, 503):
                time.sleep(0.4)
                continue
            raise
        except Exception as exc:
            last_err = exc
            continue

    raise RuntimeError(f"Falha em todas as chaves Gemini para {model}: {last_err}")


def classify_single_question(
    q: dict[str, Any],
    tax_index: TaxonomyIndex,
    api_keys: list[str],
    use_llm: bool = True,
) -> dict[str, Any]:
    """Classify 5-level taxonomy + difficulty + multi_tags using dual-tier Gemini/Hydrogen routing."""
    opts = json.loads(q["options"]) if isinstance(q.get("options"), str) else (q.get("options") or [])
    cands = tax_index.top_candidates(
        q.get("statement") or "",
        opts,
        q.get("correct_answer"),
        q.get("programa_rplus"),
        top_k=18,
    )
    complexity, reasons = assess_complexity(q, cands)
    img_types = detect_image_types(q.get("statement") or "", int(q.get("has_images") or 0))
    fallback_diff = heuristic_difficulty(q.get("statement") or "", q.get("modalidade") or "", int(q.get("has_images") or 0))

    if not use_llm or not api_keys:
        best = cands[0][0]
        return {
            **{k: best[k] for k in ("especialidade", "tema", "foco", "subfoco", "sub_subfoco")},
            "difficulty": fallback_diff,
            "image_types": img_types,
            "multi_tags": [],
            "taxonomy_model": "local_tfidf_fallback",
            "taxonomy_confidence": 0.65,
            "taxonomy_complexity": complexity,
        }

    cand_lines = []
    for cid, (leaf, _) in enumerate(cands, 1):
        cand_lines.append(
            f"{cid}. {leaf['especialidade']} > {leaf['tema']} > {leaf['foco']} > {leaf['subfoco']} > {leaf['sub_subfoco']}"
        )
    opts_txt = "\n".join(f"{o.get('letter')}) {o.get('text')}" for o in opts[:5])

    prompt = (
        "Você é o classificador taxonômico canônico do Banco Residência Médica.\n"
        "Escolha EXATAMENTE UM `candidate_id` (1 a 18) da lista fechada abaixo que melhor represente o eixo central cobrado pela questão.\n"
        "Avalie também a dificuldade real para prova de Residência Médica ('Fácil', 'Médio' ou 'Difícil') e até 3 tags clínicas curtas.\n\n"
        f"Instituição/Ano/Modalidade: {q.get('institution')} | {q.get('year')} | {q.get('modalidade')}"
        + (f" ({q.get('programa_rplus')})" if q.get("programa_rplus") else "")
        + f"\nGabarito: {q.get('correct_answer') or 'N/A'}\n\n"
        f"ENUNCIADO:\n{(q.get('statement') or '')[:2200]}\n\n"
        f"ALTERNATIVAS:\n{opts_txt[:1200]}\n\n"
        "CANDIDATOS CANÔNICOS (ÁRVORE FECHADA DE 5 NÍVEIS):\n"
        + "\n".join(cand_lines)
        + '\n\nResponda EXCLUSIVAMENTE em JSON válido: {"candidate_id": <int 1..18>, "confidence": <float 0..1>, "difficulty": "Fácil"|"Médio"|"Difícil", "multi_tags": [<str>]}'
    )

    chosen_model = HYDROGEN_MODEL if complexity == "complex" else GEMINI_SIMPLE_MODELS[0]
    thinking = HYDROGEN_COMPLEX_TAXONOMY_THINKING if complexity == "complex" else None

    try:
        res = call_gemini_json(prompt, model=chosen_model, api_keys=api_keys, thinking_level=thinking)
        cid = int(res.get("candidate_id") or 1)
        conf = float(res.get("confidence") or 0.85)

        # Escalate to gemini-4-hydrogen LOW if simple model was uncertain or invalid
        if complexity == "simple" and (conf < 0.78 or not (1 <= cid <= len(cands))):
            chosen_model = HYDROGEN_MODEL
            complexity = "complex"
            res = call_gemini_json(
                prompt,
                model=HYDROGEN_MODEL,
                api_keys=api_keys,
                thinking_level=HYDROGEN_COMPLEX_TAXONOMY_THINKING,
            )
            cid = int(res.get("candidate_id") or 1)
            conf = float(res.get("confidence") or 0.88)

        if not (1 <= cid <= len(cands)):
            cid = 1
        leaf = cands[cid - 1][0]
        diff = res.get("difficulty") if res.get("difficulty") in ("Fácil", "Médio", "Difícil") else fallback_diff
        tags = [str(t).strip() for t in (res.get("multi_tags") or []) if str(t).strip()][:4]

        return {
            **{k: leaf[k] for k in ("especialidade", "tema", "foco", "subfoco", "sub_subfoco")},
            "difficulty": diff,
            "image_types": img_types,
            "multi_tags": tags,
            "taxonomy_model": f"{chosen_model}:{thinking.lower()}" if thinking else chosen_model,
            "taxonomy_confidence": round(min(max(conf, 0.0), 1.0), 3),
            "taxonomy_complexity": complexity,
        }
    except Exception:
        best = cands[0][0]
        return {
            **{k: best[k] for k in ("especialidade", "tema", "foco", "subfoco", "sub_subfoco")},
            "difficulty": fallback_diff,
            "image_types": img_types,
            "multi_tags": [],
            "taxonomy_model": "local_tfidf_fallback",
            "taxonomy_confidence": 0.60,
            "taxonomy_complexity": complexity,
        }


def load_ssot_statement_hashes(ssot_path: Path | None = None) -> dict[str, str]:
    """Load sha256(normalized_statement) -> id from SSOT for fast deduplication."""
    path = ssot_path or SSOT_DB_PATH
    if not path.exists():
        return {}
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    hashes: dict[str, str] = {}
    try:
        for qid, stmt in conn.execute("SELECT id, statement FROM questions_curated_staging WHERE statement IS NOT NULL"):
            norm = normalize_key(stmt)
            if len(norm) >= 30:
                import hashlib
                h = hashlib.sha256(norm.encode("utf-8")).hexdigest()
                hashes[h] = qid
    finally:
        conn.close()
    return hashes


def classify_staged_questions(
    limit: int = 200,
    target_key: str | None = None,
    use_llm: bool = True,
    staging_path: Path | None = None,
    ssot_path: Path | None = None,
) -> dict[str, Any]:
    """Classify, deduplicate, and run quality gates on pending staged_questions."""
    conn = get_conn(staging_path)
    tax_index = TaxonomyIndex()
    api_keys = get_gemini_keys(prefer_paid=True) if use_llm else []

    query = "SELECT * FROM staged_questions WHERE pipeline_status IN ('extracted', 'gabarito_linked')"
    params: list[Any] = []
    if target_key:
        query += " AND target_key = ?"
        params.append(target_key)
    query += " ORDER BY created_at ASC LIMIT ?"
    params.append(limit)

    rows = conn.execute(query, params).fetchall()
    if not rows:
        conn.close()
        return {"processed": 0, "ready_to_upload": 0, "duplicates": 0, "by_model": {}}

    ssot_hashes = load_ssot_statement_hashes(ssot_path)
    seen_batch: dict[str, str] = {}
    now = utc_now_iso()

    ready = 0
    dups = 0
    by_model: collections.Counter[str] = collections.Counter()

    for r in rows:
        q = dict(r)
        sh = q["statement_hash"]
        if sh in ssot_hashes:
            dedup_st, dedup_id = "duplicate_in_bank", ssot_hashes[sh]
            dups += 1
        elif sh in seen_batch:
            dedup_st, dedup_id = "duplicate_in_batch", seen_batch[sh]
            dups += 1
        else:
            dedup_st, dedup_id = "unique", None
            seen_batch[sh] = q["id"]

        cls = classify_single_question(q, tax_index, api_keys, use_llm=use_llm)
        by_model[cls["taxonomy_model"]] += 1

        has_valid_key = bool(q.get("correct_answer")) or int(q.get("is_anulada") or 0) == 1
        is_ready = dedup_st == "unique" and has_valid_key and bool(cls["especialidade"] and cls["sub_subfoco"])
        next_status = "ready_to_upload" if is_ready else "classified"
        if is_ready:
            ready += 1

        conn.execute(
            """
            UPDATE staged_questions
            SET especialidade = ?,
                tema = ?,
                foco = ?,
                subfoco = ?,
                sub_subfoco = ?,
                difficulty = ?,
                image_types = ?,
                multi_tags = ?,
                taxonomy_model = ?,
                taxonomy_confidence = ?,
                taxonomy_complexity = ?,
                dedup_status = ?,
                dedup_match_id = ?,
                pipeline_status = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                cls["especialidade"],
                cls["tema"],
                cls["foco"],
                cls["subfoco"],
                cls["sub_subfoco"],
                cls["difficulty"],
                json.dumps(cls["image_types"], ensure_ascii=False),
                json.dumps(cls["multi_tags"], ensure_ascii=False),
                cls["taxonomy_model"],
                cls["taxonomy_confidence"],
                cls["taxonomy_complexity"],
                dedup_st,
                dedup_id,
                next_status,
                now,
                q["id"],
            ),
        )
        conn.commit()

    conn.close()
    return {
        "processed": len(rows),
        "ready_to_upload": ready,
        "duplicates": dups,
        "by_model": dict(by_model),
    }
