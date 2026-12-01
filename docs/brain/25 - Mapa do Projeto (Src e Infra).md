---
tags: [mapa, infraestrutura, src, supabase]
updated: 2026-11-29
---

# 🗺️ 25 - Mapa do Projeto (`src/` e Infraestrutura)

> **TL;DR:** Visão geral de todas as pastas principais do repositório para localizar código, testes, migrações e design sem varrer o disco.

## 💻 Código-Fonte (`src/`)
- `src/app/` — Rotas Next.js App Router (`(platform)`, `(admin)`, `(checkout)`, `/api/*`).
- `src/components/` — Componentes de UI isolados.
- `src/services/` — Lógica de negócio e integrações (ex: `medicalKnowledgeService.ts`).
- `src/utils/` — Funções puras e cálculos (ex: `irtModel.ts`, `security.ts`).
- `src/lib/` — Clientes Supabase (`client.ts`, `server.ts`, `adminClient.ts`) e proteção de IA (`aiProtection.ts`).
- `src/hooks/`, `src/context/`, `src/types/`, `src/config/`, `src/data/` — Estado, tipagem do banco e catálogos.

## 🗄️ Banco, Testes e Design
- `supabase/migrations/` — **62 migrações** SQL aplicadas (nunca editar antigas; usar `npx supabase migration new`).
- `tests/` — Suítes de teste (segurança, dashboard, calendário, `questionService`, `studyInk`, `cardGeometry`).
- `design-system/` & `docs/design/` — Tokens, estilos e especificações visuais.
- `graphify-out/` — Grafo de dependências de código (`GRAPH_REPORT.md` e `graph.json`).
- `.agents/skills/` — Skills especializadas (preceptores médicos, deduplicação, WebP, FSRS, etc.).
