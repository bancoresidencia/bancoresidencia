import assert from 'node:assert/strict';
import {
  buildOrderedSubfocusChapters,
  classifySubfocusDidacticStage
} from '../src/utils/focusDossierBuilder';

// 1. Classificação didática coloca Conceito/Risco antes de Diagnóstico, Tratamento e Complicações
assert.equal(classifySubfocusDidacticStage('Morbidade Febril Puerperal e Critérios Gerais'), 1);
assert.equal(classifySubfocusDidacticStage('Fatores de Risco e Profilaxia na Cesárea'), 2);
assert.equal(classifySubfocusDidacticStage('Endometrite Puerperal Diagnóstico e Clínica'), 4);
assert.equal(classifySubfocusDidacticStage('Antibioticoterapia na Infecção Puerperal'), 5);
assert.equal(classifySubfocusDidacticStage('Tromboflebite Pélvica Séptica e Complicações'), 6);

// 2. Ordenação lógica ignora ordem bruta de volume (%): Tratamento com 100q vai DEPOIS de Fatores de Risco com 10q
const chapters = buildOrderedSubfocusChapters({
  subfocos: [
    {
      nodeKey: 'l4::trat',
      label: 'Antibioticoterapia na Infecção Puerperal',
      orderIndex: 0,
      questionCount: 100,
      pctWithinParent: 62.5,
      heatScore: 100,
      priorityTier: 'critica',
      subSubfocos: [
        {
          nodeKey: 'l5::clinda',
          label: 'Clindamicina e Gentamicina',
          questionCount: 80,
          pctWithinParent: 80,
          heatScore: 100
        }
      ]
    },
    {
      nodeKey: 'l4::risco',
      label: 'Fatores de Risco e Profilaxia',
      orderIndex: 1,
      questionCount: 10,
      pctWithinParent: 6.25,
      heatScore: 10,
      priorityTier: 'baixa',
      subSubfocos: []
    },
    {
      nodeKey: 'l4::diag',
      label: 'Endometrite Diagnóstico Clínico',
      orderIndex: 2,
      questionCount: 50,
      pctWithinParent: 31.25,
      heatScore: 50,
      priorityTier: 'alta',
      subSubfocos: []
    }
  ],
  questions: [
    {
      id: 'q1',
      subfoco: 'Antibioticoterapia na Infecção Puerperal',
      subSubfoco: 'Clindamicina e Gentamicina',
      institution: 'ENARE / ENAMED',
      year: 2025,
      modalidade: 'Acesso Direto',
      statement: 'Puérpera no 4º DPO...',
      options: [],
      correctAnswer: null,
      commentary: 'Esquema padrão ouro.'
    }
  ]
});

assert.equal(chapters.length, 3);
assert.equal(chapters[0].label, 'Fatores de Risco e Profilaxia');
assert.equal(chapters[0].chapterOrder, 1);
assert.equal(chapters[1].label, 'Endometrite Diagnóstico Clínico');
assert.equal(chapters[1].chapterOrder, 2);
assert.equal(chapters[2].label, 'Antibioticoterapia na Infecção Puerperal');
assert.equal(chapters[2].chapterOrder, 3);
assert.equal(chapters[2].allQuestionIds.length, 1);
assert.equal(chapters[2].subSubfocos[0].sampleQuestionIds[0], 'q1');

console.log('✓ focusDossierBuilder.test.ts: todas as asserções passaram.');
