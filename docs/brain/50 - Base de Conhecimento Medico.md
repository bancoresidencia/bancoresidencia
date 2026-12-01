---
tags: [conhecimento-medico, supabase, livros]
updated: 2026-11-29
---

# 🩺 50 - Base de Conhecimento Médico

> **TL;DR:** 341 livros estratégicos (~15.111 blocos de ~350 palavras) em 21 especialidades, armazenados no bucket privado `medical-knowledge` do Supabase.

- **Catálogo local:** `src/data/medicalKnowledgeCatalog.json`
- **Serviço TypeScript:** `src/services/medicalKnowledgeService.ts` (`getCatalog()`, `getSpecialties()`, `getBooksBySpecialty(spec)`, `fetchBookContent(storagePath)`)
- **Fonte completa:** `docs/KNOWLEDGE_BASE.md`
- **Sincronização:** `npm run pull:knowledge` (baixa para `data/knowledge/`) | `npm run upload:knowledge`
