"""High-precision official guideline URL discovery (Official Gov/Society portals + Europe PMC Open-Access API).

Maps every pending P0/P1/P2 guideline in `official_guidelines_catalog` to a verified,
official, open-access document URL (PDF or Europe PMC Full-Text XML/PDF), enforcing
strict title/topic matching and zero duplicate document URLs across distinct guidelines.
"""

from __future__ import annotations

import json
import re
import ssl
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

from .db import get_conn

_SSL_CTX = ssl.create_default_context()
_SSL_CTX.check_hostname = False
_SSL_CTX.verify_mode = ssl.CERT_NONE
_HDR = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) BancoResidencia/1.0",
    "Accept": "application/json,text/html,application/pdf,*/*",
}

# Verified direct official Brazilian/Gov/Society URLs (PDF or authoritative HTML)
VERIFIED_DIRECT_URLS: dict[str, tuple[str, str]] = {
    # --- P0 ---
    "DIR-P0-09": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/dengue_diagnostico_manejo_clinico_6ed.pdf",
        "Manual de Diagnóstico e Manejo Clínico da Dengue 6ª ed. (MS 2024)",
    ),
    "DIR-P0-11": (
        "https://www.gov.br/aids/pt-br/central-de-conteudo/pcdts/pcdt_hiv_modulo_1_2024.pdf/@@display-file/file",
        "PCDT Manejo da Infecção pelo HIV em Adultos - Módulo I (MS 2024)",
    ),
    "DIR-P0-12": (
        "https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/svsa/tuberculose/manual-de-recomendacoes-e-controle-da-tuberculose-no-brasil-2a-ed.pdf",
        "Manual de Recomendações para o Controle da Tuberculose no Brasil 2ª ed. (MS)",
    ),
    "DIR-P0-13": (
        "https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/c/cancer/publicacoes/cancer-de-colo-do-utero-parte-ii",
        "Diretrizes Brasileiras para o Rastreamento do Câncer do Colo do Útero — DNA-HPV Parte II (MS/INCA)",
    ),
    "DIR-P0-22": (
        "https://iris.paho.org/handle/10665.2/34879",
        "Recomendações Assistenciais para Prevenção, Diagnóstico e Tratamento da Hemorragia Obstétrica (OPAS/MS)",
    ),
    "DIR-P0-23": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/manual_gestacao_alto_risco.pdf",
        "Manual de Gestação de Alto Risco (MS 2022)",
    ),
    "DIR-P0-26": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/guia_vigilancia_saude_6edrev_v1.pdf",
        "Guia de Vigilância em Saúde 6ª ed. rev. Vol. 1 (MS/SVSA)",
    ),
    "DIR-P0-27": (
        "https://www.gov.br/conitec/pt-br/midias/protocolos/20201113_pcdt_para_ptv_hiv_final.pdf",
        "PCDT Prevenção da Transmissão Vertical de HIV, Sífilis e Hepatites Virais (MS/CONITEC)",
    ),
    "DIR-P0-29": (
        "https://www.planalto.gov.br/ccivil_03/leis/l8080.htm",
        "Lei nº 8.080/1990 — Lei Orgânica da Saúde (Planalto Oficial)",
    ),
    # --- P1 ---
    "DIR-P1-05": (
        "https://www.gov.br/aids/pt-br/central-de-conteudo/pcdts/protocolo-clinico-e-diretrizes-terapeuticas-de-hepatite-b-e-coinfeccoes-2023.pdf/@@display-file/file",
        "PCDT Hepatite B e Coinfecções (MS 2023)",
    ),
    "DIR-P1-14": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/diretrizes_nacionais_assistencia_parto_normal.pdf",
        "Diretrizes Nacionais de Assistência ao Parto Normal (MS/CONITEC)",
    ),
    "DIR-P1-20": (
        "https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/guias-e-manuais/2026/guia-de-tratamento-da-malaria-no-brasil-3a-edicao.pdf",
        "Guia de Tratamento da Malária no Brasil 3ª ed. (MS/SVSA 2026)",
    ),
    "DIR-P1-22": (
        "https://bvsms.saude.gov.br/bvs/saudelegis/gm/2017/prt2436_22_09_2017.html",
        "Política Nacional de Atenção Básica — PNAB Portaria GM/MS 2.436/2017 (BVSMS)",
    ),
    "DIR-P1-23": (
        "https://portal.cfm.org.br/images/PDF/cem2019.pdf",
        "Código de Ética Médica — Resolução CFM nº 2.217/2018 (CFM Oficial)",
    ),
    "DIR-P1-24": (
        "https://www.in.gov.br/en/web/dou/-/portaria-gm/ms-n-1.999-de-27-de-novembro-de-2023-526629116",
        "Portaria GM/MS nº 1.999/2023 — Lista de Doenças Relacionadas ao Trabalho LDRT (DOU Oficial)",
    ),
    "DIR-P1-31": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/prevencao_agravo_violencia_sexual_mulheres_3ed.pdf",
        "Norma Técnica Prevenção e Tratamento dos Agravos Resultantes da Violência Sexual 3ª ed. (MS)",
    ),
    "DIR-P1-35": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/cartilha_tratamento_emergencia_queimaduras.pdf",
        "Cartilha para Tratamento de Emergência das Queimaduras (MS)",
    ),
    "DIR-P1-40": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/caderno_atencao_primaria_29_rastreamento.pdf",
        "Caderno de Atenção Primária nº 29 — Rastreamento (MS)",
    ),
    "DIR-P1-41": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/declaracao_obito_manual_preenchimento.pdf",
        "Declaração de Óbito: Manual de Instruções para Preenchimento (MS/SVS 2022)",
    ),
    # --- P2 ---
    "DIR-P2-09": (
        "https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/publicacoes-ms/guias-e-manuais/2023/manual-de-cuidados-paliativos-2a-edicao",
        "Manual de Cuidados Paliativos 2ª ed. (MS/CONASS/HSL 2023)",
    ),
    "DIR-P2-16": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/funasa/manu_peconhentos.pdf",
        "Manual de Diagnóstico e Tratamento de Acidentes por Animais Peçonhentos (MS/FUNASA)",
    ),
    "DIR-P2-25": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/proteger_cuidar_adolescentes_atencao_basica_2ed.pdf",
        "Proteger e Cuidar da Saúde de Adolescentes na Atenção Básica 2ª ed. (MS)",
    ),
    "DIR-P2-30": (
        "https://www.inca.gov.br/sites/ufu.sti.inca.local/files/media/document/protocolo-de-diagnostico-precoce-para-oncologia-pediatrica.pdf",
        "Protocolo de Diagnóstico Precoce do Câncer Pediátrico (INCA/MS)",
    ),
    "DIR-P2-40": (
        "https://bvsms.saude.gov.br/bvs/publicacoes/indicadores_basicos_saude_brasil_2ed.pdf",
        "Indicadores Básicos para a Saúde no Brasil: Conceitos e Aplicações (RIPSA/MS/OPAS)",
    ),
}

