import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');

/**
 * Carrega o conjunto de IDs de questões com imagens aprovadas/homologadas.
 * Consulta public.image_triage no Supabase (se existir) e faz merge com o SQLite local.
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabase
 * @param {string} sourceTable
 * @returns {Promise<Set<string>>}
 */
export async function loadApprovedImageSet(supabase, sourceTable = 'questions_direto') {
  const approvedIds = new Set();

  // 1. Leitura local (SQLite SSOT de triagem)
  if (fs.existsSync(DB_PATH)) {
    try {
      const db = new DatabaseSync(DB_PATH, { readOnly: true });
      const rows = db
        .prepare("SELECT question_id FROM image_triage_items WHERE status = 'aprovada' AND source_table = ?")
        .all(sourceTable);
      for (const r of rows) approvedIds.add(String(r.question_id));
      db.close();
    } catch {
      // Tabela pode ainda não existir antes da sincronização inicial
    }
  }

  // 2. Leitura remota (Supabase public.image_triage)
  if (supabase) {
    try {
      let lastQid = null;
      while (true) {
        let q = supabase
          .from('image_triage')
          .select('question_id')
          .eq('source_table', sourceTable)
          .eq('status', 'aprovada')
          .order('question_id', { ascending: true })
          .limit(1000);
        if (lastQid) q = q.gt('question_id', lastQid);
        const { data, error } = await q;
        if (error || !data || data.length === 0) break;
        for (const r of data) approvedIds.add(String(r.question_id));
        lastQid = data[data.length - 1].question_id;
        if (data.length < 1000) break;
      }
    } catch {
      // Silencioso caso a migration ainda não tenha sido aplicada remotamente
    }
  }

  return approvedIds;
}

/**
 * Verifica se uma questão com imagem pode entrar na esteira de produção de comentários.
 * @param {Set<string>} approvedSet
 * @param {{ id?: string | number }} row
 * @returns {boolean}
 */
export function isImageApprovedForCommentary(approvedSet, row) {
  if (!approvedSet || !row || row.id === undefined || row.id === null) return false;
  return approvedSet.has(String(row.id));
}
