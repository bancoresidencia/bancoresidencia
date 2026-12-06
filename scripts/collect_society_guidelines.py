"""Collect complementary public documents from MS, CFM, SBP and EAU."""

import json
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

from collect_conitec_protocols import OUT, PDF, download

BVS = "https://bvsms.saude.gov.br/bvs/publicacoes/"
REFERENCES = [
    ("Reanimação neonatal ≥34 semanas — SBP", "2026", "https://www.sbp.com.br/wp-content/uploads/2026/06/PRN-SBP-Diretrizes-2026-Reanimacao-RN-igual-maior-34-semanas-12junho2026.pdf"),
    ("Reanimação neonatal <34 semanas — SBP", "2026", "https://www.sbp.com.br/wp-content/uploads/2022/05/PRN-SBP-Diretrizes-2026-Reanimacao-RN-menor-34-semanas-12junho2026c.pdf"),
    ("Relatório final da 8ª Conferência Nacional de Saúde", "1986", BVS+"8_conferencia_nacional_saude_relatorio_final.pdf"),
    ("Código de Ética Médica", "Resolução CFM 2.217/2018", "https://portal.cfm.org.br/images/PDF/cem2019.pdf"),
    ("VigiEPI — Curso de epidemiologia aplicada aos serviços do SUS", "MS", BVS+"vigiepi_curso_epidemiologia_caderno_teorico.pdf"),
    ("Manual de gestação de alto risco", "2022", BVS+"manual_gestacao_alto_risco.pdf"),
    ("Calendário Nacional de Vacinação", "2026", "https://www.gov.br/saude/pt-br/vacinacao/publicacoes/instrucao-normativa-que-instrui-o-calendario-nacional-de-vacinacao-2026.pdf/@@download/file"),
    ("Dengue: diagnóstico e manejo clínico — adulto e criança", "2024", BVS+"dengue_diagnostico_manejo_clinico_6ed.pdf"),
    *[(f"Guia de Vigilância em Saúde, volume {i}", "2024", BVS+f"guia_vigilancia_saude_6edrev_v{i}.pdf") for i in [1,2,3]]
]

EAU_INDEX = "https://uroweb.org/guidelines"


def resolve_eau(item):
    url, title = item
    response = requests.get(url, timeout=30)
    response.raise_for_status()
    page = BeautifulSoup(response.content, "html.parser")
    for link in page.select("a[href]"):
        target = link["href"]
        if "/full-guideline/" in target and ".pdf" in target.lower():
            return {
                "titulo": title, "categoria": "EAU", "ato": target.rsplit("/", 1)[-1],
                "indice": url, "urls": [target],
            }
    return None


def main():
    PDF.mkdir(parents=True, exist_ok=True)
    rows = []
    for title, edition, url in REFERENCES:
        organization = "SBP" if "sbp.com.br" in url else "CFM" if "cfm.org.br" in url else "MS"
        urls = [url]
        if title.endswith("volume 2"):
            urls.insert(0, "https://www.gov.br/saude/pt-br/centrais-de-conteudo/publicacoes/svsa/vigilancia/guia-de-vigilancia-em-saude-volume-2-6a-edicao/@@download/file")
        rows.append(dict(titulo=title, categoria=organization, ato=edition, indice=url, urls=urls))

    response = requests.get(EAU_INDEX, timeout=30)
    response.raise_for_status()
    index = BeautifulSoup(response.content, "html.parser")
    pages = {
        urljoin(EAU_INDEX, link["href"]): link.get_text(" ", strip=True)
        for link in index.select('main a[href^="/guidelines/"]')
        if link.get_text(strip=True)
    }
    if not pages:
        raise ValueError("Índice da EAU sem documentos")
    with ThreadPoolExecutor(max_workers=4) as pool:
        rows.extend(row for row in pool.map(resolve_eau, pages.items()) if row)
        catalog = list(pool.map(download, rows))

    manifest = OUT / "catalogo_complementar.json"
    temp = manifest.with_suffix(".tmp")
    temp.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    temp.replace(manifest)
    print(f"{sum('arquivo' in row for row in catalog)}/{len(catalog)} PDFs")


if __name__ == "__main__":
    main()
