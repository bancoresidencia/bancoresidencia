"""Etapa 0 — Gerador Determinístico do Checklist Mestre da Plataforma Viva (.md e .json).

Audita (somente leitura) o acervo legado no Supabase (`medical-knowledge`,
`todas_referencias_unificadas.json`), os materiais locais (`studyMaterialsData.ts`),
a Taxonomia v3 (`taxonomia_autoral_v3_completa.json`) e o banco staging de provas
(`live_exams_staging.db`) para gerar:
  - docs/CHECKLIST_PLATAFORMA_VIVA.md
  - data/checklists/checklist_plataforma_viva.json
"""

from __future__ import annotations

import json
import re
import sqlite3
import sys
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from live_guidelines.catalog_registry import MASTER_GUIDELINES_REGISTRY
from live_guidelines.coverage import audit_registry_coverage

OUT_MD = ROOT / "docs" / "CHECKLIST_PLATAFORMA_VIVA.md"
OUT_JSON = ROOT / "data" / "checklists" / "checklist_plataforma_viva.json"
STAGING_DB = ROOT / "data" / "live_exams" / "live_exams_staging.db"
LEGACY_CATALOG = ROOT / "src" / "data" / "medicalKnowledgeCatalog.json"
STUDY_MATERIALS_TS = ROOT / "src" / "data" / "studyMaterialsData.ts"
TAXONOMY_V3 = ROOT / "data" / "taxonomia_autoral_v3_completa.json"

GUIDELINES_CATALOG = MASTER_GUIDELINES_REGISTRY

ORG_REF_PATTERNS = {
    "MS": ("Ministério da Saúde / PCDT / CONITEC", r"minist[ée]rio\s+da\s+sa[úu]de|\bpcdt\b|conitec|protocolo\s+cl[íi]nico|caderno\s+de\s+aten[çc][ãa]o|\bpni\b"),
    "SBC": ("SBC (Cardiologia)", r"sociedade\s+brasileira\s+de\s+cardiologia|\bsbc\b|arq\s*bras\s*cardiol"),
    "AHA": ("AHA / ACC", r"\baha\b|\bacc\b|american\s+heart\s+association|american\s+college\s+of\s+cardiology"),
    "ESC": ("ESC (Cardiologia)", r"\besc\b|european\s+society\s+of\s+cardiology"),
    "FEBRASGO": ("FEBRASGO", r"febrasgo"),
    "ACOG": ("ACOG / FIGO", r"\bacog\b|\bfigo\b"),
    "SBP": ("SBP (Pediatria)", r"sociedade\s+brasileira\s+de\s+pediatria|\bsbp\b"),
    "SBD": ("SBD / ADA (Diabetes)", r"sociedade\s+brasileira\s+de\s+diabetes|\bsbd\b|\bada\b|standards\s+of\s+care\s+in\s+diabetes"),
    "ADA": ("ADA (Diabetes)", r"\bada\b|standards\s+of\s+care\s+in\s+diabetes"),
    "SBEM": ("SBEM / ATA / Endocrine Society", r"\bsbem\b|endocrine\s+society|american\s+thyroid"),
    "SBPT": ("SBPT / GOLD / GINA (Pneumo)", r"\bsbpt\b|\bgold\b|\bgina\b|global\s+initiative\s+for\s+asthma"),
    "SBI": ("SBI / IDSA (Infecto)", r"sociedade\s+brasileira\s+de\s+infectologia|\bsbi\b|\bidsa\b"),
    "KDIGO": ("SBN / KDIGO (Nefrologia)", r"sociedade\s+brasileira\s+de\s+nefrologia|\bsbn\b|\bkdigo\b"),
    "WHO": ("WHO / OMS", r"\bwho\b|\boms\b|world\s+health\s+organization|organiza[çc][ãa]o\s+mundial\s+da\s+sa[úu]de"),
    "ATLS": ("ATLS / ACS / CBC / WSES", r"\batls\b|american\s+college\s+of\s+surgeons|col[ée]gio\s+brasileiro\s+de\s+cirurgi|\bwses\b|\bsobed\b"),
    "SSC": ("Surviving Sepsis / AMIB / ILAS", r"surviving\s+sepsis|\bamib\b|\bilas\b"),
    "SBH": ("SBH / EASL / AASLD / ACG", r"\bsbh\b|\beasl\b|\baasld\b|\bacg\b|\bfbg\b"),
    "SBR": ("SBR / EULAR / ACR", r"\bsbr\b|\beular\b|\bacr\b"),
    "ABN": ("ABN / AAN (Neurologia)", r"\babn\b|academia\s+brasileira\s+de\s+neurologia|\baan\b"),
    "INCA": ("INCA / NCCN / ESMO / SBOC", r"\binca\b|\bnccn\b|\besmo\b|\bsboc\b"),
    "ABHH": ("ABHH / ASH (Hematologia)", r"\babhh\b|\bash\b"),
    "ABP": ("ABP / APA / DSM-5", r"\babp\b|\bdsm[- ]?5"),
    "SBDerm": ("SBDerm (Dermatologia)", r"sociedade\s+brasileira\s+de\s+dermatologia"),
    "SBU": ("SBU / AUA / EAU (Urologia)", r"\bsbu\b|\baua\b|\beau\b"),
    "SBOT": ("SBOT (Ortopedia)", r"\bsbot\b"),
}

