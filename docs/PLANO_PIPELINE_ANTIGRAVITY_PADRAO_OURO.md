# Plano da Nova Pipeline Antigravity — Produção Padrão Ouro (Base Pipeline A + Regras Pipeline C + Skills)

**Data:** 28 de novembro de 2026  
**Status:** Arquitetura proposta para execução direta pelo Antigravity  
**Base Técnica:**
- Pipeline A: `scripts/repair_parcial_gemini_free.mjs` + `scripts/solve_questions_engine.mjs`
- Regras Estritas & Quality Gate: `scripts/produce_azure_gpt5_mini.mjs` + `scripts/produce_gineco_ped_obs.mjs`
- Governança & Auditoria: `docs/PLANO_ABSOLUTO_SELO_PADRAO_OURO_SUPABASE_2026-11-25.md` + `scripts/image_triage_guard.mjs` + `scripts/audit_commentary_status.mjs`

---

## 1. Objetivo e Motivação

Substituir a dependência de chaves Azure OpenAI (ausentes neste ambiente) e o gargalo de rate-limit (429) das 6 chaves gratuitas do Gemini por uma **pipeline híbrida determinística + multiagente operada pelo próprio Antigravity**:
- **Custo R$ 0,00 de API externa** (o raciocínio clínico é feito pelos subagentes do Antigravity com as skills médicas já instaladas no workspace).
- **Cobertura universal das 4 tabelas canônicas** (`questions_direto`, `questions_rplus`, `questions_revalida`, `questions_titulo`) — superando a limitação atual da Pipeline C, que só lê `questions_direto`.
- **100% de fidelidade às regras da Pipeline A, Pipeline C e `professor-questoes-medicas`**, com Quality Gate determinístico em Node.js antes de qualquer escrita no Supabase.

---

## 2. Arquitetura Geral (Separação I/O Determinístico × Raciocínio Médico)

```mermaid
flowchart TD
    SB[(Supabase Canônico\ndireto / rplus / revalida / titulo)] --> EXT["1. Extrator Determinístico\n(export_antigravity_batch.mjs)\n• Trava image_triage_guard\n• Triagem Fases 1/2/3 + Fila Nova\n• Agrupa por Especialidade"]
    EXT --> QIN["data/antigravity_queue/in/\n(Lotes JSON de 20-25 questões)"]
    QIN --> ORCH["2. Orquestrador Antigravity\n(Coordenador + Subagentes / run_workflow)\n• Carrega professor-questoes-medicas\n• Roteia para 1 dos 17 preceptor-*"]
    ORCH --> QOUT["data/antigravity_queue/out/\n(JSONs resolvidos)"]
    QOUT --> VAL["3. Validador & Commit\n(commit_antigravity_batch.mjs)\n• Quality Gate 4/4 estrito\n• UPDATE estrito por PK id\n• Confirma commentary_tier = 'padrao_ouro'"]
    VAL -- Aprovado --> SB
    VAL -- Reprovado --> QREP["data/antigravity_queue/reproved/\n(Reenvio automático ao worker)"]
```

---

## 3. Mapeamento das Skills Já Montadas no Workspace

Cada worker do Antigravity recebe lotes homogêneos (mesma especialidade) e atua sob duas camadas de skills:

1. **Camada de Engenharia & Governança:**
   - `llm-pipeline-architect`: idempotência, zero alteração de gabarito, validação estrita de schema antes da persistência.
   - `master-audit-questions`: vínculo estrito por `id` (proibido `OR code = ?`), preservação de filtros e compatibilidade com as 4 tabelas canônicas.
   - `professor-questoes-medicas`: didática cirúrgica, marcação de erro em **negrito**, teto de 650 caracteres no comentário final e rastreamento de evolução de diretrizes.

2. **Camada de Especialidade (17 Preceptores em `.agents/skills/preceptor-*`):**
   - `Cirurgia Geral` → `preceptor-cirurgia-geral`
   - `Ginecologia` → `preceptor-ginecologia`
   - `Obstetrícia` → `preceptor-obstetricia`
   - `Pediatria` → `preceptor-pediatria`
   - `Medicina Preventiva e Social` → `preceptor-medicina-preventiva`
   - `Clínica Médica` e subespecialidades (**R+** / **Título**) → roteamento por `especialidade`/`tema` para os 12 preceptores clínicos:
     - `preceptor-clinica-cardiologia`, `preceptor-clinica-dermatologia`, `preceptor-clinica-emergencia-uti`, `preceptor-clinica-endocrinologia`, `preceptor-clinica-gastroenterologia`, `preceptor-clinica-hematologia`, `preceptor-clinica-infectologia`, `preceptor-clinica-nefrologia`, `preceptor-clinica-neurologia`, `preceptor-clinica-oncologia`, `preceptor-clinica-pneumologia`, `preceptor-clinica-reumatologia`.

---

## 4. Regras Inegociáveis Mantidas (Pipeline A + Pipeline C + Professor)

### 4.1. Elegibilidade e Segurança de Banco
- Apenas questões com `has_gabarito = true`, `correct_answer` em `A..E` (ou `is_anulada = true`), objetivas (`options.length >= 2`) e enunciado válido (`>= 25` chars).
- **Trava de Imagens (`image_triage_guard.mjs`):** questões com imagem só entram na fila se estiverem aprovadas na triagem (`isImageApprovedForCommentary`).
- **Gabarito Imutável:** proibido alterar `correct_answer`, `is_anulada`, `has_gabarito` ou o texto original das alternativas (`options[].text`).
- **Escrita Segura:** `UPDATE` no Supabase exclusivamente por `eq('id', q.id)` (nunca por `code`), com leitura imediata de `commentary_tier` para confirmar `padrao_ouro` via trigger do PostgreSQL.

