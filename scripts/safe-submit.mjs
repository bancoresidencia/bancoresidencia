#!/usr/bin/env node
import { execSync } from 'child_process';
import readline from 'readline';
import fs from 'fs';
import path from 'path';

function run(cmd, options = {}) {
  return execSync(cmd, { stdio: 'inherit', encoding: 'utf-8', ...options });
}

function runSilent(cmd) {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf-8' }).trim();
  } catch (err) {
    return null;
  }
}

async function askQuestion(query) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

console.log('\n=========================================');
console.log('🚀 INICIANDO SUBMIT SEGURO (SAFE-SUBMIT)');
console.log('=========================================\n');

async function main() {
  try {
    const rawArgs = process.argv.slice(2);
    const stagedOnly = rawArgs.includes('--staged');
    const messageArgs = rawArgs.filter((arg) => arg !== '--staged');

    // 1. Identificar branch
    const currentBranch = runSilent('git branch --show-current') || 'main';
    console.log(`📌 Branch atual: [${currentBranch}]${stagedOnly ? ' (Modo seletivo: --staged)' : ''}`);

    // 2. Verificar se há alterações para commitar
    const statusOutput = stagedOnly
      ? runSilent('git diff --cached --name-status')
      : runSilent('git status --porcelain');
    const hasChanges = Boolean(statusOutput && statusOutput.trim().length > 0);
    const unpushedCount = parseInt(runSilent(`git rev-list --count origin/${currentBranch}..HEAD`) || '0', 10);

    if (!hasChanges && unpushedCount === 0) {
      console.log('ℹ️ Nenhuma alteração detectada para submeter.');
      console.log('Seu repositório local já está limpo e sincronizado.');
      process.exit(0);
    }

    if (hasChanges) {
      console.log(stagedOnly ? '📋 Arquivos preparados no stage (--staged):' : '📋 Arquivos modificados/criados detectados:');
      if (stagedOnly) {
        console.log(statusOutput);
      } else {
        run('git status --short');
      }
    } else {
      console.log(`📋 Detectados ${unpushedCount} commit(s) prontos para envio:`);
      run(`git log origin/${currentBranch}..HEAD --oneline`);
    }

    // 3. Validação prévia: Garantir que não está desatualizado com o GitHub
    console.log('\n🌐 Verificando sincronização com o GitHub (git fetch)...');
    run('git fetch origin');

    const behindCount = runSilent(`git rev-list --count HEAD..origin/${currentBranch}`);
    if (behindCount && parseInt(behindCount, 10) > 0) {
      console.error(`\n⛔ BLOQUEADO POR SEGURANÇA: O GitHub possui ${behindCount} commit(s) que ainda não estão no seu computador!`);
      console.error(`👉 Para evitar conflitos e rejeição do envio, execute primeiro:`);
      console.error(`   npm run pull`);
      console.error(`Depois de atualizar, você poderá rodar o submit com total segurança.\n`);
      process.exit(1);
    }

    // 4. Barreira de Proteção contra Arquivos Pesados Acidentais em src/ (> 1.5MB)
    console.log('\n🛡️ [Proteção de Bundle] Verificando se há arquivos gigantes em src/...');
    const largeFiles = [];
    if (stagedOnly) {
      const stagedFiles = (runSilent('git diff --cached --name-only --diff-filter=ACM') || '')
        .split(/\r?\n/)
        .filter((f) => f.startsWith('src/') && !f.endsWith('.map'));
      for (const rel of stagedFiles) {
        const sizeBytes = parseInt(runSilent(`git cat-file -s ":${rel}"`) || '0', 10);
        if (sizeBytes > 1.5 * 1024 * 1024) {
          largeFiles.push({ file: rel, sizeMb: (sizeBytes / 1024 / 1024).toFixed(2) });
        }
      }
    } else {
      function scanDir(dir) {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) scanDir(full);
          else if (entry.isFile()) {
            const stats = fs.statSync(full);
            if (stats.size > 1.5 * 1024 * 1024 && !entry.name.endsWith('.map')) {
              largeFiles.push({ file: full, sizeMb: (stats.size / 1024 / 1024).toFixed(2) });
            }
          }
        }
      }
      if (fs.existsSync('src')) scanDir('src');
    }
    if (largeFiles.length > 0) {
      console.error('\n❌ BLOQUEADO: Foram encontrados arquivos gigantes em src/ que inflariam o bundle:');
      largeFiles.forEach(f => console.error(`   - ${f.file} (${f.sizeMb} MB)`));
      console.error('Mova esses arquivos para fora de src/ ou utilize carregamento remoto.\n');
      process.exit(1);
    }
    console.log('✅ Nenhum arquivo pesado encontrado em src/ (limite de 1.5MB respeitado)!');

    // 5. Barreira de Qualidade (Pre-flight QA): Design Gate, Lint e Testes
    console.log('\n🎨 [Passo 0/3] Executando Portão de Design System (check:design)...');
    try {
      run('npm run check:design');
    } catch {
      console.error('\n❌ BLOQUEADO: Violações do Design System detectadas pelo Portão de Design.');
      console.error('Corrija os itens apontados acima antes de submeter ao repositório.');
      process.exit(1);
    }

    console.log('\n🔍 [Passo 1/3] Executando verificação de código (ESLint)...');
    try {
      if (stagedOnly) {
        const stagedSrcJsTs = (runSilent('git diff --cached --name-only --diff-filter=ACM') || '')
          .split(/\r?\n/)
          .filter((f) => f.startsWith('src/') && /\.(ts|tsx|js|jsx|mjs)$/.test(f));
        if (stagedSrcJsTs.length > 0) {
          const quoted = stagedSrcJsTs.map((f) => `"${f}"`).join(' ');
          run(`npx eslint ${quoted}`);
        }
      } else {
        run('npm run lint');
      }
      console.log('✅ ESLint aprovado sem erros!');
    } catch {
      console.error('\n❌ BLOQUEADO: Existem erros de código ou lint apontados pelo ESLint.');
      console.error('Corrija os erros listados acima antes de submeter ao repositório.');
      process.exit(1);
    }

    console.log('\n🧪 [Passo 2/3] Executando suíte de testes unitários e segurança...');
    try {
      run('npm run test:irt');
      run('npm run test:security');
      if (fs.existsSync('scripts/tests/test_fase4_bundle_analysis.mjs')) {
        run('node scripts/tests/test_fase4_bundle_analysis.mjs');
      }
      const optTests = [
        'scripts/tests/test_opt_fase1_ghost_refetch.mjs',
        'scripts/tests/test_opt_fase2_prefetch.mjs',
        'scripts/tests/test_opt_fase3_facet_storm.mjs',
        'scripts/tests/test_opt_fase4_fast_search.mjs',
        'scripts/tests/test_opt_fase5_solve_pipeline.mjs'
      ];
      for (const ot of optTests) {
        if (fs.existsSync(ot)) run('node ' + ot);
      }
      console.log('✅ Todos os testes passaram com sucesso!');
    } catch {
      console.error('\n❌ BLOQUEADO: Houve falha nos testes unitários.');
      console.error('Não podemos submeter código com testes quebrando.');
      process.exit(1);
    }

    // 6. Definir a mensagem de commit
    let commitMessage = messageArgs.join(' ').trim();
    if (!commitMessage) {
      if (process.stdin.isTTY) {
        commitMessage = await askQuestion('\n💬 Digite uma breve descrição do que você fez (ou aperte ENTER para usar padrão): ');
      }
    }

    if (!commitMessage) {
      const now = new Date();
      const dataStr = now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR');
      commitMessage = `feat: atualizações do sistema (${dataStr})`;
    }

    console.log(`\n📝 Mensagem de commit: "${commitMessage}"`);

    // 7. Adicionar arquivos e commitar
    if (hasChanges) {
      console.log('\n💾 [Passo 3/3] Registrando e preparando alterações...');
      if (!stagedOnly) {
        run('git add .');
      }
      run(`git commit -m "${commitMessage.replace(/"/g, '\\"')}"`);
    } else {
      console.log('\n💾 [Passo 3/3] Nenhum arquivo pendente de commit, enviando commits locais...');
    }

    // 8. Enviar para o repositório remoto
    console.log(`\n⬆️ Enviando para o GitHub (origin/${currentBranch})...`);
    run(`git push origin ${currentBranch}`);

    const lastCommit = runSilent('git log -1 --oneline');

    console.log('\n======================================================');
    console.log('🎉 SUBMISSÃO CONCLUÍDA COM TOTAL SUCESSO E ZERO RISCO!');
    console.log(`Último commit enviado: ${lastCommit}`);
    console.log('======================================================\n');
  } catch (error) {
    console.error('\n❌ Erro durante o processo de submit seguro:', error.message);
    process.exit(1);
  }
}

main();
