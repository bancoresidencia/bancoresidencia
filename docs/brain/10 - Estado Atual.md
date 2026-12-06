---
tags: [estado, handoff]
updated: 2026-12-06
---

# 📍 10 - Estado Atual (Handoff)

> **TL;DR:** Reformulação completa da aba `/resumos` → `/materiais` concluída (Etapas 0 a 7), incluindo migração SQL aplicada no Supabase, catálogo limpo 6 Especialidades → 95 Temas → 786 Focos, checklist integrado ao Cronograma, leitor `Resumo`/`Livro` com KaTeX real, Caneta Médica à esquerda por seção/versão, marcações + comentários + criação de flashcards, Sumário fixo à direita retrátil e blocos compactos inline de Questões e Flashcards FSRS.

## Acervo local de diretrizes — 2026-12-06

O mapa `data/knowledge/diretrizes_oficiais/mapa_diretrizes_por_foco.json` vincula fontes aos 786 focos da Taxonomia v3 e registra recorrência por banca, modalidade e número de questões. Os índices da Conitec renderam 195 entradas com PDF. A auditoria `python -m live_guidelines audit-coverage` usa vínculos específicos e aponta quantos focos têm arquivo local. A auditoria dos JSONs antigos e as substituições propostas estão em `auditoria_guideline_json_problems.json`. A publicação na plataforma está pendente.

A segunda rodada deixou 621 focos com arquivo local e 165 com referência bibliográfica. O manifesto `pendencias_textos_integrais_por_foco.json` ordena as lacunas pela recorrência. O catálogo `catalogo_acesso_institucional.json` registra seis PDFs obtidos via Portal CAPES. A auditoria complementar documenta 23 divergências adicionais de conteúdo, escopo, edição ou DOI.

## 🔄 Entregas Concluídas

### Reformulação Completa `/resumos` → `/materiais` (2026-12-03)

| Etapa | Escopo Entregue | Status |
| :--- | :--- | :---: |
| **Etapa 0** | `katex` + `@types/katex`, migração `20261203013000_evolve_study_materials_for_materiais.sql` (executada no Supabase), `GET /api/student/ink?prefix=...`, `materialsTaxonomy.ts`, `materialsCatalogService.ts`, `/api/materials/catalog`, `/api/materials/[slug]` | ✅ Concluído |
| **Etapa 1** | Redirects 308 `/resumos` → `/materiais`, `src/proxy.ts`, retrocompatibilidade `TabAvailabilityContext`, links internos atualizados (Sidebar, AppShell, GlobalSearchBar, Cronograma, Caderno de Erros, Dashboard) | ✅ Concluído |
| **Etapa 2** | Novo catálogo `/materiais` sem KPI cards/boilerplate, expansão 6 Especialidades → Temas → Focos, busca/filtros, `materialsProgressService.ts` e `useMaterialChecklistSync.ts` (checklist de materiais + opção explícita "Confirmar no Cronograma" com `BroadcastChannel`) | ✅ Concluído |
| **Etapa 3** | Leitor `/materiais/[slug]` (`MaterialReaderShell`, `MaterialTopBar`, `MaterialModeSwitch` `Resumo`/`Livro`, `materialMarkdownParser.ts`, `MaterialInlineText.tsx` com KaTeX recursivo, `MaterialClinicalWidgets.tsx` para `diff-diagnosis`/`clinical-score`, `MaterialTocSidebar` fixo à direita, `MaterialFooterActions`, `MaterialEmptyState`) | ✅ Concluído |
| **Etapa 4** | Caneta Médica à esquerda com escopo independente (`dockScope: 'materials'`), `prefetchStudyInkPrefix` em 1 requisição HTTP, `StudyInkLayer` particionado por seção e versão (`material:{id}:{mode}:sec:{sectionId}`), emoji `🎨` substituído por `Palette` | ✅ Concluído |
| **Etapa 5** | Marcações de texto + comentários escopados por versão (`material_mode`, `section_id`) em `user_study_highlights`, `useMaterialHighlights.ts`, aba `Notas` no Sumário e criação de flashcards via `AddFlashcardDrawer` | ✅ Concluído |
| **Etapa 6** | Modelos compactos inline (`InlineMaterialQuestionBlock.tsx` conectado a `/api/questions`, `/api/questions/solve` e `StudentDataContext`; `InlineMaterialFlashcardBlock.tsx` conectado ao FSRS real), largura expandida (`1040px`–`1160px`) e correção do scroll-lock do Drawer no desktop | ✅ Concluído |
| **Etapa 7** | Auditoria Chrome DevTools nos 4 viewports (`360px`, `390px`, `768px`, `1440px`) + Definition of Done completo | ✅ Concluído |

### EGM Review da Tríade (concluído em 2026-11-29)
- Tríade de planos mestres v3.1.0 + migration `032_create_focus_exam_analytics.sql` + `UniversalRecurrenceStatsCard` + `validate_study_material_design.py`.

## 🎯 Próximos Passos
- [ ] Produzir/publicar os conteúdos teóricos (`summary_markdown`, `book_markdown` e blocos `inline-questions`/`inline-flashcards`) dos 786 focos pelo motor editorial quando desejado.
- [ ] Aplicar migration `032_create_focus_exam_analytics.sql` caso ainda não aplicada no remoto.
- [ ] Migrar `flashcardDistributionEngine.ts` para consumir `focus_exam_analytics` via Supabase.
