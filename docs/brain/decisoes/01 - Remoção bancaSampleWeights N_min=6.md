---
tags: [adr, decisao]
date: 2026-11-29
status: aceita
---

# ADR 01: Remoção de `bancaSampleWeights` e Threshold N_min = 6

> **TL;DR:** Substituímos pesos estáticos fake por fallback transparente para N < 6 e removemos a constante `CANONICAL_BANCAS` morta do componente `UniversalRecurrenceStatsCard`.

## Contexto

- `UniversalRecurrenceStatsCard.tsx` continha `bancaSampleWeights`: um objeto com pesos fake hardcoded por banca (ex: `{ ENARE: 0.85, USP: 1.1, ... }`), que não tinha fonte de dados real e induzia falsa precisão estatística.
- `CANONICAL_BANCAS` era uma constante de lista de bancas que deixou de ser usada após `availableBancas` ser derivada dinamicamente do `bancaBreakdown` real retornado pela API.
- A revisão EGM (lente Design) identificou ambos como riscos: dados inventados visíveis para o usuário e dead code que confundia futuros mantenedores.

## Decisão

1. **`bancaSampleWeights` removido** — substituído por lógica simples:
   - `N = 0` → retorna `{ currentSlices: [], currentTotal: 0, isSmallSample: false }`
   - `1 ≤ N < 6` → retorna `{ currentSlices: [], currentTotal: N, isSmallSample: true }` + card de aviso com CTA
   - `N ≥ 6` → fluxo normal de Hare-Niemeyer sobre dados reais
2. **`CANONICAL_BANCAS` removido** — `availableBancas` agora deriva dinamicamente de `bancaBreakdown` filtrado por `totalN >= 1`.
3. **Badge alterado**: `"Censo Certificado"` → `"Acervo Auditado"` (menos assertivo antes de certificação completa).
4. **Aviso canônico** quando banca selecionada tem N < 6: `"Padrão específico da banca X em homologação curricular..."`.

## Por quê (e o que foi descartado)

- **Pesos reais por banca**: descartado por ora — requereria análise histórica extensa por banca no censo. Pode ser retomado na v2 quando `focus_exam_analytics.banca_breakdown` tiver séries temporais suficientes.
- **N_min = 5 vs N_min = 6**: escolhido 6 para consistência com a regra `🔥 Em Alta` do Motor Censitário (N_subfoco >= 5 mais margem de 1 para o componente). **Nunca voltar para N_min < 5** — abaixo disso, qualquer percentual exibido é estatisticamente inválido.
- **Manter `CANONICAL_BANCAS`**: descartado — era dead code puro. Bancas devem vir sempre de dados reais, não de listas hardcoded.
