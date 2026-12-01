---
tags: [skills, automacao, referencia]
updated: 2026-11-29
---

# 🧩 35 - Mapa de Skills (`.agents/skills/`)

> **TL;DR:** Guia rápido de qual skill acionar para cada frente do projeto sem precisar varrer `.agents/skills/`.

## 🏥 Curadoria & Banco de Questões
- `master-audit-questions` — Hub mestre de governança da tabela `questions_curated_staging` (SSOT).
- `filter-correct-deduplication` — Cruzamento, deduplicação e quarentena de questões (`dashboard:quarentena`).
- `image-standardization-webp` — Auditoria de marca d'água, conversão WebP e injeção de tags de imagem.
- `import-supabase-tables` — Sincronia das tabelas canônicas do Supabase para o ambiente local.
- `professor-questoes-medicas` — Resolução padrão-ouro, armadilhas e justificativas médicas.
- `preceptor-*` — Preceptores especialistas por área (Cirurgia, Cardiologia, Pediatria, GO, Preventiva, etc.).

## 📚 Conteúdo, Flashcards & UX
- `error-flashcard-remediation` — Mapeamento semântico de erros para flashcards (Subfoco/Foco/Tema).
- `clinical-formula-engine` — Padronização matemática/KaTeX de fórmulas e escores clínicos.
- `clinical-visual-schematics` & `interactive-study-widgets` — Esquemas visuais e widgets interativos nos resumos.
- `med-study-design-system` & `med-student-ux` & `med-student-reviewer` — Design system, UX e revisão crítica de resumos.

## ⚙️ Engenharia & IA
- `llm-pipeline-architect` — Arquitetura de pipelines RAG, Zod e quality gates.
- `ponytail` — Código mínimo, sem over-engineering.
- `graphify` — Mapeamento de dependências via `graphify-out/`.
