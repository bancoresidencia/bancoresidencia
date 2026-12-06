import { sanitizeMedicalText, unpackStructuredCommentary } from '@/utils/textSanitizer';

export interface ParsedQuestionCommentary {
  optionExplanations: Record<string, string>;
  finalCommentary: string;
  mainErrorReason: string;
  takeHomeMessage: string;
}

/**
 * Extrai justificativas individuais das alternativas (A–E), comentário final,
 * armadilha da questão e take-home message a partir do comentário estruturado de `/questões`.
 */
export function parseStructuredQuestionCommentary(
  rawCommentary: string | null | undefined,
  options: Array<{ letter?: string; explanation?: string; justification?: string }> = []
): ParsedQuestionCommentary {
  const unpacked = unpackStructuredCommentary(rawCommentary, options);
  const explanations: Record<string, string> = {};

  for (const opt of unpacked.options) {
    if (!opt || typeof opt !== 'object') continue;
    const o = opt as { letter?: string; explanation?: string; justification?: string };
    const letter = typeof o.letter === 'string' ? o.letter.trim().toUpperCase() : '';
    const text =
      (typeof o.explanation === 'string' && o.explanation.trim()) ||
      (typeof o.justification === 'string' && o.justification.trim()) ||
      '';
    if (letter && text) {
      explanations[letter] = sanitizeMedicalText(text);
    }
  }

  let cleanedFinal = unpacked.commentary || rawCommentary || '';
  let extractedError = '';
  let extractedTakeHome = '';

  const gRegex =
    /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2})?(?:Evolução de Diretrizes(?:\s*(?:&|e)\s*Contexto Histórico)?|Contexto Histórico(?:\s*da Banca)?|Mudança de Diretriz(?:es)?|Diretrizes Anteriores vs Atuais|Atualização de Conduta)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2})?(?:Take-Home Message|Pérola Prática|Principal Motivo|Motivo de Erro|Referências|Base Teórica|Fontes|Gabarito)|$))/i;
  const gMatch = cleanedFinal.match(gRegex);
  if (gMatch) {
    cleanedFinal = cleanedFinal.replace(gMatch[0], '').trim();
  }

  const thRegex =
    /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2}|💡\s*)*(?:Take[- ]?Home Message(?:\s*\([^)]+\))?|Mensagem-Chave|Pérola Prática(?: para Prova)?|Pérola Clínica|Clinical Pearl|Pérola de Prova)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2}|💡\s*)*(?:Principal Motivo|Principal Erro|Motivo (?:de|do) Erro|Armadilha|Evolução de Diretrizes|Referências|Base Teórica|Fontes|Gabarito)|$))/i;
  const thMatch = cleanedFinal.match(thRegex);
  if (thMatch) {
    extractedTakeHome = thMatch[1].trim();
    cleanedFinal = cleanedFinal.replace(thMatch[0], '').trim();
  }

  const errRegex =
    /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2}|⚠️\s*)*(?:Principal Motivo (?:de Erro|do Erro|que Leva ao Erro)(?:\s*\([^)]+\))?|Principal Erro|Motivo (?:de|do) Erro|Armadilha da Questão|Pegadinha de Prova|Onde o Aluno Costuma Errar)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2}|💡\s*)*(?:Take[- ]?Home Message|Pérola Prática|Evolução de Diretrizes|Referências|Base Teórica|Fontes|Gabarito)|$))/i;
  const errMatch = cleanedFinal.match(errRegex);
  if (errMatch) {
    extractedError = errMatch[1].trim();
    cleanedFinal = cleanedFinal.replace(errMatch[0], '').trim();
  }

  const refRegex =
    /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2})?(?:Referências(?:\s+(?:Bibliográficas|Teóricas))?|Fontes Bibliográficas|Base Teórica(?:\s*(?:Consultada|(?:&|e)\s*Diretrizes(?:\s+Médicas)?|(?:&|e)\s*Referências(?:\s+Bibliográficas)?))?)\*{0,2}:?\s*([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2})?(?:Take-Home Message|Pérola Prática|Principal Motivo|Evolução de Diretrizes)|$))/i;
  const refMatch = cleanedFinal.match(refRegex);
  if (refMatch) {
    cleanedFinal = cleanedFinal.replace(refMatch[0], '').trim();
  }

  const altBlockRegex =
    /(?:^|\n)\s*(?:#{1,4}\s*|\*{1,2})?(?:Análise das Alternativas|Comentário das Alternativas|Justificativa das Alternativas|Alternativas)\*{0,2}:?([\s\S]*?)(?=(?:\n\s*\n\s*(?:#{1,4}\s*|\*{1,2})?(?:Comentário Final|Resumo Clínico|Pérola Prática|Clinical Pearl|Take-Home|Principal Motivo|Evolução|Referências|Base Teórica|Gabarito Oficial)|$))/i;
  const match = cleanedFinal.match(altBlockRegex);

  if (match) {
    const blockText = match[1];
    const itemRegex =
      /(?:^[•\-*]?\s*(?:Alternativa|Opção)?\s*([A-E])\s*(?:\([^)]+\))?[:.]?\s*)([\s\S]*?)(?=(?:^[•\-*]?\s*(?:Alternativa|Opção)?\s*[A-E]\s*(?:\([^)]+\))?[:.]?\s*)|$)/gim;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = itemRegex.exec(blockText)) !== null) {
      const letter = itemMatch[1].toUpperCase();
      const text = sanitizeMedicalText(itemMatch[2].trim());
      if (text && !explanations[letter]) {
        explanations[letter] = text;
      }
    }
    cleanedFinal = cleanedFinal.replace(match[0], '').replace(/\n{3,}/g, '\n\n').trim();
  } else {
    const standaloneAltRegex =
      /(?:^[•\-*]\s*(?:Alternativa|Opção)\s*([A-E])\s*(?:\([^)]+\))?[:.]?\s*)([\s\S]*?)(?=(?:^[•\-*]\s*(?:Alternativa|Opção)\s*[A-E])|\n\n|$)/gim;
    let foundAny = false;
    let itemMatch: RegExpExecArray | null;
    while ((itemMatch = standaloneAltRegex.exec(cleanedFinal)) !== null) {
      const letter = itemMatch[1].toUpperCase();
      const text = sanitizeMedicalText(itemMatch[2].trim());
      if (text && !explanations[letter]) {
        explanations[letter] = text;
        foundAny = true;
      }
    }
    if (foundAny) {
      cleanedFinal = cleanedFinal
        .replace(standaloneAltRegex, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
  }

  cleanedFinal = sanitizeMedicalText(cleanedFinal)
    .replace(/^Gabarito Oficial:\s*Alternativa\s*[A-E]\.?\s*/im, '')
    .replace(/^Resumo Clínico e Diagnóstico:\s*/im, '')
    .replace(/^Resumo Clínico:\s*/im, '')
    .trim();

  return {
    optionExplanations: explanations,
    finalCommentary: cleanedFinal,
    mainErrorReason: sanitizeMedicalText(extractedError),
    takeHomeMessage: sanitizeMedicalText(extractedTakeHome)
      .replace(/^\(?\s*Pérola Prática\s*[:)]?\s*/i, '')
      .trim()
  };
}