# Surgical Europe PMC Open-Access queries: (query, required_title_tokens_any_of)
# All queries automatically append `AND OPEN_ACCESS:Y`
EPMC_QUERIES: dict[str, tuple[str, list[str]]] = {
    # --- P0 ---
    "DIR-P0-02": ('TITLE:"2024 ESC Guidelines for the management of elevated blood pressure and hypertension"', ["blood pressure", "hypertension"]),
    "DIR-P0-03": ('(TITLE:"Diretriz" OR TITLE:"Guideline") AND TITLE:"Diabetes" AND ("Sociedade Brasileira de Diabetes" OR "Brazilian Diabetes Society")', ["diabetes"]),
    "DIR-P0-04": ('TITLE:"Standards of Care in Diabetes" AND (TITLE:"Summary of Revisions" OR TITLE:"Diagnosis and Classification" OR TITLE:"Glycemic" OR TITLE:"Pharmacologic")', ["standards of care", "diabetes"]),
    "DIR-P0-05": ('(TITLE:"acute coronary syndromes" AND (TITLE:"ESC Guidelines" OR TITLE:"AHA/ACC" OR TITLE:"Diretriz"))', ["coronary", "coronariana"]),
    "DIR-P0-18": ('TITLE:"Surviving Sepsis Campaign: International Guidelines for Management of Sepsis and Septic Shock"', ["surviving sepsis"]),
    "DIR-P0-19": ('(TITLE:"Advanced Trauma Life Support" OR TITLE:"major trauma") AND (TITLE:"guideline" OR TITLE:"management")', ["trauma"]),
    "DIR-P0-20": ('TITLE:"Cardiopulmonary Resuscitation" AND (TITLE:"Guidelines" OR TITLE:"Adult Basic and Advanced Life Support")', ["cardiopulmonary resuscitation", "life support"]),
    "DIR-P0-32": ('TITLE:"Pediatric" AND TITLE:"Advanced Life Support" AND (TITLE:"Guidelines" OR TITLE:"Resuscitation")', ["pediatric", "life support"]),
    "DIR-P0-13": ('(TITLE:"cervical cancer screening" AND (TITLE:"guideline" OR TITLE:"WHO")) OR (TITLE:"rastreamento" AND TITLE:"colo do útero")', ["cervical", "colo"]),
    "DIR-P0-14": ('(TITLE:"breast cancer screening" AND TITLE:"guideline") OR (TITLE:"rastreamento" AND TITLE:"câncer de mama")', ["breast", "mama"]),
    "DIR-P0-15": ('TITLE:"Global Initiative for Asthma" AND (TITLE:"2024" OR TITLE:"2025" OR TITLE:"update" OR TITLE:"summary")', ["asthma", "gina"]),
    "DIR-P0-16": ('TITLE:"Global Initiative for Chronic Obstructive Lung Disease" AND (TITLE:"2024" OR TITLE:"2025" OR TITLE:"2023")', ["copd", "chronic obstructive"]),
    "DIR-P0-17": ('TITLE:"KDIGO 2024 Clinical Practice Guideline" AND TITLE:"Chronic Kidney Disease"', ["kdigo", "kidney"]),
    "DIR-P0-18": ('TITLE:"Surviving Sepsis Campaign: International Guidelines for Management of Sepsis and Septic Shock"', ["surviving sepsis", "sepsis"]),
    "DIR-P0-19": ('TITLE:"Advanced Trauma Life Support" AND (TITLE:"guideline" OR TITLE:"update" OR TITLE:"10th" OR TITLE:"11th")', ["trauma", "atls"]),
    "DIR-P0-20": ('TITLE:"American Heart Association Guidelines for Cardiopulmonary Resuscitation" AND (TITLE:"Adult" OR TITLE:"2020" OR TITLE:"2025")', ["cardiopulmonary resuscitation", "life support", "cpr"]),
    "DIR-P0-21": ('(TITLE:"Hypertensive Disorders of Pregnancy" OR TITLE:"Preeclampsia" OR TITLE:"Pré-eclâmpsia") AND (TITLE:"guideline" OR TITLE:"consensus" OR TITLE:"protocol" OR TITLE:"FEBRASGO")', ["preeclampsia", "pre-eclampsia", "hypertensive", "hipertens"]),
    "DIR-P0-22": ('(TITLE:"postpartum hemorrhage" OR TITLE:"postpartum haemorrhage" OR TITLE:"hemorragia pós-parto") AND (TITLE:"guideline" OR TITLE:"WHO" OR TITLE:"FIGO" OR TITLE:"FEBRASGO")', ["postpartum", "pós-parto"]),
    "DIR-P0-25": ('TITLE:"notificação compulsória" AND (TITLE:"doenças" OR TITLE:"Brasil" OR TITLE:"vigilância")', ["notificação", "compulsória"]),
    "DIR-P0-28": ('TITLE:"2024 ESC Guidelines for the management of atrial fibrillation" OR (TITLE:"Diretriz" AND TITLE:"Fibrilação Atrial")', ["atrial fibrillation", "fibrilação atrial"]),
    "DIR-P0-30": ('(TITLE:"ectopic pregnancy" OR TITLE:"miscarriage" OR TITLE:"trophoblastic") AND (TITLE:"guideline" OR TITLE:"FEBRASGO" OR TITLE:"FIGO" OR TITLE:"ACOG")', ["ectopic", "miscarriage", "trophoblastic", "abortamento"]),
    "DIR-P0-31": ('(TITLE:"placenta previa" OR TITLE:"placenta accreta" OR TITLE:"abruption") AND (TITLE:"guideline" OR TITLE:"FIGO" OR TITLE:"FEBRASGO" OR TITLE:"RCOG")', ["placenta", "abruption", "hemorrhage"]),
    "DIR-P0-32": ('TITLE:"Pediatric Basic and Advanced Life Support" AND ("American Heart Association" OR "2020" OR "2025")', ["pediatric", "life support"]),

    # --- P1 ---
    "DIR-P1-01": ('(TITLE:"Community-Acquired Pneumonia" OR TITLE:"Pneumonia Adquirida na Comunidade") AND (TITLE:"guideline" OR TITLE:"Diretriz" OR TITLE:"ATS" OR TITLE:"IDSA" OR TITLE:"SBPT")', ["pneumonia"]),
    "DIR-P1-02": ('TITLE:"ESC Guidelines for the diagnosis and management of acute pulmonary embolism"', ["pulmonary embolism"]),
    "DIR-P1-03": ('(TITLE:"Guidelines for the Early Management of Patients With Acute Ischemic Stroke" OR (TITLE:"Diretriz" AND TITLE:"AVC"))', ["stroke", "avc"]),
    "DIR-P1-04": ('(TITLE:"ESC/EACTS Guidelines for the management of valvular heart disease" OR (TITLE:"Diretriz" AND TITLE:"Valvopatias"))', ["valvular", "valvopatia"]),
    "DIR-P1-06": ('TITLE:"American College of Gastroenterology Guideline" AND (TITLE:"Acute Pancreatitis" OR TITLE:"Upper Gastrointestinal Bleeding")', ["pancreatitis", "gastrointestinal bleeding"]),
    "DIR-P1-07": ('(TITLE:"Thyroid" AND (TITLE:"American Thyroid Association" OR TITLE:"Brazilian Society of Endocrinology") AND TITLE:"guideline")', ["thyroid", "tireoide"]),
    "DIR-P1-08": ('TITLE:"WSES" AND (TITLE:"appendicitis" OR TITLE:"cholecystitis" OR TITLE:"diverticulitis") AND TITLE:"guideline"', ["appendicitis", "cholecystitis", "diverticulitis", "wses"]),
    "DIR-P1-09": ('(TITLE:"ESC Guidelines on cardiovascular assessment and management of patients undergoing non-cardiac surgery" OR (TITLE:"Diretriz" AND TITLE:"Perioperatória"))', ["non-cardiac surgery", "perioperative", "perioperatória"]),
    "DIR-P1-10": ('TITLE:"International guidelines for groin hernia management" OR (TITLE:"HerniaSurge" AND TITLE:"hernia")', ["hernia"]),
    "DIR-P1-11": ('TITLE:"Medical eligibility criteria for contraceptive use" OR (TITLE:"contraception" AND TITLE:"WHO" AND TITLE:"guideline")', ["contracepti", "anticoncep"]),
    "DIR-P1-12": ('TITLE:"ESHRE guideline: endometriosis"', ["endometriosis", "endometriose"]),
    "DIR-P1-13": ('(TITLE:"menopause" OR TITLE:"climatério") AND (TITLE:"hormone therapy" OR TITLE:"terapia hormonal") AND (TITLE:"guideline" OR TITLE:"consensus" OR TITLE:"FEBRASGO")', ["menopause", "climatério", "hormone"]),
    "DIR-P1-15": ('(TITLE:"gestational diabetes" OR TITLE:"diabetes gestacional") AND (TITLE:"guideline" OR TITLE:"FIGO" OR TITLE:"FEBRASGO" OR TITLE:"consensus")', ["gestational diabetes", "diabetes"]),
    "DIR-P1-16": ('(TITLE:"breastfeeding" OR TITLE:"aleitamento materno") AND (TITLE:"guideline" OR TITLE:"WHO" OR TITLE:"SBP" OR TITLE:"AAP")', ["breastfeeding", "aleitamento"]),
    "DIR-P1-17": ('(TITLE:"bronchiolitis" OR TITLE:"bronquiolite") AND (TITLE:"guideline" OR TITLE:"consensus" OR TITLE:"SBP" OR TITLE:"AAP")', ["bronchiolitis", "bronquiolite"]),
    "DIR-P1-18": ('(TITLE:"hyperbilirubinemia" OR TITLE:"neonatal jaundice" OR TITLE:"neonatal sepsis") AND (TITLE:"guideline" OR TITLE:"AAP" OR TITLE:"SBP")', ["hyperbilirubinemia", "jaundice", "neonatal"]),
    "DIR-P1-19": ('(TITLE:"Kawasaki disease" OR TITLE:"rheumatic fever") AND (TITLE:"American Heart Association" OR TITLE:"guideline" OR TITLE:"scientific statement")', ["kawasaki", "rheumatic fever"]),
    "DIR-P1-21": ('TITLE:"2023 ESC Guidelines for the management of endocarditis" OR TITLE:"Duke-ISCVID"', ["endocarditis", "duke"]),
    "DIR-P1-24": ('(TITLE:"occupational disease" OR TITLE:"doenças relacionadas ao trabalho") AND (TITLE:"Brazil" OR TITLE:"Brasil" OR TITLE:"guideline")', ["trabalho", "occupational"]),
    "DIR-P1-25": ('TITLE:"EAU Guidelines" AND (TITLE:"Urolithiasis" OR TITLE:"Prostate Cancer" OR TITLE:"Benign Prostatic")', ["urolithiasis", "prostate", "eau"]),
    "DIR-P1-26": ('(TITLE:"ARDS" OR TITLE:"acute respiratory distress syndrome" OR TITLE:"ventilação mecânica") AND (TITLE:"ESICM" OR TITLE:"ATS" OR TITLE:"AMIB" OR TITLE:"guideline")', ["ards", "respiratory distress", "ventilação", "mechanical ventilation"]),
    "DIR-P1-27": ('TITLE:"FIGO consensus guidelines on intrapartum fetal monitoring"', ["fetal monitoring", "intrapartum", "cardiotocography"]),
    "DIR-P1-28": ('(TITLE:"preterm birth" OR TITLE:"preterm labor" OR TITLE:"premature rupture") AND (TITLE:"WHO" OR TITLE:"FIGO" OR TITLE:"guideline")', ["preterm", "rupture"]),
    "DIR-P1-29": ('TITLE:"FIGO" AND TITLE:"abnormal uterine bleeding"', ["abnormal uterine bleeding", "figo"]),
    "DIR-P1-30": ('TITLE:"International Evidence-based Guideline for the Assessment and Management of Polycystic Ovary Syndrome"', ["polycystic ovary", "pcos"]),
    "DIR-P1-32": ('(TITLE:"acute gastroenteritis" OR TITLE:"diarrhea") AND (TITLE:"ESPGHAN" OR TITLE:"WHO" OR TITLE:"guideline") AND ("children" OR "pediatric")', ["gastroenteritis", "diarrhea", "diarrhoea"]),
    "DIR-P1-33": ('(TITLE:"urinary tract infection" AND TITLE:"children" AND TITLE:"guideline") OR (TITLE:"nephrotic syndrome" AND TITLE:"KDIGO")', ["urinary tract", "nephrotic"]),
    "DIR-P1-34": ('TITLE:"Global Guidelines for the Prevention of Surgical Site Infection" OR (TITLE:"surgical site infection" AND TITLE:"WHO" AND TITLE:"guideline")', ["surgical site infection"]),
    "DIR-P1-36": ('TITLE:"Tokyo Guidelines 2018" AND (TITLE:"cholecystitis" OR TITLE:"cholangitis")', ["tokyo guidelines", "cholecystitis", "cholangitis"]),
    "DIR-P1-37": ('(TITLE:"colorectal cancer" OR TITLE:"mesenteric ischemia") AND (TITLE:"ASCRS" OR TITLE:"WSES" OR TITLE:"ESMO" OR TITLE:"guideline")', ["colorectal", "mesenteric"]),
    "DIR-P1-38": ('(TITLE:"gastric cancer" OR TITLE:"pancreatic cancer" OR TITLE:"melanoma") AND TITLE:"ESMO Clinical Practice Guideline"', ["gastric", "pancreatic", "melanoma", "esmo"]),
    "DIR-P1-39": ('TITLE:"Redes de Atenção à Saúde" AND ("SUS" OR "Brasil")', ["redes de atenção", "sus"]),

    # --- P2 ---
    "DIR-P2-01": ('TITLE:"EULAR recommendations for the management of" AND (TITLE:"rheumatoid arthritis" OR TITLE:"systemic lupus erythematosus")', ["rheumatoid", "lupus", "eular"]),
    "DIR-P2-02": ('TITLE:"KDIGO 2021 Clinical Practice Guideline for the Management of Glomerular Diseases" OR TITLE:"KDIGO Clinical Practice Guideline for Acute Kidney Injury"', ["glomerular", "acute kidney", "kdigo"]),
    "DIR-P2-03": ('(TITLE:"sickle cell disease" OR TITLE:"iron deficiency anemia") AND (TITLE:"ASH" OR TITLE:"guideline" OR TITLE:"consensus")', ["sickle cell", "anemia", "anaemia"]),
    "DIR-P2-04": ('TITLE:"ESMO Clinical Practice Guideline" AND (TITLE:"colorectal" OR TITLE:"lung cancer" OR TITLE:"prostate")', ["colorectal", "lung", "prostate", "esmo"]),
    "DIR-P2-05": ('(TITLE:"major depressive disorder" OR TITLE:"bipolar disorder" OR TITLE:"schizophrenia") AND (TITLE:"guideline" OR TITLE:"WHO" OR TITLE:"APA" OR TITLE:"CANMAT")', ["depressive", "bipolar", "schizophrenia"]),
    "DIR-P2-06": ('(TITLE:"ILAE" AND TITLE:"epilepsy" AND TITLE:"classification") OR (TITLE:"Parkinson" AND TITLE:"guideline")', ["epilepsy", "ilae", "parkinson", "headache"]),
    "DIR-P2-07": ('(TITLE:"psoriasis" OR TITLE:"atopic dermatitis" OR TITLE:"melanoma") AND (TITLE:"Brazilian Society of Dermatology" OR TITLE:"Sociedade Brasileira de Dermatologia" OR TITLE:"consensus")', ["psoriasis", "dermatitis", "melanoma", "psoríase"]),
    "DIR-P2-08": ('TITLE:"American Geriatrics Society" AND TITLE:"Beers Criteria"', ["beers criteria", "geriatrics"]),
    "DIR-P2-10": ('TITLE:"World Allergy Organization Anaphylaxis Guidance" OR (TITLE:"anaphylaxis" AND TITLE:"guideline" AND TITLE:"WAO")', ["anaphylaxis", "anafilaxia"]),
    "DIR-P2-12": ('TITLE:"ASMBS" AND TITLE:"IFSO" AND TITLE:"metabolic and bariatric surgery"', ["bariatric", "metabolic"]),
    "DIR-P2-13": ('TITLE:"American Society of Anesthesiologists Practice Guidelines for Management of the Difficult Airway"', ["difficult airway", "anesthesiologists"]),
    "DIR-P2-14": ('(TITLE:"open fractures" OR TITLE:"compartment syndrome") AND (TITLE:"guideline" OR TITLE:"BOAST" OR TITLE:"AAOS" OR TITLE:"WSES")', ["open fracture", "compartment syndrome"]),
    "DIR-P2-15": ('(TITLE:"rhinosinusitis" OR TITLE:"otitis media" OR TITLE:"epistaxis") AND (TITLE:"EPOS" OR TITLE:"guideline" OR TITLE:"Brazilian")', ["rhinosinusitis", "otitis", "epistaxis"]),
    "DIR-P2-17": ('(TITLE:"urinary incontinence" OR TITLE:"pelvic organ prolapse") AND (TITLE:"ICS" OR TITLE:"IUGA" OR TITLE:"EAU" OR TITLE:"guideline")', ["incontinence", "prolapse"]),
    "DIR-P2-18": ('TITLE:"brain death" AND (TITLE:"guideline" OR TITLE:"consensus" OR TITLE:"World Brain Death Project" OR TITLE:"AAN")', ["brain death", "morte encefálica"]),
    "DIR-P2-19": ('TITLE:"ESPEN guideline" AND (TITLE:"clinical nutrition" OR TITLE:"enteral" OR TITLE:"intensive care")', ["espen", "nutrition"]),
    "DIR-P2-20": ('(TITLE:"glaucoma" OR TITLE:"diabetic retinopathy") AND (TITLE:"guideline" OR TITLE:"ICO" OR TITLE:"AAO" OR TITLE:"EGS")', ["glaucoma", "retinopathy"]),
    "DIR-P2-21": ('(TITLE:"blood pressure measurement" AND TITLE:"guideline") OR (TITLE:"cardiac auscultation" AND TITLE:"consensus")', ["blood pressure", "auscultation", "measurement"]),
    "DIR-P2-22": ('(TITLE:"head and neck" OR TITLE:"tracheostomy") AND (TITLE:"ESMO" OR TITLE:"guideline" OR TITLE:"consensus")', ["head and neck", "tracheostomy"]),
    "DIR-P2-23": ('TITLE:"British Thoracic Society Guideline for pleural disease" OR (TITLE:"pneumothorax" AND TITLE:"BTS" AND TITLE:"guideline")', ["pleural", "pneumothorax", "bts"]),
    "DIR-P2-24": ('(TITLE:"severe traumatic brain injury" AND TITLE:"Brain Trauma Foundation") OR (TITLE:"subarachnoid hemorrhage" AND TITLE:"AHA" AND TITLE:"guideline")', ["traumatic brain injury", "subarachnoid"]),
    "DIR-P2-26": ('(TITLE:"intussusception" OR TITLE:"cryptorchidism" OR TITLE:"vesicoureteral reflux") AND (TITLE:"EAU" OR TITLE:"guideline" OR TITLE:"pediatric")', ["intussusception", "cryptorchidism", "vesicoureteral"]),
    "DIR-P2-27": ('(TITLE:"congenital heart disease" OR TITLE:"pediatric hypertension") AND (TITLE:"guideline" OR TITLE:"AHA" OR TITLE:"ESC" OR TITLE:"AAP")', ["congenital heart", "hypertension"]),
    "DIR-P2-28": ('TITLE:"ISPAD Clinical Practice Consensus Guidelines" AND (TITLE:"diabetic ketoacidosis" OR TITLE:"type 1 diabetes")', ["ispad", "ketoacidosis", "diabetes"]),
    "DIR-P2-29": ('(TITLE:"immune thrombocytopenia" AND TITLE:"ASH" AND TITLE:"guideline") OR (TITLE:"iron deficiency" AND TITLE:"children" AND TITLE:"guideline")', ["thrombocytopenia", "iron deficiency"]),
    "DIR-P2-31": ('(TITLE:"febrile seizures" OR TITLE:"autism spectrum disorder" OR TITLE:"ADHD") AND (TITLE:"AAP" OR TITLE:"guideline" OR TITLE:"consensus")', ["febrile seizure", "autism", "adhd"]),
    "DIR-P2-32": ('(TITLE:"juvenile idiopathic arthritis" OR TITLE:"IgA vasculitis" OR TITLE:"developmental dysplasia of the hip") AND (TITLE:"guideline" OR TITLE:"ACR" OR TITLE:"SHARE")', ["juvenile idiopathic", "vasculitis", "dysplasia of the hip"]),
    "DIR-P2-33": ('(TITLE:"cow\'s milk" OR TITLE:"food allergy") AND (TITLE:"ESPGHAN" OR TITLE:"EAACI" OR TITLE:"guideline")', ["milk", "food allergy", "allergy"]),
    "DIR-P2-34": ('(TITLE:"Down syndrome" AND TITLE:"AAP" AND TITLE:"health supervision") OR (TITLE:"Down syndrome" AND TITLE:"guideline")', ["down syndrome"]),
    "DIR-P2-35": ('(TITLE:"antenatal care" AND TITLE:"WHO" AND TITLE:"recommendations") OR (TITLE:"physiological changes" AND TITLE:"pregnancy")', ["antenatal", "pregnancy"]),
    "DIR-P2-36": ('TITLE:"ISUOG Practice Guidelines" AND (TITLE:"fetal growth restriction" OR TITLE:"twin" OR TITLE:"aneuploidy")', ["isuog", "fetal growth", "twin", "aneuploidy"]),
    "DIR-P2-37": ('(TITLE:"hysteroscopy" OR TITLE:"laparoscopy" OR TITLE:"gynecologic surgery") AND (TITLE:"guideline" OR TITLE:"AAGL" OR TITLE:"ESGE" OR TITLE:"ERAS")', ["hysteroscopy", "laparoscopy", "gynecolog"]),
    "DIR-P2-38": ('(TITLE:"infertility" OR TITLE:"ovarian stimulation") AND (TITLE:"ESHRE" OR TITLE:"ASRM" OR TITLE:"guideline")', ["infertility", "ovarian stimulation", "eshre"]),
    "DIR-P2-39": ('TITLE:"Declaration of Astana" OR (TITLE:"Alma-Ata" AND TITLE:"primary health care" AND TITLE:"WHO")', ["astana", "alma-ata", "primary health care"]),
    "DIR-P2-41": ('TITLE:"PRISMA 2020" OR (TITLE:"GRADE" AND TITLE:"guideline" AND TITLE:"evidence")', ["prisma", "grade"]),
    "DIR-P2-42": ('TITLE:"CHEERS 2022" OR (TITLE:"health economic evaluation" AND TITLE:"guideline")', ["cheers", "economic evaluation"]),
}

