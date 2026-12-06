"""Recover public full texts for the specific references already in the focus map."""

import hashlib
import json
import re
from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import parse_qsl, unquote, urlencode, urljoin, urlsplit, urlunsplit
from xml.etree import ElementTree

import pymupdf
import requests
from bs4 import BeautifulSoup

OUT = Path(__file__).resolve().parents[1] / "data/knowledge/diretrizes_oficiais"
MAP = OUT / "mapa_diretrizes_por_foco.json"
REPORT = OUT / "recuperacao_textos_integrais.json"
EPMC = "https://www.ebi.ac.uk/europepmc/webservices/rest"
TIMEOUT = (6, 15)
DOI = re.compile(r"10\.\d{4,9}/[-._;()/:a-z0-9]+", re.I)
PMID = re.compile(r"(?:pubmed\.ncbi\.nlm\.nih\.gov/|europepmc\.org/article/MED/|/pmid/)(\d+)", re.I)
PMC = re.compile(r"/(PMC\d+)", re.I)


def fetch(url, **kwargs):
    response = requests.get(url, timeout=TIMEOUT, **kwargs)
    response.raise_for_status()
    return response


def clean_url(url):
    bits = urlsplit(url)
    query = [(key, value) for key, value in parse_qsl(bits.query) if not key.startswith("utm_") and key != "trk"]
    return urlunsplit((bits.scheme, bits.netloc, bits.path, urlencode(query), ""))


def article_ids(url, source):
    host = urlsplit(url).hostname or ""
    pmid = PMID.search(url)
    pmc = PMC.search(url)
    match = DOI.search(unquote(url))
    doi = source.get("doi")
    if not doi and match:
        doi = re.sub(r"/(?:full|pdf|abstract|epdf)/?$", "", match[0]).rstrip("/")
    if doi and host == "doi.org":
        return doi, pmc[1].upper() if pmc else None
    if pmid or pmc or doi:
        query = f"EXT_ID:{pmid[1]} AND SRC:MED" if pmid else pmc[1] if pmc else f'DOI:"{doi}"'
        try:
            result = fetch(f"{EPMC}/search", params={"query": query, "format": "json", "pageSize": 2}).json()
            rows = result.get("resultList", {}).get("result", [])
            if rows:
                return rows[0].get("doi", doi), rows[0].get("pmcid", pmc[1] if pmc else None)
        except (ValueError, requests.RequestException):
            pass
    return doi, pmc[1].upper() if pmc else None


def openalex_urls(doi):
    if not doi:
        return []
    try:
        work = fetch(f"https://api.openalex.org/works/https://doi.org/{doi}").json()
    except (ValueError, requests.RequestException):
        return []
    if work.get("doi", "").lower() != f"https://doi.org/{doi}".lower():
        return []
    out = []
    for location in [work.get("best_oa_location"), work.get("primary_location"), *work.get("locations", [])]:
        if not location or not location.get("is_oa") or location.get("version") != "publishedVersion":
            continue
        out.extend(url for key in ("pdf_url", "landing_page_url") if (url := location.get(key)))
    return list(dict.fromkeys(out))[:5]


def persist(data, kind, final_url):
    digest = hashlib.sha256(data).hexdigest()
    folder = OUT / ("raw_pdfs" if kind == "pdf" else "textos_oficiais")
    folder.mkdir(exist_ok=True)
    target = folder / f"{digest}.{kind}"
    if not target.exists():
        with NamedTemporaryFile(dir=folder, delete=False) as temp:
            temp.write(data)
        Path(temp.name).replace(target)
    bits = urlsplit(final_url)
    query = [(key, value) for key, value in parse_qsl(bits.query)
             if key.lower() not in {"token", "signature", "guestaccesskey"}
             and not key.lower().startswith("x-amz-")]
    public_url = urlunsplit((bits.scheme, bits.netloc, bits.path, urlencode(query), ""))
    return {"arquivo": target.relative_to(OUT).as_posix(), "sha256": digest, "url_texto": public_url}


def from_pdf(response):
    if not response.content.startswith(b"%PDF-"):
        return None
    with pymupdf.open(stream=response.content, filetype="pdf") as doc:
        sample = " ".join(doc[index].get_text() for index in range(min(3, doc.page_count)))
        if not doc.page_count or re.search(r"public (review|consultation) draft|draft for public (comment|consultation)", sample, re.I):
            return None
        return {**persist(response.content, "pdf", response.url), "paginas": doc.page_count}


