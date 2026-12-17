'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { KotaIfield, KotaState, fmtTr, kotaToText, parseKotaText, viewForPoint } from '@/lib/kota-shared';
import { EntryList, KotaBoard, entrySummary, remainingOf, totalRemaining } from './KotaBoard';

const BASE_URL = (process.env.NEXT_PUBLIC_KOTA_BASE_URL || 'https://kota.orionarastirma.com').replace(/\/$/, '');

interface Item { state: KotaState; tokens: Record<string, string>; ifield?: KotaIfield | null }

const KEY_STORE = 'kota_yonetim_anahtar';

/** Yönetici anahtarı: linkteki ?anahtar=… bir kez okunur, tarayıcıda saklanır, adres çubuğundan silinir. */
function adminKey(): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get('anahtar');
  if (fromUrl) {
    try { localStorage.setItem(KEY_STORE, fromUrl); } catch {}
    url.searchParams.delete('anahtar');
    window.history.replaceState(null, '', url.toString());
    return fromUrl;
  }
  try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; }
}

function authHeaders(): Record<string, string> {
  const k = adminKey();
  return k ? { 'x-kota-anahtar': k } : {};
}

async function post(body: unknown) {
  const res = await fetch('/api/kota/yonetim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  });
  return res.json() as Promise<{ success: boolean; error?: string; id?: string; summary?: { name: string; rem: number }[] }>;
}

/**
 * iField'da (Fatih'in açık oturumunda) çalışan yer imi: her noktanın kota yapısı sayfasını gizli çerçevede açar,
 * hedef/tamamlandı sayılarını okur ve yönetim sayfasına #ifield=… ile getirir. Sayılar adres çubuğunda
 * # sonrasında taşındığı için sunucuya gitmez; yükleme yönetim sayfasında anahtarla yapılır.
 */
function bookmarkletCode(projectId: string, f: KotaIfield, points: { id: string; name: string }[]): string {
  const cfg = {
    p: projectId,
    u: BASE_URL + '/yonetim',
    q: points.map(pt => [pt.id, pt.name, `/document.asp?alias=quota.structure.edit&clientid=${f.clientId}&quotaid=${f.quotas[pt.id]}&fid=${f.formId}`]),
  };
  const js = `(async()=>{const C=${JSON.stringify(cfg)};
if(!/ifield/i.test(location.host)){alert('Önce iField sayfasını açın (giriş yapılmış olsun), sonra bu yer imine tıklayın.');return;}
const b=document.createElement('div');b.style.cssText='position:fixed;top:10px;right:10px;z-index:99999;background:#2563eb;color:#fff;padding:10px 14px;border-radius:8px;font:14px sans-serif';document.body.appendChild(b);
const read=(u)=>new Promise(res=>{const f=document.createElement('iframe');f.style.cssText='position:fixed;left:-9999px;width:1200px;height:800px';f.src=u;document.body.appendChild(f);let n=0,last=-1;const t=setInterval(()=>{n++;let r=[];try{r=[...f.contentDocument.querySelectorAll('tr')].map(tr=>[tr.textContent,[...tr.querySelectorAll('input')].slice(0,2).map(i=>i.value)]).filter(x=>x[1].length==2&&x[1].every(v=>/^-?\\d+$/.test(v))&&!/Total/i.test(x[0])).map(x=>x[1].map(Number));}catch(e){}const done=(r.length>2&&r.length===last)||n>60;last=r.length;if(done){clearInterval(t);setTimeout(()=>f.remove(),0);res(r);}},500);});
const rows={};for(const [id,name,u] of C.q){b.textContent='Kota okunuyor: '+name+'…';rows[id]=await read(u);if(!rows[id].length){b.style.background='#dc2626';b.textContent=name+' okunamadı. iField oturumu açık mı?';return;}}
b.textContent='Kota sitesine gönderiliyor…';window.open(C.u+'#ifield='+encodeURIComponent(JSON.stringify({p:C.p,rows})),'_blank');setTimeout(()=>b.remove(),3000);})();`;
  return 'javascript:' + encodeURIComponent(js.replace(/\n/g, ''));
}

/** iField'dan gelen #ifield=… verisini yükler (yer imi bu sayfayı böyle açar). */
async function syncFromHash(): Promise<string | null> {
  if (typeof window === 'undefined' || !window.location.hash.startsWith('#ifield=')) return null;
  const raw = window.location.hash.slice('#ifield='.length);
  window.history.replaceState(null, '', window.location.pathname);
  try {
    const data = JSON.parse(decodeURIComponent(raw)) as { p: string; rows: Record<string, [number, number][]> };
    const r = await post({ action: 'ifieldSync', projectId: data.p, rows: data.rows });
    if (!r.success) return `iField'dan yenilenemedi: ${r.error || 'hata'}`;
    return `iField'dan yenilendi: ${(r.summary || []).map(x => `${x.name} ${x.rem} kaldı`).join(', ')}`;
  } catch {
    return "iField verisi okunamadı";
  }
}

const EXAMPLE = `@ROTASYON: F-M=75, M-F=90
CİNSİYET
Kadın	33	55
Erkek	42	35
YAŞ
15-24	4	2
25-34	24	29`;

export default function KotaAdminView() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/kota/yonetim', { cache: 'no-store', headers: authHeaders() });
      if (res.status === 401) { setDenied(true); return; }
      const json = await res.json();
      if (!json.success) { setError(json.error); return; }
      setItems(json.data);
      setError(null);
    } catch {
      setError('Bağlantı yok');
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(async () => {
      const m = await syncFromHash();
      if (m) setSyncMsg(m);
      load();
    }, 0);
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [load]);

  if (denied) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 text-center">
        <div className="space-y-3">
          <h1 className="text-lg font-bold">Kota yönetimi</h1>
          <p className="text-gray-600">Bu sayfa yalnızca yönetici linkiyle (…/yonetim?anahtar=…) açılır.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl w-full mx-auto px-3 sm:px-6 py-6 space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Kota Takip — Yönetim</h1>
          <p className="text-sm text-gray-600">SPV linkleri {BASE_URL}/k/… adresinden açılır, giriş gerekmez.</p>
        </div>
      </header>
      {syncMsg && <p className={`rounded-lg px-3 py-2 border ${syncMsg.startsWith("iField'dan yenilendi") ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{syncMsg}</p>}
      {error && <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      {!items && !error && <p className="text-gray-500">Yükleniyor…</p>}
      {items?.map(it => <ProjectCard key={it.state.project.id} item={it} reload={load} />)}
      <NewProject reload={load} />
    </main>
  );
}

function TextBox({ value, onChange, rows = 14 }: { value: string; onChange: (v: string) => void; rows?: number }) {
  const parsed = value.trim() ? parseKotaText(value) : null;
  return (
    <div className="space-y-1">
      <textarea
        value={value}
        onChange={e => onChange(e.target.value)}
        rows={rows}
        spellCheck={false}
        className="w-full font-mono text-xs border border-gray-300 rounded-lg p-2"
        placeholder={EXAMPLE}
      />
      {parsed?.error && <p className="text-xs text-red-700">{parsed.error}</p>}
      {parsed?.config && (
        <p className="text-xs text-green-700">
          {parsed.config.sections.length} bölüm, {parsed.config.sections.reduce((a, s) => a + s.options.length, 0)} satır okundu
          {parsed.config.splitTitle ? ` · ${parsed.config.splitTitle}: ${parsed.config.split.map(s => `${s.key} ${s.rem}`).join(', ')}` : ''}
        </p>
      )}
      <p className="text-[11px] text-gray-500">
        Biçim: sayı içermeyen satır bölüm başlığıdır; altındaki satırlar &quot;etiket + kalan&quot; (rotasyon varsa her rotasyon için bir sayı,
        &quot;@ROTASYON: F-M=75, M-F=90&quot; satırındaki sırayla). Eksi sayı fazla demektir. &quot;@NOT: …&quot; SPV ekranında not olarak görünür.
      </p>
    </div>
  );
}

function ProjectCard({ item, reload }: { item: Item; reload: () => void }) {
  const { state, tokens } = item;
  const [open, setOpen] = useState<'none' | 'kota' | 'kalan' | 'kayit' | 'ifield'>('none');
  const [text, setText] = useState('');
  const [perPoint, setPerPoint] = useState(false);
  const [pointTexts, setPointTexts] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmRegen, setConfirmRegen] = useState<string | null>(null);
  const [newPoint, setNewPoint] = useState('');
  const [copied, setCopied] = useState<string | null>(null);

  const run = async (body: unknown, ok: string) => {
    const r = await post(body);
    setMsg(r.success ? ok : r.error || 'Hata');
    if (r.success) reload();
    return r.success;
  };

  const copy = async (id: string, url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(id); setTimeout(() => setCopied(null), 1500); } catch {}
  };

  const exportExcel = async () => {
    const res = await fetch(`/api/kota/yonetim?proje=${encodeURIComponent(state.project.id)}&tum=1`, { cache: 'no-store', headers: authHeaders() });
    const json = await res.json();
    if (!json.success || !json.data?.[0]) { setMsg('Excel için veri alınamadı'); return; }
    const s: KotaState = json.data[0].state;
    const wb = XLSX.utils.book_new();
    const rows = s.entries.slice().reverse().map(e => {
      const row: Record<string, string> = {
        Tarih: fmtTr(e.createdAt),
        Nokta: e.pointName,
      };
      if (s.config.splitTitle) row[s.config.splitTitle] = e.split;
      for (const sec of s.config.sections) row[sec.title] = e.answers[sec.title] ?? '';
      row['Görüşmeci'] = e.interviewer ?? '';
      row['Durum'] = e.undoneAt ? `Geri alındı ${fmtTr(e.undoneAt)}` : e.counted ? 'Geçerli' : 'Önceki kota döneminde';
      return row;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Kayıtlar');
    const kalan: Record<string, string | number>[] = [];
    for (const sec of s.config.sections) {
      for (const o of sec.options) {
        const r = remainingOf(s, sec.title, o.label);
        const row: Record<string, string | number> = { Bölüm: sec.title, Kota: o.label };
        if (s.config.splitTitle) for (const sp of s.config.split) row[`Kalan ${sp.key}`] = r.per[sp.key];
        row['Kalan toplam'] = r.total;
        s.points.forEach((p, i) => { row[`${p.name} yaptı`] = s.doneBy[sec.title]?.[o.label]?.[i] ?? 0; });
        kalan.push(row);
      }
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(kalan), 'Kalan');
    const day = new Date().toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' }).replace(/\./g, '');
    XLSX.writeFile(wb, `${(s.project.code || s.project.name).replace(/[^\w-]+/g, '_')}_Kota_${day}.xlsx`);
  };

  return (
    <section className={`bg-white rounded-2xl border ${state.project.active ? 'border-gray-200' : 'border-gray-200 opacity-70'} p-4 space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{state.project.name} {state.project.code && <span className="text-gray-500 font-normal">({state.project.code})</span>}</h2>
          <p className="text-sm text-gray-600">
            Kota yüklendi: {fmtTr(state.project.baselineAt)} · toplam kalan <b>{totalRemaining(state)}</b>
            {state.points.map(p => <span key={p.id}> · {p.name} <b>{p.done}</b> (bugün {p.today})</span>)}
            {!state.project.active && <b className="text-red-700"> · KAPALI</b>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => {
            setText(kotaToText(state.config, state.used, state.usedSplit));
            setPerPoint(!!state.pointQuota);
            setPointTexts(Object.fromEntries(state.points.map(p => {
              const pq = state.pointQuota?.[p.id];
              return [p.id, pq ? kotaToText(pq.config, pq.used, pq.usedSplit) : ''];
            })));
            setOpen(open === 'kota' ? 'none' : 'kota');
          }} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-semibold">Kalanı güncelle</button>
          {state.pointQuota && (
            <button onClick={() => setOpen(open === 'ifield' ? 'none' : 'ifield')} className="px-3 py-1.5 rounded-lg border border-blue-300 text-blue-700 text-sm font-semibold">iField&apos;dan yenile</button>
          )}
          <button onClick={() => setOpen(open === 'kalan' ? 'none' : 'kalan')} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm">Kalan kota</button>
          <button onClick={() => setOpen(open === 'kayit' ? 'none' : 'kayit')} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm">Kayıtlar</button>
          <button onClick={exportExcel} className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm">Excel indir</button>
          <button
            onClick={() => run({ action: 'setActive', projectId: state.project.id, active: !state.project.active }, state.project.active ? 'Proje kapatıldı' : 'Proje açıldı')}
            className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm"
          >{state.project.active ? 'Projeyi kapat' : 'Projeyi aç'}</button>
        </div>
      </div>

      <div className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
        {state.points.map(p => {
          const url = tokens[p.id] ? `${BASE_URL}/k/${tokens[p.id]}` : '';
          return (
            <div key={p.id} className="px-3 py-2 flex flex-wrap items-center gap-2 text-sm">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: p.color }} />
              <b className="w-28">{p.name}</b>
              <code className="flex-1 min-w-[12rem] break-all text-xs bg-gray-50 rounded px-2 py-1">{url}</code>
              <button onClick={() => copy(p.id, url)} className="px-2 py-1 rounded border border-gray-300 text-xs">{copied === p.id ? 'Kopyalandı' : 'Kopyala'}</button>
              <a href={tokens[p.id] ? `/k/${tokens[p.id]}` : '#'} target="_blank" rel="noreferrer" className="px-2 py-1 rounded border border-gray-300 text-xs">Aç</a>
              {confirmRegen === p.id ? (
                <>
                  <span className="text-xs text-red-700">Eski link çalışmaz olur.</span>
                  <button onClick={async () => { await run({ action: 'regenToken', pointId: p.id }, `${p.name} için yeni link üretildi`); setConfirmRegen(null); }} className="px-2 py-1 rounded bg-red-600 text-white text-xs">Evet, yenile</button>
                  <button onClick={() => setConfirmRegen(null)} className="px-2 py-1 rounded border border-gray-300 text-xs">Vazgeç</button>
                </>
              ) : (
                <button onClick={() => setConfirmRegen(p.id)} className="px-2 py-1 rounded border border-red-300 text-red-700 text-xs">Linki yenile</button>
              )}
            </div>
          );
        })}
        <div className="px-3 py-2 flex gap-2 text-sm">
          <input value={newPoint} onChange={e => setNewPoint(e.target.value)} placeholder="Yeni nokta adı" className="border border-gray-300 rounded px-2 py-1 text-sm" />
          <button
            onClick={async () => { if (await run({ action: 'addPoint', projectId: state.project.id, name: newPoint }, 'Nokta eklendi')) setNewPoint(''); }}
            className="px-2 py-1 rounded border border-gray-300 text-xs"
          >Nokta ekle</button>
        </div>
      </div>

      {msg && <p className="text-sm text-gray-700 bg-gray-50 rounded-lg px-3 py-2">{msg}</p>}

      {open === 'kota' && (
        <div className="space-y-2">
          <p className="text-sm text-gray-700">
            iField&apos;daki <b>şu anki kalanı</b> yazın. Kaydedince SPV ekranları bu sayıdan başlar; bundan önceki kayıtlar artık kalandan düşmez
            (iField zaten saymıştır). Kutu, sitedeki şu anki kalanla dolu açılır.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={perPoint} onChange={e => setPerPoint(e.target.checked)} />
            Nokta bazlı kota (her nokta kendi kalanından düşer)
          </label>
          {perPoint ? (
            <div className="grid lg:grid-cols-2 gap-3">
              {state.points.map(p => (
                <div key={p.id}>
                  <h4 className="text-sm font-bold mb-1" style={{ color: p.color }}>{p.name} kalanı</h4>
                  <TextBox value={pointTexts[p.id] ?? ''} onChange={v => setPointTexts(t => ({ ...t, [p.id]: v }))} />
                </div>
              ))}
            </div>
          ) : (
            <TextBox value={text} onChange={setText} />
          )}
          <button
            onClick={async () => {
              const body = perPoint
                ? { action: 'baseline', projectId: state.project.id, pointTexts }
                : { action: 'baseline', projectId: state.project.id, text };
              if (await run(body, 'Kalan kota güncellendi')) setOpen('none');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
          >Kaydet ve yayınla</button>
        </div>
      )}
      {open === 'ifield' && <IfieldPanel state={state} ifield={item.ifield ?? null} run={run} />}
      {open === 'kalan' && (state.pointQuota ? (
        <div className="grid lg:grid-cols-2 gap-4">
          {state.points.map(p => (
            <div key={p.id}>
              <h4 className="font-bold mb-2" style={{ color: p.color }}>{p.name} — kalan {totalRemaining(viewForPoint(state, p.id))}</h4>
              <KotaBoard state={viewForPoint(state, p.id)} />
            </div>
          ))}
        </div>
      ) : <KotaBoard state={state} />)}
      {open === 'kayit' && (
        <EntryList
          state={state}
          canUndo={() => true}
          onUndo={(e, restore) => run({ action: 'undo', entryId: e.id, restore }, `${restore ? 'Geri getirildi' : 'Geri alındı'}: ${entrySummary(state, e)}`)}
        />
      )}
    </section>
  );
}