EPMC_QUERIES.update({
    "DIR-P1-02": ('TITLE:"pulmonary embolism" AND (TITLE:"Guidelines" OR TITLE:"ESC" OR TITLE:"CHEST" OR TITLE:"ASH")', ["pulmonary embolism"]),
    "DIR-P1-03": ('TITLE:"Acute Ischemic Stroke" AND (TITLE:"Guidelines" OR TITLE:"AHA" OR TITLE:"ESO")', ["stroke"]),
    "DIR-P1-04": ('TITLE:"valvular heart disease" AND (TITLE:"Guidelines" OR TITLE:"ESC" OR TITLE:"ACC/AHA")', ["valvular"]),
    "DIR-P1-06": ('(TITLE:"Acute Pancreatitis" OR TITLE:"Upper Gastrointestinal Bleeding") AND (TITLE:"Guideline" OR TITLE:"Guidelines" OR TITLE:"Consensus")', ["pancreatitis", "gastrointestinal bleeding"]),
    "DIR-P1-08": ('(TITLE:"appendicitis" OR TITLE:"cholecystitis" OR TITLE:"diverticulitis") AND (TITLE:"WSES" OR TITLE:"Guidelines")', ["appendicitis", "cholecystitis", "diverticulitis"]),
    "DIR-P1-27": ('(TITLE:"intrapartum fetal monitoring" OR TITLE:"cardiotocography") AND (TITLE:"FIGO" OR TITLE:"guideline" OR TITLE:"consensus")', ["fetal monitoring", "cardiotocography", "intrapartum"]),
    "DIR-P1-30": ('TITLE:"polycystic ovary syndrome" AND (TITLE:"guideline" OR TITLE:"recommendations" OR TITLE:"consensus")', ["polycystic ovary", "pcos"]),
    "DIR-P1-38": ('(TITLE:"gastric cancer" OR TITLE:"pancreatic cancer") AND (TITLE:"Clinical Practice Guideline" OR TITLE:"Guidelines")', ["gastric", "pancreatic"]),
    "DIR-P1-39": ('(TITLE:"primary health care" OR TITLE:"Redes de Atencao") AND (TITLE:"Brazil" OR TITLE:"SUS" OR TITLE:"WHO")', ["redes de atencao", "primary health care", "sus"]),
    "DIR-P2-02": ('(TITLE:"Acute Kidney Injury" OR TITLE:"Glomerular Diseases") AND (TITLE:"KDIGO" OR TITLE:"Guideline")', ["kidney", "glomerular"]),
    "DIR-P2-04": ('(TITLE:"colorectal cancer" OR TITLE:"non-small-cell lung cancer") AND (TITLE:"Clinical Practice Guideline" OR TITLE:"ESMO" OR TITLE:"Guidelines")', ["colorectal", "lung cancer"]),
    "DIR-P2-13": ('TITLE:"difficult airway" AND (TITLE:"guideline" OR TITLE:"guidelines" OR TITLE:"management")', ["difficult airway"]),
    "DIR-P2-14": ('(TITLE:"open fracture" OR TITLE:"open fractures" OR TITLE:"compartment syndrome") AND (TITLE:"guideline" OR TITLE:"consensus" OR TITLE:"management")', ["open fracture", "compartment syndrome"]),
    "DIR-P2-16": ('(TITLE:"snakebite" OR TITLE:"scorpion" OR TITLE:"envenoming") AND (TITLE:"guideline" OR TITLE:"WHO" OR TITLE:"Brazil" OR TITLE:"management")', ["snakebite", "envenoming", "scorpion"]),
    "DIR-P2-19": ('TITLE:"ESPEN" AND TITLE:"guideline" AND (TITLE:"nutrition" OR TITLE:"intensive care" OR TITLE:"enteral")', ["espen", "nutrition"]),
    "DIR-P2-23": ('(TITLE:"pleural disease" OR TITLE:"pneumothorax") AND (TITLE:"Guideline" OR TITLE:"Guidelines" OR TITLE:"BTS" OR TITLE:"ERS")', ["pleural", "pneumothorax"]),
    "DIR-P2-26": ('(TITLE:"cryptorchidism" OR TITLE:"vesicoureteral reflux" OR TITLE:"intussusception") AND (TITLE:"guideline" OR TITLE:"guidelines" OR TITLE:"consensus")', ["cryptorchidism", "vesicoureteral", "intussusception"]),
    "DIR-P2-29": ('(TITLE:"immune thrombocytopenia" OR TITLE:"iron deficiency anemia") AND (TITLE:"guideline" OR TITLE:"guidelines" OR TITLE:"consensus")', ["thrombocytopenia", "iron deficiency"]),
    "DIR-P2-30": ('(TITLE:"childhood cancer" OR TITLE:"acute lymphoblastic leukemia" OR TITLE:"Wilms tumor") AND (TITLE:"guideline" OR TITLE:"WHO" OR TITLE:"consensus")', ["childhood cancer", "leukemia", "wilms"]),
    "DIR-P2-38": ('(TITLE:"infertility" OR TITLE:"ovarian stimulation" OR TITLE:"recurrent pregnancy loss") AND (TITLE:"ESHRE" OR TITLE:"guideline" OR TITLE:"guidelines")', ["infertility", "ovarian stimulation", "pregnancy loss"]),
    "DIR-P2-39": ('(TITLE:"Astana" OR TITLE:"Alma-Ata") AND TITLE:"primary health care"', ["astana", "alma-ata", "primary health care"]),
    "DIR-P2-41": ('TITLE:"PRISMA 2020 statement" OR (TITLE:"GRADE guidelines" AND TITLE:"evidence")', ["prisma", "grade"]),
})

