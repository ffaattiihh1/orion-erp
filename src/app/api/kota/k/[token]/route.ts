import { NextResponse } from 'next/server';
import { getDb, isSameOriginJson } from '@/lib/auth';
import { NO_SPLIT } from '@/lib/kota-shared';
import { findPointByToken, fullCellsFor, loadKotaState, newId, validateAnswers, viewForPoint } from '@/lib/kota';

export const dynamic = 'force-dynamic';

const notFound = () => NextResponse.json({ success: false, error: 'Bu link geçersiz ya da yenilenmiş' }, { status: 404 });

export async function GET(_req: Request, ctx: RouteContext<'/api/kota/k/[token]'>) {
  try {
    const { token } = await ctx.params;
    const point = await findPointByToken(token);
    if (!point) return notFound();
    const state = await loadKotaState(point.project_id);
    if (!state) return notFound();
    state.me = { pointId: point.id, pointName: point.name };
    return NextResponse.json({ success: true, data: state }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('GET kota point:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 });
  }
}

/** Yeni görüşme kaydı. */
export async function POST(req: Request, ctx: RouteContext<'/api/kota/k/[token]'>) {
  if (!isSameOriginJson(req)) return NextResponse.json({ success: false, error: 'Geçersiz istek' }, { status: 403 });
  try {
    const { token } = await ctx.params;
    const point = await findPointByToken(token);
    if (!point) return notFound();
    const body = await req.json().catch(() => null) as {
      split?: string; answers?: Record<string, string>; interviewer?: string; force?: boolean;
    } | null;
    if (!body || typeof body.answers !== 'object' || body.answers === null) {
      return NextResponse.json({ success: false, error: 'Eksik bilgi' }, { status: 400 });
    }
    const state = await loadKotaState(point.project_id);
    if (!state) return notFound();
    if (!state.project.active) {
      return NextResponse.json({ success: false, error: 'Bu proje kapatıldı, kayıt alınmıyor' }, { status: 409 });
    }
    const split = state.config.splitTitle ? String(body.split || '') : NO_SPLIT;
    const answers: Record<string, string> = {};
    for (const [k, v] of Object.entries(body.answers)) answers[String(k)] = String(v);
    const err = validateAnswers(state.config, split, answers);
    if (err) return NextResponse.json({ success: false, error: err }, { status: 400 });

    const full = fullCellsFor(viewForPoint(state, point.id), split, answers);
    if (full.length && !body.force) {
      return NextResponse.json({ success: false, full, error: `Dolu kota: ${full.join(', ')}` }, { status: 409 });
    }
    const interviewer = typeof body.interviewer === 'string' ? body.interviewer.trim().slice(0, 80) || null : null;
    const sql = getDb();
    const id = newId('e');
    await sql`
      INSERT INTO kota_entries (id, project_id, point_id, split_key, answers, interviewer)
      VALUES (${id}, ${point.project_id}, ${point.id}, ${split}, ${JSON.stringify(answers)}::jsonb, ${interviewer})
    `;
    return NextResponse.json({ success: true, id });
  } catch (e) {
    console.error('POST kota entry:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'Kaydedilemedi' }, { status: 500 });
  }
}