### 4.2. Triagem em 3 Fases (Herdada da Pipeline A — `repair_parcial_gemini_free.mjs`)
Para questões `comentada_parcial` com gabarito:
- **Fase 1 (`armadilha_takehome`):** já tem `commentary >= 150` chars e todas as `options[].explanation >= 15` chars → gera **apenas** `e` (Armadilha) e/ou `t` (Take-Home) faltantes.
- **Fase 2 (`justificativas`):** já tem `commentary >= 150` chars, mas faltam explicações nas alternativas → gera apenas `options[].explanation` faltantes (+ `e`/`t` se ausentes).
- **Fase 3 (`full_deep`) e Fila Nova (`nao_comentada`):** gera os 4 pilares completos (`o`, `f`, `e`, `t`) + `g` quando aplicável.

### 4.3. Contrato JSON e Quality Gate 4/4 (Herdado da Pipeline C + `professor-questoes-medicas`)
Saída obrigatória por questão:
```json
{
  "id": "uuid-da-questao",
  "o": { "A": "...", "B": "...", "C": "...", "D": "..." },
  "f": "...",
  "e": "...",
  "t": "...",
  "g": ""
}
```
Regras validadas deterministicamente pelo script antes do `UPDATE`:
1. **Polaridade do Enunciado:**
   - **Positivo:** gabarito valida o conceito; distratores explicam o erro + dado correto.
   - **Negativo (`INCORRETA`, `EXCETO`, `FALSA`, etc.):** apenas o gabarito é falso (aponta erro em **negrito** + dado correto); demais letras são verdadeiras (confirma fundamento em **negrito**, proibido inventar erro).
2. **`o` (Justificativas por letra):** todas as letras presentes, `>= 20` chars cada, **negrito** obrigatório no termo-chave/conduta (nunca frase inteira), sem começar com `"Erro em"`, sem rótulos (`"correção:"`, `"padrão-ouro:"`, `"erro:"`) e sem metarretórica (`"está correta"`, `"é compatível"`).
3. **`f` (Comentário Final):** `120` a `650` caracteres (teto estrito da skill `professor-questoes-medicas`); se o enunciado tiver itens romanos (`I, II, III...`), usar exclusivamente tópicos `• Item I: ...`; caso contrário, texto corrido único. Proibido período final citando nomes de diretrizes/sociedades.
4. **`e` (Armadilha) e `t` (Take-Home):** `>= 15` chars cada, **negrito** obrigatório; `e` não pode começar com `"Armadilha:"`.
5. **`g` (Evolução de Diretrizes):** preenchido apenas se houve mudança real entre o ano da prova e 2025/2026; caso contrário `""`.
6. **Proibições Globais:** zero tags HTML (`<p>`, `<br>`, `<b>`, etc.), zero ponto e vírgula (`;` convertido/bloqueado), zero caracteres de controle (`sanitizePg`), zero nomes de cursinhos ou marcas comerciais.

---

## 5. Plano de Execução por Ondas (Fila Live Atual: 55.411 elegíveis)

Com base na auditoria ao vivo (`scripts/audit_commentary_status.mjs` em 28/11/2026):

| Onda | Alvo | Volume Elegível | Estratégia Antigravity |
| :--- | :--- | ---: | :--- |
| **Onda 0** | **Reparo de Parciais (`comentada_parcial`)** | ~7.602 (elegíveis com gabarito) | Fases 1 e 2 da Pipeline A (gera só blocos faltantes) — ganho máximo com mínimo de tokens. |
| **Onda 1** | **Fechamento 100% Acesso Direto (`questions_direto`)** | 5.743 txt + 2.841 img | Lotes de 25 questões por especialidade: `Ginecologia` (310) → `Obstetrícia` (605) → `Cirurgia` (609) → `Pediatria` (611) → `Preventiva` (663) → `Clínica Médica` (2.945). |
| **Onda 2** | **Revalida + Título de Especialista** | 965 + 688 txt (e 175 img) | Lotes por especialidade com `professor-questoes-medicas` + preceptor correspondente. |
| **Onda 3** | **R+ (`questions_rplus`)** | 44.876 txt + 123 img | Fan-out paralelo (`run_workflow` / subagentes em lotes de 25) roteado pelos 12 `preceptor-clinica-*` e `preceptor-cirurgia-geral`. |

---

## 6. Próximos Passos de Implementação (Quando Autorizado)

1. Criar `scripts/export_antigravity_batch.mjs` (suportando `--table=`, `--specialty=`, `--phase=parcial|new`, `--batch-size=25`, `--with-images`, com trava `image_triage_guard.mjs`).
2. Criar `scripts/commit_antigravity_batch.mjs` (Quality Gate 4/4 determinístico + `UPDATE` seguro por `id` no Supabase + confirmação de `commentary_tier = 'padrao_ouro'`).
3. Executar **Piloto Controlado** (1 lote de 20 questões da Onda 0 + 1 lote de 20 questões da Onda 1 em `Ginecologia`) usando os subagentes do Antigravity e validar no Supabase antes de escalar para `run_workflow`.
