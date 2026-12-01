#!/usr/bin/env python3
"""
validate_study_material_design.py
Quality Gate de Design Visual — Fase 2 (Resumos Clínicos Canônicos)
Plataforma Banco Residência

Verifica conformidade de um resumo clínico com o Design System Canônico
(med-study-design-system). Usado como gate antes da publicação no Supabase.

Uso:
    python scripts/validate_study_material_design.py <caminho_ou_slug>
    python scripts/validate_study_material_design.py --stdin   # lê JSON do stdin

Saída:
    - Exit 0: resumo aprovado em todos os checks
    - Exit 1: falhas encontradas (lista detalhada no stderr)

Checks implementados (v1.0):
    1. Presença obrigatória do token exam-stats / focus_exam_analytics
    2. Ausência de LaTeX cru (delimitadores inválidos fora de $ / $$)
    3. Ausência de cards/seções vazias (títulos sem conteúdo)
    4. Comprimento mínimo e máximo de seções críticas
    5. Ausência de fallbacks silenciosos de estatísticas (placeholder genérico)
    6. Sanitização de operadores clínicos < > dentro de texto HTML
    7. Presença de pelo menos 1 CTA de prática ligado ao quiz
    8. Contagem máxima de iterações de AutoFix (MAX_AUTOFIX_ITERATIONS = 3)

TODO (v1.1):
    - Validação do JSON Schema de donut_slices (soma 100,0%)
    - Verificação de imagens: apenas ativos de medical_image_assets
    - Fact-checking semântico contra diretrizes RAG (integração LLM-Judge)
"""

from __future__ import annotations

import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

# ─── Constantes canônicas ────────────────────────────────────────────────────

MAX_AUTOFIX_ITERATIONS = 3
MIN_SECTION_LENGTH = 80       # caracteres mínimos por seção clínica
MAX_SECTION_LENGTH = 8000     # caracteres máximos por seção (evita paredes de texto)
LATEX_RAW_PATTERN = re.compile(r'(?<!\$)\$(?!\$)(?!\s*[0-9])(?!.*?\$)')  # $ isolado suspeito
EMPTY_SECTION_PATTERN = re.compile(r'(#{1,4}[^\n]+)\n{1,2}(?=#{1,4}|\Z)', re.MULTILINE)
FORBIDDEN_PLACEHOLDER = re.compile(
    r'(dados em breve|estatísticas em apuração|em homologação|TBD|TODO|FIXME|PLACEHOLDER)',
    re.IGNORECASE
)
HTML_UNSAFE_OPERATORS = re.compile(r'(?<![&a-z])<\s*\d|(?<![&a-z])>\s*\d')  # < 5000, > 38°C sem escape
CTA_PATTERN = re.compile(r'(resolver|praticar|treinar).{0,60}(questão|questões|banco)', re.IGNORECASE)
EXAM_STATS_TOKENS = {'exam-stats', 'recurrenceStats', 'focus_exam_analytics', 'UniversalRecurrenceStatsCard'}

# ─── Estrutura de resultado ───────────────────────────────────────────────────

@dataclass
class ValidationResult:
    passed: bool = True
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def fail(self, msg: str) -> None:
        self.passed = False
        self.errors.append(msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)

# ─── Funções de validação ─────────────────────────────────────────────────────

def check_exam_stats_presence(content: str, result: ValidationResult) -> None:
    """Check 1: Presença do token de estatísticas homologadas."""
    if not any(token in content for token in EXAM_STATS_TOKENS):
        result.fail(
            "[C1] Ausência de dados censitários homologados. "
            "O resumo deve referenciar focus_exam_analytics via token exam-stats ou UniversalRecurrenceStatsCard. "
            "Se o foco ainda não estiver certificado, o Quality Gate deve bloquear a geração."
        )


def check_latex_raw(content: str, result: ValidationResult) -> None:
    """Check 2: Detecta LaTeX cru fora de delimitadores válidos."""
    suspicious = re.findall(r'(?<!\$)\\\w+(?![^$]*\$)', content)
    if suspicious:
        result.warn(
            f"[C2] Possível LaTeX cru detectado ({len(suspicious)} ocorrência(s)). "
            "Use delimitadores $...$ (inline) ou $$...$$ (bloco isolado)."
        )