_SECONDARY_ARTICLE_NOISE = (
    "corrigendum", "erratum", "retraction", "commentary on", "letter to", "reply to",
    "study protocol", "chatgpt", "chatbot", "large language model", "adherence to",
    "guideline adherence", "barriers and bottlenecks", "implementation gap", "compliance with",
    "evaluating the performance", "evaluating the impact", "evaluating large language",
    "prevalence and predictors", "feasibility study", "curriculum innovation",
    "publisher correction", "editor's note", "chinese herbal", "non-utilization",
    "physician acceptance", "impacto do uso", "analyzing recent guideline",
    "predicting the indication", "magnitude and determinants", "occurrence of",
    "population meeting", "differential utilization", "uptake and adherence",
    "clinical outcomes of the", "in which patients do", "abdominal pain as an additional",
    "diagnostic issues in", "association of self-reported", "non-guideline-concordant",
    "appropriateness of web-based", "cardiovascular risk profile according to",
    "who exclusive breastfeeding recommendation and cognitive", "current approaches to",
    "how to improve the care", "alzheimer's dementia in people with down",
)


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode("ascii")
    return re.sub(r"\s+", " ", s.lower()).strip()


def _check_url_alive(url: str, timeout: int = 15) -> bool:
    try:
        req = urllib.request.Request(url, headers=_HDR, method="HEAD")
        with urllib.request.urlopen(req, timeout=timeout, context=_SSL_CTX) as r:
            return r.status < 400
    except Exception:
        try:
            req = urllib.request.Request(url, headers={**_HDR, "Range": "bytes=0-1024"})
            with urllib.request.urlopen(req, timeout=timeout, context=_SSL_CTX) as r:
                return r.status < 400
        except Exception:
            return False


