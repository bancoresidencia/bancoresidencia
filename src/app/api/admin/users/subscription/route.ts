import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/supabase/adminAuth';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/adminClient';
import { recordAuditEvent } from '@/lib/audit';
import { isPrivilegedRole } from '@/utils/security';

export const dynamic = 'force-dynamic';

interface SubscriptionUpdateBody {
  userId: string;
  action: 'grant_pro' | 'extend' | 'cancel' | 'set_role';
  plan?: 'free' | 'pro' | 'premium';
  durationDays?: number;
  expiresAt?: string;
  role?: 'student' | 'curator' | 'admin';
  adminNotes?: string;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await verifyAdminSession(req, { requireStrictAdmin: true });
    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, error: auth.error || 'Acesso restrito exclusivamente a administradores.' },
        { status: auth.status || 403 }
      );
    }

    const body = (await req.json()) as Partial<SubscriptionUpdateBody>;
    const { userId, action, plan, durationDays, expiresAt, role, adminNotes } = body;

    if (!userId || typeof userId !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Identificador de usuário (userId) obrigatório.' },
        { status: 400 }
      );
    }

    if (!action || !['grant_pro', 'extend', 'cancel', 'set_role'].includes(action)) {
      return NextResponse.json(
        { success: false, error: 'Ação inválida. Utilize grant_pro, extend, cancel ou set_role.' },
        { status: 400 }
      );
    }

    if (!isSupabaseAdminConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Banco de dados administrativo indisponível.' },
        { status: 503 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: currentProfile, error: profileErr } = await supabase
      .from('profiles')
      .select('id, name, email, role, subscription_plan, subscription_status, subscription_expires_at')
      .eq('id', userId)
      .single();

    if (profileErr || !currentProfile) {
      return NextResponse.json(
        { success: false, error: 'Usuário não encontrado.' },
        { status: 404 }
      );
    }

    const now = new Date();
    const updates: Record<string, unknown> = {
      updated_at: now.toISOString()
    };

    const VALID_PAID_PLANS = new Set(['pro', 'premium', 'free']);
    if (action === 'grant_pro') {
      const selectedPlan = typeof plan === 'string' && plan.trim() ? plan.trim().toLowerCase() : 'pro';
      if (!VALID_PAID_PLANS.has(selectedPlan) || selectedPlan === 'free') {
        return NextResponse.json(
          { success: false, error: 'Plano inválido. Permitidos: pro, premium.' },
          { status: 400 }
        );
      }
      const days = Number(durationDays) > 0 && Number.isFinite(Number(durationDays)) ? Number(durationDays) : 30;
      const targetExpiration = expiresAt ? new Date(expiresAt) : new Date(now.getTime() + days * 86400000);
      if (Number.isNaN(targetExpiration.getTime())) {
        return NextResponse.json(
          { success: false, error: 'Data de expiração inválida.' },
          { status: 400 }
        );
      }

      updates.subscription_plan = selectedPlan;
      updates.subscription_status = 'active';
      updates.subscription_started_at = now.toISOString();
      updates.subscription_expires_at = targetExpiration.toISOString();
    } else if (action === 'extend') {
      const currentPlan = String(currentProfile.subscription_plan || 'free').toLowerCase();
      if (currentPlan === 'free') {
        return NextResponse.json(
          { success: false, error: 'Não é possível estender uma assinatura gratuita. Use grant_pro para conceder acesso.' },
          { status: 400 }
        );
      }
      const days = Number(durationDays) > 0 && Number.isFinite(Number(durationDays)) ? Number(durationDays) : 30;
      const currentExpiry = currentProfile.subscription_expires_at
        ? new Date(currentProfile.subscription_expires_at)
        : now;
      const baseDate = currentExpiry > now ? currentExpiry : now;
      const newExpiry = new Date(baseDate.getTime() + days * 86400000);

      updates.subscription_expires_at = newExpiry.toISOString();
      updates.subscription_status = 'active';
    } else if (action === 'cancel') {
      updates.subscription_plan = 'free';
      updates.subscription_status = 'canceled';
      updates.subscription_expires_at = now.toISOString();
    } else if (action === 'set_role') {
      if (!role || !['student', 'curator', 'admin'].includes(role)) {
        return NextResponse.json(
          { success: false, error: 'Papel inválido. Permitidos: student, curator, admin.' },
          { status: 400 }
        );
      }
      updates.role = role;
    }

    const { data: updatedProfile, error: updateErr } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select('id, name, email, role, subscription_plan, subscription_status, subscription_expires_at, updated_at')
      .single();

    if (updateErr) {
      console.error('[AdminSubscription] Erro ao atualizar perfil:', updateErr);
      return NextResponse.json(
        { success: false, error: 'Falha ao persistir alterações na assinatura/perfil.' },
        { status: 500 }
      );
    }

    // Mantém auth.users.app_metadata sincronizado com public.profiles (role e assinatura)
    const { data: authUserData, error: getAuthErr } = await supabase.auth.admin.getUserById(userId);
    const existingAppMeta = (authUserData?.user?.app_metadata || {}) as Record<string, unknown>;
    const syncedAppMeta: Record<string, unknown> = { ...existingAppMeta };
    if (action === 'set_role' && role) {
      syncedAppMeta.role = role;
    } else {
      syncedAppMeta.subscription_plan = updatedProfile.subscription_plan;
      syncedAppMeta.subscription_status = updatedProfile.subscription_status;
      syncedAppMeta.subscription_expires_at = updatedProfile.subscription_expires_at;
    }

    const { error: metaErr } = getAuthErr
      ? { error: getAuthErr }
      : await supabase.auth.admin.updateUserById(userId, {
          app_metadata: syncedAppMeta
        });

    if (metaErr) {
      if (action === 'set_role') {
        // Reverte profiles.role para manter consistência entre banco e Auth
        await supabase
          .from('profiles')
          .update({ role: currentProfile.role, updated_at: new Date().toISOString() })
          .eq('id', userId);
        console.error('[AdminSubscription] Falha ao sincronizar app_metadata.role no Auth:', metaErr);
        return NextResponse.json(
          { success: false, error: 'Falha ao sincronizar privilégios na camada de autenticação.' },
          { status: 500 }
        );
      }
      console.warn('[AdminSubscription] Falha não bloqueante ao sincronizar assinatura em app_metadata:', metaErr);
    }

    // Se houve rebaixamento de papel privilegiado, tenta revogar imediatamente sessões/refresh tokens ativos
    const wasPrivileged = isPrivilegedRole(currentProfile.role);
    const isDowngrade =
      action === 'set_role' &&
      wasPrivileged &&
      role &&
      role !== currentProfile.role &&
      (!isPrivilegedRole(role) || (currentProfile.role === 'admin' && role === 'curator'));
    if (isDowngrade) {
      await supabase.rpc('revoke_user_sessions', { p_user_id: userId }).then(() => undefined, () => undefined);
    }

    await recordAuditEvent({
      userId: auth.user?.id,
      userEmail: auth.user?.email,
      userRole: auth.role,
      action: action === 'set_role' ? 'ROLE_UPDATE' : 'SUBSCRIPTION_UPDATE',
      entityType: 'user',
      entityId: userId,
      oldValues: {
        role: currentProfile.role,
        subscription_plan: currentProfile.subscription_plan,
        subscription_status: currentProfile.subscription_status,
        subscription_expires_at: currentProfile.subscription_expires_at
      },
      newValues: updates,
      reason: adminNotes || `Ação administrativa: ${action}`
    });

    return NextResponse.json({
      success: true,
      message: 'Assinatura/perfil atualizado com sucesso.',
      profile: updatedProfile
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro interno';
    console.error('[AdminSubscription] Exceção:', msg);
    return NextResponse.json(
      { success: false, error: 'Erro interno ao processar atualização de assinatura.' },
      { status: 500 }
    );
  }
}
