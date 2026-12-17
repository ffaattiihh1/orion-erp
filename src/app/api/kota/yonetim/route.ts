import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getDb, getSessionUser, isSameOriginJson } from '@/lib/auth';
import { KotaConfig, KotaIfield, configsFromIfield, fmtTr, parseKotaText, sameShape, sumConfigs } from '@/lib/kota-shared';
import { ensureKotaTables, loadKotaState, newId, newToken } from '@/lib/kota';

export const dynamic = 'force-dynamic';

/** Yönetici: KOTA_ADMIN_KEY ile eşleşen gizli anahtar (x-kota-anahtar başlığı) ya da ERP yönetici oturumu. */
async function requireAdmin(req: Request): Promise<boolean> {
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

const deny = () => NextResponse.json({ success: false, error: 'Yalnızca yönetici' }, { status: 401 });
const bad = (error: string) => NextResponse.json({ success: false, error }, { status: 400 });

/** Tüm projeler, noktalar (linkleriyle) ve canlı durum. ?proje=<id>&tum=1 → tüm kayıtlar (Excel için). */
export async function GET(req: Request) {
  try {
    if (!(await requireAdmin(req))) return deny();
    await ensureKotaTables();
    const sql = getDb();
    const url = new URL(req.url);
    const only = url.searchParams.get('proje');
    const projects = (only
      ? await sql`SELECT id FROM kota_projects WHERE id = ${only}`
      : await sql`SELECT id FROM kota_projects ORDER BY active DESC, created_at DESC`) as { id: string }[];
    const points = (await sql`SELECT id, project_id, name, token FROM kota_points`) as
      { id: string; project_id: string; name: string; token: string }[];
    const ifields = (await sql`SELECT id, ifield FROM kota_projects`) as { id: string; ifield: KotaIfield | null }[];
    const out = [];
    for (const p of projects) {
      const state = await loadKotaState(p.id, { allEntries: url.searchParams.get('tum') === '1' });
      if (!state) continue;
      out.push({
        state,
        tokens: Object.fromEntries(points.filter(x => x.project_id === p.id).map(x => [x.id, x.token])),
        ifield: ifields.find(x => x.id === p.id)?.ifield ?? null,
      });
    }
    return NextResponse.json({ success: true, data: out }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('GET kota yonetim:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'Sunucu hatası' }, { status: 500 });
  }
}

type Body =
  | { action: 'create'; name: string; code?: string; points: string[]; text: string }
  | { action: 'baseline'; projectId: string; text?: string; pointTexts?: Record<string, string> }
  | { action: 'regenToken'; pointId: string }
  | { action: 'addPoint'; projectId: string; name: string }
  | { action: 'renamePoint'; pointId: string; name: string }
  | { action: 'setActive'; projectId: string; active: boolean }
  | { action: 'undo'; entryId: string; restore?: boolean }
  | { action: 'ifieldSettings'; projectId: string; ifield: KotaIfield }
  | { action: 'ifieldSync'; projectId: string; rows: Record<string, [number, number][]> };

/** Nokta bazlı kalanları kaydeder; proje kalanı bunların toplamı olur. */
async function savePointConfigs(sql: ReturnType<typeof getDb>, projectId: string, pts: { id: string }[], cfgs: KotaConfig[]) {
  const total = sumConfigs(cfgs);
  total.note = cfgs[0].note;
  for (const [i, pt] of pts.entries()) {
    await sql`UPDATE kota_points SET config = ${JSON.stringify(cfgs[i])}::jsonb WHERE id = ${pt.id}`;
  }
  await sql`UPDATE kota_projects SET config = ${JSON.stringify(total)}::jsonb, baseline_at = NOW() WHERE id = ${projectId}`;
}

const digits = (v: unknown) => /^\d{1,12}$/.test(String(v ?? '').trim());

export async function POST(req: Request) {
  if (!isSameOriginJson(req)) return NextResponse.json({ success: false, error: 'Geçersiz istek' }, { status: 403 });
  try {
    if (!(await requireAdmin(req))) return deny();
    await ensureKotaTables();
    const sql = getDb();
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body) return bad('Eksik bilgi');

    switch (body.action) {
      case 'create': {
        const name = String(body.name || '').trim();
        const names = (body.points || []).map(s => String(s).trim()).filter(Boolean);
        if (!name) return bad('Proje adı gerekli');
        if (!names.length) return bad('En az bir nokta gerekli');
        const parsed = parseKotaText(String(body.text || ''));
        if (!parsed.config) return bad(parsed.error || 'Kota okunamadı');
        const id = newId('p');
        await sql`INSERT INTO kota_projects (id, name, code, config)
                  VALUES (${id}, ${name}, ${String(body.code || '').trim()}, ${JSON.stringify(parsed.config)}::jsonb)`;
        for (const [i, n] of names.entries()) {
          await sql`INSERT INTO kota_points (id, project_id, name, token, sort)
                    VALUES (${newId('n')}, ${id}, ${n}, ${newToken()}, ${i})`;
        }
        return NextResponse.json({ success: true, id });
      }
      case 'baseline': {
        const pts = (await sql`SELECT id, name FROM kota_points WHERE project_id = ${body.projectId} ORDER BY sort, created_at`) as
          { id: string; name: string }[];
        if (!pts.length) return bad('Proje bulunamadı');
        if (body.pointTexts) {
          // Nokta bazlı kota: her noktanın kendi kalanı; proje kalanı bunların toplamı
          const cfgs: KotaConfig[] = [];
          for (const pt of pts) {
            const parsed = parseKotaText(String(body.pointTexts[pt.id] || ''));
            if (!parsed.config) return bad(`${pt.name}: ${parsed.error || 'kota okunamadı'}`);
            if (cfgs.length) {
              const diff = sameShape(cfgs[0], parsed.config);
              if (diff) return bad(`${pt.name}: ${diff} (${pts[0].name} ile aynı satırlar olmalı)`);
            }
            cfgs.push(parsed.config);
          }
          await savePointConfigs(sql, body.projectId, pts, cfgs);
          return NextResponse.json({ success: true });
        }
        const parsed = parseKotaText(String(body.text || ''));
        if (!parsed.config) return bad(parsed.error || 'Kota okunamadı');
        await sql`UPDATE kota_points SET config = NULL WHERE project_id = ${body.projectId}`;
        await sql`UPDATE kota_projects SET config = ${JSON.stringify(parsed.config)}::jsonb, baseline_at = NOW()
                  WHERE id = ${body.projectId}`;
        return NextResponse.json({ success: true });
      }
      case 'ifieldSettings': {
        const f = body.ifield || ({} as KotaIfield);
        const pts = (await sql`SELECT id FROM kota_points WHERE project_id = ${body.projectId}`) as { id: string }[];
        if (!pts.length) return bad('Proje bulunamadı');
        if (!digits(f.clientId) || !digits(f.formId)) return bad('Müşteri no ve form no sayı olmalı');
        const quotas: Record<string, string> = {};
        for (const pt of pts) {
          const q = String(f.quotas?.[pt.id] ?? '').trim();
          if (!digits(q)) return bad('Her nokta için iField kota no (quotaid) girin');
          quotas[pt.id] = q;
        }
        const clean: KotaIfield = { clientId: String(f.clientId).trim(), formId: String(f.formId).trim(), quotas };
        await sql`UPDATE kota_projects SET ifield = ${JSON.stringify(clean)}::jsonb WHERE id = ${body.projectId}`;
        return NextResponse.json({ success: true });
      }
      case 'ifieldSync': {
        const [proj] = (await sql`SELECT config, ifield FROM kota_projects WHERE id = ${body.projectId}`) as
          { config: KotaConfig; ifield: KotaIfield | null }[];
        if (!proj) return bad('Proje bulunamadı');
        const pts = (await sql`SELECT id, name FROM kota_points WHERE project_id = ${body.projectId} ORDER BY sort, created_at`) as
          { id: string; name: string }[];
        const rows = body.rows || {};
        if (!pts.every(p => Array.isArray(rows[p.id]))) return bad('Her noktanın iField verisi gelmedi');
        const res = configsFromIfield(proj.config, Object.fromEntries(pts.map(p => [p.id, rows[p.id]])));
        if (!res.configs) return bad(res.error || 'iField verisi okunamadı');
        const note = `Kota ${fmtTr(new Date().toISOString())} (iField'dan otomatik). Görüşmeci gelince tüm kutuları seçip Kaydet'e basın.`;
        const cfgs = pts.map(p => ({ ...res.configs![p.id], note }));
        await savePointConfigs(sql, body.projectId, pts, cfgs);
        const remOf = (c: KotaConfig) => c.split.reduce((a, s) => a + s.rem, 0);
        return NextResponse.json({ success: true, summary: pts.map((p, i) => ({ name: p.name, rem: remOf(cfgs[i]) })) });
      }
      case 'regenToken': {
        const rows = await sql`UPDATE kota_points SET token = ${newToken()} WHERE id = ${body.pointId} RETURNING id`;
        if (!rows.length) return bad('Nokta bulunamadı');
        return NextResponse.json({ success: true });
      }
      case 'addPoint': {
        const n = String(body.name || '').trim();
        if (!n) return bad('Nokta adı gerekli');
        await sql`INSERT INTO kota_points (id, project_id, name, token, sort)
                  SELECT ${newId('n')}, ${body.projectId}, ${n}, ${newToken()},
                         COALESCE((SELECT MAX(sort) + 1 FROM kota_points WHERE project_id = ${body.projectId}), 0)
                  WHERE EXISTS (SELECT 1 FROM kota_projects WHERE id = ${body.projectId})`;
        return NextResponse.json({ success: true });
      }
      case 'renamePoint': {
        const n = String(body.name || '').trim();
        if (!n) return bad('Nokta adı gerekli');
        await sql`UPDATE kota_points SET name = ${n} WHERE id = ${body.pointId}`;
        return NextResponse.json({ success: true });
      }
      case 'setActive': {
        await sql`UPDATE kota_projects SET active = ${!!body.active} WHERE id = ${body.projectId}`;
        return NextResponse.json({ success: true });
      }
      case 'undo': {
        if (body.restore) await sql`UPDATE kota_entries SET undone_at = NULL WHERE id = ${body.entryId}`;
        else await sql`UPDATE kota_entries SET undone_at = NOW() WHERE id = ${body.entryId} AND undone_at IS NULL`;
        return NextResponse.json({ success: true });
      }
      default:
        return bad('Bilinmeyen işlem');
    }
  } catch (e) {
    console.error('POST kota yonetim:', e instanceof Error ? e.message : e);
    return NextResponse.json({ success: false, error: 'İşlem yapılamadı' }, { status: 500 });
  }
}