def from_article(response, doi):
    soup = BeautifulSoup(response.content, "html.parser")
    meta = soup.select_one('meta[name="citation_doi"], meta[name="dc.Identifier"]')
    body = soup.select_one(".c-article-body, #body,.article-full-text, .article-body, .article__body, .article__full-text")
    if not doi or not meta or doi.lower() not in meta.get("content", "").lower():
        return None
    pdf = soup.select_one('meta[name="citation_pdf_url"]')
    if pdf and pdf.get("content"):
        try:
            saved = from_pdf(fetch(urljoin(response.url, pdf["content"])))
            if saved:
                return saved
        except (ValueError, RuntimeError, requests.RequestException):
            pass
    if not body:
        return None
    sections = body.select("h2, h3")
    plain = body.get_text("\n", strip=True)
    if len(plain) < 12000 or len(sections) < 4:
        return None
    if not re.search(r"recommend|diagnos|management|treatment", plain, re.I):
        return None
    if re.search(r"abstract only|you (do not|don't) have access to this article", plain, re.I):
        return None
    return persist(plain.encode("utf-8"), "txt", response.url)


def recover(item):
    url, source, explicit = item
    doi, pmc = article_ids(url, source)
    errors = []
    if pmc:
        try:
            response = fetch(f"{EPMC}/{pmc}/fullTextXML")
            article = ElementTree.fromstring(response.content)
            body = article.find("body")
            journal_doi = article.findtext('.//article-id[@pub-id-type="doi"]')
            if body is not None and (not doi or (journal_doi or "").lower() == doi.lower()):
                if len(" ".join(body.itertext())) > 4000:
                    return url, persist(response.content, "xml", response.url), errors
        except (ElementTree.ParseError, requests.RequestException) as err:
            errors.append(f"Europe PMC: {type(err).__name__}")
    candidates = [*explicit, url]
    if doi:
        candidates.append(f"https://doi.org/{doi}")
        candidates.extend(openalex_urls(doi))
    for candidate in dict.fromkeys(map(clean_url, candidates)):
        if urlsplit(candidate).scheme not in ("http", "https"):
            continue
        try:
            response = fetch(candidate)
            saved = from_pdf(response) or from_article(response, doi)
            if saved:
                return url, saved, errors
        except (OSError, RuntimeError, ValueError, requests.RequestException) as err:
            origin = urlsplit(candidate).hostname
            status = err.response.status_code if isinstance(err, requests.HTTPError) and err.response is not None else type(err).__name__
            errors.append(f"{origin}: {status}")
    return url, None, errors


def save_json(path, value):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temp.replace(path)


def main():
    cli = ArgumentParser(description="Recuperar publicações abertas associadas aos focos.")
    cli.add_argument("--fontes-verificadas", type=Path)
    args = cli.parse_args()
    confirmed = json.loads(args.fontes_verificadas.read_text(encoding="utf-8")) if args.fontes_verificadas else {}
    rows = json.loads(MAP.read_text(encoding="utf-8"))
    waiting = sorted((row for row in rows if not any(s.get("arquivo") for s in row["fontes"])),
                     key=lambda row: (-row["bancas"], -row["questoes"]))
    targets = {s["url"]: s for row in waiting for s in row["fontes"] if s["url"] in confirmed}
    for row in waiting:
        for source in row["fontes"]:
            targets.setdefault(source["url"], source)
    report = json.loads(REPORT.read_text(encoding="utf-8")) if REPORT.is_file() else {}
    results = report.get("recuperados", {})
    failures = report.get("pendentes", {})

    def checkpoint():
        save_json(MAP, rows)
        save_json(REPORT, {"recuperados": results, "pendentes": failures})

    with ThreadPoolExecutor(max_workers=8) as pool:
        jobs = [pool.submit(recover, (url, source, confirmed.get(url, []))) for url, source in targets.items()]
        for count, job in enumerate(as_completed(jobs), start=1):
            url, saved, errors = job.result()
            if saved:
                results[url] = saved
                failures.pop(url, None)
                for row in waiting:
                    for source in row["fontes"]:
                        if source["url"] == url:
                            source.update(saved, acesso="texto integral")
                            row["cobertura"] = "arquivo local"
                print(f"Recuperado: {targets[url]['titulo']}", flush=True)
            else:
                failures[url] = errors or ["Arquivo integral não localizado"]
            if count % 10 == 0:
                checkpoint()
    checkpoint()
    recovered_now = sum(url in results for url in targets)
    print(f"{recovered_now}/{len(targets)} referências recuperadas.", flush=True)


if __name__ == "__main__":
    main()
