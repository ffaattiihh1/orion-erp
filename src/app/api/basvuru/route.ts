import { NextResponse } from 'next/server';
import { getDb, isSameOriginJson } from '@/lib/auth';
import { ALL_FIELDS, cleanAnswers, validateFields } from '@/lib/basvuru-shared';
import { ensureBasvuruTable, newBasvuruId } from '@/lib/basvuru';

export const dynamic = 'force-dynamic';

/** Herkese açık: yeni başvuru. */
export async function POST(req: Request) {
  if (!isSameOriginJson(req)) return NextResponse.json({ success: false, error: 'Geçersiz istek' }, { status: 403 });
  try {
    const raw = await req.text();
    if (raw.length > 20000) return NextResponse.json({ success: false, error: 'Form çok uzun' }, { status: 413 });
    const body = JSON.parse(raw) as { answers?: unknown; web?: unknown };
    // Bot tuzağı: görünmeyen alan doluysa sessizce kabul edilmiş gibi dön.
    if (typeof body.web === 'string' && body.web.trim()) return NextResponse.json({ success: true });
    if (!body.answers || typeof body.answers !== 'object') {
      return NextResponse.json({ success: false, error: 'Eksik bilgi' }, { status: 400 });
    }
    const answers = cleanAnswers(body.answers as Record<string, string | string[]>);
    const errors = validateFields(ALL_FIELDS, answers);
    if (Object.keys(errors).length) {
      return NextResponse.json({ success: false, error: 'Lütfen işaretli alanları düzeltin', errors }, { status: 400 });
    }
    await ensureBasvuruTable();
    const sql = getDb();
    await sql`INSERT INTO saha_basvurulari (id, answers) VALUES (${newBasvuruId()}, ${JSON.stringify(answers)}::jsonb)`;
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('POST basvuru:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'Sunucu hatası, lütfen tekrar deneyin' }, { status: 500 });
  }
}
