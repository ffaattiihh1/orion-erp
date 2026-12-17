// Kota takip (kota.orionarastirma.com) — sunucu ve tarayıcıda ortak tipler ve yardımcılar.

/** Rotasyon gibi, diğer tüm kotaları bölen kırılım (yoksa tek parça "_" kullanılır). */
export interface KotaSplitOption {
  key: string;        // ör. "F-M"
  rem: number;        // bu rotasyonda kalan anket
}

export interface KotaOption {
  label: string;                  // ör. "Kadın"
  rem: Record<string, number>;    // rotasyon anahtarı → kalan (iField'dan okunan, eksi = fazla)
}

export interface KotaSection {
  title: string;                  // ör. "CİNSİYET"
  options: KotaOption[];
}

export interface KotaConfig {
  splitTitle: string | null;      // ör. "ROTASYON"; null ise kırılım yok
  split: KotaSplitOption[];       // splitTitle null ise [{key:"_", rem: toplam}]
  sections: KotaSection[];
  note?: string;
}

export const NO_SPLIT = '_';

export interface KotaEntry {
  id: string;
  pointId: string;
  pointName: string;
  split: string;
  answers: Record<string, string>; // bölüm başlığı → seçenek
  interviewer: string | null;
  createdAt: string;
  undoneAt: string | null;
  counted: boolean;                // kota yüklendikten sonra mı (kalandan düşüyor mu)
}

export interface KotaPointInfo {
  id: string;
  name: string;
  color: string;
  done: number;        // kota yüklendikten sonra yaptığı (geri alınanlar hariç)
  today: number;       // bugün (TR saati) yaptığı
}

export interface KotaState {
  project: { id: string; name: string; code: string; baselineAt: string; note: string | null; active: boolean };
  config: KotaConfig;
  points: KotaPointInfo[];
  /** used[bölüm][seçenek][rotasyon] = kota yüklendikten sonra yapılan */
  used: Record<string, Record<string, Record<string, number>>>;
  usedSplit: Record<string, number>;
  /** doneBy[bölüm][seçenek] = her noktanın yaptığı sayı (nokta sırasıyla) */
  doneBy: Record<string, Record<string, number[]>>;
  entries: KotaEntry[];
  /** Nokta bazlı kota varsa: her noktanın kendi kalanı ve kendi yaptıkları */
  pointQuota?: Record<string, {
    config: KotaConfig;
    used: Record<string, Record<string, Record<string, number>>>;
    usedSplit: Record<string, number>;
  }>;
  me?: { pointId: string; pointName: string };
  serverTime: string;
}

export const POINT_COLORS = ['#2563eb', '#ea580c', '#16a34a', '#9333ea', '#db2777', '#0891b2'];

export function fmtTr(iso: string | null | undefined, withDate = true): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('tr-TR', {
    timeZone: 'Europe/Istanbul',
    ...(withDate ? { day: '2-digit', month: '2-digit' } : {}),
    hour: '2-digit',
    minute: '2-digit',
  });
}

const INT_RE = /^-?\d+$/;

/**
 * Yapıştırılan kalan kota metnini okur. Biçim:
 *
 *   @ROTASYON: F-M=75, M-F=90      (isteğe bağlı; yoksa kırılım yok)
 *   CİNSİYET                       (sayı içermeyen satır = bölüm başlığı)
 *   Kadın    33   55               (etiket + her rotasyon için kalan; Excel'den sekmeli de olur)
 *   Erkek    42   35
 *
 * Rotasyon yoksa her satırda tek sayı yazılır. Eksi sayı = fazla.
 */
