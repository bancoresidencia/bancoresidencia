# Checklist Mestre — Plataforma Viva (Diretrizes Oficiais + Provas Recentes)

> **Gerado em:** `2026-12-03T03:09:21+00:00` • **Referência temporal:** `2026-12-03`  
> **Escopo:** Etapa 0 (Inventário, Triagem do Acervo Legado e Priorização)  
> **Regra de Governança:** Zero upload automático ao Supabase • Zero cópia de conteúdo de cursinhos como diretriz • Cascata de atualização de materiais/flashcards **pausada** até conclusão dos mesmos.

---

## 1. Decisões Arquiteturais Homologadas

| Dimensão | Decisão Definida |
| :--- | :--- |
| **Bucket de Diretrizes** | Bucket privado dedicado **`official-guidelines`** (100% isolado dos 341 livros legados em `medical-knowledge`) |
| **Idioma das Diretrizes** | JSON integral no **idioma original oficial** + **versão traduzida para `pt-BR`** de alta confiabilidade (`guideline_original.json` + `guideline_ptbr.json`) + figuras em `.webp` |
| **Acervo Existente (`medical-knowledge`)** | Classificado como **`acervo_base_legado`** (341 livros/temas, 15.111 chunks) — preservado intacto e triado para identificar referências desatualizadas |
| **Fontes de Diretrizes** | **Exclusivamente oficiais:** Sociedades Brasileiras consolidadas, Ministério da Saúde (CONITEC/PCDT/PNI/SVSA) e Sociedades Internacionais de alto impacto |
| **Radar de Notícias (apenas gatilho)** | Portal Estratégia MED, Sanarmed, PEBMED e Medscape → verificação a cada **15 dias** |
| **Motor de Provas Recentes** | Medway, Estratégia MED e MedEvo → ciclo a cada **30 dias** (`BancoResidencia_LiveExams_30d`) + `gabarito_status` (`preliminar` / `definitivo`) + `official_exams` |
| **Envio ao Supabase** | **Sempre sob comando explícito** (tanto diretrizes quanto provas permanecem em staging local até autorização) |
| **Cascata Viva (Materiais / Flashcards / Questões)** | Registrada em fila dormente (`guideline_cascade_queue`), **desativada** até os materiais e flashcards estarem prontos |

---

## 2. Triagem do Acervo Atual no Supabase (Etapa 0)

* **Tabela `public.study_materials` (Supabase):** `0` registros (vazia na nuvem; `6` resumos-piloto locais em `src/data/studyMaterialsData.ts`).
* **Bucket `medical-knowledge`:** `341` livros/temas base (`15,111` chunks em `21` especialidades) → **100% classificados como `acervo_base_legado`** (`0` diretrizes oficiais puras em JSON estruturado).
* **Manifesto `todas_referencias_unificadas.json` (Supabase Storage):** `4,070` referências bibliográficas triadas — revelando centenas de citações anteriores a 2022 que exigem substituição por diretrizes oficiais vigentes:

| Órgão / Sociedade (Triagem em 4.070 refs) | Refs Encontradas | Intervalo de Anos | Refs ≤ 2022 (Sinal de Atualização) | Refs ≥ 2024 |
| :--- | :---: | :---: | :---: | :---: |
| Ministério da Saúde / PCDT / CONITEC | 516 | 2011–2026 | 94 | 187 |
| FEBRASGO | 179 | 2011–2026 | 17 | 21 |
| SBU / AUA / EAU (Urologia) | 121 | 2012–2026 | 33 | 29 |
| SBP (Pediatria) | 115 | 2018–2026 | 14 | 49 |
| WHO / OMS | 78 | 2013–2026 | 9 | 15 |
| INCA / NCCN / ESMO / SBOC | 77 | 2010–2026 | 5 | 36 |
| ATLS / ACS / CBC / WSES | 35 | 2012–2026 | 7 | 9 |
| SBD / ADA (Diabetes) | 34 | 2017–2026 | 6 | 26 |
| AHA / ACC | 33 | 2015–2026 | 5 | 43 |
| SBC (Cardiologia) | 32 | 2017–2025 | 9 | 19 |
| ACOG / FIGO | 31 | 2017–2026 | 16 | 10 |
| SBN / KDIGO (Nefrologia) | 27 | 2012–2026 | 23 | 16 |
| SBR / EULAR / ACR | 26 | 2017–2026 | 12 | 5 |
| SBPT / GOLD / GINA (Pneumo) | 23 | 2021–2026 | 1 | 36 |
| Surviving Sepsis / AMIB / ILAS | 15 | 2020–2026 | 3 | 13 |
| ESC (Cardiologia) | 14 | 2015–2026 | 3 | 11 |
| SBEM / ATA / Endocrine Society | 13 | 2022–2026 | 3 | 2 |
| SBI / IDSA (Infecto) | 11 | 2019–2026 | 2 | 3 |
| ADA (Diabetes) | 10 | 2024–2026 | 0 | 16 |
| SBH / EASL / AASLD / ACG | 8 | 2016–2025 | 2 | 8 |
| ABP / APA / DSM-5 | 6 | 2024–2026 | 0 | 3 |
| ABHH / ASH (Hematologia) | 3 | 2019–2019 | 1 | 0 |
| SBOT (Ortopedia) | 3 | — | 0 | 0 |
| ABN / AAN (Neurologia) | 2 | 2024–2025 | 0 | 2 |
| SBDerm (Dermatologia) | 1 | — | 0 | 0 |

---

## 3. Checklist de Diretrizes Oficiais Faltantes (115 Diretrizes Canônicas • Cobertura 100% / 95 de 95 Temas)

Mapeadas sobre a Taxonomia v3 (`6` especialidades / `95` temas / `786` focos) — **zero temas descobertos** (`95/95` temas e `786/786` focos ancorados).

### Prioridade P0 — Críticas (32 diretrizes • Máxima incidência em provas + mudanças 2024–2026)

