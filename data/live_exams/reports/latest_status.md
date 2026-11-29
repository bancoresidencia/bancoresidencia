# Live Exams Engine — Relatório de Status
Gerado em: `2026-11-29T03:01:48+00:00`

## 1. Instituições & Portais
- Instituições no registro: `{"ativa": 247, "inativa": 706, "migrada_unificado": 16, "nova_descoberta": 175}`
- Avisos capturados nos 3 portais: `{"estrategia": 325, "medevo": 208, "medway": 117}`

## 2. Alvos de Provas (Faltantes / Incompletas / Agendadas)
- Por tipo de lacuna: `{"incomplete": 370, "missing_applied": 162, "scheduled_future": 210}`
- Por status de coleta: `{"due_definitivo": 23, "due_preliminar": 498, "scheduled": 221}`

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
| Santa Casa de Araçatuba | 2027 | Acesso Direto | 2026-12-02 | - | - |
| Santa Casa de Araçatuba | 2027 | R+ | 2026-12-02 | - | - |
| Hospital SOBRAPAR | 2027 | R+ | 2026-12-04 | - | - |
| HRPP | 2027 | Acesso Direto | 2026-12-05 | 2026-12-08 | - |
| ISCMSP | 2027 | Acesso Direto | 2026-12-05 | 2026-12-05 | - |
| ISCMSP | 2027 | R+ | 2026-12-05 | 2026-12-05 | - |
| HRPP | 2027 | R+ | 2026-12-05 | - | - |
| Hospital Cemil | 2027 | Acesso Direto | 2026-12-05 | - | - |
| SCMSP divulgado | 2027 | Acesso Direto | 2026-12-05 | 2026-12-07 | - |
| SCMSP divulgado | 2027 | R+ | 2026-12-05 | 2026-12-07 | - |
| Hospital Santa Lúcia | 2027 | Acesso Direto | 2026-12-05 | - | - |
| Instituto Penido Burnier | 2027 | Acesso Direto | 2026-12-05 | - | - |
| HPP | 2027 | R+ | 2026-12-06 | 2026-12-07 | 2026-12-16 |
| USP-SP | 2027 | Acesso Direto | 2026-12-06 | 2026-12-07 | 2027-01-29 |
| USP-SP | 2027 | R+ | 2026-12-06 | 2026-12-07 | - |
| SES-GO | 2027 | Acesso Direto | 2026-12-06 | 2026-12-07 | - |
| SES-GO | 2027 | R+ | 2026-12-06 | 2026-12-07 | - |
| IPSEMG | 2027 | Acesso Direto | 2026-12-06 | 2026-12-07 | 2026-12-18 |
| IPSEMG | 2027 | R+ | 2026-12-06 | 2026-12-07 | 2026-12-18 |
| SESAPI | 2027 | Acesso Direto | 2026-12-06 | - | 2026-12-15 |
| SESAPI | 2027 | R+ | 2026-12-06 | - | 2026-12-15 |
| Instituto IMS | 2027 | Acesso Direto | 2026-12-06 | 2026-12-07 | - |
| Hospital Ville Roy | 2027 | Acesso Direto | 2026-12-06 | 2026-12-07 | - |
| Hospital São Domingos | 2027 | Acesso Direto | 2026-12-06 | - | - |
| Hospital Santa Lúcia Sul | 2027 | Acesso Direto | 2026-12-06 | 2026-12-07 | 2026-12-22 |

