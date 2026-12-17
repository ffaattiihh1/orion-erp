'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { ALL_FIELDS, Application, STATUSES, Status } from '@/lib/basvuru-shared';

const KEY_STORE = 'basvuru_yonetim_anahtar';

/** Yönetici anahtarı: linkteki ?anahtar=… bir kez okunur, tarayıcıda saklanır, adres çubuğundan silinir. */
function readKey(): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get('anahtar');
  if (fromUrl) {
    try { localStorage.setItem(KEY_STORE, fromUrl); } catch {}
    url.searchParams.delete('anahtar');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    return fromUrl;
  }
  try { return localStorage.getItem(KEY_STORE) || ''; } catch { return ''; }
}

const STATUS_COLOR: Record<Status, string> = {
  Yeni: 'bg-blue-100 text-blue-800',
  'Arandı': 'bg-amber-100 text-amber-800',
  Uygun: 'bg-emerald-100 text-emerald-800',
  Yedek: 'bg-violet-100 text-violet-800',
  Elendi: 'bg-gray-200 text-gray-600',
};

const s = (v: unknown) => (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '');
const fmt = (iso: string) => new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const age = (d: string) => {
  const b = new Date(d); if (isNaN(+b)) return '';
  const n = new Date(); let y = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) y--;
  return String(y);
};
const waLink = (tel: string) => {
  let d = tel.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '90' + d.slice(1);
  else if (d.length === 10) d = '90' + d;
  return `https://wa.me/${d}`;
};

