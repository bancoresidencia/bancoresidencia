# Plano de Execução — Re-auditoria com `TOP3` por IA Local

## Escopo
Revisar as trocas (`OUTRO_CAMINHO_OFICIAL`) cujo caminho decidido não compartilha termos clínicos com o gabarito (`GAB (X)`) nem com o comando final da questão:
- **827 questões** de `decisoes_2022plus_fora_132k.jsonl` (Sem BKP)
- **1.252 questões** de `decisoes_132k.jsonl` (`132k`)
- **Total:** **2.079 questões** (~70 lotes de 30 questões).

## Etapa 1 — Geração Local do `TOP3` (0 tokens de LLM)
- Usar embeddings locais (`bge-m3` ou `nomic-embed-text` via Ollama/Python; ou BM25/TF-IDF ponderado como fallback) comparando **`Enunciado integral + GAB (X)`** contra todos os caminhos oficiais de 5 níveis de `tree.json`.
- Gerar `cand1 | cand2 | cand3` para cada questão suspeita.

## Etapa 2 — Regras para os Workers
1. **Foco no Quadro Clínico + `GAB (X)`:** decidir pela ideia geral do caso e pela alternativa gabarito, ignorando palavras isoladas de distratores.
2. **Sempre 5 níveis oficiais (`tree.json`):** nunca usar `PREFIXO_OFICIAL` nem caminhos com menos de 5 níveis.
3. **População e Equilíbrio da Árvore:** nunca escolher categoria com população oposta à do caso.
4. **Formato Ultra-Compacto (1 linha por questão, SEM justificativa):**
   - `<uuid> | M` (manter `DEC_ATUAL`)
   - `<uuid> | 1` (escolher `cand1`)
   - `<uuid> | 2` (escolher `cand2`)
   - `<uuid> | 3` (escolher `cand3`)
   - `<uuid> | O | <caminho_5_niveis>` (fallback em `tree.json` se nenhum dos 3 servir)

## Etapa 3 — Consolidação
- Atualizar apenas os registros alterados em `decisoes_2022plus_fora_132k.jsonl` e `decisoes_132k.jsonl`.
- Nunca alterar nada no Supabase.
