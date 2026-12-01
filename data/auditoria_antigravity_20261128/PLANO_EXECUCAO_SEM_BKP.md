# Plano de Execução Compacto — Classificação Sem BKP (`2022+` Fora do 132k)

## Objetivo
Auditar e classificar as questões `year >= 2022` de `questoes_2022plus_fora_132k.db` (`questions_direto` + `questions_revalida`) que **não** possuem comparador legado (`BKP`), comparando apenas o caminho atual do Supabase (`SUP`) com o **Top 3** de candidatos oficiais de 5 níveis (`cand1 | cand2 | cand3`) gerados sobre `tree.json`.

## Regras Obrigatórias
1. **Sempre 5 níveis oficiais (`Especialidade › Tema › Foco › Subfoco › Sub-subfoco`):** nunca use `PREFIXO_OFICIAL` nem caminhos com menos de 5 níveis. Todo caminho escolhido deve existir exatamente em `tree.json`.
2. **Análise Clínica (`Enunciado + GAB (X)`):** cada questão do lote traz o enunciado e a alternativa gabarito (`GAB (X): ...`). Use ambos (especialmente em enunciados curtos ou abertos) para definir com precisão o foco e o subfoco clínico.
3. **Sem BKP — Comparação `SUP` vs. `Top 3`:**
   - Se `SUP` já tiver 5 níveis válidos e for o melhor enquadramento clínico: escolha **`M`**.
   - Se `cand1` (ou outro do Top 3) for melhor: escolha **`C`** (para `cand1`) ou **`O | <caminho_5_niveis>`** (para `cand2`, `cand3` ou outro caminho exato de `tree.json`).
4. **Respeito à População e Equilíbrio da Árvore:** nunca escolha categoria que mencione população oposta à do caso (ex.: criança em `"no Adulto"` / `"no Idoso"` ou adulto em `"na Infância"` / `"Pediátrica"`). Se não houver nó específico para a idade, use o nó genérico. Evite sobrecarregar ou esvaziar nós sem justificativa clínica.
5. **Formato Ultra-Compacto de Saída (1 linha por questão, SEM justificativa):**
   - `<uuid> | M` (manter `SUP`)
   - `<uuid> | 1` ou `<uuid> | C` (usar `cand1` do `TOP3`)
   - `<uuid> | 2` (usar `cand2` do `TOP3`)
   - `<uuid> | 3` (usar `cand3` do `TOP3`)
   - `<uuid> | O | <caminho_5_niveis>` (apenas se nenhum do `TOP3` servir: caminho oficial exato de 5 níveis separado por ` › `)

## Operação
- **Lotes:** 30 questões por lote (`batches_extra/bextra_XXX.txt`), 3 workers em paralelo por rodada.
- **Consolidação:** `decisoes_2022plus_fora_132k.jsonl` (arquivo próprio, separado de `decisoes_132k.jsonl`).
- **Regra de segurança:** nunca alterar nada no Supabase.
