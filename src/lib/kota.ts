// SERVER-ONLY: kota takip veritabanı işlemleri (Neon).
import crypto from 'crypto';
import { getDb } from '@/lib/auth';
import {
  KotaConfig, KotaEntry, KotaState, NO_SPLIT, POINT_COLORS,
} from '@/lib/kota-shared';
export { viewForPoint } from '@/lib/kota-shared';

let ready: Promise<void> | null = null;

export function ensureKotaTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const sql = getDb();
      await sql`
        CREATE TABLE IF NOT EXISTS kota_projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          code TEXT NOT NULL DEFAULT '',
          config JSONB NOT NULL,
          baseline_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS kota_points (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES kota_projects(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          token TEXT UNIQUE NOT NULL,
          sort INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS kota_entries (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES kota_projects(id) ON DELETE CASCADE,
          point_id TEXT NOT NULL REFERENCES kota_points(id) ON DELETE CASCADE,
          split_key TEXT NOT NULL,
          answers JSONB NOT NULL,
          interviewer TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          undone_at TIMESTAMPTZ
        )`;
      await sql`ALTER TABLE kota_points ADD COLUMN IF NOT EXISTS config JSONB`;
      await sql`ALTER TABLE kota_projects ADD COLUMN IF NOT EXISTS ifield JSONB`;
      await sql`CREATE INDEX IF NOT EXISTS kota_entries_project_idx ON kota_entries (project_id, created_at)`;
    })().catch(err => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

/** Tahmin edilemeyen, linke konacak kısa anahtar (~96 bit). */
export function newToken(): string {
  return crypto.randomBytes(12).toString('base64url');
}

interface ProjectRow {
  id: string; name: string; code: string; config: KotaConfig; baseline_at: string; active: boolean;
}
interface PointRow { id: string; project_id: string; name: string; token: string; sort: number; config: KotaConfig | null }
interface EntryRow {
  id: string; point_id: string; split_key: string; answers: Record<string, string>;
  interviewer: string | null; created_at: string; undone_at: string | null;
}

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

export async function findPointByToken(token: string): Promise<PointRow | null> {
  if (!token || token.length < 10 || token.length > 64) return null;
  await ensureKotaTables();
  const sql = getDb();
  const rows = (await sql`SELECT * FROM kota_points WHERE token = ${token} LIMIT 1`) as PointRow[];
  return rows[0] ?? null;
}

function istanbulDay(d: Date): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
}

