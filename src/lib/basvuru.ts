// SERVER-ONLY: saha ekibi başvuruları (Neon).
import crypto from 'crypto';
import { getDb, getSessionUser } from '@/lib/auth';
import { Answers, Application, Status } from '@/lib/basvuru-shared';

let ready: Promise<void> | null = null;

export function ensureBasvuruTable(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const sql = getDb();
      await sql`
        CREATE TABLE IF NOT EXISTS saha_basvurulari (
          id TEXT PRIMARY KEY,
          form TEXT NOT NULL DEFAULT 'kktc-2026-12',
          answers JSONB NOT NULL,
          status TEXT NOT NULL DEFAULT 'Yeni',
          note TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`;
      await sql`CREATE INDEX IF NOT EXISTS saha_basvurulari_created_idx ON saha_basvurulari (created_at DESC)`;
    })().catch(err => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export function newBasvuruId(): string {
  return `bsv_${crypto.randomBytes(8).toString('hex')}`;
}

/** Yönetici: KOTA_ADMIN_KEY ile aynı gizli anahtar (x-kota-anahtar başlığı) ya da ERP yönetici oturumu. */
export async function isBasvuruAdmin(req: Request): Promise<boolean> {
  const key = process.env.KOTA_ADMIN_KEY || '';
  const given = req.headers.get('x-kota-anahtar') || '';
  if (key.length >= 24 && given.length === key.length &&
      crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key))) {
    return true;
  }
  try {
    const user = await getSessionUser();
    return !!user && user.role === 'admin';
  } catch {
    return false;
  }
}

interface Row { id: string; answers: Answers; status: Status; note: string; created_at: unknown }

export async function listApplications(): Promise<Application[]> {
  await ensureBasvuruTable();
  const sql = getDb();
  const rows = (await sql`SELECT id, answers, status, note, created_at FROM saha_basvurulari ORDER BY created_at DESC`) as Row[];
  return rows.map(r => ({
    id: r.id,
    answers: r.answers,
    status: r.status,
    note: r.note,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}
