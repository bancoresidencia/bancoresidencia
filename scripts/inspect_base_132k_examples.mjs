import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/supabase_tables/supabase_tables.db');

// Check source_table counts or id prefixes
const tablesCount = db.prepare(`
  SELECT 
    CASE 
      WHEN id LIKE 'questions_expansion_%' THEN substr(id, 1, 30)
      WHEN id LIKE 'questions_%' THEN 'questions (base)'
      ELSE substr(id, 1, 15)
    END as grp,
    count(*) as total,
    sum(CASE WHEN images IS NOT NULL AND images != '[]' AND images != '' THEN 1 ELSE 0 END) as with_images
  FROM questions_curated_staging
  GROUP BY grp
`).all();
console.log('Groups in questions_curated_staging:');
console.table(tablesCount);

const exampleIds = [
  '9986b4af-1f90-4950-923a-9ffc2c6a4192',
  'a8393839-3002-42cb-a1f1-69fb2c5a601c',
  'c1e6e660-c76f-42c2-8e7f-c7a7241f3460',
  'e51eed8e-e7ca-4c14-8d2a-681a70f8d482',
  '1ae0eb00-e0a9-4710-98d9-e703229535cf',
  '1c6ac81d-c4a0-4c17-ad01-c8a451b4739e',
  '2833b108-4dc7-4cbe-b0ee-66ee38305e6c',
  '41903542-51fc-4a93-9a4a-e9440d6cbbb4',
  '66a08e3e-6c58-41bd-8375-c97250110c13',
  '66d005ad-a846-4248-a966-f9fa817b9205',
  '7a0d512d-26c5-4f32-8b46-e397860e48d8',
  'fe605141-6612-4f9a-8ca6-13fcefb21d3f'
];

console.log('\nChecking sample example IDs in questions_curated_staging:');
for (const rawId of exampleIds) {
  const rows = db.prepare(`SELECT id, institution, year, images FROM questions_curated_staging WHERE id LIKE ?`).all(`%${rawId}%`);
  if (rows.length === 0) {
    console.log(`- ${rawId}: NOT FOUND`);
  } else {
    for (const r of rows) {
      console.log(`- ${r.id} (${r.institution} ${r.year}): ${r.images}`);
    }
  }
}
