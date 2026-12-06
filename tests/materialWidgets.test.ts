import assert from 'node:assert/strict';
import {
  CANONICAL_CLINICAL_SCORES,
  evaluateClinicalScore
} from '../src/utils/canonicalClinicalScoresRegistry.ts';
import {
  validateClinicalSchemeWidget,
  validateClinicalScoreWidget,
  validateDiffDiagnosisWidget
} from '../src/utils/materialWidgetSchemas.ts';

function runTests() {
  // 1. Lasmar STEPW: Grupo I, II e III + parede lateral (+1)
  const lasmar = CANONICAL_CLINICAL_SCORES['lasmar-stepw@1'];
  assert.equal(
    evaluateClinicalScore(lasmar, { size: 'le2', topography: 'lower', extension: 'le1_3' }).complete,
    false,
    'Lasmar exige todos os critérios select preenchidos'
  );
  const g1 = evaluateClinicalScore(lasmar, {
    size: 'le2',
    topography: 'lower',
    extension: 'le1_3',
    penetration: 'figo1',
    wall: false
  });
  assert.equal(g1.totalScore, 1);
  assert.equal(g1.threshold?.tier, 'low');

  const g2 = evaluateClinicalScore(lasmar, {
    size: '2to4',
    topography: 'middle',
    extension: '1_3to1_2',
    penetration: 'figo2',
    wall: false
  });
  assert.equal(g2.totalScore, 5);
  assert.equal(g2.threshold?.tier, 'moderate');

  const g3 = evaluateClinicalScore(lasmar, {
    size: 'gt4',
    topography: 'upper',
    extension: 'gt1_2',
    penetration: 'figo2',
    wall: true
  });
  assert.equal(g3.totalScore, 9);
  assert.equal(g3.threshold?.tier, 'critical');

  // 2. CHA2DS2-VASc: estratificação por sexo (1 pt mulher = baixo risco; 1 pt homem = moderado)
  const chads = CANONICAL_CLINICAL_SCORES['cha2ds2-vasc@1'];
  const femaleOnly = evaluateClinicalScore(chads, { sex: 'F', age: 'lt65' });
  assert.equal(femaleOnly.totalScore, 1);
  assert.equal(femaleOnly.threshold?.tier, 'low');

  const maleHtn = evaluateClinicalScore(chads, { sex: 'M', age: 'lt65', htn: true });
  assert.equal(maleHtn.totalScore, 1);
  assert.equal(maleHtn.threshold?.tier, 'moderate');

  const femaleHigh = evaluateClinicalScore(chads, { sex: 'F', age: 'ge75' });
  assert.equal(femaleHigh.totalScore, 3);
  assert.equal(femaleHigh.threshold?.tier, 'high');

  // 3. Child-Pugh: exige 5 critérios (faixa 5-15)
  const child = CANONICAL_CLINICAL_SCORES['child-pugh@1'];
  assert.equal(evaluateClinicalScore(child, { bilirubin: 'lt2' }).complete, false);
  const childA = evaluateClinicalScore(child, {
    bilirubin: 'lt2',
    albumin: 'gt35',
    inr: 'lt17',
    ascites: 'none',
    enceph: 'none'
  });
  assert.equal(childA.totalScore, 5);
  assert.equal(childA.threshold?.tier, 'low');

  // 4. Wells TVP: peso negativo (-2)
  const wells = CANONICAL_CLINICAL_SCORES['wells-tvp@1'];
  const wellsNeg = evaluateClinicalScore(wells, { alt_dx: true });
  assert.equal(wellsNeg.totalScore, -2);
  assert.equal(wellsNeg.threshold?.tier, 'low');

  // 5. Duke: 1 Maior + 3 Menores = Definitiva
  const duke = CANONICAL_CLINICAL_SCORES['duke-endocarditis@1'];
  const dukeDef = evaluateClinicalScore(duke, {
    blood_culture: true,
    fever: true,
    vascular: true,
    immune: true
  });
  assert.equal(dukeDef.majorCount, 1);
  assert.equal(dukeDef.minorCount, 3);
  assert.equal(dukeDef.threshold?.tier, 'critical');

  // 6. Validador SSOT: scoreRef + colisão canônica + adapter legado MEOWS
  const refOk = validateClinicalScoreWidget(JSON.stringify({ scoreRef: 'lasmar-stepw@1' }));
  assert.equal(refOk.ok, true);

  const collision = validateClinicalScoreWidget(
    JSON.stringify({
      title: 'Escore CURB-65',
      criteria: [{ id: 'c', label: 'Confusão', kind: 'toggle' }],
      thresholds: [{ min: 0, max: 1, tier: 'low', label: 'Baixo', conduct: 'Casa' }]
    }),
    { enforceCanonicalRegistry: true }
  );
  assert.equal(collision.ok, false);

  const legacyMeows = validateClinicalScoreWidget(
    JSON.stringify({
      title: 'MEOWS',
      parameters: [{ parameter: 'FC', normalRange: '60-100', alertTrigger: '> 110' }],
      actionThreshold: { bundleProtocol: 'Pacote 1ª Hora', mandatorySteps: ['ATB EV'] }
    })
  );
  assert.equal(legacyMeows.ok, true);

  // 7. diff-diagnosis: adapter obstétrico legado + fields[] genéricos
  const legacyDiff = validateDiffDiagnosisWidget(
    JSON.stringify({
      title: 'Febre Puerperal',
      entities: [{ name: 'Endometrite', period: '2º-5º dia', lochia: 'Fétidos', keyConduct: 'Clinda + Genta' }]
    })
  );
  assert.equal(legacyDiff.ok, true);
  if (legacyDiff.ok) {
    assert.equal(legacyDiff.data.entities[0].badge, '2º-5º dia');
    assert.equal(legacyDiff.data.entities[0].fields[0].label, 'Lóquios / Secreção');
  }

  // 8. clinical-scheme: alias real "matrix" (rows) + timeline (phase/rows) + rejeição de tipo desconhecido
  const matrixAlias = validateClinicalSchemeWidget(
    JSON.stringify({ type: 'matrix', title: 'M', rows: [{ label: 'A', value: 'B' }] })
  );
  assert.equal(matrixAlias.ok, true);
  if (matrixAlias.ok) assert.equal(matrixAlias.data.geometry, 'comparison');

  const timelinePhase = validateClinicalSchemeWidget(
    JSON.stringify({ type: 'timeline', steps: [{ phase: 'Dia 1', description: 'Conduta' }] })
  );
  assert.equal(timelinePhase.ok, true);
  if (timelinePhase.ok && timelinePhase.data.geometry === 'sequence') {
    assert.equal(timelinePhase.data.steps[0].title, 'Dia 1');
  }

  const badScheme = validateClinicalSchemeWidget(JSON.stringify({ type: 'desconhecido' }));
  assert.equal(badScheme.ok, false);

  console.log('materialWidgets.test.ts: ALL PASS');
}

runTests();