## 6. Provas Vencidas / Pendentes de Coleta (Top 30)
| Instituição | Ano | Modalidade | Lacuna | Qtd Atual | Prova | Status |
| --- | --- | --- | --- | --- | --- | --- |
| HPP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-29 | scheduled |
| IDPC | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-29 | due_preliminar |
| IDPC | 2027 | R+ | missing_applied | 0 | 2026-11-29 | due_preliminar |
| PSU-GO | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-29 | due_preliminar |
| PSU-GO | 2027 | R+ | missing_applied | 0 | 2026-11-29 | due_preliminar |
| SUS-BA | 2027 | R+ | missing_applied | 0 | 2026-11-29 | scheduled |
| SUS-BA | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-29 | scheduled |
| UNIFESP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-29 | due_preliminar |
| UNIFESP | 2027 | R+ | missing_applied | 0 | 2026-11-29 | due_preliminar |
| UNIMED-JP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-29 | scheduled |
| FMJ | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-28 | scheduled |
| FMJ | 2027 | R+ | missing_applied | 0 | 2026-11-28 | scheduled |
| HEVV | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-28 | due_preliminar |
| HEVV | 2027 | R+ | missing_applied | 0 | 2026-11-28 | due_preliminar |
| IAMSPE | 2027 | R+ | missing_applied | 0 | 2026-11-28 | scheduled |
| IAMSPE | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-28 | scheduled |
| IOG | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-28 | scheduled |
| Santa Casa de Campo Mourão | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-28 | due_preliminar |
| UniCesumar | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-28 | due_preliminar |
| HSJA | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-27 | due_preliminar |
| HSJA | 2027 | R+ | missing_applied | 0 | 2026-11-27 | due_preliminar |
| Hospital ASMIGO | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-27 | scheduled |
| Hospital ASMIGO | 2027 | R+ | missing_applied | 0 | 2026-11-27 | scheduled |
| Hospital Vera Cruz | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-27 | due_preliminar |
| HABM | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-26 | due_preliminar |
| SMS-SJRP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-25 | due_preliminar |
| FAMERP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-24 | due_preliminar |
| FAMERP | 2027 | R+ | missing_applied | 0 | 2026-11-24 | due_preliminar |
| Hospital Plantadores de Cana | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-24 | due_preliminar |
| Hospital Plantadores de Cana | 2027 | R+ | missing_applied | 0 | 2026-11-24 | due_preliminar |
| SMS-Vitória | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-23 | due_preliminar |
| Vitória Apart Hospital | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-23 | due_preliminar |
| AMRIGS | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| AMRIGS | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Amil | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Amil | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| EMESCAM | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| EMESCAM | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| FMABC | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| FMABC | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| IC-FUC | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Irmandade Santa Casa de Misericórdia de Maringá | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| PRMMT | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| PRMMT | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| PSU-MG | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| PSU-MG | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| SMS-JP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| SMS-JP | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Santa Casa - RP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Santa Casa - RP | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Santa Casa de Maringá | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Santa Casa de Maringá | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Scmrp | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Scmrp | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| UCPel/HUSFP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| UCPel/HUSFP | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Unimed Chapecó Hospital Unimed Chapecó | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Unimed Chapecó Hospital Unimed Chapecó | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Universidade Federal da Fronteira Sul - Campus Passo Fundo | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Universidade Federal da Fronteira Sul - Campus Passo Fundo | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Universidade Federal de Santa Catarina Hospital Universitário | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Universidade Federal de Santa Catarina Hospital Universitário | 2027 | R+ | missing_applied | 0 | 2026-11-22 | due_preliminar |
| Centro de Ensino e Pesquisa da Rede Primavera | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-21 | due_preliminar |
| SCMBH | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-21 | due_preliminar |
| SCMBH | 2027 | R+ | missing_applied | 0 | 2026-11-21 | due_preliminar |
| USP-RP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-20 | due_preliminar |
| USP-RP | 2027 | R+ | missing_applied | 0 | 2026-11-20 | due_preliminar |
| UNINOVE | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-16 | due_preliminar |
| UNINOVE | 2027 | R+ | missing_applied | 0 | 2026-11-16 | due_preliminar |
| Centro Universitário Santa Maria | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-15 | due_definitivo |
| UNICAMP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-15 | due_preliminar |
| UNICAMP | 2027 | R+ | missing_applied | 0 | 2026-11-15 | due_preliminar |
| UNIFSM | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-15 | due_preliminar |
| IC-FUC | 2027 | R+ | missing_applied | 0 | 2026-11-14 | due_preliminar |
| FHSL | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-13 | due_preliminar |
| Fundação Hospitalar São Lucas | 2027 | R+ | missing_applied | 0 | 2026-11-13 | due_preliminar |
| HCOR | 2027 | R+ | missing_applied | 0 | 2026-11-10 | due_definitivo |
| HCOR | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-10 | due_definitivo |
| HNMD | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-08 | due_preliminar |
| Hospital Naval Marcílio Dias | 2027 | R+ | missing_applied | 0 | 2026-11-08 | due_preliminar |
| UEL | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-08 | due_definitivo |
| UEL | 2027 | R+ | missing_applied | 0 | 2026-11-08 | due_definitivo |
| HONPAR | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-06 | due_definitivo |
| HONPAR | 2027 | R+ | missing_applied | 0 | 2026-11-06 | due_definitivo |
| HECI | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-02 | due_preliminar |
| HIAE | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-02 | due_preliminar |
| HIAE | 2027 | R+ | missing_applied | 0 | 2026-11-02 | due_preliminar |
| HIFA | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-02 | due_preliminar |
| HIFA | 2027 | R+ | missing_applied | 0 | 2026-11-02 | due_preliminar |
| PSU ES SUL | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-02 | due_preliminar |
| PSU ES Sul | 2027 | R+ | missing_applied | 0 | 2026-11-02 | due_preliminar |
| APEC | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-01 | due_definitivo |
| Hospital Moinhos de Vento | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-01 | due_preliminar |
| Hospital Moinhos de Vento | 2027 | R+ | missing_applied | 0 | 2026-11-01 | due_preliminar |
| PUC-SP | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-01 | due_preliminar |
| PUC-SP | 2027 | R+ | missing_applied | 0 | 2026-11-01 | due_preliminar |
| UFCSPA | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-01 | due_preliminar |
| UFCSPA | 2027 | R+ | missing_applied | 0 | 2026-11-01 | due_preliminar |
| Unitau | 2027 | Acesso Direto | missing_applied | 0 | 2026-11-01 | due_preliminar |
| Unitau | 2027 | R+ | missing_applied | 0 | 2026-11-01 | due_preliminar |
| FAMENE | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-31 | due_preliminar |
| Faculdade de Medicina Nova Esperança | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-31 | due_preliminar |
| Faculdade de Medicina Nova Esperança | 2027 | R+ | missing_applied | 0 | 2026-10-31 | due_preliminar |
| HCPA | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-31 | due_preliminar |
| HCPA | 2027 | R+ | missing_applied | 0 | 2026-10-31 | due_preliminar |
| Grupo OPTY | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-24 | due_preliminar |
| Opty Rede Integrada de Oftalmologia | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-24 | due_definitivo |
| HOS/BOS | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-19 | due_preliminar |
| Hospital Santa Rita de Cássia | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-19 | due_preliminar |
| HSRC | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-18 | due_preliminar |
| Hospital do Trabalhador | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-18 | due_definitivo |
| Hospital do Trabalhador | 2027 | R+ | missing_applied | 0 | 2026-10-18 | due_definitivo |
| ICC | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-18 | due_definitivo |
| ICC | 2027 | R+ | missing_applied | 0 | 2026-10-18 | due_definitivo |
| Santa Casa - LIMEIRA | 2027 | R+ | missing_applied | 0 | 2026-10-18 | due_preliminar |
| Hospital Universitário Cajuru | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-13 | due_preliminar |
| Hospital Universitário Cajuru | 2027 | R+ | missing_applied | 0 | 2026-10-13 | due_preliminar |
| PUC-PR | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-13 | due_preliminar |
| PUC-PR | 2027 | R+ | missing_applied | 0 | 2026-10-13 | due_preliminar |
| Seleção para PUCPR é aberta | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-13 | due_preliminar |
| Hospital Santa Rita | 2027 | Acesso Direto | missing_applied | 0 | 2026-10-11 | due_definitivo |
| Hospital Santa Rita | 2027 | R+ | missing_applied | 0 | 2026-10-11 | due_definitivo |
| FCM-MG | 2027 | Acesso Direto | missing_applied | 0 | 2026-09-27 | due_definitivo |
| FCM-MG | 2027 | R+ | missing_applied | 0 | 2026-09-27 | due_definitivo |
| Instituto PROVER | 2027 | Acesso Direto | missing_applied | 0 | 2026-09-26 | due_preliminar |
| SMS Curitiba | 2027 | Acesso Direto | missing_applied | 0 | 2026-09-20 | due_preliminar |
| SMS Curitiba | 2027 | R+ | missing_applied | 0 | 2026-09-20 | due_preliminar |
| Secretaria Municipal da Saúde de Curitiba e Fundação Estatal de Atenção à Saúde | 2027 | Acesso Direto | missing_applied | 0 | 2026-09-20 | due_definitivo |
| Secretaria Municipal da Saúde de Curitiba e Fundação Estatal de Atenção à Saúde | 2027 | R+ | missing_applied | 0 | 2026-09-20 | due_definitivo |
| CESUPA | 2027 | Acesso Direto | missing_applied | 0 | 2026-09-13 | due_preliminar |
| CESUPA | 2027 | R+ | missing_applied | 0 | 2026-09-13 | due_preliminar |
| ENARE | 2027 | R+ | missing_applied | 0 | 2026-09-13 | due_preliminar |
| Centro Universitário Ingá Hospital Memorial Uningá | 2026 | Acesso Direto | missing_applied | 0 | 2026-09-02 | due_preliminar |
| Universidade Federal do Pampa | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-31 | due_preliminar |
| Universidade Estadual de Ponta Grossa Hospitais Universitários | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-24 | due_preliminar |
| Hospital Ruy Azeredo | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-23 | due_preliminar |
| Irmandade da Santa Casa de Misericórdia de São José do Rio Preto | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-23 | due_preliminar |
| Irmandade da Santa Casa de Misericórdia de São José do Rio Preto | 2026 | R+ | missing_applied | 0 | 2026-08-23 | due_preliminar |
| Unimed Chapecó Hospital Unimed Chapecó | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-21 | due_preliminar |
| Universidade Estadual do Oeste do Paraná Campus de Cascavel | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-20 | due_preliminar |
| Fundação Antonio Jorge Dino Hospital do Câncer Aldenora Bello | 2026 | R+ | missing_applied | 0 | 2026-08-17 | due_preliminar |
| UFPEL | 2026 | R+ | missing_applied | 0 | 2026-08-14 | due_preliminar |
| Instituto Nossa Senhora Aparecida | 2026 | R+ | missing_applied | 0 | 2026-08-13 | due_preliminar |
| Fundação Pio XII Hospital de Amor de Barretos | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-12 | due_preliminar |
| Hospital Nossa Senhora das Graças | 2026 | R+ | missing_applied | 0 | 2026-08-10 | due_preliminar |
| UEL | 2026 | R+ | missing_applied | 0 | 2026-08-10 | due_definitivo |
| Uespi | 2026 | R+ | missing_applied | 0 | 2026-08-09 | due_preliminar |
| Associação Beneficente Santa Casa de Campo Grande | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-08 | due_preliminar |
| Associação Beneficente Santa Casa de Campo Grande | 2026 | R+ | missing_applied | 0 | 2026-08-08 | due_preliminar |
| Fundação Hospitalar São Lucas | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-07 | due_definitivo |
| HONPAR | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-07 | due_preliminar |
| HONPAR Hospital Norte Paranaense | 2026 | R+ | missing_applied | 0 | 2026-08-07 | due_preliminar |
| Santa Casa de Misericórdia de Araçatuba | 2026 | R+ | missing_applied | 0 | 2026-08-06 | due_preliminar |
| Hospital da Cruz Vermelha Brasileira Filial do Paraná | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-05 | due_preliminar |
| Hospital da Cruz Vermelha Brasileira Filial do Paraná | 2026 | R+ | missing_applied | 0 | 2026-08-05 | due_preliminar |
| Hospital da Cruz Vermelha de Curitiba | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-05 | due_preliminar |
| Hospital e Maternidade SEPACO | 2026 | R+ | missing_applied | 0 | 2026-08-05 | due_definitivo |
| HMCT | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-02 | due_definitivo |
| Instituto de Educação Médica IDOMED | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-02 | due_preliminar |
| Irmandade da Santa Casa de Misericórdia de Fernandópolis | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-01 | due_preliminar |
| Santa Casa de Rondônia | 2026 | Acesso Direto | missing_applied | 0 | 2026-08-01 | due_preliminar |
| Tego | 2026 | Acesso Direto | missing_applied | 0 | 2026-07-26 | due_preliminar |