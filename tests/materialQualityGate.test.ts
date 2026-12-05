import assert from 'node:assert/strict';
import type { DossierSubfocoChapter, FocusProductionDossier } from '../src/utils/focusDossierBuilder';
import {
  auditProducedMaterialPackage,
  type ProducedMaterialPackage
} from '../src/utils/materialQualityGate';

const ch: DossierSubfocoChapter = {
  chapterOrder: 1,
  didacticStage: 1,
  nodeKey: 'l4::sub1',
  label: 'Definição e Epidemiologia',
  questionCount: 20,
  percentageWithinFocus: 100,
  heatScore: 100,
  priorityTier: 'critica',
  topBancas: [],
  subSubfocos: [],
  sampleQuestions: [],
  allQuestionIds: ['q1']
};

const dossier: FocusProductionDossier = {
  generatedAt: '2026-12-05T00:00:00Z',
  focusSlug: 'foco-teste',
  focusKey: 'Esp::Tema::Foco',
  especialidade: 'Esp',
  tema: 'Tema',
  foco: 'Foco',
  totalQuestionsInFocus: 20,
  guidelines: [],
  chapters: [ch]
};

const validPkg: ProducedMaterialPackage = {
  focusSlug: 'foco-teste',
  focusKey: 'Esp::Tema::Foco',
  summaryMarkdown:
    '## 1. Definição e Epidemiologia\n\n' +
    'Texto clínico completo e objetivo fundamentado na diretriz vigente.\n\n'.repeat(6) +
    '![Fluxograma](/images/medical/fluxo.webp)\n\n' +
    '> [!IMPORTANT] Isso vai cair!\nCritério diagnóstico clássico.',
  inlineBlocks: [{ id: 'iq-1', sectionId: 'sec-1', type: 'questions', questionIds: ['q1'] }],
  linkedQuestionIds: ['q1'],
  submaterials: [
    {
      chapterOrder: 1,
      nodeKey: 'l4::sub1',
      title: 'Definição e Epidemiologia',
      markdownContent:
        'Texto clínico completo e objetivo fundamentado na diretriz vigente.\n\n'.repeat(4) +
        '![Fluxograma](/images/medical/fluxo.webp)',
      heatScore: 100,
      inlineBlock: { id: 'iq-1', sectionId: 'sec-1', type: 'questions', questionIds: ['q1'] },
      guidelineIds: []
    }
  ],
  flashcards: [
    {
      nodeKey: 'l4::sub1',
      focusKey: 'Esp::Tema::Foco',
      especialidade: 'Esp',
      tema: 'Tema',
      foco: 'Foco',
      subfoco: 'Definição e Epidemiologia',
      subSubfoco: null,
      front: 'Qual o critério diagnóstico inicial?',
      back: 'Critério X segundo a diretriz.',
      commentary: null,
      priority: 'essential',
      guidelineRef: 'Diretriz X',
      sourceQuestionIds: ['q1']
    }
  ]
};

const okReport = auditProducedMaterialPackage(dossier, validPkg);
assert.equal(okReport.passed, true);
assert.equal(okReport.errors.length, 0);

// Reprova quando há marcador não resolvido ou sem flashcards
const badReport = auditProducedMaterialPackage(dossier, {
  ...validPkg,
  submaterials: [
    {
      ...validPkg.submaterials[0],
      markdownContent: `${validPkg.submaterials[0].markdownContent}\n[IMAGE_NEED: sepsis]`
    }
  ],
  flashcards: []
});
assert.equal(badReport.passed, false);
assert.ok(badReport.errors.length >= 2);

console.log('✓ materialQualityGate.test.ts: todas as asserções passaram.');
