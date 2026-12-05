import assert from 'node:assert/strict';
import type { DossierSubfocoChapter, FocusProductionDossier } from '../src/utils/focusDossierBuilder';
import {
  consolidateFocusSummaryMarkdown,
  extractGuidelineContextText,
  resolveChapterInlineQuestionBlock,
  sanitizeClinicalMarkdown,
  sanitizeFlashcardText,
  validateGeneratedFlashcards
} from '../src/utils/materialProductionHelpers';

const mockChapter: DossierSubfocoChapter = {
  chapterOrder: 1,
  didacticStage: 1,
  nodeKey: 'l4::obs--puerp--infec--risco',
  label: 'Fatores de Risco e Profilaxia na Cesárea',
  questionCount: 40,
  percentageWithinFocus: 16.5,
  heatScore: 65,
  priorityTier: 'alta',
  topBancas: [{ institution: 'USP-SP', count: 10 }],
  subSubfocos: [
    {
      nodeKey: 'l5::obs--puerp--infec--risco--cesarea',
      label: 'Antibioticoprofilaxia na Cesárea',
      questionCount: 30,
      percentageWithinSubfoco: 75,
      heatScore: 100,
      bancas: ['USP-SP'],
      sampleQuestionIds: ['q1', 'q2']
    }
  ],
  sampleQuestions: [],
  allQuestionIds: ['q1', 'q2', 'q3']
};

const mockDossier: FocusProductionDossier = {
  generatedAt: '2026-12-05T00:00:00Z',
  focusSlug: 'obstetricia--puerperio-e-lactacao--infeccao-puerperal',
  focusKey: 'Obstetrícia::Puerpério e Lactação::Infecção Puerperal',
  especialidade: 'Obstetrícia',
  tema: 'Puerpério e Lactação',
  foco: 'Infecção Puerperal',
  totalQuestionsInFocus: 242,
  guidelines: [
    {
      id: 'g1',
      slug: 'febrasgo-infec',
      titlePtbr: 'Manual FEBRASGO de Infecção Puerperal',
      organization: 'FEBRASGO',
      editionYear: '2024/2025',
      coverageRole: 'primary',
      storageBucket: 'official-guidelines',
      jsonPath: null,
      imagesManifest: null,
      fullTextContent: { recomendacao: 'Cefazolina 2g IV antes da incisão.' }
    }
  ],
  chapters: [mockChapter]
};

// 1. Extração de contexto da diretriz
const ctx = extractGuidelineContextText(mockDossier.guidelines);
assert.ok(ctx.includes('Manual FEBRASGO de Infecção Puerperal'));
assert.ok(ctx.includes('Cefazolina 2g IV'));

// 2. Bloco inline de questões ao fim do capítulo
const inlineBlock = resolveChapterInlineQuestionBlock(mockChapter, 'sec-1-fatores');
assert.equal(inlineBlock.type, 'questions');
assert.equal(inlineBlock.subfocus, 'Fatores de Risco e Profilaxia na Cesárea');
assert.equal(inlineBlock.incidenceTier, 'high');
assert.deepEqual(inlineBlock.questionIds, ['q1', 'q2', 'q3']);

// 3. Consolidação de submateriais
const consolidated = consolidateFocusSummaryMarkdown(mockDossier, [
  {
    chapterOrder: 1,
    nodeKey: mockChapter.nodeKey,
    title: mockChapter.label,
    markdownContent: '### Profilaxia\n> [!IMPORTANT] Isso vai cair!\nCefazolina pré-incisional.',
    heatScore: 65,
    inlineBlock,
    guidelineIds: ['g1']
  }
]);
assert.ok(consolidated.summaryMarkdown.includes('## 1. Fatores de Risco e Profilaxia na Cesárea'));
assert.equal(consolidated.inlineBlocks.length, 1);
assert.deepEqual(consolidated.linkedQuestionIds, ['q1', 'q2', 'q3']);

// 4. Validação de flashcards (Essencial vs Não Essencial)
const cards = validateGeneratedFlashcards(
  [
    {
      front: 'Qual o antibiótico profilático de escolha na cesárea eletiva?',
      back: 'Cefazolina 2 g IV em dose única, antes da incisão cirúrgica.',
      priority: 'essential',
      sub_subfoco: 'Antibioticoprofilaxia na Cesárea'
    },
    {
      front: 'Em gestantes com obesidade extrema (>= 120 kg), qual o ajuste da cefazolina?',
      back: 'Considerar 3 g IV antes da incisão.',
      priority: 'standard',
      sub_subfoco: ''
    },
    { front: 'curta', back: 'x' } // deve ser descartado
  ],
  mockDossier,
  mockChapter
);
assert.equal(cards.length, 2);
assert.equal(cards[0].priority, 'essential');
assert.equal(cards[0].nodeKey, 'l5::obs--puerp--infec--risco--cesarea');
assert.equal(cards[1].priority, 'standard');
assert.equal(cards[1].nodeKey, mockChapter.nodeKey);

// 5. Sanitizador de LaTeX simples, blocos de código inválidos e dicas em flashcards
const sanitizedMd = sanitizeClinicalMarkdown(
  'Febre $T \\ge 38,0^\\circ\\text{C}$ e risco $> 18$ h.\n```python\nprint(1)\n```'
);
assert.equal(sanitizedMd, 'Febre T ≥ 38,0 °C e risco > 18 h.');
const sanitizedFc = sanitizeFlashcardText('Qual o fármaco? (Dica: começa com C)');
assert.equal(sanitizedFc, 'Qual o fármaco?');

console.log('✓ materialProductionHelpers.test.ts: todas as asserções passaram.');