| Status | ID | Diretriz Oficial | Órgão / Sociedade | Edição Alvo | Idioma | Especialidade › Tema (v3) | Refs Legadas ≤2022 |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- | :---: |
| [x] | `DIR-P0-01` | [Diretriz Brasileira de Hipertensão Arterial](https://www.portal.cardiol.br/diretrizes) | SBC / SBH / SBN | 2025/2026 | `pt-BR` | Clínica Médica › Cardiologia | 9 |
| [x] | `DIR-P0-02` | [ESC/AHA Guidelines for the Management of Elevated Blood Pressure and Hypertension](https://www.escardio.org/Guidelines) | ESC / AHA-ACC | 2024/2025 | `en -> pt-BR` | Clínica Médica › Cardiologia | 3 |
| [x] | `DIR-P0-03` | [Diretriz Oficial da Sociedade Brasileira de Diabetes (Diagnóstico, DM2, DM1, Gestacional, Complicações)](https://diretriz.diabetes.org.br/) | SBD | 2025/2026 | `pt-BR` | Clínica Médica › Endocrinologia e Metabologia | 6 |
| [ ] | `DIR-P0-04` | [Standards of Care in Diabetes (ADA)](https://diabetesjournals.org/care) | ADA | 2026 | `en -> pt-BR` | Clínica Médica › Endocrinologia e Metabologia | 0 |
| [x] | `DIR-P0-05` | [Diretriz Brasileira de Síndromes Coronarianas Agudas (IAMCSST / IAMSSST / AI)](https://www.portal.cardiol.br/diretrizes) | SBC / ESC | 2024/2025 | `pt-BR` | Clínica Médica › Cardiologia | 9 |
| [x] | `DIR-P0-06` | [Diretriz Brasileira de Insuficiência Cardíaca Crônica e Aguda (Quádrupla Terapia / ICFEp)](https://www.portal.cardiol.br/diretrizes) | SBC / ESC | 2024/2025 | `pt-BR` | Clínica Médica › Cardiologia | 9 |
| [x] | `DIR-P0-07` | [Atualização da Diretriz Brasileira de Dislipidemias e Prevenção da Aterosclerose](https://www.portal.cardiol.br/diretrizes) | SBC | 2025 | `pt-BR` | Clínica Médica › Cardiologia | 9 |
| [x] | `DIR-P0-08` | [Calendário Nacional de Vacinação (PNI — Criança, Adolescente, Adulto, Gestante, Idoso) + CRIE](https://www.gov.br/saude/pt-br/vacinacao/calendario) | Ministério da Saúde (PNI) | 2025/2026 | `pt-BR` | Pediatria › Imunizações | 94 |
| [x] | `DIR-P0-09` | [Manual de Diagnóstico e Manejo Clínico da Dengue (Adulto e Criança) e Arboviroses](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/d/dengue) | Ministério da Saúde | 2024/2025 | `pt-BR` | Clínica Médica › Infectologia | 94 |
| [x] | `DIR-P0-10` | [PCDT para Atenção Integral às Pessoas com Infecções Sexualmente Transmissíveis (IST)](https://www.gov.br/conitec/pt-br) | Ministério da Saúde / CONITEC | 2024/2025 | `pt-BR` | Ginecologia › Infecções Genitais e ISTs | 94 |
| [x] | `DIR-P0-11` | [PCDT Manejo da Infecção pelo HIV em Adultos + PCDT PrEP e PEP](https://www.gov.br/aids/pt-br/central-de-conteudo/pcdts) | Ministério da Saúde / CONITEC | 2024/2025 | `pt-BR` | Clínica Médica › Infectologia | 94 |
| [x] | `DIR-P0-12` | [Manual de Recomendações para o Controle da Tuberculose no Brasil (+ Esquema BPaL/M)](https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/t/tuberculose) | Ministério da Saúde | 2024/2025 | `pt-BR` | Clínica Médica › Infectologia | 94 |
| [x] | `DIR-P0-13` | [Diretrizes Brasileiras para Rastreamento do Câncer do Colo do Útero (Teste Molecular DNA-HPV)](https://www.gov.br/inca/pt-br) | INCA / MS / FEBRASGO | 2025/2026 | `pt-BR` | Ginecologia › Oncologia Ginecológica | 5 |
| [ ] | `DIR-P0-14` | [Diretrizes para Detecção Precoce do Câncer de Mama (MS/INCA + Consenso SBM/FEBRASGO/CBR)](https://www.gov.br/inca/pt-br) | INCA / MS / FEBRASGO / SBM | 2024/2025 | `pt-BR` | Ginecologia › Mastologia | 5 |
| [x] | `DIR-P0-15` | [GINA — Global Strategy for Asthma Management and Prevention](https://ginasthma.org/reports/) | GINA | 2025/2026 | `en -> pt-BR` | Clínica Médica › Pneumologia | 1 |
| [x] | `DIR-P0-16` | [GOLD — Global Strategy for Prevention, Diagnosis and Management of COPD](https://goldcopd.org/gold-reports/) | GOLD | 2025/2026 | `en -> pt-BR` | Clínica Médica › Pneumologia | 1 |
| [x] | `DIR-P0-17` | [KDIGO Clinical Practice Guideline for Evaluation and Management of Chronic Kidney Disease (DRC)](https://kdigo.org/guidelines/) | KDIGO / SBN | 2024/2025 | `en -> pt-BR` | Clínica Médica › Nefrologia | 23 |
| [x] | `DIR-P0-18` | [Surviving Sepsis Campaign: International Guidelines for Management of Sepsis and Septic Shock (+ ILAS)](https://www.sccm.org/SurvivingSepsisCampaign) | SSC / ESICM / SCCM / ILAS | 2024/2025 | `en -> pt-BR` | Clínica Médica › Medicina Intensiva | 3 |
| [x] | `DIR-P0-19` | [ATLS — Advanced Trauma Life Support (Atualizações 10ª → 11ª Edição)](https://www.facs.org/quality-programs/trauma/education/advanced-trauma-life-support/) | ACS (American College of Surgeons) | 11ª ed. (2025/2026) | `en -> pt-BR` | Cirurgia Geral › Trauma e Emergência Cirúrgica | 7 |
| [x] | `DIR-P0-20` | [AHA Guidelines for CPR and Emergency Cardiovascular Care (ACLS / PALS / BLS)](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines) | AHA / SBC | 2025 | `en -> pt-BR` | Clínica Médica › Medicina de Emergência | 5 |
| [x] | `DIR-P0-21` | [Protocolos FEBRASGO + Manual MS: Pré-Eclâmpsia, Eclâmpsia e Hipertensão na Gestação](https://www.febrasgo.org.br/) | FEBRASGO / Ministério da Saúde | 2024/2025 | `pt-BR` | Obstetrícia › Síndromes Hipertensivas na Gestação | 17 |
| [ ] | `DIR-P0-22` | [Protocolo FEBRASGO / OPAS-MS: Hemorragia Pós-Parto (HPP — Estratégia Zero Morte Materna)](https://www.febrasgo.org.br/) | FEBRASGO / OPAS / MS | 2024/2025 | `pt-BR` | Obstetrícia › Puerpério e Lactação | 17 |
| [x] | `DIR-P0-23` | [Manual de Gestação de Alto Risco + Caderno de Pré-Natal de Baixo Risco](https://www.gov.br/saude/pt-br) | Ministério da Saúde | 2024/2025 | `pt-BR` | Obstetrícia › Assistência Pré-Natal | 94 |
| [x] | `DIR-P0-24` | [Diretrizes de Reanimação Neonatal (≥34 semanas e <34 semanas) da SBP](https://www.sbp.com.br/reanimacao/) | SBP | 2024/2025 | `pt-BR` | Pediatria › Neonatologia | 14 |
| [x] | `DIR-P0-25` | [Lista Nacional de Notificação Compulsória de Doenças, Agravos e Eventos de Saúde Pública (Portarias GM/MS)](https://www.gov.br/saude/pt-br/composicao/svsa) | Ministério da Saúde (SVSA) | 2025/2026 | `pt-BR` | Medicina Preventiva e Social › Vigilância em Saúde | 94 |
| [x] | `DIR-P0-26` | [Guia de Vigilância em Saúde (Volume Único / 6ª Edição atualizada)](https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/svsa) | Ministério da Saúde (SVSA) | 2024/2025 | `pt-BR` | Medicina Preventiva e Social › Vigilância em Saúde | 94 |
| [x] | `DIR-P0-27` | [PCDT de Prevenção da Transmissão Vertical de HIV, Sífilis e Hepatites Virais](https://www.gov.br/aids/pt-br/central-de-conteudo/pcdts) | Ministério da Saúde / CONITEC | 2024/2025 | `pt-BR` | Obstetrícia › Infecções na Gestação | 94 |
| [x] | `DIR-P0-28` | [Diretriz Brasileira de Fibrilação Atrial (SBC) + ESC AF Guidelines](https://www.escardio.org/Guidelines) | SBC / ESC | 2024/2025 | `en -> pt-BR` | Clínica Médica › Cardiologia | 3 |
| [x] | `DIR-P0-29` | [Legislação Estruturante do SUS (CF/88 arts. 196–200, Leis 8.080/90, 8.142/90, Decreto 7.508/11, LC 141/12)](https://www.gov.br/saude/pt-br) | Ministério da Saúde / Planalto | Vigente 2025/2026 | `pt-BR` | Medicina Preventiva e Social › Legislação Sanitária e SUS | 94 |
| [x] | `DIR-P0-30` | [Protocolos FEBRASGO / MS: Hemorragias da Primeira Metade (Abortamento, Gravidez Ectópica e DTG)](https://www.febrasgo.org.br/) | FEBRASGO / Ministério da Saúde | 2024/2025 | `pt-BR` | Obstetrícia › Hemorragias da Primeira Metade | 17 |
| [ ] | `DIR-P0-31` | [Protocolos FEBRASGO / MS: Hemorragias da Segunda Metade (Placenta Prévia, DPP, Rotura Uterina, Acretismo)](https://www.febrasgo.org.br/) | FEBRASGO / Ministério da Saúde | 2024/2025 | `pt-BR` | Obstetrícia › Hemorragias da Segunda Metade | 17 |
| [ ] | `DIR-P0-32` | [PALS — Pediatric Advanced Life Support (AHA 2025) + Emergências e Choque Pediátrico (SBP)](https://cpr.heart.org/) | AHA / SBP | 2025 | `en -> pt-BR` | Pediatria › Emergências e UTI Pediátrica | 5 |

### Prioridade P1 — Alta Recorrência Clínica, Cirúrgica, GO e Pediatria (41 diretrizes)

| Status | ID | Diretriz Oficial | Órgão / Sociedade | Edição Alvo | Idioma | Especialidade › Tema (v3) |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| [x] | `DIR-P1-01` | [Diretrizes Brasileiras de Pneumonia Adquirida na Comunidade (PAC) e PAV](https://sbpt.org.br/portal/diretrizes/) | SBPT / IDSA-ATS | 2024/2025 | `pt-BR` | Clínica Médica › Pneumologia |
| [x] | `DIR-P1-02` | [Diretriz de Tromboembolismo Pulmonar (TEP) e TVP](https://www.escardio.org/Guidelines) | ESC / SBPT / SBC | 2024/2025 | `en -> pt-BR` | Clínica Médica › Pneumologia |
| [x] | `DIR-P1-03` | [Diretriz de AVC Isquêmico Agudo e Hemorrágico (Trombólise / Trombectomia)](https://www.abneuro.org.br/) | ABN / AHA-ASA | 2024/2026 | `en -> pt-BR` | Clínica Médica › Neurologia |
| [x] | `DIR-P1-04` | [Diretriz de Valvopatias (SBC / ESC-EACTS / AHA-ACC)](https://www.portal.cardiol.br/diretrizes) | SBC / ESC | 2024/2025 | `pt-BR` | Clínica Médica › Cardiologia |
| [x] | `DIR-P1-05` | [PCDT Hepatites Virais B, C e Delta + Diretrizes SBH/EASL de Cirrose e Complicações (PBE, HDA, Encefalopatia)](https://sbhepatologia.org.br/) | MS / SBH / EASL | 2024/2025 | `pt-BR` | Clínica Médica › Hepatologia |
| [x] | `DIR-P1-06` | [Consenso Brasileiro / ACG: Pancreatite Aguda, HDA Não-Varicosa e Doença Inflamatória Intestinal](https://gi.org/guidelines/) | FBG / SOBED / ACG | 2024/2025 | `en -> pt-BR` | Clínica Médica › Gastroenterologia |
| [x] | `DIR-P1-07` | [Diretrizes SBEM / ATA: Nódulos de Tireoide, Hipotireoidismo, Hipertireoidismo e Obesidade](https://www.endocrino.org.br/) | SBEM / ATA / ABESO | 2024/2025 | `pt-BR` | Clínica Médica › Endocrinologia e Metabologia |
| [x] | `DIR-P1-08` | [Diretrizes WSES / Tokyo Guidelines: Apendicite, Colecistite, Colangite, Diverticulite e Obstrução Intestinal](https://www.wses.org.uk/guidelines/) | WSES / CBC | 2024/2025 | `en -> pt-BR` | Cirurgia Geral › Abdome Agudo |
| [x] | `DIR-P1-09` | [Diretriz de Avaliação Perioperatória Cardiovascular (SBC) + Protocolo ACERTO / ERAS](https://www.portal.cardiol.br/diretrizes) | SBC / CBC / ERAS | 2024/2025 | `pt-BR` | Cirurgia Geral › Perioperatório e Metabologia |
| [ ] | `DIR-P1-10` | [Diretrizes Internacionais de Hérnias da Parede Abdominal (HerniaSurge / EHS)](https://cbc.org.br/) | HerniaSurge / CBC | 2024/2025 | `en -> pt-BR` | Cirurgia Geral › Parede Abdominal e Hérnias |
| [ ] | `DIR-P1-11` | [Protocolos FEBRASGO / OMS: Critérios de Elegibilidade em Anticoncepção (MEC WHO)](https://www.who.int/publications) | WHO / FEBRASGO | 2024/2025 | `en -> pt-BR` | Ginecologia › Planejamento Familiar e Contracepção |
| [x] | `DIR-P1-12` | [Consenso FEBRASGO / ESHRE: Endometriose e Dor Pélvica Crônica](https://www.febrasgo.org.br/) | FEBRASGO / ESHRE | 2024/2025 | `pt-BR` | Ginecologia › Endometriose e Dor Pélvica |
| [x] | `DIR-P1-13` | [Consenso Brasileiro de Terapêutica Hormonal no Climatério (SOBRAC / FEBRASGO)](https://www.febrasgo.org.br/) | SOBRAC / FEBRASGO | 2024/2025 | `pt-BR` | Ginecologia › Climatério e Menopausa |
| [x] | `DIR-P1-14` | [Diretriz Nacional de Assistência ao Parto Normal (CONITEC / MS / FEBRASGO)](https://www.gov.br/conitec/pt-br) | Ministério da Saúde / FEBRASGO | 2024/2025 | `pt-BR` | Obstetrícia › Parto e Assistência Obstétrica |
| [x] | `DIR-P1-15` | [Protocolos FEBRASGO / SBD / ACOG: Diabetes Mellitus Gestacional e Intercorrências Clínicas na Gestação](https://www.febrasgo.org.br/) | FEBRASGO / SBD / ACOG | 2024/2025 | `pt-BR` | Obstetrícia › Intercorrências Clínicas na Gestação |
| [x] | `DIR-P1-16` | [Documentos Científicos SBP: Aleitamento Materno, Alimentação Complementar e Puericultura (Marcos DNPM)](https://www.sbp.com.br/documentos-cientificos/) | SBP / Ministério da Saúde | 2024/2025 | `pt-BR` | Pediatria › Puericultura e Nutrição |
| [x] | `DIR-P1-17` | [Diretrizes SBP: Bronquiolite Viral Aguda (VSR / Nirsevimabe), Asma e Pneumonia na Infância](https://www.sbp.com.br/documentos-cientificos/) | SBP / MS | 2024/2025 | `pt-BR` | Pediatria › Pneumologia Pediátrica |
| [x] | `DIR-P1-18` | [Diretrizes SBP / AAP: Icterícia Neonatal, Sepse Neonatal e Triagem Neonatal (Teste do Pezinho Ampliado)](https://www.sbp.com.br/documentos-cientificos/) | SBP / AAP / MS | 2024/2025 | `pt-BR` | Pediatria › Neonatologia |
| [x] | `DIR-P1-19` | [Diretriz SBP / MS: Doenças Exantemáticas, Doença de Kawasaki, Febre Reumática e Meningite Pediátrica](https://www.sbp.com.br/documentos-cientificos/) | SBP / AHA | 2024/2025 | `pt-BR` | Pediatria › Infectologia Pediátrica |
| [x] | `DIR-P1-20` | [PCDT Hanseníase, Leishmanioses, Malária, Meningites e Profilaxia da Raiva Humana](https://www.gov.br/saude/pt-br) | Ministério da Saúde (SVSA) | 2024/2025 | `pt-BR` | Clínica Médica › Infectologia |
| [x] | `DIR-P1-21` | [Diretrizes IDSA / SBI / ESC: Endocardite Infecciosa (Duke-ISCVID), Meningite Bacteriana e ITU em Adultos](https://www.idsociety.org/practice-guideline/) | IDSA / SBI / ESC | 2024/2025 | `en -> pt-BR` | Clínica Médica › Infectologia |
| [x] | `DIR-P1-22` | [Política Nacional de Atenção Básica (PNAB) e Financiamento da APS (Portarias GM/MS 2024–2026)](https://www.gov.br/saude/pt-br) | Ministério da Saúde | 2024/2026 | `pt-BR` | Medicina Preventiva e Social › Atenção Primária à Saúde |
| [x] | `DIR-P1-23` | [Código de Ética Médica (CFM) + Resoluções CFM recentes (Telemedicina, Publicidade Médica, Morte Encefálica)](https://portal.cfm.org.br/) | CFM | 2024/2026 | `pt-BR` | Medicina Preventiva e Social › Ética Médica e Bioética |
| [ ] | `DIR-P1-24` | [Lista de Doenças Relacionadas ao Trabalho (LDRT — Portaria GM/MS 1.999/2023+) + NR-7/PCMSO](https://www.gov.br/saude/pt-br) | Ministério da Saúde / MTE | 2024/2025 | `pt-BR` | Medicina Preventiva e Social › Saúde do Trabalhador |
| [x] | `DIR-P1-25` | [Diretrizes SBU / EAU / AUA: Litíase Urinária, HPB e Rastreamento/Estadiamento de Câncer de Próstata](https://uroweb.org/guidelines) | SBU / EAU / AUA | 2024/2025 | `en -> pt-BR` | Cirurgia Geral › Urologia |
| [x] | `DIR-P1-26` | [Diretriz Brasileira de Ventilação Mecânica (AMIB / SBPT) e SDRA (ATS/ESICM)](https://amib.org.br/) | AMIB / SBPT / ESICM | 2024/2025 | `pt-BR` | Clínica Médica › Medicina Intensiva |
| [x] | `DIR-P1-27` | [Protocolos FEBRASGO / FIGO: Vitalidade Fetal, Cardiotocografia Intraparto e Dopplervelocimetria](https://www.febrasgo.org.br/) | FEBRASGO / FIGO | 2024/2025 | `pt-BR` | Obstetrícia › Vitalidade e Sofrimento Fetal |
| [x] | `DIR-P1-28` | [Protocolos FEBRASGO / ACOG: Trabalho de Parto Prematuro, Corticoterapia Antenatal e RPMO](https://www.febrasgo.org.br/) | FEBRASGO / ACOG | 2024/2025 | `pt-BR` | Obstetrícia › Prematuridade e Amniorrexe |
| [x] | `DIR-P1-29` | [Consenso FIGO / FEBRASGO: Sangramento Uterino Anormal (PALM-COEIN), Miomatose e Pólipos](https://www.febrasgo.org.br/) | FEBRASGO / FIGO | 2024/2025 | `pt-BR` | Ginecologia › Sangramento e Patologias Benignas |
| [x] | `DIR-P1-30` | [Protocolos FEBRASGO / International PCOS Guideline: Amenorreia, SOP e Hiperprolactinemia](https://www.febrasgo.org.br/) | FEBRASGO / Monash-ESHRE | 2024/2025 | `pt-BR` | Ginecologia › Ginecologia Endócrina |
| [x] | `DIR-P1-31` | [Norma Técnica MS: Prevenção e Tratamento dos Agravos Resultantes da Violência Sexual (+ Aborto Legal)](https://www.gov.br/saude/pt-br) | Ministério da Saúde / FEBRASGO | 2024/2025 | `pt-BR` | Ginecologia › Sexualidade e Violência Sexual |
| [x] | `DIR-P1-32` | [Diretrizes SBP / MS: Diarreia Aguda (TRO/Zinco), DRGE, Doença Celíaca e APLV na Infância](https://www.sbp.com.br/documentos-cientificos/) | SBP / ESPGHAN / MS | 2024/2025 | `pt-BR` | Pediatria › Gastroenterologia Pediátrica |
| [x] | `DIR-P1-33` | [Diretrizes SBP / SBN: ITU na Infância, Síndrome Nefrótica, GNPE e SHU Pediátrica](https://www.sbp.com.br/documentos-cientificos/) | SBP / SBN / KDIGO | 2024/2025 | `pt-BR` | Pediatria › Nefrologia Pediátrica |
| [x] | `DIR-P1-34` | [Diretrizes ANVISA / OMS / CDC: Prevenção de Infecção de Sítio Cirúrgico (ISC) e Antibioticoprofilaxia](https://www.gov.br/anvisa/pt-br) | ANVISA / WHO / CBC | 2024/2025 | `pt-BR` | Cirurgia Geral › Técnica Cirúrgica e Infecção |
| [x] | `DIR-P1-35` | [Manual MS / SBQ / ISBI: Cartilha e Diretrizes de Atendimento ao Paciente Grande Queimado](https://www.gov.br/saude/pt-br) | Ministério da Saúde / SBQ / ISBI | 2024/2025 | `pt-BR` | Cirurgia Geral › Queimaduras e Cirurgia Plástica |
| [ ] | `DIR-P1-36` | [Diretrizes Tokyo / SBH / CBCD: Litíase Biliar, Lesão de Via Biliar, Tumores Hepáticos e Esplenectomia](https://sbhepatologia.org.br/) | CBCD / SBH / Tokyo Guidelines | 2024/2025 | `en -> pt-BR` | Cirurgia Geral › Cirurgia Hepatobiliar e Esplênica |
| [x] | `DIR-P1-37` | [Diretrizes SBCP / ASCRS: Câncer Colorretal, Doenças Orificiais, Megacólon e Isquemia Mesentérica](https://sbcp.org.br/) | SBCP / ASCRS | 2024/2025 | `pt-BR` | Cirurgia Geral › Coloproctologia e Intestino Delgado |
| [x] | `DIR-P1-38` | [Diretrizes SBCO / NCCN: Princípios de Cirurgia Oncológica (Estômago, Pâncreas, Melanoma, Sarcomas)](https://www.sboc.org.br/diretrizes) | SBCO / NCCN | 2025/2026 | `en -> pt-BR` | Cirurgia Geral › Cirurgia Oncológica |
| [x] | `DIR-P1-39` | [Políticas e Redes de Atenção à Saúde no SUS (RAS, RAPS, Rede Alyne/Cegonha, PNH, RUE, Atenção Domiciliar)](https://www.gov.br/saude/pt-br) | Ministério da Saúde | 2024/2026 | `pt-BR` | Medicina Preventiva e Social › Políticas e Redes Assistenciais |
| [x] | `DIR-P1-40` | [Caderno de Atenção Primária MS (Rastreamento) + Recomendações USPSTF (Graus A e B)](https://www.uspreventiveservicestaskforce.org/) | Ministério da Saúde / USPSTF | 2024/2026 | `pt-BR` | Medicina Preventiva e Social › Epidemiologia Clínica e Rastreamento |
| [x] | `DIR-P1-41` | [Manual de Preenchimento da Declaração de Óbito (MS/SVSA) + Normas CFM de Atestados e Prontuário](https://www.gov.br/saude/pt-br) | Ministério da Saúde / CFM | 2024/2025 | `pt-BR` | Medicina Preventiva e Social › Medicina Legal e Documentação |

### Prioridade P2 — Subespecialidades, R+ e Consensos Complementares (42 diretrizes)

| Status | ID | Diretriz Oficial | Órgão / Sociedade | Edição Alvo | Idioma | Especialidade › Tema (v3) |
| :---: | :--- | :--- | :--- | :---: | :---: | :--- |
| [x] | `DIR-P2-01` | [Diretrizes SBR / EULAR / ACR: Artrite Reumatoide, Lúpus Eritematoso Sistêmico, Gota e Vasculites](https://www.reumatologia.org.br/) | SBR / EULAR / ACR | 2024/2025 | `en -> pt-BR` | Clínica Médica › Reumatologia |
| [x] | `DIR-P2-02` | [Diretrizes KDIGO: Glomerulopatias, Injúria Renal Aguda (IRA) e Distúrbios Eletrolíticos](https://kdigo.org/guidelines/) | KDIGO / SBN | 2024/2025 | `en -> pt-BR` | Clínica Médica › Nefrologia |
| [x] | `DIR-P2-03` | [Diretrizes ABHH / ASH / MS: Anemias Carenciais, Doença Falciforme, Leucemias, Linfomas e Hemoterapia](https://abhh.org.br/) | ABHH / ASH / MS | 2024/2025 | `pt-BR` | Clínica Médica › Hematologia |
| [x] | `DIR-P2-04` | [Diretrizes SBOC / NCCN / ESMO: Câncer Colorretal, Pulmão, Gástrico e Estadiamento TNM (AJCC)](https://www.sboc.org.br/diretrizes) | SBOC / NCCN / ESMO | 2025/2026 | `en -> pt-BR` | Clínica Médica › Oncologia Clínica |
| [x] | `DIR-P2-05` | [Diretrizes ABP / DSM-5-TR / MS: Depressão, Transtorno Bipolar, Esquizofrenia, Dependência Química e Suicídio](https://www.abp.org.br/) | ABP / APA / MS | 2024/2025 | `pt-BR` | Clínica Médica › Psiquiatria |
| [x] | `DIR-P2-06` | [Diretrizes ABN / ILAE / IHS: Epilepsia, Cefaleias, Demências (Alzheimer) e Doença de Parkinson](https://www.abneuro.org.br/) | ABN / ILAE / IHS | 2024/2025 | `pt-BR` | Clínica Médica › Neurologia |
| [x] | `DIR-P2-07` | [Consensos SBDerm: Melanoma, Câncer de Pele Não-Melanoma, Psoríase, Dermatite Atópica e Farmacodermias](https://www.sbd.org.br/) | SBDerm | 2024/2025 | `pt-BR` | Clínica Médica › Dermatologia |
| [x] | `DIR-P2-08` | [Diretrizes SBGG / AGS Beers Criteria: Avaliação Geriátrica Ampla, Delirium, Quedas e Polifarmácia](https://sbgg.org.br/) | SBGG / AGS | 2024/2025 | `en -> pt-BR` | Clínica Médica › Geriatria |
| [ ] | `DIR-P2-09` | [Manual de Cuidados Paliativos (ANCP / MS) e Controle de Dor Oncológica](https://paliativo.org.br/) | ANCP / Ministério da Saúde | 2024/2025 | `pt-BR` | Clínica Médica › Cuidados Paliativos |
| [x] | `DIR-P2-10` | [Diretrizes ASBAI / WAO: Anafilaxia, Urticária, Rinite Alérgica e Erros Inatos da Imunidade](https://asbai.org.br/) | ASBAI / WAO | 2024/2025 | `pt-BR` | Clínica Médica › Alergia e Imunologia |
| [x] | `DIR-P2-11` | [Diretrizes SBACV / ESVS: Doença Arterial Obstrutiva Periférica, Aneurisma de Aorta e Isquemia Aguda](https://sbacv.org.br/) | SBACV / ESVS | 2024/2025 | `en -> pt-BR` | Cirurgia Geral › Cirurgia Vascular |
| [x] | `DIR-P2-12` | [Diretrizes SBCBM / ASMBS: Indicações e Manejo Pós-Operatório de Cirurgia Bariátrica e Metabólica](https://www.sbcbm.org.br/) | SBCBM / ASMBS | 2024/2025 | `pt-BR` | Cirurgia Geral › Cirurgia Esofagogástrica e Bariátrica |
| [x] | `DIR-P2-13` | [Diretrizes SBA / ASA: Manejo de Via Aérea Difícil, Jejum Pré-Operatório e Anestésicos Locais](https://www.sbahq.org/) | SBA / ASA | 2024/2025 | `en -> pt-BR` | Cirurgia Geral › Anestesiologia e Via Aérea |
| [x] | `DIR-P2-14` | [Diretrizes SBOT: Fraturas Expostas (Gustilo-Anderson), Síndrome Compartimental e Ortopedia](https://sbot.org.br/) | SBOT | 2024/2025 | `pt-BR` | Cirurgia Geral › Ortopedia e Traumatologia |
| [x] | `DIR-P2-15` | [Diretrizes ABORL-CCF: Otites, Rinossinusites, Vertigem, Epistaxe e Emergências ORL](https://aborlccf.org.br/) | ABORL-CCF | 2024/2025 | `pt-BR` | Clínica Médica › Otorrinolaringologia |
| [x] | `DIR-P2-16` | [Manual de Toxicologia Clínica e Animais Peçonhentos (MS / ABRACIT)](https://www.gov.br/saude/pt-br) | Ministério da Saúde / ABRACIT | 2024/2025 | `pt-BR` | Clínica Médica › Toxicologia Clínica |
| [x] | `DIR-P2-17` | [Diretrizes FEBRASGO / IUGA / ICS: Incontinência Urinária e Prolapso de Órgãos Pélvicos](https://www.febrasgo.org.br/) | FEBRASGO / ICS | 2024/2025 | `pt-BR` | Ginecologia › Uroginecologia |
| [x] | `DIR-P2-18` | [Diretrizes ABTO / CFM / MS: Diagnóstico de Morte Encefálica, Doação e Transplante de Órgãos Sólidos](https://site.abto.org.br/) | ABTO / CFM / MS | 2024/2025 | `pt-BR` | Cirurgia Geral › Transplantes de Órgãos Sólidos |
| [ ] | `DIR-P2-19` | [Diretrizes BRASPEN / ESPEN: Terapia Nutricional Enteral, Parenteral e Síndrome de Realimentação](https://www.braspen.org/) | BRASPEN / ESPEN | 2024/2025 | `pt-BR` | Clínica Médica › Nutrologia |
| [x] | `DIR-P2-20` | [Diretrizes CBO: Glaucoma, Olho Vermelho, Retinopatia Diabética e Urgências Oftalmológicas](https://www.cbo.net.br/) | CBO (Conselho Brasileiro de Oftalmologia) | 2024/2025 | `pt-BR` | Clínica Médica › Oftalmologia |
| [x] | `DIR-P2-21` | [Consensos Semiológicos Oficiais (SBC Ausculta/PA, ABN Exame Neurológico, SBPT Semiologia Respiratória)](https://www.portal.cardiol.br/diretrizes) | SBC / ABN / SBPT | 2024/2025 | `pt-BR` | Clínica Médica › Semiologia e Propedêutica Médica |
| [x] | `DIR-P2-22` | [Diretrizes SBCCP / NCCN: Tumores de Cabeça e Pescoço, Nódulos Cervicais e Traqueostomia](https://sbccp.org.br/) | SBCCP / NCCN | 2024/2025 | `pt-BR` | Cirurgia Geral › Cabeça e Pescoço |
| [x] | `DIR-P2-23` | [Diretrizes SBCT / SOBED: Derrame Pleural, Pneumotórax, Nódulo Pulmonar Solitário e Endoscopia Intervencionista](https://sobed.org.br/) | SBCT / SOBED / BTS | 2024/2025 | `pt-BR` | Cirurgia Geral › Cirurgia Torácica e Endoscopia |
| [x] | `DIR-P2-24` | [Diretrizes SBN / BTF / SBCCV: TCE Grave (Brain Trauma Foundation), Hemorragia Subaracnóidea e Cirurgia Cardíaca](https://www.portal.cardiol.br/diretrizes) | BTF / SBN / SBCCV | 2024/2025 | `en -> pt-BR` | Cirurgia Geral › Neurocirurgia e Cirurgia Cardíaca |
| [x] | `DIR-P2-25` | [Caderneta e Diretrizes MS / SBP: Saúde do Adolescente, Puberdade, Sigilo e Contracepção na Adolescência](https://www.sbp.com.br/documentos-cientificos/) | SBP / Ministério da Saúde | 2024/2025 | `pt-BR` | Pediatria › Medicina do Adolescente |
| [x] | `DIR-P2-26` | [Diretrizes CIPE / SBP / EAU: Estenose Hipertrófica de Piloro, Invaginação, Criptorquidia, Refluxo Vesicoureteral e Fimose](https://www.sbp.com.br/documentos-cientificos/) | CIPE / SBP / EAU | 2024/2025 | `pt-BR` | Pediatria › Cirurgia e Urologia Pediátrica |
| [x] | `DIR-P2-27` | [Diretrizes SBC / SBP: Cardiopatias Congênitas, Teste do Coraçãozinho e Hipertensão na Infância](https://www.sbp.com.br/documentos-cientificos/) | SBC / SBP | 2024/2025 | `pt-BR` | Pediatria › Cardiologia Pediátrica |
| [x] | `DIR-P2-28` | [Diretrizes SBP / SBD / ISPAD: Baixa Estatura, Puberdade Precoce, DM1/CAD Pediátrica e Hiperplasia Adrenal Congênita](https://www.sbp.com.br/documentos-cientificos/) | SBP / SBD / ISPAD | 2024/2025 | `pt-BR` | Pediatria › Endocrinologia Pediátrica |
| [x] | `DIR-P2-29` | [Diretrizes SBP / ABHH / MS: Anemia Ferropriva na Infância, Doença Falciforme Pediátrica e PTI](https://www.sbp.com.br/documentos-cientificos/) | SBP / ABHH / MS | 2024/2025 | `pt-BR` | Pediatria › Hematologia Pediátrica |
| [x] | `DIR-P2-30` | [Protocolo INCA / SOBOPE / SBP: Diagnóstico Precoce do Câncer Infantojuvenil (LLA, Tumor de Wilms, Neuroblastoma, Retinoblastoma)](https://www.gov.br/inca/pt-br) | INCA / SOBOPE / SBP | 2024/2025 | `pt-BR` | Pediatria › Oncologia Pediátrica |
| [x] | `DIR-P2-31` | [Diretrizes SBP / SBNI: Crise Febril, Epilepsia Infantil, TEA e TDAH na Infância](https://www.sbp.com.br/documentos-cientificos/) | SBP / SBNI | 2024/2025 | `pt-BR` | Pediatria › Neurologia Pediátrica |
| [x] | `DIR-P2-32` | [Diretrizes SBP / SBOT / SBR: AIJ, Púrpura de Henoch-Schönlein (IgA), DDQ, Sinovite Transitória e Epifisiólise](https://www.sbp.com.br/documentos-cientificos/) | SBP / SBR / SBOT | 2024/2025 | `pt-BR` | Pediatria › Reumatologia e Ortopedia Pediátrica |
| [x] | `DIR-P2-33` | [Consenso SBP / ASBAI: Alergia Alimentar (APLV), Dermatite Atópica, Anafilaxia e Imunodeficiências Pediátricas](https://www.sbp.com.br/documentos-cientificos/) | SBP / ASBAI | 2024/2025 | `pt-BR` | Pediatria › Alergia e Imunologia Pediátrica |
| [x] | `DIR-P2-34` | [Diretrizes SBP / SBGM: Síndrome de Down, Síndromes Genéticas Prevalentes e Dermatologia Pediátrica](https://www.sbp.com.br/documentos-cientificos/) | SBP / Ministério da Saúde | 2024/2025 | `pt-BR` | Pediatria › Dermatologia e Genética Pediátrica |
| [x] | `DIR-P2-35` | [Protocolo FEBRASGO: Modificações Fisiológicas da Gestação, Diagnóstico de Gravidez e Embriologia Clínica](https://www.febrasgo.org.br/) | FEBRASGO | 2024/2025 | `pt-BR` | Obstetrícia › Embriologia e Fisiologia Obstétrica |
| [x] | `DIR-P2-36` | [Protocolos FEBRASGO / ISUOG: Rastreamento de Aneuploidias, RCIU, Gestação Gemelar e Isoimunização Rh](https://www.febrasgo.org.br/) | FEBRASGO / ISUOG | 2024/2025 | `pt-BR` | Obstetrícia › Medicina Fetal e Gemelaridade |
| [x] | `DIR-P2-37` | [Protocolos FEBRASGO: Semiologia Ginecológica, Anatomia Pélvica e Cirurgia Ginecológica Minimamente Invasiva](https://www.febrasgo.org.br/) | FEBRASGO | 2024/2025 | `pt-BR` | Ginecologia › Fundamentos e Cirurgia Ginecológica |
| [x] | `DIR-P2-38` | [Protocolos FEBRASGO / ASRM / ESHRE: Propedêutica da Infertilidade Conjugal e Reprodução Assistida](https://www.febrasgo.org.br/) | FEBRASGO / ESHRE / ASRM | 2024/2025 | `pt-BR` | Ginecologia › Infertilidade e Reprodução Assistida |
| [x] | `DIR-P2-39` | [Documentos Históricos e Modelos Assistenciais do SUS (Relatório 8ª CNS, Declaração de Alma-Ata/Astana, MS)](https://www.gov.br/saude/pt-br) | Ministério da Saúde / WHO | Referência Canônica | `pt-BR` | Medicina Preventiva e Social › História e Modelos Assistenciais |
| [x] | `DIR-P2-40` | [Indicadores Básicos para a Saúde no Brasil (RIPSA / MS / DATASUS / IBGE — Transição Demográfica e Epidemiológica)](https://www.gov.br/saude/pt-br) | Ministério da Saúde / RIPSA / OPAS | 2024/2025 | `pt-BR` | Medicina Preventiva e Social › Demografia e Indicadores Sanitários |
| [x] | `DIR-P2-41` | [Diretrizes Metodológicas MS / EQUATOR / GRADE: Estudos Epidemiológicos, Causalidade, Viés e Revisões Sistemáticas](https://www.equator-network.org/) | Ministério da Saúde / GRADE / EQUATOR | 2024/2025 | `pt-BR` | Medicina Preventiva e Social › Estudos Epidemiológicos e Causalidade |
| [x] | `DIR-P2-42` | [Diretrizes Metodológicas de Avaliação Econômica e Bioestatística Clínica (REBRATS / CONITEC / MS)](https://www.gov.br/conitec/pt-br) | Ministério da Saúde / CONITEC / REBRATS | 2024/2025 | `pt-BR` | Medicina Preventiva e Social › Bioestatística |

---

## 4. Checklist de Provas Recentes 2027 Faltantes por Prioridade

Instituições catalogadas no banco: `{"ativa": 247, "inativa": 706, "migrada_unificado": 16, "nova_descoberta": 175}` *(instituições inativas nos últimos 2 ciclos e ausentes nos 3 portais foram excluídas automaticamente; participantes de provas unificadas AMRIGS/ENARE foram desduplicadas)*.

### Tier 1 — Máxima Demanda Nacional (Já aplicadas até 2026-12-03 • 13 provas)

| Status | Instituição (2027) | Modalidades Faltantes | Data Prova | Gab. Preliminar | Gab. Definitivo | Banca |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| [ ] | **USP-RP** | Acesso Direto + R+ | 2026-11-20 | 2026-11-20 | — | HCFMRP |
| [ ] | **UNICAMP** | Acesso Direto + R+ | 2026-11-15 | 2026-11-15 | — | Unicamp |
| [ ] | **UNIFESP** | Acesso Direto + R+ | 2026-11-29 | 2026-11-29 | — | Unifesp / Coreme |
| [ ] | **PSU-MG** | Acesso Direto + R+ | 2026-11-22 | 2026-11-22 | — | AREMG |
| [ ] | **AMRIGS** | Acesso Direto + R+ | 2026-11-22 | 2026-11-23 | 2026-12-07 | Fundatec |
| [ ] | **HIAE** | Acesso Direto + R+ | 2026-11-02 | 2026-11-04 | — | Vunesp |
| [ ] | **ENARE** | R+ | 2026-09-13 | 2026-09-14 | — | EBSERH / FGV |
| [ ] | **IAMSPE** | R+ + Acesso Direto | 2026-11-28 | 2026-11-30 | 2026-12-15 | Avança São Paulo |
| [ ] | **SUS-BA** | R+ + Acesso Direto | 2026-11-29 | 2026-12-02 | — | CEREM-BA / Strix Educação |
| [ ] | **PSU-GO** | Acesso Direto + R+ | 2026-11-29 | 2026-11-29 | — | CEREM-GO / AREMG |
| [ ] | **FAMERP** | Acesso Direto + R+ | 2026-11-24 | 2026-11-24 | — | Famerp |
| [ ] | **HCPA** | Acesso Direto + R+ | 2026-10-31 | 2026-11-04 | — | FundMed |
| [ ] | **UFCSPA** | Acesso Direto + R+ | 2026-11-01 | 2026-11-04 | — | FundMed |

### Tier 2 — Alta Demanda Regional e Bancas Tradicionais (Já aplicadas • 14 provas)

| Status | Instituição (2027) | Modalidades Faltantes | Data Prova | Gab. Preliminar | Gab. Definitivo | Banca |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| [ ] | **SCMBH** | Acesso Direto + R+ | 2026-11-21 | 2026-11-21 | 2026-12-10 | IBGP Concursos |
| [ ] | **FCM-MG** | Acesso Direto + R+ | 2026-09-27 | 2026-09-28 | 2026-10-26 | Feluma Concursos |
| [ ] | **FMABC** | Acesso Direto + R+ | 2026-11-22 | 2026-11-23 | 2026-12-17 | Instituto Avalia |
| [ ] | **PUC-SP** | Acesso Direto + R+ | 2026-11-01 | 2026-11-03 | — | Nucvest |
| [ ] | **PUC-PR** | Acesso Direto + R+ | 2026-10-13 | 2026-10-13 | — | PUC-PR |
| [ ] | **UEL** | Acesso Direto + R+ | 2026-11-08 | 2026-11-08 | 2026-11-25 | UEL / COPS |
| [ ] | **Santa Casa - RP** | Acesso Direto + R+ | 2026-11-22 | 2026-11-24 | — | Vunesp |
| [ ] | **FMJ** | Acesso Direto + R+ | 2026-11-28 | 2026-12-02 | — | Instituto Quadrix |
| [ ] | **IDPC** | Acesso Direto + R+ | 2026-11-29 | 2026-11-29 | — | Dante / Edudata |
| [ ] | **HCOR** | R+ + Acesso Direto | 2026-11-10 | 2026-11-10 | 2026-11-17 | HCOR |
| [ ] | **EMESCAM** | Acesso Direto + R+ | 2026-11-22 | 2026-11-22 | — | Emescam / Coreme |
| [ ] | **HPP** | R+ + Acesso Direto | 2026-11-29 | 2026-11-30 | 2026-12-09 | FPP |
| [ ] | **HNMD** | Acesso Direto | 2026-11-08 | 2026-11-10 | — | HNMD |
| [ ] | **Santa Casa - LIMEIRA** | R+ | 2026-10-18 | 2026-10-18 | — | Edudata |

### Tier 3 — Próximas Gigantes de Dezembro/2026 (Agendadas • 8 provas)

| Status | Instituição (2027) | Modalidades | Data Prova | Gab. Preliminar | Gab. Definitivo | Banca |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| [ ] | **ISCMSP** | Acesso Direto + R+ | 2026-12-05 | 2026-12-05 | — | Fundação Carlos Chagas |
| [ ] | **USP-SP** | Acesso Direto + R+ | 2026-12-06 | 2026-12-07 | 2027-01-29 | Fuvest |
| [ ] | **FAMEMA** | Acesso Direto + R+ | 2026-12-08 | 2026-12-09 | — | Vunesp |
| [ ] | **SES-DF** | Acesso Direto + R+ | 2026-12-12 | 2026-12-12 | — | Iades |
| [ ] | **UNESP** | Acesso Direto + R+ | 2026-12-12 | 2026-12-14 | — | Vunesp |
| [ ] | **SUS-SP** | Acesso Direto + R+ | 2026-12-13 | 2026-12-15 | — | Vunesp |
| [ ] | **SES-RJ** | Acesso Direto + R+ | 2026-12-13 | 2026-12-15 | 2026-12-29 | Fundatec |
| [ ] | **SES-PE** | Acesso Direto + R+ | 2026-12-20 | 2026-12-21 | — | IAUPE |

### Onda 2 — Hospitais Menores e Programas Isolados 2027 (Já aplicadas • 43 instituições)

| Status | Instituição (2027) | Modalidades | Data Prova | Gab. Preliminar | Banca |
| :---: | :--- | :--- | :---: | :---: | :--- |
| [ ] | UNIMED-JP | Acesso Direto | 2026-11-29 | 2026-12-01 | Comissão Própria |
| [ ] | HEVV | Acesso Direto + R+ | 2026-11-28 | 2026-11-29 | IBGP Concursos |
| [ ] | IOG | Acesso Direto | 2026-11-28 | 2026-11-30 | Comissão Própria |
| [ ] | Santa Casa de Campo Mourão | Acesso Direto | 2026-11-28 | 2026-11-28 | — |
| [ ] | UniCesumar | Acesso Direto | 2026-11-28 | — | — |
| [ ] | HSJA | Acesso Direto + R+ | 2026-11-27 | — | Comissão Própria |
| [ ] | Hospital ASMIGO | Acesso Direto + R+ | 2026-11-27 | 2026-11-30 | — |
| [ ] | Hospital Vera Cruz | Acesso Direto | 2026-11-27 | — | — |
| [ ] | HABM | Acesso Direto | 2026-11-26 | 2026-11-27 | Comissão Própria |
| [ ] | SMS-SJRP | Acesso Direto | 2026-11-25 | 2026-11-25 | — |
| [ ] | Hospital Plantadores de Cana | Acesso Direto + R+ | 2026-11-24 | — | — |
| [ ] | SMS-Vitória | Acesso Direto | 2026-11-23 | — | — |
| [ ] | Vitória Apart Hospital | Acesso Direto | 2026-11-23 | — | — |
| [ ] | Amil | Acesso Direto + R+ | 2026-11-22 | 2026-11-22 | — |
| [ ] | PRMMT | Acesso Direto + R+ | 2026-11-22 | 2026-11-22 | PRMMT |
| [ ] | SMS-JP | Acesso Direto + R+ | 2026-11-22 | 2026-11-22 | SMS-JP |
| [ ] | Santa Casa de Maringá | Acesso Direto + R+ | 2026-11-22 | — | — |
| [ ] | Centro de Ensino e Pesquisa da Rede Primavera | Acesso Direto | 2026-11-21 | 2026-11-21 | — |
| [ ] | UNINOVE | Acesso Direto + R+ | 2026-11-16 | 2026-11-18 | — |
| [ ] | Centro Universitário Santa Maria | Acesso Direto | 2026-11-15 | 2026-11-15 | — |
| [ ] | UNIFSM | Acesso Direto | 2026-11-15 | — | — |
| [ ] | FHSL | Acesso Direto | 2026-11-13 | 2026-11-13 | FHSL |
| [ ] | Fundação Hospitalar São Lucas | R+ | 2026-11-13 | — | — |
| [ ] | Hospital Naval Marcílio Dias | R+ | 2026-11-08 | 2026-11-10 | Comissão Própria |
| [ ] | HONPAR | Acesso Direto + R+ | 2026-11-06 | 2026-11-06 | — |
| [ ] | HECI | Acesso Direto | 2026-11-02 | — | Comissão Própria |
| [ ] | HIFA | Acesso Direto + R+ | 2026-11-02 | — | Comissão Própria |
| [ ] | PSU ES SUL | Acesso Direto | 2026-11-02 | 2026-11-02 | IBGP Concursos |
| [ ] | PSU ES Sul | R+ | 2026-11-02 | — | — |
| [ ] | APEC | Acesso Direto | 2026-11-01 | 2026-11-05 | — |
| [ ] | Hospital Moinhos de Vento | Acesso Direto + R+ | 2026-11-01 | — | Comissão Própria |
| [ ] | Unitau | Acesso Direto + R+ | 2026-11-01 | 2026-11-01 | VUNESP / FCC |
| [ ] | FAMENE | Acesso Direto | 2026-10-31 | — | — |
| [ ] | Faculdade de Medicina Nova Esperança | Acesso Direto + R+ | 2026-10-31 | 2026-10-31 | Comissão Própria |
| [ ] | Grupo OPTY | Acesso Direto | 2026-10-24 | — | — |
| [ ] | Opty Rede Integrada de Oftalmologia | Acesso Direto | 2026-10-24 | 2026-10-24 | — |
| [ ] | HSRC | Acesso Direto | 2026-10-18 | 2026-10-19 | Comissão Própria |
| [ ] | Hospital do Trabalhador | Acesso Direto + R+ | 2026-10-18 | 2026-10-19 | — |
| [ ] | ICC | Acesso Direto + R+ | 2026-10-18 | 2026-10-19 | — |
| [ ] | Hospital Santa Rita | Acesso Direto + R+ | 2026-10-11 | 2026-10-11 | — |
| [ ] | Instituto PROVER | Acesso Direto | 2026-09-26 | 2026-09-26 | — |
| [ ] | SMS Curitiba | Acesso Direto + R+ | 2026-09-20 | 2026-09-21 | Comissão Própria |
| [ ] | CESUPA | Acesso Direto + R+ | 2026-09-13 | — | Comissão Própria |

### Provas Parciais Abaixo do Padrão no Banco (2026–2027 • 70 registros)

| Status | Instituição | Ano | Modalidade | Questões Atuais | Esperado Mín. | Com Gabarito |
| :---: | :--- | :---: | :--- | :---: | :---: | :---: |
| [ ] | AMP | 2027 | Acesso Direto | 50 | 80 | 50 |
| [ ] | Hospital Albert Einstein | 2026 | Acesso Direto | 77 | 80 | 72 |
| [ ] | Faculdade de Ciências Médicas de Minas Gerais | 2026 | Acesso Direto | 75 | 80 | 69 |
| [ ] | SCMBH | 2026 | Acesso Direto | 75 | 80 | 75 |
| [ ] | Hospital Dante Pazzanese | 2026 | Acesso Direto | 71 | 80 | 71 |
| [ ] | HCOR | 2026 | Acesso Direto | 60 | 80 | 12 |
| [ ] | SES-RJ | 2026 | Acesso Direto | 60 | 80 | 60 |
| [ ] | SMS Curitiba | 2026 | Acesso Direto | 60 | 80 | 60 |
| [ ] | SMS João Pessoa - Secretaria Municipal de Saúde de João Pessoa (PB) | 2026 | Acesso Direto | 60 | 80 | 25 |
| [ ] | Hospital Vida | 2026 | Acesso Direto | 59 | 80 | 59 |
| [ ] | PSU-AL - Processo Seletivo Unificado de Alagoas | 2026 | Acesso Direto | 59 | 80 | 50 |
| [ ] | UFMT | 2026 | Revalida | 58 | 80 | 58 |
| [ ] | HEVV | 2026 | Acesso Direto | 51 | 80 | 48 |
| [ ] | HNMD | 2026 | Acesso Direto | 51 | 80 | 50 |
| [ ] | CEOQ | 2026 | Acesso Direto | 50 | 80 | 4 |
| [ ] | Centro Universitário de Várzea Grande - UNIVAG | 2026 | Acesso Direto | 50 | 80 | 9 |
| [ ] | Centro Universitário do Espírito Santo - UNESC Colatina | 2026 | Acesso Direto | 50 | 80 | 47 |
| [ ] | HAOC | 2026 | Acesso Direto | 50 | 80 | 11 |
| [ ] | HE Cachoeiro | 2026 | Acesso Direto | 50 | 80 | 45 |
| [ ] | HHJ-ICC | 2026 | Acesso Direto | 50 | 80 | 50 |
| [ ] | HSRC | 2026 | Acesso Direto | 50 | 80 | 49 |
| [ ] | IDOR | 2026 | Acesso Direto | 50 | 80 | 50 |
| [ ] | IFF/Fiocruz | 2026 | Acesso Direto | 50 | 80 | 44 |
| [ ] | IGESP | 2026 | Acesso Direto | 50 | 80 | 7 |
| [ ] | INTO | 2026 | Acesso Direto | 50 | 80 | 50 |
| [ ] | IOG | 2026 | Acesso Direto | 50 | 80 | 45 |
| [ ] | Nova Bene | 2026 | Acesso Direto | 50 | 80 | 6 |
| [ ] | Unimed-Rio - Cooperativa de Trabalho Médico (RJ) | 2026 | Acesso Direto | 50 | 80 | 8 |
| [ ] | Universidade de Gurupi - Campus Gurupi | 2026 | Acesso Direto | 50 | 80 | 10 |
| [ ] | HSC-SP | 2026 | Acesso Direto | 49 | 80 | 49 |

---

## 5. Próximas Etapas do Plano (Aguardando Seu Sinal Verde)

- [x] **Etapa 0 (Concluída):** Triagem do acervo legado no Supabase + geração deste Checklist Mestre (`.md` e `.json`).
- [x] **Etapa 1 (Concluída):** Migração SQL aditiva (`public.official_guidelines`, `public.guideline_taxonomy_coverage`, `public.guideline_cascade_queue` e bucket privado `official-guidelines`), staging local `live_guidelines_staging.db`, auditoria de cobertura **95/95 temas (100%)** e ajuste do bucket `questoes` no `live_exams/publisher.py`.
- [x] **Etapa 2 (Concluída):** Radar de Diretrizes (15 em 15 dias — `BancoResidencia_LiveGuidelines_15d`) nos 4 portais (Estratégia MED, Sanarmed, PEBMED e Medscape) + Resolvedor Oficial (manifesto interno + Europe PMC) com trava anti-cursinho.
- [x] **Etapa 3 (Concluída):** Coletor Oficial & Extrator Integral (`live_guidelines/collector.py`, `extractor.py`, `translator.py`): arquivamento local de PDFs oficiais em `data/live_guidelines/pdfs/`, validador semântico anti-mismatch, `manual_drop/`, JSON integral no idioma original + tradução `pt-BR` de alta confiabilidade (`gemini-4-hydrogen` MEDIUM), imagens `.webp` e fila dormente `parked_awaiting_materials`.
- [x] **Etapa 4 (Concluída):** Publicador Sob Comando (`live_guidelines/publisher.py` com `--dry-run`, `--confirm-upload` e `--include-pdf` opcional para o bucket privado `official-guidelines`), sincronização automática do status no Checklist Mestre (`[~]` staging pronto, `[x]` publicado) e lote piloto P0 coletado no staging local.
- [ ] **Etapa 5 — Cascata Viva (Guardada / Pausada):** Ativar atualização automática de `study_materials`, `flashcards` e flag `is_desatualizada` em questões quando materiais e flashcards estiverem prontos.
