'use client';

import React, { useRef, useState } from 'react';
import { Answers, Field, KVKK_TEXT, OTHER, SECTIONS, validateFields } from '@/lib/basvuru-shared';

const NAVY = '#0b1530';

export default function BasvuruForm() {
  const [step, setStep] = useState(0);
  const [a, setA] = useState<Answers>({});
  const [otherText, setOtherText] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [web, setWeb] = useState('');
  const top = useRef<HTMLDivElement>(null);

  const section = SECTIONS[step];
  const last = step === SECTIONS.length - 1;

  /** "Diğer" seçilmişse metniyle birleştirilmiş cevaplar. */
  const merged = (): Answers => {
    const out: Answers = { ...a };
    for (const [k, v] of Object.entries(out)) {
      if (v === OTHER) out[k] = `${OTHER}: ${(otherText[k] || '').trim()}`;
    }
    return out;
  };

  const set = (k: string, v: string | string[]) => {
    setA(prev => ({ ...prev, [k]: v }));
    if (errors[k]) setErrors(prev => { const n = { ...prev }; delete n[k]; return n; });
  };

  const scrollTop = () => setTimeout(() => top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);

  const next = async () => {
    const errs = validateFields(section.fields, merged());
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = section.fields.find(f => errs[f.key]);
      if (first) document.getElementById(`f-${first.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!last) { setStep(step + 1); scrollTop(); return; }
    setSending(true);
    setSendError(null);
    try {
      const res = await fetch('/api/basvuru', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: merged(), web }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        if (json.errors) {
          setErrors(json.errors);
          const idx = SECTIONS.findIndex(s => s.fields.some(f => json.errors[f.key]));
          if (idx >= 0) { setStep(idx); scrollTop(); }
        }
        setSendError(json.error || 'Gönderilemedi, lütfen tekrar deneyin.');
        return;
      }
      setDone(true);
      scrollTop();
    } catch {
      setSendError('Bağlantı hatası. İnternetinizi kontrol edip tekrar deneyin.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#eef1f7] text-slate-900" style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
      <header className="relative overflow-hidden" style={{ background: `radial-gradient(1200px 400px at 80% -10%, #2a3a7a 0%, ${NAVY} 55%)` }}>
        <Stars />
        <div className="relative max-w-2xl mx-auto px-5 pt-8 pb-24 text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/orion-logo-white.png" alt="Orion Araştırma" className="h-14 w-auto" />
          <p className="mt-8 text-xs tracking-[0.2em] uppercase text-indigo-200">Saha ekibi başvurusu · KKTC</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-bold leading-tight" style={{ fontFamily: 'var(--font-grotesk), var(--font-inter), sans-serif' }}>
            Anketör / Saha Ekip Arkadaşı
          </h1>
          <p className="mt-3 text-indigo-100/90 max-w-lg">
            Aralık sonunda KKTC genelinde başlayacak tüketici araştırması projemiz için saha ekibimizi kuruyoruz.
            Formu doldurmanız yaklaşık 5 dakika sürer.
          </p>
        </div>
      </header>

      <main ref={top} className="relative max-w-2xl mx-auto px-4 -mt-16 pb-16 scroll-mt-4">
        {done ? (
          <div className="bg-white rounded-2xl shadow-xl shadow-slate-900/5 p-8 text-center">
            <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl">✓</div>
            <h2 className="mt-4 text-2xl font-bold" style={{ fontFamily: 'var(--font-grotesk), sans-serif' }}>Başvurunuz bize ulaştı</h2>
            <p className="mt-3 text-slate-600">
              İlginiz için teşekkür ederiz. Başvurunuzu değerlendirdikten sonra WhatsApp üzerinden sizinle iletişime geçeceğiz.
            </p>
            <p className="mt-6 text-sm text-slate-500">Orion Araştırma</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl shadow-xl shadow-slate-900/5 overflow-hidden">
            <div className="px-6 pt-6">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Adım {step + 1} / {SECTIONS.length}</span>
                <span>{section.title}</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-all duration-500"
                  style={{ width: `${((step + 1) / SECTIONS.length) * 100}%` }} />
              </div>
              <h2 className="mt-6 text-xl font-bold" style={{ fontFamily: 'var(--font-grotesk), sans-serif' }}>{section.title}</h2>
              {step === 0 && (
                <p className="mt-1 text-sm text-slate-500">
                  Arkadaşlarınızla birlikte başvuruyorsanız her kişinin formu ayrı ayrı doldurması gerekir.
                </p>
              )}
            </div>

            <div className="px-6 py-5 space-y-6">
              {last && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 max-h-56 overflow-y-auto text-sm text-slate-600 space-y-2">
                  <p className="font-semibold text-slate-800">Kişisel verilerin korunması hakkında aydınlatma metni</p>
                  {KVKK_TEXT.map((t, i) => <p key={i}>{t}</p>)}
                </div>
              )}
              {section.fields.map(f => (
                <FieldView key={f.key} f={f} value={a[f.key]} other={otherText[f.key] || ''} error={errors[f.key]}
                  onChange={v => set(f.key, v)}
                  onOther={t => { setOtherText(p => ({ ...p, [f.key]: t })); if (errors[f.key]) setErrors(p => { const n = { ...p }; delete n[f.key]; return n; }); }} />
              ))}
              <input type="text" tabIndex={-1} autoComplete="off" value={web} onChange={e => setWeb(e.target.value)}
                className="absolute -left-[9999px] w-px h-px opacity-0" aria-hidden="true" name="web" />
            </div>

            {sendError && <p className="mx-6 mb-4 rounded-lg bg-red-50 text-red-700 text-sm px-4 py-3">{sendError}</p>}

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center gap-3">
              {step > 0 && (
                <button type="button" onClick={() => { setStep(step - 1); setErrors({}); scrollTop(); }}
                  className="px-5 py-3 rounded-xl text-slate-700 font-medium hover:bg-slate-200/60">
                  Geri
                </button>
              )}
              <button type="button" onClick={next} disabled={sending}
                className="ml-auto px-7 py-3 rounded-xl text-white font-semibold shadow-lg shadow-indigo-900/20 disabled:opacity-60"
                style={{ background: `linear-gradient(135deg, #3b4ba8, ${NAVY})` }}>
                {sending ? 'Gönderiliyor…' : last ? 'Başvuruyu gönder' : 'Devam'}
              </button>
            </div>
          </div>
        )}
        <p className="mt-6 text-center text-xs text-slate-500">
          © Orion Araştırma · <a className="underline" href="https://orionarastirma.com" target="_blank" rel="noreferrer">orionarastirma.com</a>
        </p>
      </main>
    </div>
  );
}

function FieldView({ f, value, other, error, onChange, onOther }: {
  f: Field; value: string | string[] | undefined; other: string; error?: string;
  onChange: (v: string | string[]) => void; onOther: (t: string) => void;
}) {
  const v = typeof value === 'string' ? value : '';
  const arr = Array.isArray(value) ? value : [];
  const base = 'w-full rounded-xl border px-4 py-3 outline-none transition focus:ring-4 focus:ring-indigo-100 focus:border-indigo-500';
  const border = error ? 'border-red-400 bg-red-50/40' : 'border-slate-300 bg-white';

  if (f.kind === 'consent') {
    return (
      <div id={`f-${f.key}`}>
        <label className={`flex gap-3 items-start rounded-xl border p-4 cursor-pointer ${error ? 'border-red-400 bg-red-50/40' : v === 'evet' ? 'border-indigo-400 bg-indigo-50/50' : 'border-slate-200'}`}>
          <input type="checkbox" className="mt-1 w-5 h-5 accent-indigo-600 shrink-0" checked={v === 'evet'} onChange={e => onChange(e.target.checked ? 'evet' : '')} />
          <span className="text-sm text-slate-700">{f.label}{f.required && <span className="text-red-500"> *</span>}</span>
        </label>
        {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div id={`f-${f.key}`}>
      <label className="block font-medium text-slate-800" htmlFor={`i-${f.key}`}>
        {f.label}{f.required && <span className="text-red-500"> *</span>}
      </label>
      {f.help && <p className="mt-0.5 text-sm text-slate-500">{f.help}</p>}
      <div className="mt-2">
        {(f.kind === 'text' || f.kind === 'email' || f.kind === 'tel' || f.kind === 'date') && (
          <input id={`i-${f.key}`} className={`${base} ${border}`} value={v} maxLength={f.max} placeholder={f.placeholder}
            type={f.kind === 'date' ? 'date' : f.kind === 'email' ? 'email' : f.kind === 'tel' ? 'tel' : 'text'}
            inputMode={f.key === 'kimlikNo' ? 'text' : undefined}
            autoComplete={f.key === 'adSoyad' ? 'name' : f.kind === 'email' ? 'email' : f.kind === 'tel' ? 'tel' : 'off'}
            onChange={e => onChange(e.target.value)} />
        )}
        {f.kind === 'textarea' && (
          <textarea id={`i-${f.key}`} rows={3} className={`${base} ${border}`} value={v} maxLength={f.max}
            onChange={e => onChange(e.target.value)} />
        )}
        {f.kind === 'radio' && (
          <div className="grid gap-2 sm:grid-cols-2">
            {[...f.options!, ...(f.other ? [OTHER] : [])].map(o => (
              <label key={o} className={`flex items-center gap-3 rounded-xl border px-4 py-3 cursor-pointer transition ${v === o ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : error ? 'border-red-300' : 'border-slate-200 hover:border-slate-300'}`}>
                <input type="radio" name={f.key} className="w-4 h-4 accent-indigo-600" checked={v === o} onChange={() => onChange(o)} />
                <span className="text-sm">{o}</span>
              </label>
            ))}
          </div>
        )}
        {f.kind === 'radio' && f.other && v === OTHER && (
          <input className={`${base} ${border} mt-2`} placeholder="Lütfen yazın" value={other} maxLength={90} onChange={e => onOther(e.target.value)} />
        )}
        {f.kind === 'checkbox' && (
          <div className="flex flex-wrap gap-2">
            {f.options!.map(o => {
              const on = arr.includes(o);
              return (
                <label key={o} className={`flex items-center gap-2 rounded-full border px-4 py-2 cursor-pointer text-sm transition ${on ? 'border-indigo-500 bg-indigo-50 text-indigo-900' : error ? 'border-red-300' : 'border-slate-200 hover:border-slate-300'}`}>
                  <input type="checkbox" className="w-4 h-4 accent-indigo-600" checked={on}
                    onChange={e => onChange(e.target.checked ? [...arr, o] : arr.filter(x => x !== o))} />
                  {o}
                </label>
              );
            })}
          </div>
        )}
      </div>
      {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
    </div>
  );
}

/** Başlıkta hafif takımyıldız motifi. */
function Stars() {
  const pts = [[8, 30], [18, 70], [30, 20], [44, 55], [58, 25], [70, 75], [82, 35], [92, 60], [64, 48], [36, 82]];
  return (
    <svg className="absolute inset-0 w-full h-full opacity-50" preserveAspectRatio="xMidYMid slice" viewBox="0 0 100 100" aria-hidden="true">
      <polyline points="58,25 64,48 70,75" fill="none" stroke="#a5b4fc" strokeWidth="0.15" />
      <polyline points="82,35 64,48 44,55" fill="none" stroke="#a5b4fc" strokeWidth="0.15" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 0.45 : 0.25} fill="#e0e7ff" />)}
    </svg>
  );
}
