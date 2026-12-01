---
tags: [supabase, banco, schema, rls]
updated: 2026-11-29
---

# 🗄️ 26 - Tabelas e Esquema Supabase

> **TL;DR:** Visão resumida das tabelas principais e regras de acesso (62 migrações em `supabase/migrations/`).

## 📊 Tabelas Principais
- `questions` — Banco canônico principal de questões.
- `questions_expansion_r_plus`, `questions_expansion_direto`, `questions_expansion_revalida`, `questions_expansion_titulo_especialista` — Tabelas de expansão por modalidade.
- `questions_curated_staging` (em `supabase_tables.db` local) — Fonte Única da Verdade (SSOT) durante curadoria, deduplicação e auditoria.

## 🔐 Regras de Acesso & Segurança
- **RLS obrigatório:** Nunca desabilitar Row Level Security nas tabelas.
- **Listagens públicas (`/api/questions`):** Omitir `correct_answer` e `commentary` para não-curadores (`SAFE_QUESTION_COLUMNS`).
- **Tipos TypeScript:** Gerados em `src/types/database.types.ts` via `npm run db:types`.
- **Novas alterações:** Sempre via `npx supabase migration new <nome>` (nunca editar migrações já aplicadas).

## 🔗 Notas Relacionadas
- [[20 - Arquitetura e Regras]]
- [[30 - Scripts e Comandos]]