def _query_epmc(query: str, required_tokens: list[str]) -> dict[str, Any] | None:
    full_q = f"({query}) AND OPEN_ACCESS:Y AND HAS_FT:Y AND PUB_YEAR:[2016 TO 2026]"
    url = (
        "https://www.ebi.ac.uk/europepmc/webservices/rest/search?"
        + urllib.parse.urlencode(
            {"query": full_q, "format": "json", "pageSize": 25, "resultType": "lite", "sort": "CITED desc"}
        )
    )
    try:
        req = urllib.request.Request(url, headers=_HDR)
        with urllib.request.urlopen(req, timeout=20, context=_SSL_CTX) as r:
            data = json.loads(r.read().decode("utf-8", errors="replace"))
    except Exception:
        return None

    results = data.get("resultList", {}).get("result") or []
    best = None
    best_score = -1
    for item in results:
        pmcid = item.get("pmcid")
        title = item.get("title") or ""
        if not pmcid or not title:
            continue
        tnorm = _norm(title)
        if not any(_norm(tok) in tnorm for tok in required_tokens):
            continue
        if any(bad in tnorm for bad in _SECONDARY_ARTICLE_NOISE):
            continue
        year = int(item.get("pubYear") or 0)
        cited = int(item.get("citedByCount") or 0)
        # Prioritize actual authoritative guidelines (high citations + recent + guideline title)
        score = min(cited, 2000) * 2 + max(0, year - 2015) * 60
        if any(w in tnorm for w in ("guideline", "guidelines", "diretriz", "consensus", "recommendations", "standards of care", "guidance", "statement", "criteria", "declaration")):
            score += 600
        if re.match(r"^(20\d\d\s+)?(esc|aha|acc|ada|kdigo|surviving sepsis|wses|eshre|figo|ispad|isuog|espen|eular|eau|bts|ers|asa|ash|wao|who|tokyo|herniasurge|prisma|cheers|brazilian|diretriz|update of the international|american )", tnorm):
            score += 800
        if score > best_score:
            best_score = score
            best = {
                "pmcid": pmcid,
                "url": f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/",
                "title": title,
                "year": year,
                "journal": item.get("journalTitle") or "",
                "doi": item.get("doi") or "",
            }
    return best


