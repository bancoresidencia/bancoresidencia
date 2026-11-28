import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/supabase_tables/supabase_tables.db');

// Check all 45 example IDs in questions_curated_staging AND in questions table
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
  '09b509be-ae95-420b-9d20-1b33649664b3',
  '102159b6-dc38-4912-8a67-0d15e05ee661',
  '19be7944-7190-46a9-8653-d360523ba67b',
  '1e0c4ffc-5599-4d26-9d40-e84943f45dbf',
  '30d396df-4df7-42bd-bacf-02eed8a6dfe8',
  '38163b67-a367-47d7-8c81-5a87882264d7',
  '3cba114e-ee23-419a-81d5-4710ef6393b5',
  '4d77f111-7a2e-4f82-83be-7cc47ca0755f',
  '504d35e5-b7d8-4c80-b8d9-a512922d987c',
  '5664d32a-7a3e-46a4-87da-ab0e8336900e',
  '59b454d7-e9c9-45b5-960e-838d1e094c60',
  '5ab1c5cd-1d64-49ba-a9c2-15894c8663e6',
  '6747bd38-05eb-4a97-8f83-21884ab8969d',
  '7328bb37-07d9-451c-ad80-0d3622ba6fcf',
  '76873207-19c3-4100-ab05-8ed1984164ce',
  '79be546c-a527-40a8-b87b-b1523be212dc',
  '89a19545-5470-4685-9125-b6af9b29cbd4',
  '89bd1a2c-70cd-4806-af85-8dded97ecda2',
  '8a4397f0-3fb1-461d-a766-da0680df5fae',
  '943c1db7-6dc6-496b-9c0f-adc744e516aa',
  '94700af6-1f40-4ace-8f8a-5cddbe5cea76',
  '977cd01c-4035-4358-8a6d-fde4054866e4',
  '9cdf2a6e-4d07-4fc7-a55a-212e7664a946',
  'a027f1d1-0170-49f6-af8a-55285f783e26',
  'b3506211-7190-4300-b5bc-6b025220dc90',
  'bea7b83b-9842-4d28-b214-6622d02ad455',
  'c052cdba-2e97-4024-b307-8ba7694b4cd4',
  'c0fd042a-6910-4b68-acdb-adf5c06fac1e',
  'c85b23e0-7fac-4b62-9907-4de0afebeb8f',
  'e4ea31a3-62fc-472a-a52f-ee36d9f81ba7',
  'eaea482a-976d-476f-8675-2a6d6aef9644',
  'ed114f28-5461-4acc-8d5e-b7145df83f0e',
  'efd714b9-3916-47eb-a7c7-f7010d55df35',
  'f38232ab-e3d0-41b4-b438-d9306f34f5f8',
  'f38ba477-404c-466b-9dc8-09e6199cccf6',
  'fe605141-6612-4f9a-8ca6-13fcefb21d3f'
];

let inStaging = 0;
let inQuestions = 0;
let inRevalida = 0;
let inDireto = 0;

for (const id of exampleIds) {
  const s = db.prepare('SELECT id FROM questions_curated_staging WHERE id LIKE ?').get(`%${id}%`);
  if (s) inStaging++;
  const q = db.prepare('SELECT id FROM questions WHERE id = ?').get(id);
  if (q) inQuestions++;
  const r = db.prepare('SELECT id FROM questions_expansion_revalida WHERE id = ?').get(id);
  if (r) inRevalida++;
  const d = db.prepare('SELECT id FROM questions_expansion_direto WHERE id = ?').get(id);
  if (d) inDireto++;
}

console.log(`Out of ${exampleIds.length} unique example IDs:`);
console.log(`- in questions_curated_staging: ${inStaging}`);
console.log(`- in questions (130k base): ${inQuestions}`);
console.log(`- in questions_expansion_revalida: ${inRevalida}`);
console.log(`- in questions_expansion_direto: ${inDireto}`);
