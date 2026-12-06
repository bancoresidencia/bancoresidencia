import { NextRequest, NextResponse } from 'next/server';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { isRateLimited } from '@/lib/rateLimiter';
import { LEGAL_ENTITY } from '@/config/legal';

async function safeSelectByColumn(
  table: string,
  column: string,
  value: string,
  columns = '*',
  limit = 5000
): Promise<unknown[]> {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from(table)
      .select(columns)
      .eq(column, value)
      .limit(limit);
    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

async function safeSelectByUserId(
  table: string,
  userId: string,
  columns = '*',
  limit = 5000
): Promise<unknown[]> {
  return safeSelectByColumn(table, 'user_id', userId, columns, limit);
}

function maskThirdPartyName(rawName: unknown): string | null {
  if (typeof rawName !== 'string') return null;
  const parts = rawName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) return `${parts[0].slice(0, 2)}***`;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

/**
 * GET /api/account/export
 * Direito de acesso e portabilidade (Art. 18, II e V da LGPD).
 * Exporta todos os dados pessoais vinculados ao usuário autenticado em JSON estruturado.
 */
export async function GET(req: NextRequest) {
  try {
    const { user, authorized, status, error: authError } = await verifyStudentSession(req);
    if (!authorized || !user) {
      return NextResponse.json(
        { error: authError || 'Sessão inválida. Faça login novamente.' },
        { status: status || 401 }
      );
    }

    if (await isRateLimited('account_export', user.id, 3, 3600)) {
      return NextResponse.json(
        { error: 'Limite de exportações de dados atingido. Aguarde antes de solicitar novamente.' },
        { status: 429, headers: { 'Retry-After': '3600' } }
      );
    }

    const db = getSupabaseAdmin();

    const [
      profileRes,
      answers,
      studySubmissions,
      bookmarks,
      folders,
      lists,
      studyProgress,
      studySessions,
      studyHighlights,
      scheduledTasks,
      studySchedules,
      flashcardDecks,
      createdFlashcards,
      flashcardProgress,
      flashcardDailyLogs,
      customChecklists,
      comments,
      reports,
      orders,
      referrals,
      withdrawals,
      legalConsents,
      calendarIntegrations,
    ] = await Promise.all([
      db
        .from('profiles')
        .select(
          'id, name, email, avatar_url, phone, role, username, ranking_opt_out, public_profile_enabled, subscription_plan, subscription_status, subscription_expires_at, terms_version, terms_accepted_at, is_adult_or_supervised, deleted_at, deletion_scheduled_for, created_at, updated_at'
        )
        .eq('id', user.id)
        .maybeSingle(),
      safeSelectByUserId('user_answers', user.id),
      safeSelectByUserId('study_answer_submissions', user.id),
      safeSelectByUserId('user_bookmarks', user.id),
      safeSelectByUserId('user_folders', user.id),
      safeSelectByUserId('user_lists', user.id),
      safeSelectByUserId('user_study_progress', user.id),
      safeSelectByUserId('user_study_sessions', user.id),
      safeSelectByUserId('user_study_highlights', user.id),
      safeSelectByUserId('user_scheduled_tasks', user.id),
      safeSelectByUserId('user_study_schedules', user.id),
      safeSelectByUserId('user_flashcard_decks', user.id),
      safeSelectByUserId('user_created_flashcards', user.id),
      safeSelectByUserId('user_flashcard_progress', user.id),
      safeSelectByUserId('user_flashcard_daily_logs', user.id),
      safeSelectByUserId('user_custom_checklists', user.id),
      safeSelectByUserId('question_comments', user.id),
      safeSelectByUserId('question_reports', user.id),
      safeSelectByUserId(
        'orders',
        user.id,
        'id, plan_id, plan_name, amount, currency, status, payment_method, installments, guarantee_expires_at, refund_requested_at, created_at, updated_at'
      ),
      safeSelectByColumn(
        'ambassador_referrals',
        'referrer_id',
        user.id,
        'id, referral_code, student_name, student_email_masked, plan_name, net_amount, commission_amount, status, confirmed_at, matures_at'
      ),
      safeSelectByUserId(
        'ambassador_withdrawals',
        user.id,
        'id, amount, pix_key, pix_key_type, valid_referrals_count, status, receipt_url, requested_at, processed_at'
      ),
      safeSelectByUserId(
        'legal_consents',
        user.id,
        'id, terms_version, privacy_version, is_adult_or_supervised, accepted_at'
      ),
      safeSelectByUserId(
        'user_calendar_integrations',
        user.id,
        'id, provider, account_email, created_at, updated_at'
      ),
    ]);

    const maskedReferrals = referrals.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const row = entry as Record<string, unknown>;
      return {
        ...row,
        student_name: maskThirdPartyName(row.student_name),
      };
    });

    const payload = {
      exportedAt: new Date().toISOString(),
      controller: {
        company: LEGAL_ENTITY.companyName,
        cnpj: LEGAL_ENTITY.cnpj,
        platform: LEGAL_ENTITY.brandName,
        dpoEmail: LEGAL_ENTITY.dpoEmail,
      },
      account: {
        authId: user.id,
        email: user.email,
        createdAt: user.created_at,
        lastSignInAt: user.last_sign_in_at,
      },
      profile: profileRes.data ?? null,
      legalConsents,
      financial: {
        orders,
        ambassadorReferrals: maskedReferrals,
        ambassadorWithdrawals: withdrawals,
      },
      integrations: {
        calendar: calendarIntegrations,
      },
      academicData: {
        answers,
        studySubmissions,
        bookmarks,
        folders,
        lists,
        studyProgress,
        studySessions,
        studyHighlights,
        scheduledTasks,
        studySchedules,
        flashcardDecks,
        createdFlashcards,
        flashcardProgress,
        flashcardDailyLogs,
        customChecklists,
        comments,
        reports,
      },
    };

    const dateStamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="hippocampus-dados-lgpd-${dateStamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível gerar a exportação dos seus dados agora. Tente novamente.' },
      { status: 500 }
    );
  }
}