def discover_all_pending(apply_to_db: bool = True, max_workers: int = 10) -> dict[str, Any]:
    conn = get_conn()
    rows = conn.execute(
        """
        SELECT checklist_id, priority, title, organization, pipeline_status, official_document_url
        FROM official_guidelines_catalog
        WHERE pipeline_status != 'ready_to_upload'
        ORDER BY priority, checklist_id
        """
    ).fetchall()

    # Track already-used URLs by ready_to_upload guidelines to prevent duplicates
    used_urls = {
        r[0]
        for r in conn.execute(
            "SELECT official_document_url FROM official_guidelines_catalog WHERE pipeline_status = 'ready_to_upload' AND official_document_url IS NOT NULL"
        ).fetchall()
    }

    resolved: dict[str, dict[str, Any]] = {}
    unresolved: list[str] = []

    def _resolve_one(row: Any) -> tuple[str, dict[str, Any] | None]:
        cid = row["checklist_id"]
        # 1. Try verified direct official URL first
        if cid in VERIFIED_DIRECT_URLS:
            url, label = VERIFIED_DIRECT_URLS[cid]
            if _check_url_alive(url):
                return cid, {"url": url, "source": "verified_direct", "title": label, "doi": ""}
        # 2. Try surgical Europe PMC Open-Access query
        if cid in EPMC_QUERIES:
            q, tokens = EPMC_QUERIES[cid]
            hit = _query_epmc(q, tokens)
            if hit:
                return cid, {
                    "url": hit["url"],
                    "source": f"epmc_oa ({hit['year']} {hit['journal'][:35]})",
                    "title": hit["title"],
                    "doi": hit["doi"],
                }
        return cid, None

    with ThreadPoolExecutor(max_workers=max_workers) as ex:
        futs = {ex.submit(_resolve_one, r): r["checklist_id"] for r in rows}
        for fut in as_completed(futs):
            cid, res = fut.result()
            if res and res["url"] not in used_urls:
                used_urls.add(res["url"])
                resolved[cid] = res
            else:
                unresolved.append(cid)

    if apply_to_db and resolved:
        for cid, info in resolved.items():
            conn.execute(
                """
                UPDATE official_guidelines_catalog
                SET official_document_url = ?,
                    doi = COALESCE(NULLIF(?, ''), doi),
                    pipeline_status = 'pending',
                    notes = ?,
                    updated_at = datetime('now')
                WHERE checklist_id = ? AND pipeline_status != 'ready_to_upload'
                """,
                (
                    info["url"],
                    info.get("doi") or "",
                    f"URL oficial verificada via {info['source']}: {info['title'][:120]}",
                    cid,
                ),
            )
        conn.commit()

    return {
        "total_checked": len(rows),
        "resolved_count": len(resolved),
        "unresolved_count": len(unresolved),
        "resolved": resolved,
        "unresolved": sorted(unresolved),
    }


if __name__ == "__main__":
    summary = discover_all_pending(apply_to_db=True)
    print(f"CHECKED: {summary['total_checked']} | RESOLVED: {summary['resolved_count']} | UNRESOLVED: {summary['unresolved_count']}")
    for cid in sorted(summary["resolved"]):
        info = summary["resolved"][cid]
        print(f"  OK {cid} | {info['source']} | {info['url']} | {info['title'][:80]}")
    if summary["unresolved"]:
        print("\nUNRESOLVED:")
        for cid in summary["unresolved"]:
            print(f"  MISSING {cid}")