export default function BasvuruAdminView() {
  const [key, setKey] = useState('');
  const [list, setList] = useState<Application[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fCity, setFCity] = useState('');
  const [fOcak, setFOcak] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const headers = useCallback((): Record<string, string> => (key ? { 'x-kota-anahtar': key } : {}), [key]);

  const load = useCallback(async (k: string) => {
    try {
      const res = await fetch('/api/basvuru/yonetim', { cache: 'no-store', headers: k ? { 'x-kota-anahtar': k } : {} });
      const json = await res.json();
      if (!json.success) { setErr(json.error || 'Açılamadı'); return; }
      setList(json.data); setErr(null);
    } catch { setErr('Bağlantı hatası'); }
  }, []);

  useEffect(() => {
    const k = readKey();
    const t = setTimeout(() => { setKey(k); load(k); }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const post = async (body: object) => {
    const res = await fetch('/api/basvuru/yonetim', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers() }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!json.success) alert(json.error || 'Kaydedilemedi');
    await load(key);
  };

  const cities = useMemo(() => Array.from(new Set((list || []).map(x => s(x.answers.sehir)).filter(Boolean))).sort(), [list]);

  const shown = useMemo(() => (list || []).filter(x => {
    if (fStatus && x.status !== fStatus) return false;
    if (fCity && s(x.answers.sehir) !== fCity) return false;
    if (fOcak && !s(x.answers.ocak).startsWith('Evet')) return false;
    if (q) {
      const hay = Object.values(x.answers).map(s).join(' ').toLocaleLowerCase('tr') + ' ' + x.note.toLocaleLowerCase('tr');
      if (!hay.includes(q.toLocaleLowerCase('tr'))) return false;
    }
    return true;
  }), [list, fStatus, fCity, fOcak, q]);

  const exportXlsx = () => {
    const rows = shown.map(x => {
      const r: Record<string, string> = { 'Başvuru tarihi': fmt(x.createdAt), Durum: x.status, Not: x.note, 'Yaş': age(s(x.answers.dogumTarihi)) };
      for (const f of ALL_FIELDS) r[f.label.length > 60 ? f.key : f.label] = s(x.answers[f.key]);
      return r;
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Başvurular');
    XLSX.writeFile(wb, `Orion_KKTC_Basvurular_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  if (err) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-sm text-center space-y-2">
          <h1 className="text-xl font-bold">Başvuru yönetimi</h1>
          <p className="text-gray-600">{err === 'Yalnızca yönetici' ? 'Bu sayfa yalnızca yönetici linkiyle (…/yonetim?anahtar=…) açılır.' : err}</p>
        </div>
      </main>
    );
  }
  if (!list) return <main className="p-6 text-gray-500">Yükleniyor…</main>;

  const count = (st: Status) => list.filter(x => x.status === st).length;

  return (
    <main className="max-w-6xl mx-auto p-4 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-bold">KKTC saha ekibi başvuruları</h1>
          <p className="text-sm text-gray-500">
            Toplam {list.length} · {STATUSES.map(st => `${st} ${count(st)}`).join(' · ')}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <button onClick={() => load(key)} className="px-3 py-2 rounded-lg border bg-white text-sm">Yenile</button>
          <button onClick={exportXlsx} className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium">Excel indir</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center bg-white border rounded-xl p-3">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Ara (ad, telefon, okul…)" className="border rounded-lg px-3 py-2 text-sm flex-1 min-w-48" />
        <select value={fStatus} onChange={e => setFStatus(e.target.value)} className="border rounded-lg px-3 py-2 text-sm">
          <option value="">Tüm durumlar</option>
          {STATUSES.map(st => <option key={st}>{st}</option>)}
        </select>
        <select value={fCity} onChange={e => setFCity(e.target.value)} className="border rounded-lg px-3 py-2 text-sm">
          <option value="">Tüm şehirler</option>
          {cities.map(c => <option key={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fOcak} onChange={e => setFOcak(e.target.checked)} /> Ocak tamamında uygun</label>
        <span className="text-sm text-gray-500">{shown.length} kişi</span>
      </div>

      <div className="space-y-2">
        {shown.map(x => {
          const A = x.answers;
          const isOpen = open === x.id;
          return (
            <div key={x.id} className="bg-white border rounded-xl">
              <button className="w-full text-left p-3 flex flex-wrap gap-x-4 gap-y-1 items-center" onClick={() => setOpen(isOpen ? null : x.id)}>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLOR[x.status]}`}>{x.status}</span>
                <span className="font-semibold">{s(A.adSoyad)}</span>
                <span className="text-sm text-gray-600">{age(s(A.dogumTarihi))} yaş · {s(A.cinsiyet)} · {s(A.sehir)}</span>
                <span className="text-sm text-gray-600">{s(A.calismaSekli).split(' (')[0]}</span>
                <span className={`text-sm ${s(A.ocak).startsWith('Evet') ? 'text-emerald-700' : 'text-red-600 font-medium'}`}>Ocak: {s(A.ocak).startsWith('Evet') ? 'var' : 'yok'}</span>
                <span className="text-sm text-gray-600">İng: {s(A.ingilizce).split(' (')[0]}</span>
                {s(A.arkadaslar) && <span className="text-sm text-indigo-700">👥 {s(A.arkadaslar)}</span>}
                <span className="ml-auto text-xs text-gray-400">{fmt(x.createdAt)}</span>
              </button>
              {isOpen && (
                <div className="border-t p-3 space-y-3">
                  <div className="flex flex-wrap gap-2 items-center">
                    <a href={waLink(s(A.telefon))} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-lg bg-green-600 text-white text-sm">WhatsApp: {s(A.telefon)}</a>
                    <select value={x.status} onChange={e => post({ action: 'update', id: x.id, status: e.target.value })} className="border rounded-lg px-2 py-1.5 text-sm">
                      {STATUSES.map(st => <option key={st}>{st}</option>)}
                    </select>
                    <NoteBox initial={x.note} onSave={note => post({ action: 'update', id: x.id, note })} />
                    <button onClick={() => { if (confirm(`${s(A.adSoyad)} başvurusu kalıcı olarak silinsin mi?`)) post({ action: 'delete', id: x.id }); }}
                      className="ml-auto text-xs text-red-600 underline">Başvuruyu sil</button>
                  </div>
                  <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                    {ALL_FIELDS.filter(f => f.kind !== 'consent').map(f => (
                      <div key={f.key}>
                        <dt className="text-gray-500">{f.label}</dt>
                        <dd className="font-medium whitespace-pre-wrap">{s(A[f.key]) || '—'}</dd>
                      </div>
                    ))}
                    <div>
                      <dt className="text-gray-500">Onaylar</dt>
                      <dd className="font-medium">KVKK, gizlilik, etik, beyan: {['kvkk', 'gizlilik', 'etik', 'beyan'].every(k => A[k] === 'evet') ? 'hepsi onaylı' : 'eksik'}</dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          );
        })}
        {shown.length === 0 && <p className="text-gray-500 text-sm p-4">Başvuru yok.</p>}
      </div>
    </main>
  );
}

function NoteBox({ initial, onSave }: { initial: string; onSave: (n: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <span className="flex gap-1 flex-1 min-w-60">
      <input value={v} onChange={e => setV(e.target.value)} placeholder="Not (ör. arandı, perşembe eğitime gelecek)" className="border rounded-lg px-2 py-1.5 text-sm flex-1" />
      {v !== initial && <button onClick={() => onSave(v)} className="px-2 py-1.5 rounded-lg bg-indigo-600 text-white text-sm">Kaydet</button>}
    </span>
  );
}
