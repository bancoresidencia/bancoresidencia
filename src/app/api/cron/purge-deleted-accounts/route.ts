import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { timingSafeEqualStrings } from '@/utils/serverCrypto';

function isAuthorizedCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!bearer) return false;
  return timingSafeEqualStrings(bearer, secret);
}

async function purgeUserStorageObjects(userId: string) {
  const db = getSupabaseAdmin();
  const buckets = ['avatars', 'flashcard-media'];

  for (const bucket of buckets) {
    try {
      const { data: files } = await db.storage.from(bucket).list(userId, { limit: 1000 });
      if (files && files.length > 0) {
        const paths = files.map((file) => `${userId}/${file.name}`);
        await db.storage.from(bucket).remove(paths);
      }
    } catch {
      // Bucket pode não existir ou não conter arquivos para o usuário
    }
  }
}

async function handlePurge(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  try {
    const db = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    const { data: expiredProfiles, error } = await db
      .from('profiles')
      .select('id')
      .not('deleted_at', 'is', null)
      .lte('deletion_scheduled_for', nowIso)
      .limit(50);

    if (error) {
      return NextResponse.json({ error: 'Falha ao consultar contas expiradas.' }, { status: 500 });
    }

    const purgedIds: string[] = [];
    const failedIds: string[] = [];

    for (const row of expiredProfiles ?? []) {
      const userId = row.id as string;
      try {
        const { error: rpcError } = await db.rpc('purge_user_personal_data', {
          p_user_id: userId,
        });
        if (rpcError) {
          failedIds.push(userId);
          continue;
        }

        await purgeUserStorageObjects(userId);

        // Remove definitivamente a identidade em auth.users (mantendo orders, legal_consents e audit_logs)
        const { error: authDelErr } = await db.auth.admin.deleteUser(userId);
        if (authDelErr) {
          failedIds.push(userId);
          continue;
        }

        purgedIds.push(userId);
      } catch {
        failedIds.push(userId);
      }
    }

    return NextResponse.json({
      success: true,
      processedAt: nowIso,
      purgedCount: purgedIds.length,
      failedCount: failedIds.length,
    });
  } catch {
    return NextResponse.json({ error: 'Erro interno na rotina de expurgo LGPD.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  return handlePurge(req);
}

export async function GET(req: NextRequest) {
  return handlePurge(req);
}
