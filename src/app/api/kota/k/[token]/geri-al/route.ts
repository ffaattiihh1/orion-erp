import { NextResponse } from 'next/server';
import { getDb, isSameOriginJson } from '@/lib/auth';
import { findPointByToken } from '@/lib/kota';

export const dynamic = 'force-dynamic';

/** Noktanın kendi kaydını geri alır (ya da yanlışlıkla geri alınanı geri getirir). */
export async function POST(req: Request, ctx: RouteContext<'/api/kota/k/[token]/geri-al'>) {
  if (!isSameOriginJson(req)) return NextResponse.json({ success: false, error: 'Geçersiz istek' }, { status: 403 });
  try {
    const { token } = await ctx.params;
    const point = await findPointByToken(token);
    if (!point) return NextResponse.json({ success: false, error: 'Bu link geçersiz' }, { status: 404 });
    const body = await req.json().catch(() => null) as { id?: string; restore?: boolean } | null;
    if (!body?.id) return NextResponse.json({ success: false, error: 'Kayıt seçilmedi' }, { status: 400 });
    const sql = getDb();
    const rows = body.restore
      ? await sql`UPDATE kota_entries SET undone_at = NULL
                  WHERE id = ${body.id} AND point_id = ${point.id} AND undone_at IS NOT NULL RETURNING id`
      : await sql`UPDATE kota_entries SET undone_at = NOW()
                  WHERE id = ${body.id} AND point_id = ${point.id} AND undone_at IS NULL RETURNING id`;
    if (!rows.length) {
      return NextResponse.json({ success: false, error: 'Kayıt bulunamadı ya da bu noktaya ait değil' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('POST kota undo:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'İşlem yapılamadı' }, { status: 500 });
  }
}
