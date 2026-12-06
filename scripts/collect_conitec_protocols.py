"""Collect the full protocols linked in the four official Conitec tables."""
import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin

import pymupdf as fitz
import requests
from bs4 import BeautifulSoup

BASE = "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas/"
OUT = Path(__file__).resolve().parents[1] / "data/knowledge/diretrizes_oficiais"
PDF = OUT / "raw_pdfs"


def download(row):
    for url in row["urls"]:
        try:
            dest = PDF / (hashlib.sha256(url.encode()).hexdigest() + ".pdf")
            response = requests.get(url, timeout=40)
            response.raise_for_status()
            data = response.content
            if "bvsms.saude.gov.br/bvs/saudelegis/" in url and b"%PDF-" not in data[:32]:
                soup = BeautifulSoup(data, "html.parser")
                annex = next((a for a in soup.select("a[href]") if "anexo" in a.get_text(strip=True).lower()), None)
                if annex is None:
                    raise ValueError("anexo oficial ausente")
                url = urljoin(url, annex["href"])
                response = requests.get(url, timeout=40)
                response.raise_for_status()
                data = response.content
            if b"%PDF-" not in data[:32]:
                raise ValueError("resposta sem PDF")
            with fitz.open(stream=data, filetype="pdf") as doc:
                if not doc.page_count:
                    raise ValueError("PDF vazio")
                row["paginas"] = doc.page_count
            if not dest.exists() or dest.read_bytes() != data:
                tmp = dest.with_suffix(f".{id(row)}.tmp")
                tmp.write_bytes(data)
                tmp.replace(dest)
            row.update(url=url, arquivo=str(dest.relative_to(OUT).as_posix()), sha256=hashlib.sha256(data).hexdigest())
            break
        except (OSError, ValueError, RuntimeError, requests.RequestException) as exc:
            row.setdefault("falhas", []).append(str(exc))
    return row


def main():
    PDF.mkdir(parents=True, exist_ok=True)
    rows = []
    for category in ["pcdt", "ddt", "diretrizes-brasileiras-db", "protocolos-de-uso-pu"]:
        index = BASE + category
        response = requests.get(index, timeout=45)
        response.raise_for_status()
        soup = BeautifulSoup(response.content, "html.parser")
        previous = len(rows)
        for tr in soup.select("tr"):
            cells = tr.find_all("td", recursive=False)
            if len(cells) < 2 or not cells[0].select_one("a[href]"):
                continue
            title = cells[0].get_text(" ", strip=True)
            act = cells[1].get_text(" ", strip=True)
            links = [a for a in tr.select("a[href]") if re.search(r"publicaç[ãa]o\s+ms", a.get_text(" ", strip=True), re.I)]
            links.extend(cells[0].select("a[href]"))
            urls = list(dict.fromkeys(urljoin(index, a["href"]) for a in links))
            rows.append(dict(titulo=title, categoria=category, ato=act, indice=index, urls=urls))
        if len(rows) == previous:
            raise ValueError(f"Índice oficial sem documentos: {index}")
    with ThreadPoolExecutor(max_workers=5) as pool:
        catalog = list(pool.map(download, rows))
    manifest = OUT / "catalogo_conitec.json"
    temp = manifest.with_suffix(".tmp")
    temp.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    temp.replace(manifest)
    print(f"{sum('arquivo' in r for r in catalog)}/{len(catalog)} PDFs", flush=True)


if __name__ == "__main__":
    main()


