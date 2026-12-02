"""Unit tests for Stage 1 of the Live Guidelines Engine (`live_guidelines/`)."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from live_guidelines.collector import ingest_local_pdf, verify_document_matches_guideline
from live_guidelines.config import GUIDELINES_BUCKET, ROOT_DIR, is_official_guideline_url
from live_guidelines.coverage import audit_registry_coverage, seed_stage1_staging_db
from live_guidelines.cli import get_status
from live_guidelines.db import get_conn
from live_guidelines.publisher import publish_guidelines
from live_guidelines.radar import (
    EXAM_NOISE_RE,
    GUIDELINE_SIGNAL_RE,
    detect_organization,
    detect_year,
    extract_official_urls_from_html,
)


class TestLiveGuidelinesStage1(unittest.TestCase):
    def test_100_percent_taxonomy_v3_coverage(self) -> None:
        report = audit_registry_coverage()
        self.assertEqual(report["invalid_taxonomy_entries"], [], "All guidelines must match Taxonomy v3 exactly")
        self.assertEqual(report["missing_themes_count"], 0, f"Uncovered themes: {report['missing_themes']}")
        self.assertEqual(report["coverage_percent"], 100.0)
        self.assertEqual(report["covered_themes"], report["taxonomy_total_themes"])
        self.assertEqual(report["anchored_focos"], report["taxonomy_total_focos"])

    def test_official_url_guard_blocks_study_platforms(self) -> None:
        # Allowed official sources
        self.assertTrue(is_official_guideline_url("https://www.gov.br/conitec/pt-br/pcdt.pdf"))
        self.assertTrue(is_official_guideline_url("https://www.portal.cardiol.br/diretrizes"))
        self.assertTrue(is_official_guideline_url("https://www.escardio.org/Guidelines"))
        self.assertTrue(is_official_guideline_url("https://kdigo.org/guidelines/"))
        self.assertTrue(is_official_guideline_url("https://www.febrasgo.org.br/"))

        # Strictly forbidden study platforms & news triggers
        self.assertFalse(is_official_guideline_url("https://med.estrategia.com/portal/noticias/diretriz-has/"))
        self.assertFalse(is_official_guideline_url("https://sanarmed.com/resumo-diretriz-has/"))
        self.assertFalse(is_official_guideline_url("https://pebmed.com.br/nova-diretriz-cardio/"))
        self.assertFalse(is_official_guideline_url("https://portugues.medscape.com/verartigo/123"))
        self.assertFalse(is_official_guideline_url("https://www.medway.com.br/conteudos/has"))
        self.assertFalse(is_official_guideline_url("https://www.medevo.com.br/diretrizes"))

    def test_stage1_sqlite_seeding_and_status(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "test_guidelines.db"
            res = seed_stage1_staging_db(staging_path=db_path)
            self.assertEqual(res["coverage_audit"]["missing_themes_count"], 0)
            self.assertGreaterEqual(res["seeded_guidelines"], 110)
            self.assertEqual(res["legacy_books_classified"], 341)

            st = get_status(staging_path=db_path)
            self.assertEqual(st["taxonomy_themes_covered"], 95)
            self.assertEqual(st["taxonomy_focos_anchored"], 786)
            self.assertEqual(st["legacy_books_classified"], 341)
            self.assertEqual(st["cascade_queue_parked"], 0)

    def test_supabase_migration_contract(self) -> None:
        self.assertEqual(GUIDELINES_BUCKET, "official-guidelines")
        mig = ROOT_DIR / "supabase" / "migrations" / "20261202122500_create_official_guidelines_architecture.sql"
        self.assertTrue(mig.exists())
        sql = mig.read_text(encoding="utf-8")
        self.assertIn("'official-guidelines'", sql)
        self.assertIn("ENABLE ROW LEVEL SECURITY", sql)
        self.assertIn("parked_awaiting_materials", sql)
        self.assertIn("public.official_guidelines", sql)
        self.assertIn("public.guideline_taxonomy_coverage", sql)
        self.assertIn("public.guideline_cascade_queue", sql)

    def test_stage2_radar_filters_and_official_link_extraction(self) -> None:
        # Must reject residency-exam noise
        self.assertIsNotNone(EXAM_NOISE_RE.search("Edital USP-SP 2027: gabarito preliminar e nota de corte"))
        self.assertIsNone(EXAM_NOISE_RE.search("Nova Diretriz Brasileira de Hipertensão Arterial SBC 2025"))
        self.assertIsNotNone(GUIDELINE_SIGNAL_RE.search("Nova Diretriz Brasileira de Hipertensão Arterial SBC 2025"))

        # Org & year detection
        self.assertEqual(detect_organization("Atualização SBC 2025 de Hipertensão Arterial"), "SBC")
        self.assertEqual(detect_organization("Novo PCDT do Ministério da Saúde sobre IST 2025"), "Ministério da Saúde / CONITEC / PNI")
        self.assertEqual(detect_year("GINA 2026: principais mudanças na asma"), 2026)

        # HTML link extraction MUST drop cursinhos and keep ONLY official URLs + DOIs
        sample_html = """
        <p>Veja o resumo no <a href="https://med.estrategia.com/portal/hipertensao">Estratégia</a>
        e na <a href="https://sanarmed.com/has">Sanar</a>.</p>
        <p>Acesse o documento oficial em <a href="https://www.portal.cardiol.br/diretrizes/has-2025.pdf">SBC</a>
        ou pelo DOI 10.36660/abc.20250123.</p>
        """
        urls = extract_official_urls_from_html(sample_html)
        self.assertIn("https://www.portal.cardiol.br/diretrizes/has-2025.pdf", urls)
        self.assertIn("https://doi.org/10.36660/abc.20250123", urls)
        for u in urls:
            self.assertNotIn("estrategia.com", u)
            self.assertNotIn("sanarmed.com", u)

    def test_stage3_semantic_gate_and_pdf_ingestion(self) -> None:
        import pymupdf

        # Semantic gate must reject Bladder Cancer PDF for Breast Cancer guideline
        ok_bad, _ = verify_document_matches_guideline(
            "Diretrizes para Detecção Precoce do Câncer de Mama",
            "Mastologia",
            "Diretriz Conjunta SBOC/SBU de Câncer de Bexiga Urotelial 2026",
        )
        self.assertFalse(ok_bad)

        ok_good, hits = verify_document_matches_guideline(
            "Diretrizes para Detecção Precoce do Câncer de Mama",
            "Mastologia",
            "Diretrizes INCA para Detecção Precoce do Câncer de Mama e Mamografia 2025",
        )
        self.assertTrue(ok_good)
        self.assertIn("mama", hits)

        # Synthetic official PDF end-to-end extraction + local archiving + dormant cascade queue
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            db_path = tmp_path / "stage3_test.db"
            seed_stage1_staging_db(staging_path=db_path)

            pdf_file = tmp_path / "manual_dengue_test.pdf"
            doc = pymupdf.open()
            page = doc.new_page()
            page.insert_text(
                (72, 72),
                "1 MANEJO CLINICO DA DENGUE\n"
                "Classificacao de risco em grupos A, B, C e D segundo o Ministerio da Saude.\n"
                "Recomendacao forte: iniciar hidratacao venosa imediata com soro fisiologico 20 mL/kg em 20 minutos no Grupo D.\n"
                "2 SINAIS DE ALARME\n"
                "Dor abdominal intensa e continua, vomitos persistentes, sangramento de mucosa e aumento do hematocrito.",
            )
            doc.save(str(pdf_file))
            doc.close()

            res = ingest_local_pdf(
                checklist_id="DIR-P0-09",
                pdf_path=pdf_file,
                official_url="https://www.gov.br/saude/pt-br/dengue.pdf",
                use_llm_translation=False,
                staging_path=db_path,
            )
            self.assertEqual(res["status"], "ready_to_upload")
            self.assertEqual(res["translation_mode"], "native_ptbr")
            self.assertEqual(res["cascade_status"], "parked_awaiting_materials")
            self.assertTrue(Path(res["local_pdf_path"]).exists())
            self.assertTrue(Path(res["local_original_json_path"]).exists())
            self.assertTrue(Path(res["local_ptbr_json_path"]).exists())
            self.assertGreaterEqual(res["sections"], 1)
            self.assertGreaterEqual(res["chunks"], 1)

            conn = get_conn(db_path)
            parked = conn.execute(
                "SELECT COUNT(*) FROM guideline_cascade_queue WHERE status = 'parked_awaiting_materials'"
            ).fetchone()[0]
            conn.close()
            self.assertEqual(parked, 1)

            # Stage 4: publish_guidelines(confirm_upload=False) MUST NEVER upload, and must show exact target bucket/paths
            dry = publish_guidelines(confirm_upload=False, include_pdf=True, staging_path=db_path)
            self.assertFalse(dry["uploaded"])
            self.assertEqual(dry["target_bucket"], "official-guidelines")
            self.assertEqual(dry["total_ready"], 1)
            self.assertTrue(dry["items"][0]["include_pdf_in_upload"])
            self.assertTrue(dry["items"][0]["storage_paths"]["source_pdf"].endswith("source_official.pdf"))


if __name__ == "__main__":
    unittest.main()
