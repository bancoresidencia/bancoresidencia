# Live Exams Engine — Relatório de Status
Gerado em: `2026-11-29T02:55:00+00:00`

## 1. Instituições & Portais
- Instituições no registro: `{"ativa": 251, "inativa": 704, "nova_descoberta": 227}`
- Avisos capturados nos 3 portais: `{"estrategia": 384, "medevo": 208, "medway": 117}`

## 2. Alvos de Provas (Faltantes / Incompletas / Agendadas)
- Por tipo de lacuna: `{"incomplete": 369, "missing": 508}`
- Por status de coleta: `{"due_definitivo": 3, "due_preliminar": 577, "scheduled": 297}`

## 3. Staging Local (Pronto para Upload sob seu Comando)
- Questões no staging: `{}`
- Lotes prontos para subir ao Supabase: **0** (0 questões)
- Comando para efetivar upload (somente sob sua autorização): `python -m live_exams publish --confirm-upload`

## 4. Alerta de Comentários (Hydrogen MEDIUM — Não Iniciado Automaticamente)
- Questões com **gabarito definitivo** prontas para produção de comentários: **0**
- Comando para iniciar quando desejar: `python -m live_exams produce-commentaries --confirm`

## 5. Próximas Provas Agendadas (Top 25)
| Instituição | Ano | Modalidade | Data Prova | Gabarito Prelim. | Gabarito Definit. |
| --- | --- | --- | --- | --- | --- |
| Hospital Asmigo | 2027 | Acesso Direto | 2026-11-27 | 2026-11-30 | - |
| ASMI | 2027 | Acesso Direto | 2026-11-27 | 2026-11-30 | - |
| ASMI | 2027 | R+ | 2026-11-27 | 2026-11-30 | - |
| HEVV | 2027 | Acesso Direto | 2026-11-28 | 2026-11-29 | - |
| IAMSPE | 2027 | R+ | 2026-11-28 | 2026-11-30 | 2026-12-15 |
| IAMSPE | 2027 | Acesso Direto | 2026-11-28 | 2026-11-30 | 2026-12-15 |
| IOG | 2027 | Acesso Direto | 2026-11-28 | 2026-11-30 | - |
| FMJ | 2027 | Acesso Direto | 2026-11-28 | 2026-12-02 | - |
| FMJ | 2027 | R+ | 2026-11-28 | 2026-12-02 | - |
| UNIFESP | 2027 | Acesso Direto | 2026-11-29 | 2026-11-29 | - |
| UNIFESP | 2027 | R+ | 2026-11-29 | 2026-11-29 | - |
| PSU-GO | 2027 | Acesso Direto | 2026-11-29 | 2026-11-29 | - |
| PSU-GO | 2027 | R+ | 2026-11-29 | 2026-11-29 | - |
| IDPC | 2027 | R+ | 2026-11-29 | 2026-11-29 | - |
| IDPC | 2027 | Acesso Direto | 2026-11-29 | 2026-11-29 | - |
| Hospital Pequeno Príncipe | 2027 | Acesso Direto | 2026-11-29 | - | - |
| Hospital Pequeno Príncipe | 2027 | R+ | 2026-11-29 | - | - |
| PSU | 2027 | R+ | 2026-11-29 | - | - |
| HPP | 2027 | Acesso Direto | 2026-11-29 | 2026-11-30 | - |
| UNIMED-JP | 2027 | Acesso Direto | 2026-11-29 | 2026-12-01 | - |
| SUS-BA | 2027 | R+ | 2026-11-29 | 2026-12-02 | - |
| SUS-BA | 2027 | Acesso Direto | 2026-11-29 | 2026-12-02 | - |
| Santa Casa de Araçatuba | 2027 | Acesso Direto | 2026-12-02 | - | - |
| Santa Casa de Araçatuba | 2027 | R+ | 2026-12-02 | - | - |
| UNES | 2027 | R+ | 2026-12-03 | - | - |

## 6. Provas Vencidas / Pendentes de Coleta (Top 30)
| Instituição | Ano | Modalidade | Lacuna | Qtd Atual | Prova | Status |
| --- | --- | --- | --- | --- | --- | --- |
| HPS | 2027 | Acesso Direto | missing | 0 | 2027-01-22 | due_preliminar |
| FAME | 2027 | Acesso Direto | missing | 0 | 2026-12-08 | due_preliminar |
| FAME | 2027 | R+ | missing | 0 | 2026-12-08 | due_preliminar |
| UniCesumar | 2027 | Acesso Direto | missing | 0 | 2026-11-28 | due_preliminar |
| UniCesumar | 2027 | R+ | missing | 0 | 2026-11-28 | due_preliminar |
| HEVV | 2027 | R+ | missing | 0 | 2026-11-28 | due_preliminar |
| Hospital Evangélico de Vila Velha | 2027 | Acesso Direto | missing | 0 | 2026-11-28 | due_preliminar |
| Hospital Evangélico de Vila Velha | 2027 | R+ | missing | 0 | 2026-11-28 | due_preliminar |
| IAMS | 2027 | Acesso Direto | missing | 0 | 2026-11-28 | due_preliminar |
| IAMS | 2027 | R+ | missing | 0 | 2026-11-28 | due_preliminar |
| Santa Casa de Campo Mourão | 2027 | Acesso Direto | missing | 0 | 2026-11-28 | due_preliminar |
| HSJA | 2027 | Acesso Direto | missing | 0 | 2026-11-27 | due_preliminar |
| Hospital Vera Cruz | 2027 | Acesso Direto | missing | 0 | 2026-11-27 | due_preliminar |
| Hospital São José do Avaí | 2027 | Acesso Direto | missing | 0 | 2026-11-27 | due_preliminar |
| Hospital São José do Avaí | 2027 | R+ | missing | 0 | 2026-11-27 | due_preliminar |
| HVC | 2027 | Acesso Direto | missing | 0 | 2026-11-27 | due_preliminar |
| Hospital Bezerra de Menezes | 2027 | Acesso Direto | missing | 0 | 2026-11-26 | due_preliminar |
| HABM | 2027 | Acesso Direto | missing | 0 | 2026-11-26 | due_preliminar |
| SMS SJRP | 2027 | Acesso Direto | missing | 0 | 2026-11-25 | due_preliminar |
| São José do Rio Preto | 2027 | Acesso Direto | missing | 0 | 2026-11-25 | due_preliminar |
| FAMERP | 2027 | Acesso Direto | missing | 0 | 2026-11-24 | due_preliminar |
| FAMERP | 2027 | R+ | missing | 0 | 2026-11-24 | due_preliminar |
| Hospital dos Plantadores de Cana | 2027 | Acesso Direto | missing | 0 | 2026-11-24 | due_preliminar |
| Hospital Plantadores de Cana | 2027 | Acesso Direto | missing | 0 | 2026-11-24 | due_preliminar |
| Hospital Plantadores de Cana | 2027 | R+ | missing | 0 | 2026-11-24 | due_preliminar |
| Vitória Apart define seleção em duas etapas para | 2027 | Acesso Direto | missing | 0 | 2026-11-23 | due_preliminar |
| SMS Vitória | 2027 | Acesso Direto | missing | 0 | 2026-11-23 | due_preliminar |
| Vitória Apart Hospital | 2027 | Acesso Direto | missing | 0 | 2026-11-23 | due_preliminar |
| PSU-MG | 2027 | R+ | missing | 0 | 2026-11-22 | due_preliminar |
| PSU-MG | 2027 | Acesso Direto | missing | 0 | 2026-11-22 | due_preliminar |