function IfieldPanel({ state, ifield, run }: {
  state: KotaState;
  ifield: KotaIfield | null;
  run: (body: unknown, ok: string) => Promise<boolean>;
}) {
  const [f, setF] = useState<KotaIfield>(ifield ?? { clientId: '', formId: '', quotas: {} });
  const [edit, setEdit] = useState(!ifield);
  const link = useRef<HTMLAnchorElement>(null);
  const ready = !!ifield && state.points.every(p => ifield.quotas[p.id]);
  const code = ready ? bookmarkletCode(state.project.id, ifield!, state.points) : '';
  // React javascript: adreslerini engellediği için yer imi adresi elle verilir
  useEffect(() => { if (link.current && code) link.current.setAttribute('href', code); }, [code]);
  const inp = 'border border-gray-300 rounded px-2 py-1 text-sm w-32';

  return (
    <div className="space-y-3 text-sm">
      {ready && !edit && (
        <div className="space-y-2">
          <p>
            <b>1.</b> Aşağıdaki mavi düğmeyi tutup tarayıcının yer imleri çubuğuna sürükleyin (bir kez yapılır).<br />
            <b>2.</b> Ne zaman yenilemek isterseniz iField&apos;ı açın (giriş yapılmış olsun) ve bu yer imine tıklayın.
            Noktaların kota yapısı okunur, bu sayfa yeni sekmede açılır ve kalan kendiliğinden yüklenir.
          </p>
          <a ref={link} onClick={e => e.preventDefault()} className="inline-block px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-grab">
            Kota yenile: {state.project.code || state.project.name}
          </a>
          <p className="text-gray-600">
            Kalan = her noktanın iField&apos;daki kendi hedefi − kendi yapılanı. Bir noktanın fazlası diğer noktanın aynı satırından düşülür.
            Yenileyince o ana kadar sitede girilen kayıtlar kalandan düşmez, çünkü iField onları zaten saymıştır.
          </p>
          <button onClick={() => setEdit(true)} className="px-2 py-1 rounded border border-gray-300 text-xs">iField bağlantısını değiştir</button>
        </div>
      )}
      {(edit || !ready) && (
        <div className="space-y-2">
          <p className="text-gray-700">
            iField kota raporunda her örnek noktanın büyütecine tıklayınca açılan adresteki sayıları girin:
            <code className="bg-gray-50 px-1">clientid</code>, <code className="bg-gray-50 px-1">fid</code> ve her noktanın <code className="bg-gray-50 px-1">quotaid</code>&apos;si.
          </p>
          <div className="flex flex-wrap gap-3 items-center">
            <label>clientid <input className={inp} value={f.clientId} onChange={e => setF({ ...f, clientId: e.target.value })} /></label>
            <label>fid <input className={inp} value={f.formId} onChange={e => setF({ ...f, formId: e.target.value })} /></label>
            {state.points.map(p => (
              <label key={p.id}>{p.name} quotaid <input className={inp} value={f.quotas[p.id] ?? ''} onChange={e => setF({ ...f, quotas: { ...f.quotas, [p.id]: e.target.value } })} /></label>
            ))}
          </div>
          <button
            onClick={async () => { if (await run({ action: 'ifieldSettings', projectId: state.project.id, ifield: f }, 'iField bağlantısı kaydedildi')) setEdit(false); }}
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold"
          >Kaydet</button>
        </div>
      )}
    </div>
  );
}

