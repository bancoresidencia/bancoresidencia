---
tags: [estado, handoff]
updated: 2026-11-29
---

# 📍 10 - Estado Atual (Handoff)

> **TL;DR:** Revisão EGM da tríade Motor Censitário + Resumos Clínicos + Flashcards FSRS concluída. Todos os 8 itens de ação executados e validados (TypeScript + lint: ✅).

## 🔄 Em Andamento / Contexto Recente

### EGM Review da Tríade (concluído em 2026-11-29)

Rodada completa de revisão com 4 lentes (Codebase Details, Comprehension, Design, Implementation Readiness) nos 3 planos mestres. Todos os 8 itens de ação foram executados:

| Item | Arquivo | Status |
|---|---|---|
| Migration `032_create_focus_exam_analytics.sql` | `supabase/migrations/` | ✅ Criado |
| Trigger com igualdade exata (sem ILIKE) | `032_...sql` | ✅ Corrigido |
| `UniversalRecurrenceStatsCard.tsx` refatorado | `src/components/study-material/` | ✅ Feito |
| `StudyMaterialReader.tsx` com `onSelectSubfocus` | `src/components/` | ✅ Feito |
| `validate_census_integrity.mjs` reescrito (Supabase) | `scripts/` | ✅ Feito |
| `validate_study_material_design.py` criado | `scripts/` | ✅ Feito |
| Plano Motor Censitário v1.3.0 — contratos + diagrama | `docs/PLANO_MESTRE_MOTOR_ESTATISTICO_CENSO_BANCO.md` | ✅ Atualizado |
| Plano Resumos v3.1.0 — contratos Fase 1/3 | `docs/PLANO_MESTRE_RESUMOS_CLINICOS_CANONICOS.md` | ✅ Atualizado |
| Plano Flashcards v3.1.0 — contratos Fase 1/2 + D0 | `docs/PLANO_MESTRE_FLASHCARDS_FSRS.md` | ✅ Atualizado |
| `CANONICAL_BANCAS` morto removido | `UniversalRecurrenceStatsCard.tsx` | ✅ Limpo |

**Verificações:**
- `npx tsc --noEmit --skipLibCheck` → **EXIT 0** (sem erros)
- `npm run lint` → **EXIT 0** (0 erros, 200 warnings pré-existentes)

## ✅ O que já está consolidado
- Base médica de 341 livros (~15.111 blocos) catalogada em `src/data/medicalKnowledgeCatalog.json`.
- Regras de segurança, TRI (`src/utils/irtModel.ts`) e fluxo de Git seguro (`npm run pull` / `npm run submit`).
- Tríade de planos mestres v3.1.0 com contratos de integração bidirecionais formalizados.
- ADR `01 - Remoção bancaSampleWeights N_min=6.md` em `docs/brain/decisoes/`.

## 🎯 Próximos Passos

- [ ] **Aplicar migration 032 ao Supabase** — `npx supabase db push` (ou via dashboard SQL editor).
- [ ] **Verificar tipo de `public.questions`** — `SELECT table_type FROM information_schema.tables WHERE table_name = 'questions' AND table_schema = 'public'`. Se for VIEW, o trigger da migration 032 precisa ser redirecionado para as 4 tabelas físicas.
- [ ] **Implementar `flashcardDistributionEngine.ts`** para consumir `focus_exam_analytics` via Supabase (atualmente usa CSV estático).
- [ ] **`npm run build`** — rodar build completo de produção após aplicar migration.
- [ ] **`npm test && npm run test:security`** — verificar suite completa.
