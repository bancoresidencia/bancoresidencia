import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/supabase_tables/supabase_tables.db');

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables in supabase_tables.db:', tables.map(t => t.name));

const cols = db.prepare("PRAGMA table_info(questions_curated_staging)").all();
console.log('Columns in questions_curated_staging:', cols.map(c => c.name));

const qCount = db.prepare(`
  SELECT count(*) as total,
  sum(CASE WHEN images IS NOT NULL AND images != '[]' AND images != '' THEN 1 ELSE 0 END) as with_images
  FROM questions
`).get();
console.log('\nTable "questions" directly:', qCount);

const bySource = db.prepare(`
  SELECT source_tables, count(*) as total,
  sum(CASE WHEN images IS NOT NULL AND images != '[]' AND images != '' THEN 1 ELSE 0 END) as with_images
  FROM questions_curated_staging
  GROUP BY source_tables
  ORDER BY total DESC
  LIMIT 15
`).all();
console.log('\nTop source_tables in questions_curated_staging:');
console.table(bySource);
