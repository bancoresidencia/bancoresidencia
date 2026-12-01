import csv
import hashlib
import json
import os
import time
from collections import Counter

OUT_DIR = "C:/Users/cnath/Documents/Codex/2026-11-27/es/outputs/auditoria_antigravity_20261128"
CANDS_PATH = os.path.join(OUT_DIR, "pilot_100_candidates.json")
TREE_PATH = "C:/Users/cnath/Documents/Codex/2026-11-27/es/work/tree.json"
CENSO_SUM = os.path.join(OUT_DIR, "censo_summary.json")

# Format: (id, melhor_historico, conceito, decisao, caminho_recomendado, justificativa, limitacao)
DECISIONS = [
    ("5a65f5f9-71aa-4c5b-87d2-15ed62d0c08e", "backup", "Tratamento inicial da anafilaxia aguda com adrenalina IM vs anti-histamínicos.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Alergia e Imunologia > Anafilaxia > Manejo Agudo com Adrenalina Intramuscular > Terapia Inicial Inegociável", "O caso e as alternativas cobram conduta aguda na anafilaxia (epinefrina IM vs prometazina), não prevenção secundária.", ""),
    ("8f7af234-56c8-4b86-b16f-2116618daa8c", "nenhum", "Anatomia da irrigação arterial do cólon e pontos críticos (Griffith, Riolan, AMS).", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Abdome Agudo > Colite Isquêmica > Zonas Anatômicas de Penumbra Vascular > Territórios Limítrofes de Griffith e Sudeck", "O comando e as alternativas testam anatomia vascular colônica e ponto crítico de Griffith.", ""),
    ("f3391c11-8e6c-4f46-b5a4-541d0f3e9693", "nenhum", "Diagnóstico de doença renal policística autossômica dominante por massas em flancos e história familiar.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Nefrologia > Nefrites Intersticiais e Nefrovascular > Doença Renal Policística Autossômica Dominante > Critérios Ultrassonográficos e Complicações", "Quadro de uremia, rins palpáveis bilaterais e história familiar aponta para DRPAD, não nefroproteção com gliflozinas.", ""),
    ("8b81c94b-c4c8-4397-8eed-8815730a9971", "supabase", "Doenças mais associadas à síndrome de von Willebrand adquirida (linfoproliferativas).", "PREFIXO_OFICIAL", "Clínica Médica > Hematologia > Coagulopatias Hereditárias e Adquiridas > Doença de von Willebrand", "Cobra associação etiológica da síndrome de von Willebrand adquirida.", "Árvore v3.0.0 não possui sub-subfoco específico para forma adquirida."),
    ("124368e8-3d32-4b99-a951-d76c3fb62b15", "nenhum", "Estrutura do registro clínico orientado por problemas (SOAP — item Objetivo).", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Atenção Primária à Saúde > Comunicação Clínica e MCCP > Registro Clínico Orientado por Problemas > Estrutura do SOAP na Consulta Ambulatorial", "O comando pede especificamente o conteúdo do campo O do SOAP.", ""),
    ("b9436931-8977-4721-a577-66fb8f698117", "nenhum", "Hemólise aguda induzida por ácido nalidíxico em criança por deficiência de G6PD.", "OUTRO_CAMINHO_OFICIAL", "Pediatria > Hematologia Pediátrica > Anemias Hemolíticas Hereditárias > Deficiência de G6PD > Herança Ligada ao X Gatilhos Oxidativos", "Icterícia e reticulocitose após gatilho oxidativo (ácido nalidíxico) caracterizam deficiência de G6PD, não ferropriva.", ""),
    ("00943479-9041-43e2-a132-7df6c61777c5", "supabase", "Indicação cirúrgica da fundoplicatura de Nissen na DRGE.", "MANTER_SUPABASE", "Clínica Médica > Gastroenterologia > Doença do Refluxo Gastroesofágico > Tratamento Clínico e Cirurgia Antirrefluxo > Indicações e Técnicas de Fundoplicatura", "Caminho do Supabase corresponde exatamente à indicação de fundoplicatura na DRGE.", ""),
    ("2d30913e-db04-4cb6-be08-47ff7be504d3", "backup", "Diagnóstico de abdome agudo obstrutivo por hérnia femoral encarcerada e acesso cirúrgico.", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Parede Abdominal e Hérnias > Hérnias Encarceradas e Estranguladas > Acesso Cirúrgico e Avaliação Visceral > Escolha entre Inguinotomia e Laparotomia Mediana", "As alternativas cobram diagnóstico de hérnia femoral encarcerada e conduta cirúrgica (inguinotomia), não taxia.", ""),
    ("4dd0919b-67b2-46a4-9fb3-0a54e723bb68", "empate", "Reconhecimento e conduta imediata na intoxicação por sulfato de magnésio na eclâmpsia.", "MANTER_SUPABASE", "Obstetrícia > Síndromes Hipertensivas na Gestação > Eclâmpsia > Monitorização de Intoxicação e Antídoto > Conduta Imediata na Intoxicação pelo Magnésio", "Arreflexia, bradipneia e oligúria com Mg=13 exigem suspensão do MgSO4 e gluconato de cálcio.", ""),
    ("12b75132-1f22-47cb-ae5d-5780da2d9b5a", "nenhum", "Acompanhamento e estratificação da doença renal crônica na Atenção Primária à Saúde.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Nefrologia > Doença Renal Crônica > Definição Etiologias e Estadiamento KDIGO > Matriz Prognóstica", "Cobra estratificação/acompanhamento por estágio da DRC vs encaminhamento, não gliflozinas.", ""),
    ("8bd4496e-ac9b-4861-ad9e-888eaa28d5ab", "backup", "Critérios de indicação de antibioticoterapia na otite média aguda pediátrica.", "OUTRO_CAMINHO_OFICIAL", "Pediatria > Pneumologia Pediátrica > Otite Média Aguda Pediátrica > Indicações de Antibiótico e Observação > Escolha Antimicrobiana Dose Elevada e Falha", "O comando pergunta em quais cenários indicar antibiótico na OMA, não mastoidite.", ""),
    ("8b3111fa-86f0-436d-8a29-56aa34439dba", "nenhum", "Herpes simples labial recorrente e associação com eritema multiforme.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Dermatologia > Dermatoviroses > Herpes Simples Mucocutâneo > Recorrências e Formas Especiais", "Paciente já teve episódio prévio no mesmo local; trata-se de recorrência, não primoinfecção.", ""),
    ("5e993a94-fb06-4402-925a-59a524ae4bf9", "nenhum", "Uso de informações epidemiológicas locais para planejamento e provisão de serviços.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Vigilância em Saúde > Sistema de Vigilância Epidemiológica > Ciclo Operacional e Modalidades Vigilância > Tríade Informação-Decisão-Ação e Funções Legais", "Cobra a relação entre informação epidemiológica e decisão/planejamento em saúde.", ""),
    ("428a7873-4636-4b28-8b9a-d0a2b49e6090", "backup", "Diretrizes operacionais da Estratégia Saúde da Família (ESF), território e NASF.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Atenção Primária à Saúde > Equipes e Normas PNAB > Composição das Equipes na PNAB > Equipe de Saúde da Família Prioritária", "As assertivas tratam de diretrizes da ESF, território adstrito e NASF, não PCATool.", ""),
    ("f6062f2d-27ae-41a1-bf6f-fdd3fdb7f204", "supabase", "Diagnóstico de sinovite transitória do quadril em criança afebril pós-resfriado.", "MANTER_SUPABASE", "Pediatria > Reumatologia e Ortopedia Pediátrica > Dores Musculoesqueléticas na Infância > Quadril Doloroso Agudo e Critérios > Conduta Sinovite Transitória do Quadril", "Claudicação afebril após IVAS em pré-escolar caracteriza sinovite transitória do quadril.", ""),
    ("dd152acc-f74b-4f4d-abc2-235e9cf8edb8", "empate", "Indicação de VPP em ar ambiente no RN a termo com FC=80 bpm após passos iniciais.", "MANTER_SUPABASE", "Pediatria > Neonatologia > Reanimação Neonatal > Ventilação com Pressão Positiva > Indicações e Técnica da VPP", "Cobra exatamente a indicação e técnica inicial da VPP na reanimação neonatal.", ""),
    ("5ede768a-3597-4584-a652-5dfb3936885a", "nenhum", "Conceito de clínica ampliada na Política Nacional de Humanização e DCNs.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Políticas e Redes Assistenciais > Política Nacional de Humanização > Diretrizes e Dispositivos Operacionais PNH > Clínica Ampliada Compartilhada e Cogestão Participativa", "O comando pede diretamente o conceito de clínica ampliada.", ""),
    ("7792facb-fb2a-4960-8abf-880939b45ded", "supabase", "Reconhecimento clínico de hipervitaminose D (náuseas, vômitos, poliúria, letargia).", "PREFIXO_OFICIAL", "Pediatria > Puericultura e Nutrição > Suplementação Micronutricional Infantil > Suplementação de Vitamina D", "Identifica excesso de vitamina D como causa de sintomas de hipercalcemia.", "Árvore v3.0.0 não possui folha específica de intoxicação por vitamina D."),
    ("f6eec989-3709-408a-96c0-f89665d68a6e", "nenhum", "Associação entre atresia de piloro e epidermólise bolhosa.", "PREFIXO_OFICIAL", "Pediatria > Cirurgia e Urologia Pediátrica > Atresias Intestinais Congênitas", "Pergunta qual obstrução intestinal congênita associa-se à epidermólise bolhosa (piloro).", "Árvore v3.0.0 não possui subfoco/folha para atresia de piloro."),
    ("05d8a357-45b1-44d1-9801-1765d3e9b42b", "backup", "Medida de associação obtida em estudo de coorte (risco relativo).", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Estudos Epidemiológicos e Causalidade > Estudos de Coorte > Incidência Risco e Análise Sobrevida > Incidência Direta e Risco Relativo", "Estudo parte da exposição e acompanha por 5 anos (coorte), obtendo risco relativo.", ""),
    ("c7a2c82c-a6d6-445f-9678-6db6f25b8d67", "nenhum", "Interpretação de eficácia vacinal e intervalo de confiança em ensaio clínico randomizado.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Estudos Epidemiológicos e Causalidade > Medidas de Impacto Epidemiológico > Redução Absoluta e Relativa Risco > Cálculo da Eficácia e Efetividade Vacinal", "Cobra interpretação dos resultados de eficácia (9%, IC cruza 1) de ensaio de revacinação BCG.", ""),
    ("3cbf5c59-db9c-4ec0-95fe-b561c1d94cb1", "supabase", "Conduta no sangramento pós-menopausa com espessamento endometrial (histeroscopia com biópsia).", "MANTER_SUPABASE", "Ginecologia > Oncologia Ginecológica > Hiperplasia Endometrial > Investigação do Sangramento Pós-Menopausa > Histeroscopia com Biópsia sob Visão", "Caminho do Supabase corresponde exatamente à investigação por histeroscopia com biópsia.", ""),
    ("56be090c-7f33-4d08-bb42-53ccde05b639", "supabase", "Manifestações clínicas das carências vitamínicas do complexo B.", "PREFIXO_OFICIAL", "Clínica Médica > Nutrologia > Hipovitaminoses e Deficiências Minerais > Carências do Complexo Vitamínico B", "Aborda múltiplas vitaminas do complexo B (B1, B5, B12, biotina), não apenas manejo de beribéri.", "Folhas do subfoco restringem-se a beribéri e pelagra/piridoxina."),
    ("8f561501-da33-4233-995b-90abe28d4583", "backup", "Indicação de quimioterapia neoadjuvante no câncer de mama T4N1M0 triplo negativo.", "OUTRO_CAMINHO_OFICIAL", "Ginecologia > Mastologia > Câncer de Mama > Terapia Sistêmica e Radioterapia Mamária > Quimioterapia Terapia-Alvo e Imunoterapia", "Cobra terapia sistêmica neoadjuvante em tumor localmente avançado triplo negativo, não técnica cirúrgica.", ""),
    ("54e83f83-c838-496d-8d4f-1b0e3425753d", "backup", "Principal etiologia da parada cardiorrespiratória em pediatria (hipóxia).", "OUTRO_CAMINHO_OFICIAL", "Pediatria > Emergências e UTI Pediátrica > Reanimação Cardiopulmonar Pediátrica > Suporte Básico de Vida Pediátrico > Manejo da Bradicardia Sintomática Hipoxêmica", "Cobra a etiologia hipóxica predominante da PCR pediátrica, não ritmos não chocáveis do PALS.", ""),
    ("66ec6114-4d98-4da2-946c-c18201687f45", "supabase", "Cofatores de risco associados à carcinogênese do câncer de colo uterino.", "MANTER_SUPABASE", "Ginecologia > Oncologia Ginecológica > Câncer do Colo Uterino > Carcinogênese Viral e Tipos Histológicos > Cofatores Ambientais e Imunológicos Associados", "Caminho do Supabase reflete exatamente cofatores de risco além do HPV.", ""),
    ("86b03af0-9d2d-48da-87ea-b22ef2a3a53a", "empate", "Parâmetros que compõem o escore prognóstico de Child-Turcotte-Pugh na cirrose.", "MANTER_SUPABASE", "Clínica Médica > Hepatologia > Cirrose e Hipertensão Portal > Estigmas Clínicos e Escores Prognósticos > Escores Prognósticos Child-Pugh e MELD", "Cobra exatamente os 5 parâmetros de Child-Pugh.", ""),
    ("84386b44-b69d-4e26-b205-db5de3a2cc58", "empate", "Uso regular de opioide forte (morfina) na dor oncológica intensa em cuidados paliativos.", "MANTER_SUPABASE", "Clínica Médica > Cuidados Paliativos > Manejo da Dor Paliativa > Dor Total e Escada Analgésica > Escada Analgésica e Opioides Fortes", "Cobra manutenção de morfina em horário regular na dor oncológica intensa.", ""),
    ("b8d99c85-f517-46f3-a71e-82b1d9b225c3", "backup", "Efeito de tratamentos que prolongam sobrevida sem cura sobre incidência e prevalência.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Demografia e Indicadores Sanitários > Indicadores de Morbidade > Prevalência Pontual e Lápsica > Fatores que Elevam ou Reduzem Prevalência", "Cobra especificamente fatores que elevam a prevalência mantendo incidência estável.", ""),
    ("8b27d2d5-4ac0-4505-bd6a-fe1acc59ea7d", "nenhum", "Sítio de trombose venosa profunda com maior risco de TEP grave (iliofemoral).", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Hematologia > Trombofilias e Anticoagulação > Trombose Profunda e Sítios Atípicos > Manejo de Diagnóstico", "O comando pergunta o sítio de TVP mais associado a TEP grave, não tratamento ambulatorial de TEP.", ""),
    ("2ccb8628-02ce-4dff-9036-ddb4eb960148", "nenhum", "Abordagem terapêutica do abscesso hepático multiloculado (drenagem percutânea + ATB).", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Cirurgia Hepatobiliar e Esplênica > Lesões Hepáticas Benignas > Abscessos Hepáticos Piogênico e Amebiano > Abscesso Hepático Piogênico e Drenagem", "Caso clínico clássico de abscesso hepático piogênico e sua drenagem, não colangite aguda.", ""),
    ("8cb97c5a-83dd-4b9b-bdcc-bc8a901e3fd1", "nenhum", "Comorbidades cardiometabólicas e neoplásicas associadas à obesidade.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Endocrinologia e Metabologia > Obesidade e Síndrome Metabólica > Componentes da Síndrome Metabólica > Resistência Insulínica e Estados Associados", "Cobra comorbidades prevalentes na obesidade, não indicação de cirurgia bariátrica.", ""),
    ("ed8ea08a-e56f-4b52-8500-26443d305775", "empate", "Critérios laboratoriais diagnósticos de Cairo-Bishop na síndrome de lise tumoral.", "MANTER_SUPABASE", "Clínica Médica > Oncologia Clínica > Emergências Oncológicas > Lise Tumoral e Hipercalcemia Maligna > Critérios de Cairo-Bishop", "Cobra literalmente os critérios diagnósticos de Cairo e Bishop.", ""),
    ("2595ab21-519d-414f-a393-0b54483e5828", "empate", "Reconhecimento dos sinais de alarme na dengue.", "MANTER_SUPABASE", "Clínica Médica > Infectologia > Dengue > Classificação Clínica em Quatro Grupos > Sinais de Alarme e Extravasamento Grave", "Cobra exatamente identificação de sinais de alarme na dengue.", ""),
    ("d3ed64b9-4881-490f-aa0d-311652f67c64", "backup", "Indicação de quimioprofilaxia com macrolídeo para contactantes de coqueluche.", "OUTRO_CAMINHO_OFICIAL", "Pediatria > Pneumologia Pediátrica > Coqueluche na Infância > Macrolídeos Quimioprofilaxia e Prevenção > Quimioprofilaxia Pós-Exposição e Vacinação Materna dTpa", "O comando pergunta sobre indicação de quimioprofilaxia para contactantes domiciliares.", ""),
    ("52cef523-d6ed-47b7-b905-83c8be9af8ae", "supabase", "Escolha de anti-hipertensivo endovenoso na crise hipertensiva da pré-eclâmpsia grave.", "MANTER_SUPABASE", "Obstetrícia > Síndromes Hipertensivas na Gestação > Pré-Eclâmpsia > Crise Hipertensiva Sulfatação e Interrupção > Fármacos para Controle da Emergência Hipertensiva", "Cobra escolha de hidralazina EV em gestante com PA 210x120 e sinais de gravidade.", ""),
    ("71f99243-18d7-4fb3-bd47-b93caf6a1bda", "backup", "Fisiopatologia do AVEi e conceito de penumbra isquêmica em difusão-perfusão na RM.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Neurologia > Acidente Vascular Cerebral Isquêmico > Territórios Arteriais e Neuroimagem Aguda > Síndromes Vasculares Clássicas", "Cobra fisiopatologia e neuroimagem de penumbra isquêmica, não janela de trombólise.", ""),
    ("537d0ae2-8633-42d7-8564-92185ee5004a", "supabase", "Indicação cirúrgica na endometriose profunda com acometimento ureteral e hidronefrose.", "MANTER_SUPABASE", "Ginecologia > Endometriose e Dor Pélvica > Endometriose > Terapia Hormonal e Cirurgia Laparoscópica > Indicações Laparoscópicas Cistectomia e Intestino", "Presença de nódulo ureteral com hidronefrose indica exérese cirúrgica.", ""),
    ("e84804f7-355a-4acb-8326-5612e15fb827", "nenhum", "Identificação de fatores de risco clínicos e medicamentosos para osteoporose pós-menopausa.", "OUTRO_CAMINHO_OFICIAL", "Ginecologia > Climatério e Menopausa > Osteoporose Pós-Menopausa > Fisiopatologia e Fatores de Risco > Fatores Clínicos e Causas Secundárias Medicamentosas", "Cobra fatores de risco (e papel protetor da hidroclorotiazida), não indicações de densitometria.", ""),
    ("7c39c73e-340c-49ea-a9db-a605832501d5", "supabase", "Investigação de hiperglicemia matinal persistente no DM1 (glicemia às 3h da manhã).", "MANTER_SUPABASE", "Clínica Médica > Endocrinologia e Metabologia > Insulinoterapia no Diabetes > Regime Basal-Bolus e Ajustes Finos > Estruturação Basal-Bolus no Tipo 1", "Ajuste fino de insulinoterapia basal-bolus em adulto jovem com DM1.", ""),
    ("4f0ee22a-7c03-4331-8e1f-68b9c6e85f04", "backup", "Manifestação clínica mais comum do câncer de esôfago (disfagia e perda ponderal).", "PREFIXO_OFICIAL", "Cirurgia Geral > Cirurgia Oncológica > Neoplasias do Esôfago", "Cobra apresentação clínica mais comum, não subtipo histológico adenocarcinoma.", "Árvore v3.0.0 não possui folha dedicada ao quadro clínico do câncer de esôfago."),
    ("34427b99-a569-4bb6-8a07-b8fe8cb877ae", "backup", "Classificação de fontes de dados (secundários ocasionais) em estudo seccional em UBS.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Estudos Epidemiológicos e Causalidade > Estudos Transversais > Delineamento Seccional e Inquéritos > Mensuração Simultânea Individual sem Seguimento", "Estudo seccional em prontuários individuais não é estudo ecológico.", ""),
    ("292fa5e7-b6ac-4242-9b18-8ae81294a21e", "empate", "Diagnóstico de transposição das grandes artérias por cianose precoce sem sopro.", "MANTER_SUPABASE", "Pediatria > Cardiologia Pediátrica > Cardiopatias Cianóticas Neonatais > Transposição das Grandes Artérias > Circulação em Paralelo Cianose Neonatal", "RN a termo com cianose importante às 2h de vida sem sopro é típico de TGA.", ""),
    ("9f81f02b-e4aa-458d-b36d-89df33a9ef53", "supabase", "Rastreamento compartilhado de câncer de próstata em homem assintomático de 65 anos.", "MANTER_SUPABASE", "Cirurgia Geral > Urologia > Câncer de Próstata > Rastreamento Compartilhado e Frações PSA > Controvérsias Populacionais e Decisão Compartilhada", "Cobra decisão compartilhada de rastreamento com PSA em paciente preocupado.", ""),
    ("3c442a01-0e39-49b6-921f-2ecc42a9d0dc", "supabase", "Anatomia da irrigação arterial da tireoide (artéria tireoidea inferior / tronco tireocervical).", "PREFIXO_OFICIAL", "Cirurgia Geral > Cabeça e Pescoço > Nódulos e Bócio Tireoidiano", "Cobra anatomia da artéria tireoidea inferior, não bócio mergulhante.", "Árvore v3.0.0 não possui folha específica de anatomia vascular tireoidiana."),
    ("0765ef0f-7558-4f15-a07b-a66325398aae", "backup", "Atribuições clínicas e programáticas das equipes na Estratégia Saúde da Família.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Atenção Primária à Saúde > Equipes e Normas PNAB > Atribuições dos Profissionais e Agentes > Atribuições Clínicas Médicas e de Enfermagem", "Cobra ações de programas da atenção primária (TB, pré-natal, HAS/DM, hanseníase) na ESF.", ""),
    ("11e1418a-f20c-47e6-b7f4-3b1e551e819a", "backup", "Classificação e conduta na crise convulsiva febril típica (simples).", "OUTRO_CAMINHO_OFICIAL", "Pediatria > Neurologia Pediátrica > Convulsão Febril > Classificação Simples e Complexa > Critérios da Crise Febril Simples", "O comando pede classificação (simples vs complexa) e conduta inicial, não apenas EEG/neuroimagem.", ""),
    ("67e6c532-ee99-40a1-9cb1-39a2bf4516b4", "supabase", "Exame confirmatório de COVID-19 aguda no 5º dia de sintomas (RT-PCR).", "MANTER_SUPABASE", "Clínica Médica > Infectologia > Viroses Respiratórias Agudas > COVID-19 Aguda Ambulatorial e Hospitalar > Manejo de Diagnóstico", "Cobra escolha do exame diagnóstico padrão-ouro na fase aguda.", ""),
    ("82a809c0-4a3c-4077-a6a6-44b48178402d", "backup", "Prioridade inicial (ABC) no atendimento de intoxicação exógena pediátrica.", "PREFIXO_OFICIAL", "Pediatria > Emergências e UTI Pediátrica > Intoxicações Exógenas na Infância > Abordagem Inicial Descontaminação e Toxíndromes", "Ingestão de medicamento desconhecido com letargia exige estabilização ABC antes de descontaminação.", "Árvore não tem folha de estabilização inicial ABC separada de carvão ativado."),
    ("ada4617c-fd5c-42f2-81d1-c2ff09277ed4", "nenhum", "Distinção entre hidropisia fetal não imune e imune (aloimunização RhD).", "OUTRO_CAMINHO_OFICIAL", "Obstetrícia > Medicina Fetal e Gemelaridade > Aloimunização Materno-Fetal > Hidropsia Imune e Transfusão Intrauterina > Fisiopatologia e Ecografia da Hidropsia Fetal", "Cobra diferenciação entre causas não imunes e aloimunização RhD na hidropisia fetal.", ""),
    ("1fff458a-0c5d-4700-9dd1-fb0b61550799", "backup", "Volume de TRO após cada evacuação no Plano A para criança de 20 meses sem desidratação.", "PREFIXO_OFICIAL", "Pediatria > Gastroenterologia Pediátrica > Desidratação Aguda na Infância > Terapia de Reidratação Oral Planos", "Cobra volume do Plano A (100 a 200 mL), não fisiologia do SGLT1.", "Subfoco só contém folhas de Plano B e fisiologia do SGLT1, sem folha explícita de Plano A."),
    ("d7d67229-878c-4c70-aa26-60f801cdd168", "supabase", "Ajuste da frequência respiratória na ventilação mecânica diante de acidose respiratória.", "MANTER_SUPABASE", "Clínica Médica > Medicina Intensiva > Ventilação Mecânica Invasiva > Modos Controlados e Ajustes Iniciais > Limite Ciclagem e Peso Predito", "Com VC já em 6 mL/kg de peso predito e paCO2=72, o ajuste ventilatório adequado é elevar a FR.", ""),
    ("78386120-b686-40e7-8468-c870426c4019", "backup", "Indicação de vacina HPV e não realização de citologia em jovem de 18 anos sem coitarca.", "OUTRO_CAMINHO_OFICIAL", "Ginecologia > Oncologia Ginecológica > Rastreamento Cervical e DNA-HPV > Prevenção Primária e Imunização Anti-HPV > Vacinação no Calendário Nacional e Imunossuprimidos", "Cobra conduta prática sobre vacinação HPV e dispensa de preventivo.", ""),
    ("c9ddf8df-163f-44d1-bb88-c637ed037025", "empate", "Indicação absoluta de cirurgia na HPB (retenção urinária, hidronefrose, uremia, hematúria).", "MANTER_SUPABASE", "Cirurgia Geral > Urologia > Hiperplasia Prostática Benigna > Indicações Absolutas RTU e Enucleação > Indicações Absolutas de Intervenção Cirúrgica", "Paciente apresenta múltiplas indicações absolutas de tratamento cirúrgico na HPB.", ""),
    ("c700b6d7-34e5-49c3-a1b4-18714193c214", "nenhum", "Diagnóstico clínico de trombose séptica do seio cavernoso pós-infecção facial.", "INCONCLUSIVO", "", "Quadro clássico de trombose séptica do seio cavernoso (oftalmoplegia bilateral, papiledema).", "Árvore v3.0.0 não possui ramo específico para trombose séptica do seio cavernoso."),
    ("4837a8fa-8547-447e-b6fb-33d73e26f25e", "nenhum", "Antibióticos que não requerem ajuste de dose na insuficiência renal.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Infectologia > Antimicrobianos e Infecções Graves > Farmacodinâmica e Mecanismos de Resistência > Espectro Clínico", "Cobra farmacocinética/ajuste renal de antimicrobianos, não índices urinários na IRA.", ""),
    ("2ad30e27-50ab-469c-8cee-08ad48c1fd44", "empate", "Indicação imediata de sulfato de magnésio na pré-eclâmpsia com sinais de gravidade.", "MANTER_SUPABASE", "Obstetrícia > Síndromes Hipertensivas na Gestação > Pré-Eclâmpsia > Crise Hipertensiva Sulfatação e Interrupção > Sulfatação Profilática na Gravidade Hipertensiva", "Cefaleia e epigastralgia em gestante hipertensa configuram gravidade e exigem sulfatação.", ""),
    ("56d48e18-5488-497a-9176-87e7dabadef1", "empate", "Reconhecimento clínico e laboratorial do acidente ofídico botrópico.", "MANTER_SUPABASE", "Clínica Médica > Toxicologia Clínica > Acidentes por Animais Peçonhentos > Acidentes Ofídicos Brasileiros > Diferenciação Clínica Botrópico", "Edema progressivo, bolhas, gengivorragia e TC incoagulável caracterizam acidente botrópico.", ""),
    ("ac767d92-5dab-4d65-9ec3-93f24671e1ed", "nenhum", "História natural da tuberculose: complexo primário e reativação endógena.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Pneumologia > Tuberculose Pulmonar > Clínica Imagem e Diagnóstico Bacteriológico > Formas Primária Pós-Primária e Miliar", "Cobra evolução entre tuberculose primária e pós-primária, não TRM/baciloscopia.", ""),
    ("05f19c34-78e8-45c1-924c-a56a39e82607", "backup", "Velocidade média de crescimento estatural por faixa etária na infância.", "OUTRO_CAMINHO_OFICIAL", "Pediatria > Puericultura e Nutrição > Crescimento Antropométrico > Fases do Crescimento Pós-Natal > Determinantes Fisiológicos em Cada Etapa Etária", "Cobra taxas de crescimento fisiológicas por idade, não investigação de baixa estatura familiar.", ""),
    ("cb76b615-1006-435b-80d3-0bdf6427a7f9", "nenhum", "Identificação da centralização hemodinâmica fetal pela dopplervelocimetria.", "OUTRO_CAMINHO_OFICIAL", "Obstetrícia > Vitalidade e Sofrimento Fetal > Perfil Biofísico e Dopplerfluxometria > Centralização Hemodinâmica e Doppler Venoso > Mecanismo de Redistribuição Arterial de Fluxo", "O comando pergunta qual exame identifica a centralização fetal (dopplervelocimetria).", ""),
    ("1a0ed525-4ddf-427c-b314-b5988ff767b2", "backup", "Aplicação e interpretação do escore de Alvarado na suspeita de apendicite aguda.", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Abdome Agudo > Apendicite Aguda > Escores Clínicos e Imagem Diagnóstica > Escores Clínicos de Alvarado e AIR", "O comando pede especificamente pontuação e probabilidade pelos critérios de Alvarado.", ""),
    ("0845cf54-3703-48a7-9d02-3b4bb6a4e728", "supabase", "Classificação do controle da asma em controlada, parcialmente controlada e não controlada.", "MANTER_SUPABASE", "Clínica Médica > Pneumologia > Asma no Adulto > Tratamento de Manutenção Segundo GINA > Controle Sintomático e Risco Futuro", "Cobra exatamente os dois domínios e a classificação de controle segundo a GINA.", ""),
    ("3056f538-7210-4d8a-89f6-3b9549b1df7b", "empate", "Diagnóstico de abortamento inevitável (em curso) e conduta de esvaziamento uterino.", "MANTER_SUPABASE", "Obstetrícia > Hemorragias da Primeira Metade > Abortamento Espontâneo > Abortamento Inevitável Incompleto e Retido > Diferenciação entre Formas Inevitável e Incompleta", "Colo aberto com sangramento intenso define abortamento inevitável com indicação de esvaziamento.", ""),
    ("0ee913f0-69b9-4c8a-9950-7d845d1d6a49", "supabase", "Regulação de acesso no SUS e classificação de risco pelo protocolo de Manchester.", "MANTER_SUPABASE", "Medicina Preventiva e Social > Políticas e Redes Assistenciais > Redes Assistenciais do SUS > Complexos Reguladores e Linhas Cuidado > Regulação do Acesso Ambulatorial e Hospitalar", "Texto contextualiza regulação de vagas no SUS e critério de priorização por gravidade.", ""),
    ("ee3fc55e-9071-439a-8eb4-a5e13f6f4615", "nenhum", "Manejo do ingurgitamento mamário puerperal sem sinais infecciosos.", "OUTRO_CAMINHO_OFICIAL", "Obstetrícia > Puerpério e Lactação > Lactação e Intercorrências Mamárias > Fissuras Mamilares Ingurgitamento e Galactocele > Manejo do Ingurgitamento Mamário", "Mamas túrgicas sem hiperemia no 2º dia pós-parto configuram ingurgitamento, não mastite bacteriana.", ""),
    ("5a2d039b-5e73-4f22-8a72-c5f6a2d329f4", "backup", "Identificação de pneumoconiose (antimoniose) entre intoxicações ocupacionais.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Saúde do Trabalhador > Pneumoconioses > Outras Pneumopatias Ocupacionais e OIT > Carvão Mineral Beriliose Bissinose e Bagaçose", "Cobra reconhecimento de pneumoconiose fora de silicose/asbestose, não asma ocupacional.", ""),
    ("8250f743-cba0-4457-b185-c0b8533bbb7d", "backup", "Conduta imediata na depressão respiratória grave por benzodiazepínico em criança (VBM).", "PREFIXO_OFICIAL", "Pediatria > Emergências e UTI Pediátrica > Intoxicações Exógenas na Infância", "Cobra suporte ventilatório imediato na intoxicação medicamentosa pediátrica.", "Árvore não possui folha específica para benzodiazepínico ou suporte ventilatório em intoxicação."),
    ("f3944784-e95a-4abb-9cf8-7a4db52cd1e1", "empate", "Identificação de agravos pertencentes à lista nacional de notificação compulsória.", "MANTER_SUPABASE", "Medicina Preventiva e Social > Vigilância em Saúde > Notificação Compulsória de Agravos > Doenças Infecciosas de Notificação Imediata > Exantemáticas Paralisias Flácidas e Zoonoses Graves", "Cobra reconhecimento de doenças de notificação compulsória imediata (hantavirose, sarampo, PFA, difteria).", ""),
    ("ca1b5112-aa8e-4389-a8f8-9a255888ae5d", "supabase", "Sequência inicial do suporte básico de vida na PCR extra-hospitalar do adulto.", "MANTER_SUPABASE", "Clínica Médica > Medicina de Emergência > Parada Cardiorrespiratória no Adulto > Suporte Básico e Compressões Torácicas > Reconhecimento Imediato", "Cobra segurança da cena, pedido de ajuda/DEA, checagem de responsividade/pulso e RCP 30:2.", ""),
    ("887cb9ee-1859-43c6-9345-69db9b72382f", "backup", "Complicação mais frequente que indica tratamento cirúrgico na doença ulcerosa péptica.", "PREFIXO_OFICIAL", "Clínica Médica > Gastroenterologia > Doença Ulcerosa Péptica", "Cobra complicações cirúrgicas da DUP, não terapia antissecretora.", "Árvore não possui sub-subfoco específico de complicações cirúrgicas da úlcera péptica."),
    ("6092ab52-a214-40d5-929e-4711fa8d1437", "supabase", "Indicação de tomografia contrastada após 48-72h na pancreatite aguda persistente.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Gastroenterologia > Pancreatite Aguda > Necrose Infectada e Coleções > Evolução das Coleções Peripancreáticas", "No 3º dia com dor persistente, a questão avalia indicação de TC pancreática para coleções/necrose.", ""),
    ("12dacb7c-2930-4b48-a61f-60b277b185c9", "empate", "Manifestações clínicas, ultrassonográficas e metabólicas da síndrome dos ovários policísticos.", "MANTER_SUPABASE", "Ginecologia > Ginecologia Endócrina > Síndrome dos Ovários Policísticos > Critérios Diagnósticos e Fenótipos Clínicos > Aplicação dos Critérios Diagnósticos de Rotterdam", "Cobra características diagnósticas clássicas da SOP.", ""),
    ("dbbeb954-a2a5-4273-8489-cf6b15b50f75", "empate", "Diagnóstico clínico de acalásia do esôfago (disfagia para sólidos e líquidos + regurgitação).", "MANTER_SUPABASE", "Cirurgia Geral > Cirurgia Esofagogástrica e Bariátrica > Acalasia e Megaesôfago > Manometria Esofágica e Classificação Chicago > Exclusão Endoscópica de Pseudoacalasia Neoplásica", "Quadro típico de acalásia em jovem com disfagia mista e regurgitação noturna.", ""),
    ("b7a90ca4-35b2-41db-90b1-66458d47fdc1", "backup", "Classificação funcional da derivação gástrica em Y de Roux (restritiva e disabsortiva leve).", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Cirurgia Esofagogástrica e Bariátrica > Técnicas de Cirurgia Bariátrica > Gastroplastia em Y de Roux > Configuração Anatômica do Bypass Gástrico", "Cobra o mecanismo anatômico-funcional do bypass em Y de Roux, não suas indicações.", ""),
    ("df7d2609-92de-4867-9b56-53ef9bf38675", "supabase", "Alterações hormonais e metabólicas na resposta endócrino-metabólica ao trauma.", "PREFIXO_OFICIAL", "Cirurgia Geral > Perioperatório e Metabologia > Resposta Metabólica ao Trauma", "Abrange lactato, ADH, aldosterona e síntese proteica, mais amplo que apenas fase Ebb.", "Nenhum sub-subfoco isolado cobre todos os eixos da questão."),
    ("4a8a384a-234f-4d43-935f-b1b332cedafd", "empate", "Indicação clássica da razão de chances (odds ratio) em estudos de caso-controle.", "MANTER_SUPABASE", "Medicina Preventiva e Social > Estudos Epidemiológicos e Causalidade > Medidas de Associação > Razão de Chances Odds Ratio > Diferença entre Probabilidade Risco e Chance", "Cobra associação entre medida de efeito (OR) e desenho caso-controle.", ""),
    ("ba7da9cf-3faf-4fb5-9086-67caa6ffbaa5", "supabase", "Escolha de fluoxetina em paciente com transtorno ansioso-depressivo e compulsão alimentar.", "MANTER_SUPABASE", "Clínica Médica > Psiquiatria > Transtornos Alimentares e Personalidade > Bulimia Nervosa e Compulsão Alimentar > Psicoterapia Fluoxetina e Transtorno Compulsivo", "Caminho do Supabase cobre exatamente fluoxetina no transtorno de compulsão alimentar.", ""),
    ("7dfcd575-d517-473d-a322-f7b9deeeb9df", "supabase", "Comparação entre glicemia de jejum e HbA1c quanto a interferências agudas e reprodutibilidade.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Endocrinologia e Metabologia > Diagnóstico do Diabetes Mellitus > Critérios Laboratoriais e Pré-Diabetes > Pré-Diabetes e Interferentes da Glicada", "Cobra interferências agudas e reprodutibilidade comparadas à HbA1c, não apenas pontos de corte.", ""),
    ("ffdee0b7-fd30-43d7-b1c5-fb88d5310253", "supabase", "Indicações de exploração cirúrgica de hematomas retroperitoneais por zona anatômica.", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Trauma e Emergência Cirúrgica > Trauma Abdominal e Pélvico > Víscera Oca Duodeno e Retroperitônio > Zonas Retroperitoneais e Rotação Visceral", "Cobra especificamente conduta por zonas retroperitoneais (central, paraduodenal, pélvico).", ""),
    ("ab58f3da-36bb-4882-8946-48799b33679a", "supabase", "Reconhecimento correto de sinais semiológicos abdominais (Courvoisier, Murphy, Obturador, Fothergill).", "MANTER_SUPABASE", "Cirurgia Geral > Abdome Agudo > Propedêutica do Abdome Agudo > Semiologia Visceral Parietal e Referida > Manobras Semiológicas Abdominais Clássicas", "Cobra exatamente manobras e sinais semiológicos abdominais clássicos.", ""),
    ("15478f4e-ebb2-4498-a075-65d57b7d8f5e", "backup", "Conduta segundo diretrizes brasileiras diante de citologia cervical com ASC-US aos 33 anos.", "OUTRO_CAMINHO_OFICIAL", "Ginecologia > Oncologia Ginecológica > Lesões Intraepiteliais Cervicais > Atipias Escamosas Indeterminadas > Conduta Expectante Estratificada no ASC-US", "Laudo de células escamosas de significado indeterminado (ASC-US), não LSIL.", ""),
    ("c43cceb1-bb0b-4e89-b6ac-7c477fae001e", "nenhum", "Causas clínicas não cirúrgicas mais frequentes de abdome agudo por faixa etária pediátrica.", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Abdome Agudo > Propedêutica do Abdome Agudo > Classificação Sindrômica e Causas Clínicas > Diagnósticos Diferenciais Clínicos Não Cirúrgicos", "As alternativas cobram gastroenterite/ITU como causas não cirúrgicas por faixa etária, não plastrão apendicular.", ""),
    ("9622bbab-3135-4dcb-8828-d6ada946f44c", "backup", "Epidemiologia global das DCNT e carga em países em desenvolvimento.", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Demografia e Indicadores Sanitários > Transição Epidemiológica Brasileira > Tripla Carga de Doenças > Doenças Crônicas e Agenda Infecciosa Inconclusa", "Cobra perfil epidemiológico das DCNT, não teoria linear clássica de Omran.", ""),
    ("68b60fd2-a5a3-4726-8639-cb9bccc883cd", "supabase", "Troca de metimazol por propiltiouracil no primeiro trimestre da gestação na doença de Graves.", "MANTER_SUPABASE", "Obstetrícia > Intercorrências Clínicas na Gestação > Tireoidopatias na Gestação > Hipertireoidismo e Doença de Graves > Escolha de Tionamidas por Trimestre", "Cobra literalmente escolha de tionamidas na gravidez.", ""),
    ("23106cc3-f0c2-427a-a097-cc5bcb072ac3", "empate", "Diagnóstico de hérnia inguinal estrangulada e indicação de inguinotomia de urgência.", "OUTRO_CAMINHO_OFICIAL", "Cirurgia Geral > Parede Abdominal e Hérnias > Hérnias Encarceradas e Estranguladas > Acesso Cirúrgico e Avaliação Visceral > Escolha entre Inguinotomia e Laparotomia Mediana", "O foco da decisão é diagnóstico de estrangulamento e via de acesso (inguinotomia de urgência).", ""),
    ("47ee0fc3-ee03-4b51-a4de-f909a3c895b5", "nenhum", "Anatomia do átrio direito: relação da valva de Eustáquio com a veia cava inferior.", "INCONCLUSIVO", "", "Questão puramente de anatomia cardíaca descritiva (valva de Eustáquio).", "Árvore v3.0.0 não possui ramo de anatomia cardíaca básica."),
    ("8dd26b57-b7df-40c2-b75c-36d731acc613", "empate", "Fármacos que alteram a secreção de prolactina (levodopa como agonista dopaminérgico).", "MANTER_SUPABASE", "Clínica Médica > Endocrinologia e Metabologia > Distúrbios Hipotalâmico-Hipofisários > Hiperprolactinemia e Prolactinoma > Causas Fisiológicas Farmacológicas e Artefatos", "Cobra causas farmacológicas de hiperprolactinemia vs levodopa.", ""),
    ("b4d2a9ab-bc87-4408-90a3-a1225580e073", "empate", "Tratamento inicial da crise asmática pediátrica com SABA inalatório e corticoide IV.", "PREFIXO_OFICIAL", "Pediatria > Pneumologia Pediátrica > Asma na Infância > Manejo da Crise Asmática", "Trata-se de manejo inicial com SABA e corticoide IV (por vômitos), não crise refratária com MgSO4.", "Subfoco não tem folha específica de abordagem inicial de crise moderada/vômitos."),
    ("c5f9d05b-e599-4d1e-82f3-9de12a0395dd", "supabase", "Conduta diagnóstica no LES clínico com FAN negativo (dosagem de anti-Ro).", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Reumatologia > Lúpus Eritematoso Sistêmico > Critérios Classificatórios e Autoanticorpos > Critério de Entrada pelo FAN", "Cobra exceção/interpretação do FAN negativo com clínica compatível com LES.", ""),
    ("96048520-2da1-4b81-b2ed-64ded9eceacd", "nenhum", "Características clínicas e manejo da hipertensão arterial na infância e adolescência.", "INCONCLUSIVO", "", "Cobra hipertensão arterial primária e secundária em pediatria.", "Árvore v3.0.0 não possui tema dedicado à hipertensão arterial pediátrica."),
    ("b00fbd80-57f2-44d0-a253-29dbad7a3e7c", "empate", "Diagnóstico de candidíase vulvovaginal e tratamento com imidazólico.", "OUTRO_CAMINHO_OFICIAL", "Ginecologia > Infecções Genitais e ISTs > Candidíase Vulvovaginal > Terapêutica Antifúngica e Forma Recorrente > Azólicos Tópicos Orais e Gestantes", "As alternativas exigem identificar tanto o diagnóstico quanto a classe terapêutica (imidazólico).", ""),
    ("23ae892f-789c-4cd3-94df-5242154030b2", "supabase", "Conduta expectante diante de bacteriúria/leucocitúria assintomática em idosa.", "MANTER_SUPABASE", "Clínica Médica > Nefrologia > Infecção Urinária no Adulto > Bacteriúria Assintomática e Cistite Aguda > Indicações Estritas de Tratar Bacteriúria Assintomática", "Cobra exatamente não tratar bacteriúria assintomática em paciente não gestante.", ""),
    ("334c54f6-19de-4524-ba96-2b806da7c5ad", "empate", "Diagnóstico clínico de bronquiolite viral aguda em lactente jovem.", "MANTER_SUPABASE", "Pediatria > Pneumologia Pediátrica > Bronquiolite Viral Aguda > Etiologia Fisiopatologia e Quadro Clínico > Predomínio do VSR e Obstrução Bronquiolar", "Lactente de 45 dias com pródromo viral seguido de sibilância e tiragem é clássico de BVA.", ""),
    ("393dd8c8-e68a-42b6-879d-8524b387dcba", "empate", "Sintoma clínico mais frequente na gestação ectópica (dor abdominal).", "MANTER_SUPABASE", "Obstetrícia > Hemorragias da Primeira Metade > Gravidez Ectópica > Fatores Predisponentes e Quadro Clínico > Localizações Anatômicas e Fatores Predisponentes", "Cobra manifestação clínica mais frequente da gravidez ectópica.", ""),
    ("0c424b71-649e-44a2-b491-e009dd9688fd", "nenhum", "Etiologias bacterianas típicas da disenteria aguda febril vs agentes não invasivos.", "OUTRO_CAMINHO_OFICIAL", "Clínica Médica > Gastroenterologia > Diarreias Agudas e Crônicas > Diarreia Aguda Infecciosa e Disenteria > Diarreias Secretora Disentérica e Reidratação", "Cobra etiologia de diarreia disentérica vs secretora (ETEC/Pseudomonas), não C. difficile.", ""),
    ("b5d9eae9-9a2c-4927-9ce0-5e9bd4bd0500", "nenhum", "Contraindicação formal da vacina antipneumocócica (revacinação em menos de 5 anos).", "PREFIXO_OFICIAL", "Pediatria > Imunizações > Vacinas Bacterianas Infantis > Vacinas Pneumocócicas na Infância", "Cobra contraindicação/intervalo da vacina pneumocócica, não interação com imunoglobulinas.", "Folhas do subfoco não trazem explicitamente contraindicação à revacinação em <5 anos."),
    ("0eed094b-7441-4bd3-be9e-541fd61bb5d7", "empate", "Classificação de Nyhus para hérnia inguinal indireta com parede posterior preservada.", "MANTER_SUPABASE", "Cirurgia Geral > Parede Abdominal e Hérnias > Anatomia e Classificação Inguinocrural > Classificações de Nyhus e EHS > Sistema de Classificação de Nyhus", "Cobra literalmente o sistema de classificação de Nyhus.", ""),
    ("248ab995-2aa9-4c14-b122-03ec8b5d045b", "empate", "Reconhecimento do princípio doutrinário da equidade no SUS.", "MANTER_SUPABASE", "Medicina Preventiva e Social > Legislação Sanitária e SUS > Princípios Fundamentais do SUS > Princípios Doutrinários Éticos > Equidade e Redução de Iniquidades Sociais", "Definição literal de discriminação positiva / equidade no SUS.", ""),
    ("9d6c4862-58db-49f4-bfb5-c81806909ae9", "supabase", "Exemplo prático de teste de alta sensibilidade na prática diagnóstica (ELISA para HIV).", "OUTRO_CAMINHO_OFICIAL", "Medicina Preventiva e Social > Epidemiologia Clínica e Rastreamento > Sensibilidade e Especificidade > Propriedades Intrínsecas e Tabela Contingência > Priorização Clínica de Sensibilidade ou Especificidade", "Cobra escolha de teste sensível vs específico na prática, não cálculo em tabela.", ""),
]

assert len(DECISIONS) == 100, f"Expected 100, got {len(DECISIONS)}"

def load_tree_sets():
    tree = json.load(open(TREE_PATH, encoding="utf-8"))
    leaves = set()
    prefixes = set()
    for e in tree:
        ep = e["especialidade"]
        prefixes.add(ep)
        for t in e.get("temas", []):
            tp = f"{ep} > {t['tema']}"
            prefixes.add(tp)
            for f in t.get("focos", []):
                fp = f"{tp} > {f['foco']}"
                prefixes.add(fp)
                for s in f.get("subfocos", []):
                    sp = f"{fp} > {s['subfoco']}"
                    prefixes.add(sp)
                    for ss in s.get("sub_subfocos", []):
                        full = f"{sp} > {ss}"
                        leaves.add(full)
                        prefixes.add(full)
    return leaves, prefixes

def main():
    leaves, prefixes = load_tree_sets()
    cands = json.load(open(CANDS_PATH, encoding="utf-8"))
    cand_map = {q["id"]: q for q in cands}

    assert len(cand_map) == 100
    assert set(d[0] for d in DECISIONS) == set(cand_map.keys()), "ID mismatch!"

    dec_counts = Counter()
    hist_counts = Counter()
    cov = Counter()
    rows_out = []

    for qid, melhor_hist, conceito, decisao, caminho, just, lim in DECISIONS:
        q = cand_map[qid]
        assert decisao in ("MANTER_SUPABASE", "USAR_BACKUP_VIGENTE", "OUTRO_CAMINHO_OFICIAL", "PREFIXO_OFICIAL", "INCONCLUSIVO")
        assert melhor_hist in ("backup", "supabase", "empate", "nenhum")

        if decisao in ("MANTER_SUPABASE", "USAR_BACKUP_VIGENTE", "OUTRO_CAMINHO_OFICIAL"):
            assert caminho in leaves, f"Invalid 5-level leaf for {qid}: {caminho}"
        elif decisao == "PREFIXO_OFICIAL":
            assert caminho in prefixes and caminho not in leaves, f"Invalid prefix for {qid}: {caminho}"
        elif decisao == "INCONCLUSIVO":
            assert caminho == ""

        dec_counts[decisao] += 1
        hist_counts[melhor_hist] += 1

        top_paths = [c["path"] for c in q["candidates_top20"]]
        if decisao != "INCONCLUSIVO":
            cov["non_inconclusivo"] += 1
            def hit(k):
                sub = top_paths[:k]
                if decisao == "PREFIXO_OFICIAL":
                    return any(p.startswith(caminho + " > ") or p == caminho for p in sub)
                return caminho in sub
            if hit(5): cov["hit@5"] += 1
            if hit(10): cov["hit@10"] += 1
            if hit(20): cov["hit@20"] += 1

        rows_out.append({
            "id": qid,
            "grupo_piloto": q["pilot_group"],
            "fonte": q["source"],
            "situacao_identidade": q["status"],
            "caminho_backup": " > ".join(q["backup_path"]),
            "caminho_supabase": " > ".join(q["supabase_path"]),
            "melhor_historico": melhor_hist,
            "conceito_cobrado": conceito,
            "decisao": decisao,
            "caminho_oficial_recomendado": caminho,
            "justificativa": just,
            "limitacao": lim,
            "modelo_responsavel": "Gemini 4 Hydrogen (Medium) — sessao nativa",
        })

    # Write CSV
    csv_path = os.path.join(OUT_DIR, "pilot_100_decisoes.csv")
    fields = list(rows_out[0].keys())
    with open(csv_path, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows_out)

    # Write JSON
    json_path = os.path.join(OUT_DIR, "pilot_100_decisoes.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(rows_out, f, ensure_ascii=False, indent=2)

    # Manifesto
    censo = json.load(open(CENSO_SUM, encoding="utf-8"))
    manifest = {
        "data_execucao": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "modelo": "Gemini 4 Hydrogen (Medium)",
        "versao_procedimento": "piloto_v1.0",
        "escopo": "questoes_132k_backup_20261108.db INTERSECT questions_direto.sqlite (129.974 IDs)",
        "tree_sha256": "23297441a65988ea6f9fb7fbfc7f53699b5cb72630ccfabd1d2343feb442447c",
        "tree_leaves": 5116,
        "censo_resumo": censo,
        "piloto_resumo": {
            "total": len(rows_out),
            "decisoes": dict(dec_counts),
            "melhor_historico": dict(hist_counts),
            "cobertura_busca_hibrida": dict(cov),
        },
        "ausencia_gabarito_confirmada": True,
    }
    with open(os.path.join(OUT_DIR, "manifesto_piloto.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print(json.dumps(manifest["piloto_resumo"], ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
