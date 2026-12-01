# Handoff — Auditoria e Classificação de Questões (`132k` + `2022+`)

Este diretório contém todo o estado consolidado para continuar a auditoria localmente, **sem alterar nada no Supabase**.

## 1. Arquivos que vêm pelo Git (já nesta pasta)
- `decisoes_132k.jsonl`: **80.769** questões decididas do fluxo `132k` (Rodadas R1–R16 concluídas).
- `decisoes_2022plus_fora_132k.jsonl`: **8.996** questões decididas (`>= 2022` fora do `132k`, cobrindo 100% da view `questions_direto`).
- `reaudit_done_ids.txt`: **2.106** IDs já revisados na re-auditoria.
- `tree_paths_5n.txt`: árvore taxonômica oficial vigente com **5 níveis** (`5.116` caminhos).
- `PLANO_EXECUCAO_COMPACTO.md`: regras oficiais para continuar o fluxo `132k` (`BKP` vs. `SUP`).
- `PLANO_EXECUCAO_SEM_BKP.md` e `PLANO_EXECUCAO_REAUDITORIA_TOP3_LOCAL.md`: histórico de regras dos fluxos `2022+` e re-auditoria.
- `batches_132k_rem/`: **30 lotes prontos** (`b132k_001.txt` a `b132k_030.txt`, 900 questões) da **Rodada 17**, pronta para rodar.
- `scratch_scripts/prep_132k_remaining.py` e `scratch_scripts/consolidate_132k_rem.py`: scripts de preparação de lotes e consolidação.

## 2. Arquivos grandes (pegar no Google Drive e colocar em `data/`)
Por excederem o limite de 100 MB do GitHub, os bancos SQLite não estão no Git. Coloque-os em `data/` na raiz do repositório:
- `data/questoes_132k.db` (`589,41 MB`) — obrigatório para gerar novos lotes após a Rodada 17.
- `data/questoes_2022plus_fora_132k.db` (`31,4 MB`) — opcional (fluxo já 100% concluído).

*(Obs.: Ajuste os caminhos `BASE` / `OUT_JSONL` nos scripts em `scratch_scripts/` para apontarem para `data/auditoria_antigravity_20261128` no seu computador antes de rodá-los.)*

## 3. Como retomar imediatamente (Rodada 17)
1. **Rodar 3 workers em paralelo** sobre `batches_132k_rem/`:
   - Worker 1: `b132k_001.txt` a `b132k_010.txt` → salvar em `dec_132k_r1_w1.txt`
   - Worker 2: `b132k_011.txt` a `b132k_020.txt` → salvar em `dec_132k_r1_w2.txt`
   - Worker 3: `b132k_021.txt` a `b132k_030.txt` → salvar em `dec_132k_r1_w3.txt`
2. **Formato de saída dos workers (1 linha por questão, sem justificativa):**
   - `<uuid> | M` (manter `SUP`)
   - `<uuid> | 1` (ou `2` ou `3`, usar candidato do `TOP3`)
   - `<uuid> | O | <caminho_5_niveis>` (outro caminho oficial de `tree_paths_5n.txt`)
3. **Consolidar e gerar a próxima rodada:**
   - Rodar `consolidate_132k_rem.py` (grava em `decisoes_132k.jsonl`)
   - Rodar `prep_132k_remaining.py` (gera os próximos 30 lotes em `batches_132k_rem/`)

## 4. Regras Obrigatórias
- **Nunca alterar nada no Supabase** durante a auditoria.
- **Sempre 5 níveis completos** (`Especialidade › Tema › Foco › Subfoco › Sub-subfoco`) validados em `tree_paths_5n.txt`. Nunca usar `PREFIXO_OFICIAL`.
- **Regra Anti-Distrator:** decidir pelo quadro clínico geral + `GAB (X)`, ignorando palavras isoladas de alternativas distratoras.
- **Respeitar população:** não classificar criança em nó `no Adulto/Idoso` nem adulto em nó `na Infância/Pediátrica`.
