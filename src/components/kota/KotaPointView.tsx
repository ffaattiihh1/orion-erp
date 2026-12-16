'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KotaEntry, KotaState, NO_SPLIT, fmtTr, viewForPoint } from '@/lib/kota-shared';
import { EntryList, KotaBoard, remainingOf, splitRemaining, totalRemaining } from './KotaBoard';

const POLL_MS = 8000;

export default function KotaPointView({ token }: { token: string }) {
  const [state, setState] = useState<KotaState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [split, setSplit] = useState<string>('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [interviewer, setInterviewer] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fullWarn, setFullWarn] = useState<string[] | null>(null);
  const [flash, setFlash] = useState<{ id: string; at: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<'kayit' | 'kota' | 'liste'>('kayit');
  const formTop = useRef<HTMLDivElement>(null);
  const api = `/api/kota/k/${encodeURIComponent(token)}`;

  const load = useCallback(async () => {
    try {
      const res = await fetch(api, { cache: 'no-store' });
      const json = await res.json();
      if (!json.success) { setLoadError(json.error || 'Açılamadı'); return; }
      setState(json.data);
      setLoadError(null);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [api]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, POLL_MS);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(first); clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  if (loadError) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 text-center">
        <div className="space-y-2">
          <h1 className="text-lg font-bold">Kota sayfası açılamadı</h1>
          <p className="text-gray-600">{loadError}. Yeni linki Orion Araştırma&apos;dan isteyin.</p>
        </div>
      </main>
    );
  }
  if (!state) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
      </main>
    );
  }

  const me = state.me!;
  const perPoint = !!state.pointQuota;
  const mine = viewForPoint(state, me.pointId);   // nokta bazlı kotada kendi payı, değilse ortak kalan
  const cfg = mine.config;
  const hasSplit = !!cfg.splitTitle;
  const mePoint = state.points.find(p => p.id === me.pointId);
  const effSplit = hasSplit ? split : NO_SPLIT;
  const missing = [
    ...(hasSplit && !split ? [cfg.splitTitle!] : []),
    ...cfg.sections.filter(s => !answers[s.title]).map(s => s.title),
  ];

  const resetForm = () => { setSplit(''); setAnswers({}); setInterviewer(''); setFullWarn(null); setFormError(null); };

  const save = async (force = false) => {
    if (missing.length) { setFormError(`Seçilmedi: ${missing.join(', ')}`); return; }
    setSaving(true); setFormError(null);
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ split: effSplit, answers, interviewer, force }),
      });
      const json = await res.json();
      if (json.success) {
        setFlash({ id: json.id, at: new Date().toISOString() });
        resetForm();
        await load();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (json.full) {
        setFullWarn(json.full);
      } else {
        setFormError(json.error || 'Kaydedilemedi');
      }
    } catch {
      setFormError('İnternet yok, kaydedilemedi. Bağlantı gelince tekrar "Kaydet"e basın.');
    } finally {
      setSaving(false);
    }
  };

  const undo = async (e: KotaEntry | { id: string }, restore: boolean) => {
    setBusyId(e.id);
    try {
      const res = await fetch(`${api}/geri-al`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: e.id, restore }),
      });
      const json = await res.json();
      if (!json.success) setFormError(json.error || 'Geri alınamadı');
      if (flash?.id === e.id) setFlash(null);
      await load();
    } catch {
      setFormError('İnternet yok, geri alınamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const fix = async (e: KotaEntry) => {
    await undo(e, false);
    setSplit(e.split === NO_SPLIT ? '' : e.split);
    setAnswers({ ...e.answers });
    setInterviewer(e.interviewer || '');
    setTab('kayit');
    setTimeout(() => formTop.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  const optLeft = (section: string, label: string) => {
    const r = remainingOf(mine, section, label);
    return hasSplit && split ? r.per[split] : r.total;
  };

  return (
    <main className="max-w-2xl w-full mx-auto px-3 pt-3 pb-24">
      <header className="mb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold leading-tight">{state.project.name}</h1>
            <p className="text-sm text-gray-600">
              <span className="inline-block w-2.5 h-2.5 rounded-full mr-1 align-middle" style={{ background: mePoint?.color }} />
              {me.pointName} · kota {fmtTr(state.project.baselineAt)} itibarıyla
            </p>
          </div>
          <span className={`text-[11px] px-2 py-0.5 rounded-full shrink-0 ${offline ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
            {offline ? 'Bağlantı yok' : 'Canlı'}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="bg-white rounded-xl border border-gray-200 py-2">
            <div className="text-2xl font-bold">{totalRemaining(mine)}</div>
            <div className="text-[11px] text-gray-500">{perPoint ? 'sizin kalanınız' : 'toplam kalan'}</div>
          </div>
          {state.points.slice(0, 2).map(p => (
            <div key={p.id} className="bg-white rounded-xl border border-gray-200 py-2" style={{ borderTop: `3px solid ${p.color}` }}>
              <div className="text-2xl font-bold">{p.today}</div>
              <div className="text-[11px] text-gray-500 truncate px-1">{p.name}{p.id === me.pointId ? ' (siz)' : ''}</div>
              <div className="text-[10px] text-gray-400">bugün yapılan</div>
            </div>
          ))}
        </div>
        {state.points.length > 2 && (
          <p className="text-xs text-gray-600 mt-1">
            {state.points.slice(2).map(p => `${p.name}: ${p.today} (bugün)`).join(' · ')}
          </p>
        )}
        {perPoint && (
          <p className="text-xs text-gray-600 mt-1">
            Her noktanın kendi kotası var. İki noktanın toplam kalanı: {totalRemaining(state)}
            {state.points.filter(p => p.id !== me.pointId).map(p => ` · ${p.name} kalan: ${totalRemaining(viewForPoint(state, p.id))}`).join('')}
          </p>
        )}
        {state.project.note && <p className="mt-2 text-sm bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{state.project.note}</p>}
        {!state.project.active && (
          <p className="mt-2 text-sm bg-red-50 border border-red-200 text-red-800 rounded-lg px-3 py-2">Bu proje kapatıldı, yeni kayıt alınmıyor.</p>
        )}
        {flash && (
          <div className="mt-2 flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm">
            <span>Kaydedildi ({fmtTr(flash.at, false)}).</span>
            <button onClick={() => undo({ id: flash.id }, false)} className="text-red-700 font-semibold">Geri al</button>
          </div>
        )}
      </header>

      <nav className="sticky top-0 z-10 bg-gray-50 py-1 mb-2 grid grid-cols-3 gap-1">
        {([['kayit', 'Yeni kayıt'], ['kota', 'Kalan kota'], ['liste', 'Kayıtlar']] as const).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`py-2 px-1 rounded-lg text-sm font-semibold whitespace-nowrap ${tab === k ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200'}`}
          >{l}</button>
        ))}
      </nav>

      {tab === 'kayit' && (
        <div ref={formTop} className="space-y-3">
          {hasSplit && (
            <section className="bg-white rounded-xl border border-gray-200 p-3">
              <h3 className="text-sm font-bold mb-2">{cfg.splitTitle}</h3>
              <div className="grid grid-cols-2 gap-2">
                {cfg.split.map(s => {
                  const left = splitRemaining(mine, s.key);
                  const sel = split === s.key;
                  return (
                    <button
                      key={s.key}
                      onClick={() => { setSplit(s.key); setFullWarn(null); }}
                      className={`rounded-lg border-2 px-2 py-2 text-left ${sel ? 'border-gray-900 bg-gray-900 text-white' : left <= 0 ? 'border-red-200 bg-red-50' : 'border-gray-200'}`}
                    >
                      <div className="font-semibold">{s.key}</div>
                      <div className={`text-xs ${sel ? 'text-gray-200' : left <= 0 ? 'text-red-600 font-semibold' : 'text-gray-500'}`}>
                        {left <= 0 ? 'DOLU' : `${left} kaldı`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          {cfg.sections.map(sec => (
            <section key={sec.title} className="bg-white rounded-xl border border-gray-200 p-3">
              <h3 className="text-sm font-bold mb-2">{sec.title}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {sec.options.map(o => {
                  const left = optLeft(sec.title, o.label);
                  const sel = answers[sec.title] === o.label;
                  return (
                    <button
                      key={o.label}
                      onClick={() => { setAnswers(a => ({ ...a, [sec.title]: o.label })); setFullWarn(null); }}
                      className={`rounded-lg border-2 px-2 py-2 text-left ${sel ? 'border-gray-900 bg-gray-900 text-white' : left <= 0 ? 'border-red-200 bg-red-50' : 'border-gray-200'}`}
                    >
                      <div className="font-semibold text-sm leading-tight">{o.label}</div>
                      <div className={`text-xs ${sel ? 'text-gray-200' : left <= 0 ? 'text-red-600 font-semibold' : 'text-gray-500'}`}>
                        {left <= 0 ? (left < 0 ? `DOLU (+${-left})` : 'DOLU') : `${left} kaldı`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <section className="bg-white rounded-xl border border-gray-200 p-3">
            <label className="text-sm font-bold block mb-1" htmlFor="kota-interviewer">Görüşmeci adı (isteğe bağlı)</label>
            <input
              id="kota-interviewer"
              value={interviewer}
              onChange={e => setInterviewer(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2"
              maxLength={80}
              autoComplete="off"
            />
          </section>

          {formError && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{formError}</p>}
          {fullWarn && (
            <div className="text-sm bg-red-50 border border-red-300 rounded-lg px-3 py-2 space-y-2">
              <p><b>Dolu kota:</b> {fullWarn.join(', ')}. Bu anket kotaya fazla olarak yazılacak.</p>
              <div className="flex gap-2">
                <button onClick={() => save(true)} disabled={saving} className="px-3 py-2 rounded-lg bg-red-600 text-white font-semibold">Yine de kaydet</button>
                <button onClick={() => setFullWarn(null)} className="px-3 py-2 rounded-lg border border-gray-300">Vazgeç</button>
              </div>
            </div>
          )}

          <div className="fixed bottom-0 inset-x-0 bg-white/95 border-t border-gray-200 p-3">
            <div className="max-w-2xl mx-auto flex gap-2">
              <button onClick={resetForm} className="px-4 py-3 rounded-xl border border-gray-300 font-semibold">Temizle</button>
              <button
                onClick={() => save(false)}
                disabled={saving || !state.project.active}
                className={`flex-1 py-3 rounded-xl font-bold text-white ${missing.length ? 'bg-gray-400' : 'bg-blue-600'} disabled:opacity-60`}
              >
                {saving ? 'Kaydediliyor…' : missing.length ? `Kaydet (${missing.length} eksik)` : 'Kaydet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'kota' && <KotaBoard state={mine} />}

      {tab === 'liste' && (
        <div className="space-y-2">
          <p className="text-xs text-gray-500 px-1">
            Kendi kayıtlarınızı geri alabilirsiniz. &quot;Düzelt&quot; kaydı geri alıp seçimleri forma yükler.
          </p>
          <EntryList
            state={state}
            canUndo={e => e.pointId === me.pointId}
            onUndo={undo}
            onFix={fix}
            busyId={busyId}
          />
        </div>
      )}
    </main>
  );
}