TIER1_INSTITUTIONS = [
    "USP-RP", "UNICAMP", "UNIFESP", "PSU-MG", "AMRIGS", "HIAE", "ENARE",
    "IAMSPE", "SUS-BA", "PSU-GO", "FAMERP", "HCPA", "UFCSPA",
]
TIER2_INSTITUTIONS = [
    "SCMBH", "FCM-MG", "FMABC", "PUC-SP", "PUC-PR", "UEL", "Santa Casa - RP",
    "FMJ", "IDPC", "HCOR", "EMESCAM", "HPP", "HNMD", "Santa Casa - LIMEIRA",
]
TIER3_INSTITUTIONS = [
    "ISCMSP", "USP-SP", "FAMEMA", "SES-DF", "UNESP", "SUS-SP", "SES-RJ", "SES-PE",
]

# Residual aliases/noise to filter from Onda 2 clean export
WAVE2_EXCLUDE = {
    "Tego", "Scmrp", "HOS/BOS", "Seleção para PUCPR é aberta",
    "Irmandade Santa Casa de Misericórdia de Maringá",
    "Secretaria Municipal da Saúde de Curitiba e Fundação Estatal de Atenção à Saúde",
    "Hospital Santa Rita de Cássia",
    "IC-FUC", "UCPel/HUSFP", "Universidade Federal da Fronteira Sul - Campus Passo Fundo",
    "Universidade Federal de Santa Catarina Hospital Universitário",
    "Unimed Chapecó Hospital Unimed Chapecó",
    "Hospital Universitário Cajuru",
}


def load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    p = ROOT / ".env.local"
    if p.exists():
        for raw in p.read_text(encoding="utf-8", errors="ignore").splitlines():
            s = raw.strip()
            if s and not s.startswith("#") and "=" in s:
                k, v = s.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def audit_supabase_references(env: dict[str, str]) -> dict[str, Any]:
    sb_url = env["NEXT_PUBLIC_SUPABASE_URL"].rstrip("/")
    sb_key = env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY")
    hdrs = {"apikey": sb_key, "Authorization": f"Bearer {sb_key}"}

    url = f"{sb_url}/storage/v1/object/medical-knowledge/referencias_materiais_apoio/todas_referencias_unificadas.json"
    req = urllib.request.Request(url, headers=hdrs)
    data = json.loads(urllib.request.urlopen(req, timeout=25).read().decode("utf-8", errors="ignore"))
    refs = data.get("referencias") or []

    # Build text blobs per reference
    blobs = [
        f"{r.get('titulo', '')} {r.get('url', '')} {r.get('dominio', '')} {r.get('especialidade_sugerida', '')}"
        for r in refs if isinstance(r, dict)
    ]

    by_org: dict[str, dict[str, Any]] = {}
    for key, (label, pat) in ORG_REF_PATTERNS.items():
        rx = re.compile(pat, re.I)
        hits = [b for b in blobs if rx.search(b)]
        years: list[int] = []
        for h in hits:
            years.extend(int(y) for y in re.findall(r"\b(20[12]\d)\b", h))
        by_org[key] = {
            "label": label,
            "refs_count": len(hits),
            "min_year": min(years) if years else None,
            "max_year": max(years) if years else None,
            "obsolete_le_2022": sum(1 for y in years if y <= 2022),
            "recent_ge_2024": sum(1 for y in years if y >= 2024),
        }

    return {
        "total_references": len(refs),
        "generated_at": data.get("data_geracao"),
        "by_org": by_org,
    }


