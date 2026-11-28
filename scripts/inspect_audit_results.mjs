import fs from 'fs';

const audit = JSON.parse(fs.readFileSync('data/base_132k_mascot_watermark_audit.json', 'utf8'));

console.log('=== 10 CONFIRMED ===');
for (const c of audit.confirmed) {
  console.log(`${c.id} | ${c.institution} ${c.year} | ${c.origin} | comb=${c.combined} full=${c.full} cross=${c.crossScore} | ${c.url}`);
}

console.log('\n=== NON-SANAR SUSPECTS ===');
const nonSanarSuspect = audit.suspect.filter(s => s.origin !== 'sanar');
for (const s of nonSanarSuspect) {
  console.log(`${s.id} | ${s.institution} ${s.year} | ${s.origin} | comb=${s.combined} full=${s.full} cross=${s.crossScore} | ${s.url}`);
}

console.log('\n=== ERRORS / MISSING ===');
for (const e of audit.errors) {
  console.log(`${e.id} | ${e.origin} | ${e.status} | ${e.url}`);
}
