import { NextResponse } from 'next/server';
import { getDb, isSameOriginJson } from '@/lib/auth';
import { STATUSES, Status } from '@/lib/basvuru-shared';
import { ensureBasvuruTable, isBasvuruAdmin, listApplications } from '@/lib/basvuru';

export const dynamic = 'force-dynamic';

const deny = () => NextResponse.json({ success: false, error: 'Yalnızca yönetici' }, { status: 401 });

export async function GET(req: Request) {
  try {
    if (!(await isBasvuruAdmin(req))) return deny();
    const data = await listApplications();
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('GET basvuru yonetim:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 });
  }
}

/** Durum / not güncelle ya da başvuruyu sil (KVKK silme talebi). */
export async function POST(req: Request) {
  if (!isSameOriginJson(req)) return NextResponse.json({ success: false, error: 'Geçersiz istek' }, { status: 403 });
  try {
    if (!(await isBasvuruAdmin(req))) return deny();
    const body = (await req.json()) as { action?: string; id?: string; status?: string; note?: string };
    if (!body.id || typeof body.id !== 'string') return NextResponse.json({ success: false, error: 'Eksik id' }, { status: 400 });
    await ensureBasvuruTable();
    const sql = getDb();
    if (body.action === 'delete') {
      await sql`DELETE FROM saha_basvurulari WHERE id = ${body.id}`;
      return NextResponse.json({ success: true });
    }
    if (body.action === 'update') {
      const status = (STATUSES as readonly string[]).includes(body.status || '') ? (body.status as Status) : null;
      const note = typeof body.note === 'string' ? body.note.slice(0, 1000) : null;
      if (status) await sql`UPDATE saha_basvurulari SET status = ${status} WHERE id = ${body.id}`;
      if (note !== null) await sql`UPDATE saha_basvurulari SET note = ${note} WHERE id = ${body.id}`;
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ success: false, error: 'Bilinmeyen işlem' }, { status: 400 });
  } catch (e) {
    console.error('POST basvuru yonetim:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 });
  }
}
