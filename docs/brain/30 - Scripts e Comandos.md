---
tags: [scripts, cli, referencia]
updated: 2026-11-29
---

# ⚡ 30 - Scripts e Comandos Essenciais

> **TL;DR:** Cola rápida dos comandos `npm run` do `package.json` para evitar abrir múltiplos arquivos.

## 🚀 Desenvolvimento e Qualidade
- `npm run dev` — Servidor local Next.js.
- `npm run build` — Build de produção (`next build --webpack`).
- `npm run lint` — ESLint em `src/`.
- `npm test` — Testes principais (IRT, questionService, studyInk, cardGeometry).
- `npm run test:irt` — Apenas modelo psicométrico TRI.
- `npm run test:security` — Simulações de ataque e segurança.

## 🗄️ Banco de Dados (Supabase)
- `npm run db:import` — Importa tabelas do Supabase para ambiente local.
- `npm run db:types` — Gera `src/types/database.types.ts` do remoto.
- `npm run db:backup` — Backup do banco.
- `npm run db:status` / `db:push` / `db:pull` — Status e sincronia de migrações.

## 📚 Base de Conhecimento Médico
- `npm run pull:knowledge` — Baixa os 341 livros para `data/knowledge/`.
- `npm run upload:knowledge` — Envia atualizações locais para o Supabase.
- `npm run extract:status` — Verifica status da extração.

## 🔄 Git Seguro
- `npm run pull` — Pull seguro.
- `npm run submit` — Submit seguro (substitui `git push`).
