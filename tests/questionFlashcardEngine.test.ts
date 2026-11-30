import assert from 'node:assert/strict';
import {
  buildSemanticQuestionFlashcardsPrompt,
  clampFlashcardSuggestionCount,
  validateAndNormalizeSuggestions
} from '../src/services/questionFlashcardEngine';
import {
  formatClassificationBreadcrumb,
  normalizeCanonicalSpecialtyName,
  resolveQuestionFlashcardClassification
} from '../src/utils/questionFlashcardClassification';
import { SpecialtyHierarchy } from '../src/types';

function runTests() {
  // 1. Clamp estrito de quantidade (1 a 5, default 3)
  assert.equal(clampFlashcardSuggestionCount(undefined), 3);
  assert.equal(clampFlashcardSuggestionCount('abc'), 3);
  assert.equal(clampFlashcardSuggestionCount(0), 1);
  assert.equal(clampFlashcardSuggestionCount(-5), 1);
  assert.equal(clampFlashcardSuggestionCount(1), 1);
  assert.equal(clampFlashcardSuggestionCount(5), 5);
  assert.equal(clampFlashcardSuggestionCount(9), 5);
  assert.equal(clampFlashcardSuggestionCount(3.6), 4);

  // 2. Normalização e reconciliação de classificação da questão
  assert.equal(normalizeCanonicalSpecialtyName('Cirurgia'), 'Cirurgia Geral');
  assert.equal(normalizeCanonicalSpecialtyName('Preventiva'), 'Medicina Preventiva e Social');
  assert.equal(normalizeCanonicalSpecialtyName('clinica medica'), 'Clínica Médica');

  const sampleHierarchy: SpecialtyHierarchy[] = [
    {
      especialidade: 'Cirurgia',
      temas: [
        {
          tema: 'Trauma',
          focos: [
            {
              foco: 'Trauma Abdominal',
              subfocos: [
                {
                  subfoco: 'Trauma Esplênico',
                  sub_subfocos: ['Tratamento Não Operatório']
                }
              ]
            }
          ]
        }
      ]
    }
  ];

  const resolved = resolveQuestionFlashcardClassification(
    {
      especialidade: 'Cirurgia',
      tema: 'trauma',
      foco: 'Trauma Abdominal',
      subfoco: 'trauma esplenico',
      sub_subfoco: 'Tratamento Não Operatório'
    },
    sampleHierarchy
  );
  assert.equal(resolved.specialty, 'Cirurgia Geral');
  assert.equal(resolved.theme, 'Trauma');
  assert.equal(resolved.focus, 'Trauma Abdominal');
  assert.equal(resolved.subfocus, 'Trauma Esplênico');
  assert.equal(resolved.subSubfocus, 'Tratamento Não Operatório');
  assert.deepEqual(formatClassificationBreadcrumb(resolved), [
    'Cirurgia Geral',
    'Trauma',
    'Trauma Abdominal',
    'Trauma Esplênico',
    'Tratamento Não Operatório'
  ]);

  // 3. Prompt semântico incorpora demanda da questão, gabarito e comentário oficial
  const prompt = buildSemanticQuestionFlashcardsPrompt({
    questionId: 'q-123',
    statement: 'Paciente com choque hipovolêmico após trauma contuso e FAST positivo.',
    options: [
      { letter: 'A', text: 'Laparotomia exploradora imediata' },
      { letter: 'B', text: 'Tomografia de abdome com contraste' }
    ],
    correctAnswer: 'A',
    commentary: 'Instabilidade hemodinâmica + FAST positivo indica laparotomia imediata (ATLS).',
    especialidade: 'Cirurgia Geral',
    tema: 'Trauma',
    foco: 'Trauma Abdominal',
    requestedCount: 4
  });
  assert.ok(prompt.systemInstruction.includes('EXATAMENTE 4 flashcard(s)'));
  assert.ok(prompt.userPrompt.includes('official_answer'));
  assert.ok(prompt.userPrompt.includes('official_commentary'));

  // 4. Validação determinística: sanitização anti-HTML, Cloze fallback, deduplicação e teto de 5
  const normalized = validateAndNormalizeSuggestions(
    {
      semanticSummary: '<b>Conduta no trauma abdominal instável</b>',
      flashcards: [
        {
          conceptLabel: 'Conduta imediata',
          cardFormat: 'cloze',
          front: 'No trauma abdominal contuso com instabilidade hemodinâmica e FAST positivo, a conduta é {{c1::laparotomia exploradora imediata}}.<script>alert(1)</script>',
          back: '',
          comment: '<i>ATLS 10ª ed.</i> Não atrasar cirurgia com TC.',
          priority: 'essential',
          tags: ['#Trauma', 'ATLS', 'atls']
        },
        // Duplicata quase idêntica deve ser filtrada
        {
          conceptLabel: 'Duplicado',
          cardFormat: 'cloze',
          front: 'No trauma abdominal contuso com instabilidade hemodinâmica e FAST positivo, a conduta é {{c1::laparotomia exploradora imediata}}.',
          back: 'laparotomia exploradora imediata',
          comment: 'Repetido'
        },
        {
          conceptLabel: 'Contraindicação',
          cardFormat: 'qa',
          front: 'Quando a TC de abdome está contraindicada no trauma abdominal fechado?',
          back: 'Em pacientes hemodinamicamente instáveis.',
          comment: 'A TC exige estabilidade hemodinâmica.',
          priority: 'standard',
          tags: ['imagem']
        },
        {
          conceptLabel: 'Excesso além do solicitado',
          cardFormat: 'qa',
          front: 'Qual o órgão mais lesado no trauma abdominal contuso?',
          back: 'Baço.',
          comment: 'Seguido pelo fígado.'
        }
      ]
    },
    2
  );

  assert.equal(normalized.semanticSummary, 'Conduta no trauma abdominal instável');
  assert.equal(normalized.suggestions.length, 2);
  assert.equal(normalized.suggestions[0].back, 'laparotomia exploradora imediata');
  assert.ok(!normalized.suggestions[0].front.includes('<script>'));
  assert.ok(!normalized.suggestions[0].comment.includes('<i>'));
  assert.deepEqual(normalized.suggestions[0].tags, ['trauma', 'atls']);
  assert.equal(normalized.suggestions[1].conceptLabel, 'Contraindicação');

  console.log('✓ questionFlashcardEngine.test.ts passou com sucesso!');
}

runTests();
