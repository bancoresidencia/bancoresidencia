import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/supabase_tables/supabase_tables.db');

// Check how many questions are in the 130k/132k base
const baseRows = db.prepare(`
  SELECT id, institution, year, images, source_tables
  FROM questions_curated_staging
  WHERE (source_tables LIKE '%"questions"%' OR id LIKE 'questions_%')
    AND id NOT LIKE 'questions_expansion_%'
    AND images IS NOT NULL AND images != '[]' AND images != ''
`).all();

console.log('Total base questions (questions_*) with images in staging:', baseRows.length);

// Break down by current image origin
const stats = { sanar: 0, manual: 0, queue: 0, banco_geral: 0, gineco_uro: 0, medq_originais: 0, imagens_convertidas: 0, external_or_other: 0 };
for (const r of baseRows) {
  const s = r.images;
  if (s.includes('_sanar.webp')) stats.sanar++;
  else if (s.includes('manual_')) stats.manual++;
  else if (s.includes('_queue.webp')) stats.queue++;
  else if (s.includes('banco_geral')) stats.banco_geral++;
  else if (s.includes('ginecologia') || s.includes('urologia')) stats.gineco_uro++;
  else if (s.includes('medq_originais')) stats.medq_originais++;
  else if (s.includes('imagens_convertidas')) stats.imagens_convertidas++;
  else stats.external_or_other++;
}
console.log('Breakdown of base questions with images:');
console.table(stats);