/** Bir projenin canlı durumu: kalan, nokta sayıları, kayıtlar. */
export async function loadKotaState(projectId: string, opts: { allEntries?: boolean } = {}): Promise<KotaState | null> {
  await ensureKotaTables();
  const sql = getDb();
  const [projects, points, entries] = await Promise.all([
    sql`SELECT * FROM kota_projects WHERE id = ${projectId}` as unknown as Promise<ProjectRow[]>,
    sql`SELECT * FROM kota_points WHERE project_id = ${projectId} ORDER BY sort, created_at` as unknown as Promise<PointRow[]>,
    (opts.allEntries
      ? sql`SELECT * FROM kota_entries WHERE project_id = ${projectId} ORDER BY created_at DESC`
      : sql`SELECT e.* FROM kota_entries e JOIN kota_projects p ON p.id = e.project_id
            WHERE e.project_id = ${projectId}
              AND (e.created_at > p.baseline_at OR e.created_at > NOW() - INTERVAL '36 hours')
            ORDER BY e.created_at DESC LIMIT 500`) as unknown as Promise<EntryRow[]>,
  ]);
  const p = projects[0];
  if (!p) return null;
  const cfg = p.config;
  const baselineAt = iso(p.baseline_at);
  const baseMs = new Date(baselineAt).getTime();
  const today = istanbulDay(new Date());
  const pointIdx = new Map(points.map((pt, i) => [pt.id, i]));

  const used: KotaState['used'] = {};
  const doneBy: KotaState['doneBy'] = {};
  const usedSplit: Record<string, number> = {};
  for (const sec of cfg.sections) {
    used[sec.title] = {};
    doneBy[sec.title] = {};
    for (const o of sec.options) {
      used[sec.title][o.label] = {};
      doneBy[sec.title][o.label] = points.map(() => 0);
    }
  }
  const pointInfo = points.map((pt, i) => ({
    id: pt.id, name: pt.name, color: POINT_COLORS[i % POINT_COLORS.length], done: 0, today: 0,
  }));

  const perPoint = points.length > 0 && points.every(pt => !!pt.config);
  const pointQuota: NonNullable<KotaState['pointQuota']> = {};
  if (perPoint) {
    for (const pt of points) {
      const u: KotaState['used'] = {};
      for (const sec of pt.config!.sections) {
        u[sec.title] = {};
        for (const o of sec.options) u[sec.title][o.label] = {};
      }
      pointQuota[pt.id] = { config: pt.config!, used: u, usedSplit: {} };
    }
  }

  const outEntries: KotaEntry[] = entries.map(e => {
    const createdAt = iso(e.created_at);
    const counted = !e.undone_at && new Date(createdAt).getTime() > baseMs;
    const pi = pointIdx.get(e.point_id);
    if (!e.undone_at && pi !== undefined && istanbulDay(new Date(createdAt)) === today) pointInfo[pi].today++;
    if (counted) {
      const sk = e.split_key || NO_SPLIT;
      usedSplit[sk] = (usedSplit[sk] ?? 0) + 1;
      if (pi !== undefined) pointInfo[pi].done++;
      const pq = perPoint ? pointQuota[e.point_id] : undefined;
      if (pq) pq.usedSplit[sk] = (pq.usedSplit[sk] ?? 0) + 1;
      for (const [sec, opt] of Object.entries(e.answers || {})) {
        const cell = used[sec]?.[opt];
        if (!cell) continue;
        cell[sk] = (cell[sk] ?? 0) + 1;
        if (pi !== undefined) doneBy[sec][opt][pi]++;
        const pc = pq?.used[sec]?.[opt];
        if (pc) pc[sk] = (pc[sk] ?? 0) + 1;
      }
    }
    return {
      id: e.id,
      pointId: e.point_id,
      pointName: pi !== undefined ? points[pi].name : '?',
      split: e.split_key,
      answers: e.answers,
      interviewer: e.interviewer,
      createdAt,
      undoneAt: e.undone_at ? iso(e.undone_at) : null,
      counted,
    };
  });

  // Nokta bazlı kotada bir noktanın payını aşan kaydı (fazla) diğer noktaların kalanından düşülür.
  // Yüklemedeki eski fazlalar zaten diğer noktanın kalanına yansıtıldığı için yalnız yeni fazla taşınır.
  if (perPoint) {
    const ids = points.map(pt => pt.id);
    const spill = (get: (pq: (typeof pointQuota)[string]) => { base: number; used: number },
                   add: (pq: (typeof pointQuota)[string], n: number) => void) => {
      const extra = new Map<string, number>();
      for (const id of ids) {
        const { base, used: u } = get(pointQuota[id]);
        const over = u - Math.max(base, 0);
        if (over <= 0) continue;
        for (const other of ids) if (other !== id) extra.set(other, (extra.get(other) ?? 0) + over);
      }
      for (const [id, n] of extra) add(pointQuota[id], n);
    };
    for (const sp of cfg.split) {
      spill(pq => ({ base: pq.config.split.find(x => x.key === sp.key)?.rem ?? 0, used: pq.usedSplit[sp.key] ?? 0 }),
            (pq, n) => { pq.usedSplit[sp.key] = (pq.usedSplit[sp.key] ?? 0) + n; });
    }
    for (const sec of cfg.sections) {
      for (const o of sec.options) {
        for (const sp of cfg.split) {
          spill(pq => ({
            base: pq.config.sections.find(x => x.title === sec.title)?.options.find(x => x.label === o.label)?.rem[sp.key] ?? 0,
            used: pq.used[sec.title]?.[o.label]?.[sp.key] ?? 0,
          }), (pq, n) => {
            const cell = pq.used[sec.title]?.[o.label];
            if (cell) cell[sp.key] = (cell[sp.key] ?? 0) + n;
          });
        }
      }
    }
  }

  return {
    project: { id: p.id, name: p.name, code: p.code, baselineAt, note: cfg.note ?? null, active: p.active },
    config: cfg,
    points: pointInfo,
    used,
    usedSplit,
    doneBy,
    entries: outEntries,
    ...(perPoint ? { pointQuota } : {}),
    serverTime: new Date().toISOString(),
  };
}

/** Gelen kaydı kota yapısına göre doğrular; hata metni ya da null döner. */
export function validateAnswers(
  cfg: KotaConfig, split: string, answers: Record<string, string>,
): string | null {
  if (cfg.splitTitle) {
    if (!cfg.split.some(s => s.key === split)) return `${cfg.splitTitle} seçilmedi`;
  } else if (split !== NO_SPLIT) {
    return 'Geçersiz rotasyon';
  }
  for (const sec of cfg.sections) {
    const v = answers?.[sec.title];
    if (!v) return `${sec.title} seçilmedi`;
    if (!sec.options.some(o => o.label === v)) return `${sec.title}: "${v}" geçersiz`;
  }
  const extra = Object.keys(answers || {}).find(k => !cfg.sections.some(s => s.title === k));
  if (extra) return `Bilinmeyen bölüm: ${extra}`;
  return null;
}

/** Kaydın dolu (kalanı 0 veya altı) kotalara denk gelen kısımları. */
export function fullCellsFor(state: KotaState, split: string, answers: Record<string, string>): string[] {
  const out: string[] = [];
  const cfg = state.config;
  if (cfg.splitTitle) {
    const s = cfg.split.find(x => x.key === split);
    if (s && s.rem - (state.usedSplit[split] ?? 0) <= 0) out.push(`${cfg.splitTitle} ${split}`);
  }
  for (const sec of cfg.sections) {
    const o = sec.options.find(x => x.label === answers[sec.title]);
    if (!o) continue;
    const left = (o.rem[split] ?? 0) - (state.used[sec.title]?.[o.label]?.[split] ?? 0);
    if (left <= 0) out.push(o.label);
  }
  return out;
}