function NewProject({ reload }: { reload: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [points, setPoints] = useState('');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  if (!open) {
    return <button onClick={() => setOpen(true)} className="px-4 py-2 rounded-lg border-2 border-dashed border-gray-300 text-gray-700 font-semibold w-full">+ Yeni proje</button>;
  }
  return (
    <section className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <h2 className="text-lg font-bold">Yeni kota projesi</h2>
      <div className="grid sm:grid-cols-3 gap-2">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Proje adı (ör. Çikolata Gofret PT)" className="border border-gray-300 rounded-lg px-3 py-2" />
        <input value={code} onChange={e => setCode(e.target.value)} placeholder="Kod (ör. IFFM5015)" className="border border-gray-300 rounded-lg px-3 py-2" />
        <input value={points} onChange={e => setPoints(e.target.value)} placeholder="Noktalar, virgülle (Şirinevler, Kadıköy)" className="border border-gray-300 rounded-lg px-3 py-2" />
      </div>
      <TextBox value={text} onChange={setText} />
      {msg && <p className="text-sm text-red-700">{msg}</p>}
      <div className="flex gap-2">
        <button
          onClick={async () => {
            const r = await post({ action: 'create', name, code, points: points.split(','), text });
            if (r.success) { setOpen(false); setName(''); setCode(''); setPoints(''); setText(''); setMsg(null); reload(); }
            else setMsg(r.error || 'Hata');
          }}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
        >Oluştur</button>
        <button onClick={() => setOpen(false)} className="px-4 py-2 rounded-lg border border-gray-300">Vazgeç</button>
      </div>
    </section>
  );
}