export function parseKotaText(text: string): { config?: KotaConfig; error?: string } {
  const lines = text.split(/\r?\n/).map(l => l.replace(/ /g, ' ').trim()).filter(Boolean);
  let splitTitle: string | null = null;
  let split: KotaSplitOption[] = [];
  const sections: KotaSection[] = [];
  let note: string | undefined;

  for (const [i, line] of lines.entries()) {
    if (line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const m = line.slice(1).match(/^([^:]+):(.*)$/);
      if (!m) return { error: `${i + 1}. satır: "@BAŞLIK: A=10, B=12" biçiminde olmalı` };
      if (m[1].trim().toUpperCase() === 'NOT') { note = m[2].trim(); continue; }
      splitTitle = m[1].trim();
      split = [];
      for (const part of m[2].split(/[,;|]/).map(s => s.trim()).filter(Boolean)) {
        const pm = part.match(/^(.+?)\s*=\s*(-?\d+)$/);
        if (!pm) return { error: `${i + 1}. satır: "${part}" anlaşılmadı (ör. F-M=75)` };
        split.push({ key: pm[1].trim(), rem: Number(pm[2]) });
      }
      if (split.length < 2) return { error: `${i + 1}. satır: en az iki rotasyon gerekli` };
      continue;
    }
    const tokens = line.split(/\s+/).filter(Boolean);
    const nums: number[] = [];
    while (tokens.length > 1 && INT_RE.test(tokens[tokens.length - 1])) {
      nums.unshift(Number(tokens.pop()));
    }
    if (nums.length === 0) {
      sections.push({ title: line, options: [] });
      continue;
    }
    const label = tokens.join(' ').trim();
    if (!sections.length) return { error: `${i + 1}. satır: "${label}" bir bölüm başlığının altında olmalı` };
    const want = splitTitle ? split.length : 1;
    if (nums.length !== want) {
      return { error: `${i + 1}. satır (${label}): ${want} sayı bekleniyordu, ${nums.length} var` };
    }
    const rem: Record<string, number> = {};
    if (splitTitle) split.forEach((s, j) => { rem[s.key] = nums[j]; });
    else rem[NO_SPLIT] = nums[0];
    const sec = sections[sections.length - 1];
    if (sec.options.some(o => o.label === label)) return { error: `${i + 1}. satır: "${label}" iki kez yazılmış` };
    sec.options.push({ label, rem });
  }

  const filled = sections.filter(s => s.options.length > 0);
  if (!filled.length) return { error: 'Hiç kota satırı bulunamadı' };
  const empty = sections.find(s => s.options.length === 0);
  if (empty) return { error: `"${empty.title}" bölümünün altında satır yok` };
  if (!splitTitle) {
    const total = filled[0].options.reduce((a, o) => a + Math.max(o.rem[NO_SPLIT], 0), 0);
    split = [{ key: NO_SPLIT, rem: total }];
  }
  return { config: { splitTitle, split, sections: filled, note } };
}

/** Kayıtlı kotayı yeniden düzenlenebilir metne çevirir (yönetici ekranında kutuyu doldurmak için). */
export function kotaToText(cfg: KotaConfig, used?: KotaState['used'], usedSplit?: Record<string, number>): string {
  const out: string[] = [];
  const keys = cfg.split.map(s => s.key);
  if (cfg.note) out.push(`@NOT: ${cfg.note}`);
  if (cfg.splitTitle) {
    out.push(`@${cfg.splitTitle}: ` + cfg.split.map(s => `${s.key}=${s.rem - (usedSplit?.[s.key] ?? 0)}`).join(', '));
  }
  for (const sec of cfg.sections) {
    out.push(sec.title);
    for (const o of sec.options) {
      out.push([o.label, ...keys.map(k => String(o.rem[k] - (used?.[sec.title]?.[o.label]?.[k] ?? 0)))].join('\t'));
    }
  }
  return out.join('\n');
}

/** Nokta bazlı kotada bir noktanın kendi görünümü (kalan = noktanın kendi payı). */
export function viewForPoint(state: KotaState, pointId: string): KotaState {
  const pq = state.pointQuota?.[pointId];
  if (!pq) return state;
  const idx = state.points.findIndex(p => p.id === pointId);
  const doneBy: KotaState['doneBy'] = {};
  for (const [sec, opts] of Object.entries(state.doneBy)) {
    doneBy[sec] = {};
    for (const [o, arr] of Object.entries(opts)) doneBy[sec][o] = arr.map((n, i) => (i === idx ? n : 0));
  }
  return { ...state, config: pq.config, used: pq.used, usedSplit: pq.usedSplit, doneBy };
}

