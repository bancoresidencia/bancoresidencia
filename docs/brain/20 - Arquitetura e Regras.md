---
tags: [arquitetura, seguranca, regras]
updated: 2026-11-29
---

# 🏗️ 20 - Arquitetura e Regras Críticas

> **TL;DR:** Next.js App Router + Supabase (RLS obrigatório) + Tailwind + Mercado Pago. Nunca contornar segurança ou editar migrações antigas.

## 🗺️ Estrutura de Pastas (`src/`)
- `src/app/(platform)`, `(admin)`, `(checkout)` — Route groups com regras de acesso e layouts distintos.
- `src/components/` — Interface isolada.
- `src/services/` — Lógica de negócio.
- `src/utils/` — Cálculos puros (ex: `src/utils/irtModel.ts` para TRI/IRT; qualquer alteração exige `npm run test:irt`).

## 🔐 Supabase & Segurança
- **Clientes:**
  - `src/lib/supabase/client.ts` (`createClient`): apenas Client Components (`'use client'`).
  - `src/lib/supabase/server.ts`: Server Components e rotas de estudante (mantém RLS).
  - `src/lib/supabase/adminClient.ts` (`getSupabaseAdmin`): apenas jobs/webhooks/admin (`isPrivilegedRole`).
- **Migrações:** Sempre via `npx supabase migration new <nome>`. Nunca editar migrações aplicadas nem desabilitar RLS.
- **Pagamentos (Mercado Pago):** Validar HMAC `x-signature` com `crypto.timingSafeEqual` e confirmar na API do MP.
- **IA (`/api/ai/*`):** Sessão obrigatória + `isAiRateLimited` (`src/lib/aiProtection.ts`).
- **Questões públicas:** Omitir `correct_answer` e `commentary` (`SAFE_QUESTION_COLUMNS`); sanitizar buscas com `sanitizePostgrestTerm`.

## ✅ Definition of Done (DoD)
```bash
npm run lint && npm run build && npm test && npm run test:security
```
- Git seguro: `npm run pull` e `npm run submit` (nunca `git push` manual nem `--no-verify`).
