"""Unit tests for the Live Exams Engine (`live_exams/`)."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from live_exams.catalog import canonicalize_institution, expected_min_for, is_acronym_of
from live_exams.classifier import TaxonomyIndex, assess_complexity
from live_exams.collector import detect_booklet_label, detect_rplus_program
from live_exams.commentary import produce_commentaries
from live_exams.db import get_conn
from live_exams.publisher import publish_staged
from live_exams.radar import (
    NOISE_HEADLINE_RE,
    detect_modalidades,
    detect_unified_exam,
    extract_exam_year_self_defined,
    extract_labeled_dates,
    parse_pt_date,
)


class TestLiveExamsEngine(unittest.TestCase):
    def test_self_defined_year_rule(self) -> None:
        self.assertEqual(extract_exam_year_self_defined("Edital USP-SP 2027 - Residência Médica"), 2027)
        self.assertEqual(extract_exam_year_self_defined("PSU-MG 2026/2027 Acesso Direto"), 2027)
        self.assertEqual(extract_exam_year_self_defined("Revalida INEP 2026 2ª edição"), 2026)

    def test_portuguese_date_parsing_and_labels(self) -> None:
        self.assertEqual(parse_pt_date("11 de dez. de 2026"), "2026-12-11")
        self.assertEqual(parse_pt_date("29/11/2026"), "2026-11-29")
        self.assertEqual(parse_pt_date("2026-10-18"), "2026-10-18")
        self.assertIsNone(parse_pt_date("A confirmar"))

        sample = (
            "A prova objetiva será aplicada em 15/11/2026. "
            "O gabarito preliminar sai em 16/11/2026 e o gabarito definitivo em 02/12/2026."
        )
        dates = extract_labeled_dates(sample)
        self.assertEqual(dates["prova"], "2026-11-15")
        self.assertEqual(dates["preliminar"], "2026-11-16")
        self.assertEqual(dates["definitivo"], "2026-12-02")

    def test_institution_canonicalization_and_modalities(self) -> None:
        self.assertEqual(canonicalize_institution("HCFMUSP 2027"), "USP-SP")
        self.assertEqual(canonicalize_institution("USP Ribeirão Preto"), "USP-RP")
        self.assertEqual(canonicalize_institution("Hospital Sírio-Libanês 2027"), "Hospital Sírio-Libanês")
        self.assertEqual(detect_modalidades("Edital R1 + R+ 2027"), ["Acesso Direto", "R+"])
        self.assertEqual(detect_modalidades("Revalida INEP 2026"), ["Revalida"])
        self.assertEqual(expected_min_for("USP-SP", "Acesso Direto"), 80)
        self.assertTrue(is_acronym_of("HEVV", "Hospital Evangélico de Vila Velha"))
        self.assertEqual(detect_unified_exam("Feevale", "A seleção usa Prova objetiva AMRIGS 22/11/2026"), "AMRIGS")
        self.assertIsNone(detect_unified_exam("AMRIGS", "Prova objetiva AMRIGS 22/11/2026"))
        self.assertIsNotNone(NOISE_HEADLINE_RE.search("Lula sanciona lei do Enamed 2026"))

    def test_booklet_and_rplus_program_detection(self) -> None:
        self.assertEqual(detect_booklet_label("USP_2027_Caderno_A_Objetiva.pdf"), "CADERNO_A")
        self.assertEqual(detect_booklet_label("USP 2027 Caderno A Objetiva"), "CADERNO_A")
        self.assertEqual(detect_booklet_label("Prova Tipo 2 - Acesso Direto"), "TIPO_2")
        self.assertEqual(detect_rplus_program("R+ Cirurgia Geral 2027"), "Cirurgia Geral")
        self.assertEqual(detect_rplus_program("Pré-requisito Clínica Médica"), "Clínica Médica")

    def test_closed_taxonomy_index_and_complexity_router(self) -> None:
        tax = TaxonomyIndex()
        self.assertGreater(len(tax.leaves), 4000)
        cands = tax.top_candidates(
            "Paciente com pressão arterial 160x100 mmHg, MAPA confirmando hipertensão mascarada.",
            [{"letter": "A", "text": "Iniciar anti-hipertensivo e estratificar lesão de órgão-alvo"}],
            "A",
        )
        self.assertEqual(len(cands), 18)
        self.assertEqual(cands[0][0]["especialidade"], "Clínica Médica")

        comp_rplus, reasons = assess_complexity(
            {"statement": "Caso curto", "modalidade": "R+", "has_images": 0},
            cands,
        )
        self.assertEqual(comp_rplus, "complex")
        self.assertIn("subespecialidade_rplus", reasons)

    def test_manual_safety_guards_never_auto_upload_or_comment(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "test_staging.db"
            conn = get_conn(db_path)
            conn.close()

            pub = publish_staged(confirm_upload=False, staging_path=db_path)
            self.assertFalse(pub["uploaded"])
            self.assertEqual(pub["total_questions"], 0)

            com = produce_commentaries(confirm=False, staging_path=db_path)
            self.assertFalse(com["executed"])
            self.assertEqual(com["total_ready_for_commentary"], 0)


if __name__ == "__main__":
    unittest.main()
