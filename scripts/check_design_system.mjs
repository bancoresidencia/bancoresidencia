#!/usr/bin/env node
/**
 * Hippocampus Design System v2.0 — Portão Determinístico de Design (Quality Gate)
 *
 * Mecanismo Ratchet:
 * - Arquivos fora de `scripts/design_gate_legacy_allowlist.json` têm tolerância ZERO.
 * - Arquivos na allowlist têm teto congelado (não podem aumentar violações).
 * - Use `node scripts/check_design_system.mjs --update-allowlist` apenas ao inicializar
 *   ou limpar arquivos já migrados.
 */

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const ALLOWLIST_PATH = path.join(ROOT, 'scripts', 'design_gate_legacy_allowlist.json');
const UPDATE_MODE = process.argv.includes('--update-allowlist');

const SCAN_DIRS = [
  path.join(ROOT, 'src', 'app'),
  path.join(ROOT, 'src', 'components')
];

const EXCLUDED_FILES = new Set([
  'src/context/ThemeContext.tsx',
  'src/utils/specialtyColors.ts'
]);

const RULES = [
  {
    id: 'no-slate-gray',
    label: 'Cor slate-* ou gray-* (use zinc-* ou CSS vars)',
    regex: /\b(?:bg|text|border|ring|divide|from|to|via|fill|stroke)-(?:slate|gray)-\d{2,3}\b/g
  },
  {
    id: 'no-hardcoded-blue',
    label: 'Azul hardcoded em UI chrome (use var(--primary-color) / var(--accent-subtle))',
    regex: /\b(?:bg|text|border|ring|from|to)-blue-\d{2,3}\b/g
  },
  {
    id: 'no-rounded-3xl',
    label: 'Raio rounded-3xl banido (use rounded-2xl em cards/modais)',
    regex: /\brounded-3xl\b/g
  },
  {
    id: 'no-ai-icons',
    label: 'Ícone modelo IA proibido (Sparkles, Wand2, WandSparkles, Bot, Stars)',
    regex: /(?:<\s*(?:Sparkles|Wand2|WandSparkles|Bot|Stars)\b|import\s*\{[^}]*\b(?:Sparkles|Wand2|WandSparkles|Bot|Stars)\b[^}]*\}\s*from\s*['"]lucide-react['"])/g
  },
  {
    id: 'no-window-confirm',
    label: 'window.confirm/alert/prompt proibido (use <ConfirmDialog>)',
    regex: /\bwindow\.(?:confirm|alert|prompt)\s*\(/g
  }
];

function walk(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, results);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function checkGiantClientDataImport(content) {
  const isClient = /^\s*['"]use client['"]/.test(content);
  if (!isClient) return 0;

  let count = 0;
  const importRegex = /import\s+(?!type\b)[^;]+\s+from\s+['"]@\/data\/([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(content)) !== null) {
    const rel = match[1];
    const candidates = [
      path.join(ROOT, 'src', 'data', rel),
      path.join(ROOT, 'src', 'data', `${rel}.ts`),
      path.join(ROOT, 'src', 'data', `${rel}.tsx`),
      path.join(ROOT, 'src', 'data', `${rel}.json`)
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        if (fs.statSync(candidate).size > 50 * 1024) {
          count += 1;
        }
        break;
      }
    }
  }
  return count;
}

function scanFile(fullPath) {
  const relPath = path.relative(ROOT, fullPath).replace(/\\/g, '/');
  if (EXCLUDED_FILES.has(relPath)) return null;

  const content = fs.readFileSync(fullPath, 'utf-8');
  const counts = {};
  let total = 0;

  for (const rule of RULES) {
    const matches = content.match(rule.regex);
    if (matches && matches.length > 0) {
      counts[rule.id] = matches.length;
      total += matches.length;
    }
  }

  const giantImports = checkGiantClientDataImport(content);
  if (giantImports > 0) {
    counts['no-giant-client-data-import'] = giantImports;
    total += giantImports;
  }

  return total > 0 ? { relPath, total, counts } : null;
}

const allFiles = SCAN_DIRS.flatMap((d) => walk(d));
const findings = new Map();

for (const file of allFiles) {
  const result = scanFile(file);
  if (result) {
    findings.set(result.relPath, result);
  }
}

if (UPDATE_MODE) {
  const allowlist = {};
  for (const [relPath, data] of [...findings.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    allowlist[relPath] = data.counts;
  }
  fs.writeFileSync(
    ALLOWLIST_PATH,
    JSON.stringify(
      {
        _comment:
          'Allowlist congelada (Ratchet) do Design System v2.0. Arquivos novos ou removidos daqui têm tolerância ZERO.',
        files: allowlist
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );
  console.log(`✅ Allowlist atualizada com ${Object.keys(allowlist).length} arquivos legados.`);
  process.exit(0);
}

let allowlistFiles = {};
if (fs.existsSync(ALLOWLIST_PATH)) {
  const parsed = JSON.parse(fs.readFileSync(ALLOWLIST_PATH, 'utf-8'));
  allowlistFiles = parsed.files || {};
}

const failures = [];
const cleanable = [];

for (const [relPath, data] of findings.entries()) {
  const allowed = allowlistFiles[relPath];
  if (!allowed) {
    failures.push({
      relPath,
      reason: 'Arquivo fora da allowlist com violações do Design System',
      details: data.counts
    });
    continue;
  }

  for (const [ruleId, count] of Object.entries(data.counts)) {
    const maxAllowed = allowed[ruleId] || 0;
    if (count > maxAllowed) {
      failures.push({
        relPath,
        reason: `Regressão na regra "${ruleId}": ${count} > teto congelado (${maxAllowed})`,
        details: data.counts
      });
    }
  }
}

for (const relPath of Object.keys(allowlistFiles)) {
  if (!findings.has(relPath)) {
    cleanable.push(relPath);
  }
}

if (failures.length > 0) {
  console.error('\n❌ DESIGN QUALITY GATE FALHOU (Hippocampus DS v2.0):\n');
  for (const f of failures) {
    console.error(`  • ${f.relPath}`);
    console.error(`    ${f.reason}`);
    console.error(`    Violações: ${JSON.stringify(f.details)}`);
  }
  console.error('\nCorrija os itens acima seguindo `.agents/skills/hippocampus-design-system/SKILL.md`.\n');
  process.exit(1);
}

console.log(`✅ Design Quality Gate aprovado! (${allFiles.length} arquivos auditados, 0 regressões)`);
if (cleanable.length > 0) {
  console.log(
    `💡 ${cleanable.length} arquivo(s) da allowlist agora estão 100% limpos e podem ser removidos com --update-allowlist.`
  );
}
process.exit(0);