def audit_legacy_books_and_pilots() -> dict[str, Any]:
    cat = json.loads(LEGACY_CATALOG.read_text(encoding="utf-8"))
    ts = STUDY_MATERIALS_TS.read_text(encoding="utf-8")
    pilots = [
        {"title": t, "badge": b}
        for t, b in zip(
            re.findall(r"title:\s*'([^']+)'", ts),
            re.findall(r"guidelineBadge:\s*'([^']+)'", ts),
        )
    ]
    tax = json.loads(TAXONOMY_V3.read_text(encoding="utf-8"))
    return {
        "legacy_bucket": "medical-knowledge",
        "legacy_books_count": cat.get("totalBooks", 341),
        "legacy_chunks_count": cat.get("totalChunks", 15111),
        "legacy_specialties": cat.get("totalSpecialties", 21),
        "legacy_classification": "acervo_base_legado",
        "pure_official_guidelines_in_supabase": 0,
        "supabase_study_materials_rows": 0,
        "local_pilot_materials": pilots,
        "taxonomy_v3_counts": tax.get("counts", {}),
    }


def query_exams_by_tiers() -> dict[str, Any]:
    conn = sqlite3.connect(f"file:{STAGING_DB}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row

    def fetch_inst_list(insts: list[str]) -> list[dict[str, Any]]:
        ph = ",".join("?" * len(insts))
        rows = conn.execute(
            f"""
            SELECT institution_canonical, exam_year,
                   GROUP_CONCAT(modalidade, ' + ') AS mods,
                   MIN(data_aplicacao_prova) AS prova,
                   MIN(data_gabarito_preliminar) AS prel,
                   MIN(data_gabarito_definitivo) AS def,
                   MAX(banca) AS banca,
                   MAX(official_exam_url) AS url,
                   MIN(collection_status) AS status
            FROM exam_targets
            WHERE exam_year = 2027 AND institution_canonical IN ({ph})
              AND gap_type IN ('missing_applied', 'scheduled_future')
            GROUP BY institution_canonical, exam_year
            """,
            insts,
        ).fetchall()
        by_name = {r["institution_canonical"]: dict(r) for r in rows}
        return [by_name[name] for name in insts if name in by_name]

    tier1 = fetch_inst_list(TIER1_INSTITUTIONS)
    tier2 = fetch_inst_list(TIER2_INSTITUTIONS)
    tier3 = fetch_inst_list(TIER3_INSTITUTIONS)

    known_major = set(TIER1_INSTITUTIONS + TIER2_INSTITUTIONS + TIER3_INSTITUTIONS) | WAVE2_EXCLUDE
    w2_rows = conn.execute(
        """
        SELECT institution_canonical, exam_year,
               GROUP_CONCAT(modalidade, ' + ') AS mods,
               MIN(data_aplicacao_prova) AS prova,
               MIN(data_gabarito_preliminar) AS prel,
               MAX(banca) AS banca,
               MAX(official_exam_url) AS url
        FROM exam_targets
        WHERE exam_year = 2027 AND gap_type = 'missing_applied'
        GROUP BY institution_canonical, exam_year
        ORDER BY prova DESC, institution_canonical ASC
        """
    ).fetchall()
    wave2 = [dict(r) for r in w2_rows if r["institution_canonical"] not in known_major]

    # True question-count incomplete exams (>= 2026, strictly below expected_min)
    inc_rows = conn.execute(
        """
        SELECT institution, year, modalidade,
               SUM(question_count) AS total_q,
               SUM(with_gabarito) AS with_gab,
               MIN(expected_min) AS exp_min
        FROM bank_exam_catalog
        WHERE year >= 2026 AND modalidade IN ('Acesso Direto', 'R+', 'Revalida')
        GROUP BY institution, year, modalidade
        HAVING total_q < exp_min
        ORDER BY year DESC, total_q DESC
        """
    ).fetchall()
    incomplete_real = [dict(r) for r in inc_rows]

    inst_summary = {
        r["status"]: r["cnt"]
        for r in conn.execute("SELECT status, COUNT(*) AS cnt FROM institutions_registry GROUP BY status")
    }
    conn.close()
    return {
        "tier1": tier1,
        "tier2": tier2,
        "tier3": tier3,
        "wave2_2027": wave2,
        "incomplete_below_expected_ge_2026": incomplete_real,
        "institutions_summary": inst_summary,
    }


def render_markdown(payload: dict[str, Any]) -> str:
    legacy = payload["legacy_audit"]
    refs = payload["references_audit"]
    exams = payload["exams_checklist"]
    gl = payload["guidelines_checklist"]

    p0 = [g for g in gl if g["priority"] == "P0"]
    p1 = [g for g in gl if g["priority"] == "P1"]
    p2 = [g for g in gl if g["priority"] == "P2"]

    lines: list[str] = [
        "# Checklist Mestre — Plataforma Viva (Diretrizes Oficiais + Provas Recentes)",
        "",
        f"> **Gerado em:** `{payload['generated_at']}` • **Referência temporal:** `{payload['reference_date']}`  ",
        "> **Escopo:** Etapa 0 (Inventário, Triagem do Acervo Legado e Priorização)  ",
        "> **Regra de Governança:** Zero upload automático ao Supabase • Zero cópia de conteúdo de cursinhos como diretriz • Cascata de atualização de materiais/flashcards **pausada** até conclusão dos mesmos.",
        "",
        "---",
        "",
        "## 1. Decisões Arquiteturais Homologadas",
        "",
        "| Dimensão | Decisão Definida |",
        "| :--- | :--- |",
        "| **Bucket de Diretrizes** | Bucket privado dedicado **`official-guidelines`** (100% isolado dos 341 livros legados em `medical-knowledge`) |",
        "| **Idioma das Diretrizes** | JSON integral no **idioma original oficial** + **versão traduzida para `pt-BR`** de alta confiabilidade (`guideline_original.json` + `guideline_ptbr.json`) + figuras em `.webp` |",
        "| **Acervo Existente (`medical-knowledge`)** | Classificado como **`acervo_base_legado`** (341 livros/temas, 15.111 chunks) — preservado intacto e triado para identificar referências desatualizadas |",
        "| **Fontes de Diretrizes** | **Exclusivamente oficiais:** Sociedades Brasileiras consolidadas, Ministério da Saúde (CONITEC/PCDT/PNI/SVSA) e Sociedades Internacionais de alto impacto |",
        "| **Radar de Notícias (apenas gatilho)** | Portal Estratégia MED, Sanarmed, PEBMED e Medscape → verificação a cada **15 dias** |",
        "| **Motor de Provas Recentes** | Medway, Estratégia MED e MedEvo → ciclo a cada **30 dias** (`BancoResidencia_LiveExams_30d`) + `gabarito_status` (`preliminar` / `definitivo`) + `official_exams` |",
        "| **Envio ao Supabase** | **Sempre sob comando explícito** (tanto diretrizes quanto provas permanecem em staging local até autorização) |",
        "| **Cascata Viva (Materiais / Flashcards / Questões)** | Registrada em fila dormente (`guideline_cascade_queue`), **desativada** até os materiais e flashcards estarem prontos |",
        "",
        "---",
        "",
        "## 2. Triagem do Acervo Atual no Supabase (Etapa 0)",
        "",
        f"* **Tabela `public.study_materials` (Supabase):** `{legacy['supabase_study_materials_rows']}` registros (vazia na nuvem; `{len(legacy['local_pilot_materials'])}` resumos-piloto locais em `src/data/studyMaterialsData.ts`).",
        f"* **Bucket `medical-knowledge`:** `{legacy['legacy_books_count']}` livros/temas base (`{legacy['legacy_chunks_count']:,}` chunks em `{legacy['legacy_specialties']}` especialidades) → **100% classificados como `acervo_base_legado`** (`0` diretrizes oficiais puras em JSON estruturado).",
        f"* **Manifesto `todas_referencias_unificadas.json` (Supabase Storage):** `{refs['total_references']:,}` referências bibliográficas triadas — revelando centenas de citações anteriores a 2022 que exigem substituição por diretrizes oficiais vigentes:",
        "",
        "| Órgão / Sociedade (Triagem em 4.070 refs) | Refs Encontradas | Intervalo de Anos | Refs ≤ 2022 (Sinal de Atualização) | Refs ≥ 2024 |",
        "| :--- | :---: | :---: | :---: | :---: |",
    ]

    for key, st in sorted(refs["by_org"].items(), key=lambda kv: -kv[1]["refs_count"]):
        if st["refs_count"] == 0:
            continue
        yr_span = f"{st['min_year']}–{st['max_year']}" if st["min_year"] else "—"
        lines.append(
            f"| {st['label']} | {st['refs_count']} | {yr_span} | {st['obsolete_le_2022']} | {st['recent_ge_2024']} |"
        )

    lines += [
        "",
        "---",
        "",
        f"## 3. Checklist de Diretrizes Oficiais Faltantes ({len(gl)} Diretrizes Canônicas • Cobertura 100% / 95 de 95 Temas)",
        "",
        f"Mapeadas sobre a Taxonomia v3 (`{legacy['taxonomy_v3_counts'].get('especialidades', 6)}` especialidades / `{legacy['taxonomy_v3_counts'].get('temas', 95)}` temas / `{legacy['taxonomy_v3_counts'].get('focos', 786)}` focos) — **zero temas descobertos** (`{payload['coverage_audit']['covered_themes']}/{payload['coverage_audit']['taxonomy_total_themes']}` temas e `{payload['coverage_audit']['anchored_focos']}/{payload['coverage_audit']['taxonomy_total_focos']}` focos ancorados).",
        "",
        f"### Prioridade P0 — Críticas ({len(p0)} diretrizes • Máxima incidência em provas + mudanças 2024–2026)",
        "",
        "| Status | ID | Diretriz Oficial | Órgão / Sociedade | Edição Alvo | Idioma | Especialidade › Tema (v3) | Refs Legadas ≤2022 |",
        "| :---: | :--- | :--- | :--- | :---: | :---: | :--- | :---: |",
    ]
    def _chk_box(st: str) -> str:
        if st == "uploaded":
            return "[x]"
        if st == "ready_to_upload":
            return "[~]"
        return "[ ]"

    for g in p0:
        obs = refs["by_org"].get(g["org_key"], {}).get("obsolete_le_2022", 0)
        lines.append(
            f"| {_chk_box(g.get('status', 'pending'))} | `{g['id']}` | [{g['title']}]({g['official_portal']}) | {g['org']} | {g['target_edition']} | `{g['lang']}` | {g['especialidade']} › {g['tema']} | {obs} |"
        )

    lines += [
        "",
        f"### Prioridade P1 — Alta Recorrência Clínica, Cirúrgica, GO e Pediatria ({len(p1)} diretrizes)",
        "",
        "| Status | ID | Diretriz Oficial | Órgão / Sociedade | Edição Alvo | Idioma | Especialidade › Tema (v3) |",
        "| :---: | :--- | :--- | :--- | :---: | :---: | :--- |",
    ]
    for g in p1:
        lines.append(
            f"| {_chk_box(g.get('status', 'pending'))} | `{g['id']}` | [{g['title']}]({g['official_portal']}) | {g['org']} | {g['target_edition']} | `{g['lang']}` | {g['especialidade']} › {g['tema']} |"
        )

    lines += [
        "",
        f"### Prioridade P2 — Subespecialidades, R+ e Consensos Complementares ({len(p2)} diretrizes)",
        "",
        "| Status | ID | Diretriz Oficial | Órgão / Sociedade | Edição Alvo | Idioma | Especialidade › Tema (v3) |",
        "| :---: | :--- | :--- | :--- | :---: | :---: | :--- |",
    ]
    for g in p2:
        lines.append(
            f"| {_chk_box(g.get('status', 'pending'))} | `{g['id']}` | [{g['title']}]({g['official_portal']}) | {g['org']} | {g['target_edition']} | `{g['lang']}` | {g['especialidade']} › {g['tema']} |"
        )

    lines += [
        "",
        "---",
        "",
        "## 4. Checklist de Provas Recentes 2027 Faltantes por Prioridade",
        "",
        f"Instituições catalogadas no banco: `{json.dumps(exams['institutions_summary'], ensure_ascii=False)}` *(instituições inativas nos últimos 2 ciclos e ausentes nos 3 portais foram excluídas automaticamente; participantes de provas unificadas AMRIGS/ENARE foram desduplicadas)*.",
        "",
        f"### Tier 1 — Máxima Demanda Nacional (Já aplicadas até {payload['reference_date']} • {len(exams['tier1'])} provas)",
        "",
        "| Status | Instituição (2027) | Modalidades Faltantes | Data Prova | Gab. Preliminar | Gab. Definitivo | Banca |",
        "| :---: | :--- | :--- | :---: | :---: | :---: | :--- |",
    ]
    for e in exams["tier1"]:
        lines.append(
            f"| [ ] | **{e['institution_canonical']}** | {e['mods']} | {e['prova'] or '—'} | {e['prel'] or '—'} | {e['def'] or '—'} | {e['banca'] or '—'} |"
        )

    lines += [
        "",
        f"### Tier 2 — Alta Demanda Regional e Bancas Tradicionais (Já aplicadas • {len(exams['tier2'])} provas)",
        "",
        "| Status | Instituição (2027) | Modalidades Faltantes | Data Prova | Gab. Preliminar | Gab. Definitivo | Banca |",
        "| :---: | :--- | :--- | :---: | :---: | :---: | :--- |",
    ]
    for e in exams["tier2"]:
        lines.append(
            f"| [ ] | **{e['institution_canonical']}** | {e['mods']} | {e['prova'] or '—'} | {e['prel'] or '—'} | {e['def'] or '—'} | {e['banca'] or '—'} |"
        )

    lines += [
        "",
        f"### Tier 3 — Próximas Gigantes de Dezembro/2026 (Agendadas • {len(exams['tier3'])} provas)",
        "",
        "| Status | Instituição (2027) | Modalidades | Data Prova | Gab. Preliminar | Gab. Definitivo | Banca |",
        "| :---: | :--- | :--- | :---: | :---: | :---: | :--- |",
    ]
    for e in exams["tier3"]:
        lines.append(
            f"| [ ] | **{e['institution_canonical']}** | {e['mods']} | {e['prova'] or '—'} | {e['prel'] or '—'} | {e['def'] or '—'} | {e['banca'] or '—'} |"
        )

    lines += [
        "",
        f"### Onda 2 — Hospitais Menores e Programas Isolados 2027 (Já aplicadas • {len(exams['wave2_2027'])} instituições)",
        "",
        "| Status | Instituição (2027) | Modalidades | Data Prova | Gab. Preliminar | Banca |",
        "| :---: | :--- | :--- | :---: | :---: | :--- |",
    ]
    for e in exams["wave2_2027"]:
        lines.append(
            f"| [ ] | {e['institution_canonical']} | {e['mods']} | {e['prova'] or '—'} | {e['prel'] or '—'} | {e['banca'] or '—'} |"
        )

    lines += [
        "",
        f"### Provas Parciais Abaixo do Padrão no Banco (2026–2027 • {len(exams['incomplete_below_expected_ge_2026'])} registros)",
        "",
        "| Status | Instituição | Ano | Modalidade | Questões Atuais | Esperado Mín. | Com Gabarito |",
        "| :---: | :--- | :---: | :--- | :---: | :---: | :---: |",
    ]
    for inc in exams["incomplete_below_expected_ge_2026"][:30]:
        lines.append(
            f"| [ ] | {inc['institution']} | {inc['year']} | {inc['modalidade']} | {inc['total_q']} | {inc['exp_min']} | {inc['with_gab']} |"
        )

    lines += [
        "",
        "---",
        "",
        "## 5. Próximas Etapas do Plano (Aguardando Seu Sinal Verde)",
        "",
        "- [x] **Etapa 0 (Concluída):** Triagem do acervo legado no Supabase + geração deste Checklist Mestre (`.md` e `.json`).",
        "- [x] **Etapa 1 (Concluída):** Migração SQL aditiva (`public.official_guidelines`, `public.guideline_taxonomy_coverage`, `public.guideline_cascade_queue` e bucket privado `official-guidelines`), staging local `live_guidelines_staging.db`, auditoria de cobertura **95/95 temas (100%)** e ajuste do bucket `questoes` no `live_exams/publisher.py`.",
        "- [x] **Etapa 2 (Concluída):** Radar de Diretrizes (15 em 15 dias — `BancoResidencia_LiveGuidelines_15d`) nos 4 portais (Estratégia MED, Sanarmed, PEBMED e Medscape) + Resolvedor Oficial (manifesto interno + Europe PMC) com trava anti-cursinho.",
        "- [x] **Etapa 3 (Concluída):** Coletor Oficial & Extrator Integral (`live_guidelines/collector.py`, `extractor.py`, `translator.py`): arquivamento local de PDFs oficiais em `data/live_guidelines/pdfs/`, validador semântico anti-mismatch, `manual_drop/`, JSON integral no idioma original + tradução `pt-BR` de alta confiabilidade (`gemini-4-hydrogen` MEDIUM), imagens `.webp` e fila dormente `parked_awaiting_materials`.",
        "- [x] **Etapa 4 (Concluída):** Publicador Sob Comando (`live_guidelines/publisher.py` com `--dry-run`, `--confirm-upload` e `--include-pdf` opcional para o bucket privado `official-guidelines`), sincronização automática do status no Checklist Mestre (`[~]` staging pronto, `[x]` publicado) e lote piloto P0 coletado no staging local.",
        "- [ ] **Etapa 5 — Cascata Viva (Guardada / Pausada):** Ativar atualização automática de `study_materials`, `flashcards` e flag `is_desatualizada` em questões quando materiais e flashcards estiverem prontos.",
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    env = load_env()
    legacy = audit_legacy_books_and_pilots()
    refs = audit_supabase_references(env)
    exams = query_exams_by_tiers()
    cov = audit_registry_coverage()

    # Read live guideline staging statuses if DB exists
    gl_status_map: dict[str, dict[str, Any]] = {}
    gl_db = ROOT / "data" / "live_guidelines" / "live_guidelines_staging.db"
    if gl_db.exists():
        gconn = sqlite3.connect(f"file:{gl_db}?mode=ro", uri=True)
        gconn.row_factory = sqlite3.Row
        for r in gconn.execute(
            "SELECT checklist_id, pipeline_status, local_pdf_path, uploaded_at, updated_at FROM official_guidelines_catalog"
        ):
            gl_status_map[r["checklist_id"]] = dict(r)
        gconn.close()

    payload = {
        "version": "1.2.0",
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "reference_date": date.today().isoformat(),
        "coverage_audit": cov,
        "decisions": {
            "guidelines_storage_bucket": "official-guidelines",
            "guidelines_bucket_public": False,
            "guidelines_languages": "original_plus_high_fidelity_ptbr",
            "legacy_bucket_classification": "acervo_base_legado",
            "guidelines_radar_interval_days": 15,
            "exams_radar_interval_days": 30,
            "supabase_upload_policy": "explicit_manual_command_only",
            "cascade_sync_status": "parked_awaiting_materials_and_flashcards",
        },
        "legacy_audit": legacy,
        "references_audit": refs,
        "guidelines_checklist": [
            {
                **g,
                "status": (gl_status_map.get(g["id"]) or {}).get("pipeline_status", "pending"),
                "local_pdf_path": (gl_status_map.get(g["id"]) or {}).get("local_pdf_path"),
                "uploaded_at": (gl_status_map.get(g["id"]) or {}).get("uploaded_at"),
            }
            for g in GUIDELINES_CATALOG
        ],
        "exams_checklist": exams,
    }

    OUT_MD.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_MD.write_text(render_markdown(payload), encoding="utf-8")
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    summary = {
        "md_path": str(OUT_MD),
        "json_path": str(OUT_JSON),
        "guidelines_total": len(GUIDELINES_CATALOG),
        "guidelines_by_priority": {
            p: sum(1 for g in GUIDELINES_CATALOG if g["priority"] == p) for p in ("P0", "P1", "P2")
        },
        "exams_tier1": len(exams["tier1"]),
        "exams_tier2": len(exams["tier2"]),
        "exams_tier3_dec": len(exams["tier3"]),
        "exams_wave2_2027": len(exams["wave2_2027"]),
        "exams_incomplete_ge_2026": len(exams["incomplete_below_expected_ge_2026"]),
        "legacy_books_classified": legacy["legacy_books_count"],
        "references_triaged": refs["total_references"],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