/** Aynı yapıdaki kota metinlerini toplar (nokta paylarından proje toplamı). */
export function sumConfigs(cfgs: KotaConfig[]): KotaConfig {
  const base = JSON.parse(JSON.stringify(cfgs[0])) as KotaConfig;
  for (const c of cfgs.slice(1)) {
    base.split.forEach(s => { s.rem += c.split.find(x => x.key === s.key)?.rem ?? 0; });
    base.sections.forEach(sec => {
      const cs = c.sections.find(x => x.title === sec.title);
      sec.options.forEach(o => {
        const co = cs?.options.find(x => x.label === o.label);
        for (const k of Object.keys(o.rem)) o.rem[k] += co?.rem[k] ?? 0;
      });
    });
  }
  return base;
}

/** İki kota aynı bölüm/satır/rotasyon yapısında mı? Değilse hata metni. */
export function sameShape(a: KotaConfig, b: KotaConfig): string | null {
  const ka = a.split.map(s => s.key).join('|'), kb = b.split.map(s => s.key).join('|');
  if (ka !== kb) return 'Rotasyonlar aynı değil';
  for (const sec of a.sections) {
    const o = b.sections.find(x => x.title === sec.title);
    if (!o) return `"${sec.title}" bölümü eksik`;
    const la = sec.options.map(x => x.label).join('|'), lb = o.options.map(x => x.label).join('|');
    if (la !== lb) return `"${sec.title}" satırları aynı değil`;
  }
  if (a.sections.length !== b.sections.length) return 'Bölüm sayısı aynı değil';
  return null;
}

/** iField bağlantısı: kota yapısı sayfasının adresi için müşteri/form no ve her noktanın kota no'su. */
export interface KotaIfield {
  clientId: string;
  formId: string;
  quotas: Record<string, string>;   // nokta id → iField quotaid (örnek nokta büyüteci)
}

/**
 * iField kota yapısından okunan [hedef, tamamlandı] satırlarını kota yapısına çevirir.
 * Sıra iField'daki gibi: her bölümde önce 1. rotasyonun satırları, sonra 2.'nin; en sonda rotasyon satırları.
 * Bir noktanın fazlası (eksi kalan) diğer noktaların aynı hücresinden düşülür.
 */
export function configsFromIfield(
  shape: KotaConfig,
  rowsByPoint: Record<string, [number, number][]>,
): { configs?: Record<string, KotaConfig>; error?: string } {
  const keys = shape.split.map(s => s.key);
  const nOpt = shape.sections.reduce((a, s) => a + s.options.length, 0);
  const want = nOpt * keys.length + (shape.splitTitle ? keys.length : 0);
  const raw: Record<string, KotaConfig> = {};
  for (const [pid, rows] of Object.entries(rowsByPoint)) {
    if (!Array.isArray(rows) || rows.length !== want) {
      return { error: `iField'dan ${rows?.length ?? 0} satır geldi, ${want} bekleniyordu (kota yapısı değişmiş olabilir)` };
    }
    if (!rows.every(r => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite))) return { error: 'iField verisi okunamadı' };
    const cfg = JSON.parse(JSON.stringify(shape)) as KotaConfig;
    let i = 0;
    for (const sec of cfg.sections) {
      for (const k of keys) {
        for (const o of sec.options) { const [h, t] = rows[i++]; o.rem[k] = h - t; }
      }
    }
    if (cfg.splitTitle) for (const sp of cfg.split) { const [h, t] = rows[i++]; sp.rem = h - t; }
    else cfg.split = [{ key: keys[0], rem: cfg.sections[0]?.options.reduce((a, o) => a + (o.rem[keys[0]] ?? 0), 0) ?? 0 }];
    raw[pid] = cfg;
  }
  const ids = Object.keys(raw);
  const out: Record<string, KotaConfig> = {};
  for (const pid of ids) {
    const cfg = JSON.parse(JSON.stringify(raw[pid])) as KotaConfig;
    for (const other of ids.filter(x => x !== pid)) {
      const oc = raw[other];
      cfg.split.forEach((sp, si) => { sp.rem -= Math.max(0, -(oc.split[si]?.rem ?? 0)); });
      cfg.sections.forEach((sec, a) => sec.options.forEach((o, b) => {
        for (const k of keys) o.rem[k] -= Math.max(0, -(oc.sections[a].options[b].rem[k] ?? 0));
      }));
    }
    out[pid] = cfg;
  }
  return { configs: out };
}
