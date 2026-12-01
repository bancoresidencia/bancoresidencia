# Plano Otimizado para Próximas Execuções de Auditoria Clínica

## Regras de Qualidade e Decisão
1. **Julgamento 100% pelo modelo:** Sem pré-filtro automático (`C5[0] == SUP` também passa por revisão).
2. **Enunciado completo:** Sem truncamento do enunciado.
3. **Granularidade máxima (5º nível obrigatório):** Nunca usar `PREFIXO_OFICIAL`. Sempre escolher o caminho oficial completo até o **sub-subfoco** (5º nível) mais adequado entre os Top-3 candidatos (ou manter o Supabase quando for o melhor).
4. **Apenas local:** Nunca gravar no Supabase durante a auditoria; consolidar em JSONL local para revisão/aplicação posterior.
5. **Respeito à população e equilíbrio:** Nunca escolher categoria que cite explicitamente uma população oposta à do enunciado (ex.: criança em categoria `no Adulto/Idoso`, ou adulto em categoria `na Infância/Pediátrica`). Se não houver nó específico para a população na árvore, usar o nó genérico adequado, mantendo equilíbrio entre os caminhos.

## Regras de Economia de Tokens (~35–40% de redução)
1. **Agrupamento por `(SUP, BKP)`:** Questões com o mesmo par `SUP` e `BKP` compartilham o cabeçalho `=== GRP SUP=... | BKP=... ===` uma única vez.
2. **Top-3 candidatos:** Enviar apenas os 3 melhores candidatos da busca híbrida em vez de Top-5.
3. **Formato tabular `PIPE` ultra-compacto (sem justificativa e sem `melhor_historico` na saída):**
   - **Entrada:** `id | enunciado_completo | cand1`
   - **Saída:** apenas `id | M` (manter SUP), `id | 1` (ou `id | C`, usar `cand1`), `id | 2` (usar `cand2`), `id | 3` (usar `cand3`) ou `id | O | <caminho_5_niveis>` (outro caminho oficial). O consolidador resolve os caminhos completos e preenche `melhor_historico` automaticamente.
4. **Priorização:** Filtrar `year >= 2022` (últimos 5 anos) mantendo lotes de **30 questões** por turno.

## Execução e Paralelismo
- **Script:** `python scripts/compact_batch_helper.py prepare 30` e `python scripts/compact_batch_helper.py save <arquivo.txt>`
- **Lotes:** 30 questões por turno.
- **Workers:** 2 a 3 subagentes em paralelo (sem exceder RPM/TPM), renovando cada worker a cada 10–15 lotes.

6. **Gabarito (`GAB (X): ...`) e Regra Anti-Distrator:** Cada questão do lote inclui a alternativa gabarito logo após o enunciado. Decida pelo quadro clínico geral + `GAB (X)` (especialmente em enunciados curtos ou abertos), ignorando palavras isoladas presentes apenas em alternativas distratoras.
7. **Validação Estrita contra a Árvore Vigente:** Todos os caminhos (`BKP`, `TOP3` e `O`) devem ser validados contra a versão atual de `tree_paths_5n.txt` / `tree.json` (5 níveis exatos).
8. **Gate Automático Pós-Lote (`audit_term_drift`):** Após consolidar, sinalizar automaticamente trocas (`OUTRO_CAMINHO_OFICIAL`) sem overlap clínico com `GAB (X)` ou com o comando final para revisão focada apenas nos casos suspeitos.