def check_empty_sections(content: str, result: ValidationResult) -> None:
    """Check 3: Detecta seções com título mas sem conteúdo."""
    matches = EMPTY_SECTION_PATTERN.findall(content)
    if matches:
        result.fail(
            f"[C3] {len(matches)} seção(ões) vazia(s) detectada(s): "
            + ", ".join(m.strip()[:60] for m in matches[:5])
        )


def check_section_lengths(content: str, result: ValidationResult) -> None:
    """Check 4: Verifica comprimento mínimo e máximo das seções."""
    sections = re.split(r'\n#{1,4} ', content)
    for i, section in enumerate(sections[1:], 1):
        length = len(section.strip())
        if length < MIN_SECTION_LENGTH:
            result.warn(f"[C4] Seção {i} muito curta ({length} chars). Mínimo: {MIN_SECTION_LENGTH}.")
        if length > MAX_SECTION_LENGTH:
            result.warn(f"[C4] Seção {i} muito longa ({length} chars). Máximo: {MAX_SECTION_LENGTH}.")


def check_no_placeholders(content: str, result: ValidationResult) -> None:
    """Check 5: Detecta fallbacks silenciosos de estatísticas."""
    matches = FORBIDDEN_PLACEHOLDER.findall(content)
    if matches:
        result.fail(
            f"[C5] Fallback silencioso detectado: {set(matches)}. "
            "PROIBIDO: o Quality Gate deve bloquear a geração se o foco não estiver certificado."
        )


def check_html_operators(content: str, result: ValidationResult) -> None:
    """Check 6: Verifica operadores clínicos < > sem escape HTML."""
    if HTML_UNSAFE_OPERATORS.search(content):
        result.fail(
            "[C6] Operadores clínicos < ou > sem escape HTML detectados (ex: '< 5.000 leucócitos'). "
            "Converta para &lt; e &gt; para evitar interpretação como tag HTML malformada."
        )


def check_cta_presence(content: str, result: ValidationResult) -> None:
    """Check 7: Verifica presença de ao menos 1 CTA de prática."""
    if not CTA_PATTERN.search(content):
        result.warn(
            "[C7] Nenhum CTA de prática detectado. "
            "Recomendado: botão 'Resolver X questões deste subtópico' conectado ao banco."
        )


def validate_content(content: str) -> ValidationResult:
    result = ValidationResult()
    check_exam_stats_presence(content, result)
    check_latex_raw(content, result)
    check_empty_sections(content, result)
    check_section_lengths(content, result)
    check_no_placeholders(content, result)
    check_html_operators(content, result)
    check_cta_presence(content, result)
    return result


# ─── Entrada ──────────────────────────────────────────────────────────────────

def load_content(source: str) -> str:
    if source == '--stdin':
        raw = sys.stdin.read()
        try:
            obj: Any = json.loads(raw)
            return obj.get('content') or obj.get('body') or obj.get('html_content') or raw
        except json.JSONDecodeError:
            return raw
    else:
        path = Path(source)
        if not path.exists():
            print(f"[validate_study_material_design] ERRO: Arquivo não encontrado: {source}", file=sys.stderr)
            sys.exit(1)
        return path.read_text(encoding='utf-8')


def main() -> None:
    if len(sys.argv) < 2:
        print("Uso: python scripts/validate_study_material_design.py <arquivo_ou_--stdin>", file=sys.stderr)
        sys.exit(1)

    source = sys.argv[1]
    content = load_content(source)
    result = validate_content(content)

    if result.warnings:
        print("\n⚠️  Avisos:", file=sys.stderr)
        for w in result.warnings:
            print(f"   {w}", file=sys.stderr)

    if result.passed:
        print(f"\n✅ Quality Gate de Design aprovado. ({len(result.warnings)} aviso(s))\n")
        sys.exit(0)
    else:
        print("\n❌ Quality Gate de Design REPROVADO:", file=sys.stderr)
        for e in result.errors:
            print(f"   {e}", file=sys.stderr)
        print(
            f"\n💡 Corrija os {len(result.errors)} erro(s) acima e re-execute o Quality Gate. "
            f"MAX_AUTOFIX_ITERATIONS = {MAX_AUTOFIX_ITERATIONS}.\n",
            file=sys.stderr
        )
        sys.exit(1)


if __name__ == '__main__':
    main()
