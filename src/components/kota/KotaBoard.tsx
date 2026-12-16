'use client';

import React from 'react';
import { KotaEntry, KotaState, NO_SPLIT, fmtTr } from '@/lib/kota-shared';

/** Bir kotanın kalanı: rotasyon başına ve toplam (toplamda eksiler sıfır sayılır, kağıttaki gibi). */
export function remainingOf(state: KotaState, section: string, label: string) {
  const sec = state.config.sections.find(s => s.title === section);
  const opt = sec?.options.find(o => o.label === label);
  const per: Record<string, number> = {};
  let total = 0;
  let base = 0;
  let inBase = 0;   // kalan kutulara düşen yapılan (rotasyonu dolmuş olanlar fazla sayılır)
  for (const s of state.config.split) {
    const b = opt?.rem[s.key] ?? 0;
    const u = state.used[section]?.[label]?.[s.key] ?? 0;
    const left = b - u;
    per[s.key] = left;
    total += Math.max(left, 0);
    base += Math.max(b, 0);
    inBase += Math.min(u, Math.max(b, 0));
  }
  return { per, total, base, inBase };
}

export function splitRemaining(state: KotaState, key: string) {
  const s = state.config.split.find(x => x.key === key);
  return (s?.rem ?? 0) - (state.usedSplit[key] ?? 0);
}

export function totalRemaining(state: KotaState) {
  return state.config.split.reduce((a, s) => a + Math.max(s.rem - (state.usedSplit[s.key] ?? 0), 0), 0);
}

function Boxes({ base, inBase, done, colors }: { base: number; inBase: number; done: number[]; colors: string[] }) {
  const all: string[] = [];
  done.forEach((n, i) => { for (let j = 0; j < n; j++) all.push(colors[i]); });
  const cells: (string | null)[] = all.slice(0, inBase);
  // Diğer noktanın fazlasından düşülenler gri görünür
  while (cells.length < inBase) cells.push('#9ca3af');
  const over = all.length - cells.length;
  while (cells.length < base) cells.push(null);
  const groups: (string | null)[][] = [];
  const shown = cells.slice(0, Math.max(base, 0));
  for (let i = 0; i < shown.length; i += 10) groups.push(shown.slice(i, i + 10));
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1">
      {groups.map((g, gi) => (
        <span key={gi} className="inline-flex gap-[3px]">
          {g.map((c, i) => (
            <i
              key={i}
              className="block w-3.5 h-3.5 border border-gray-500 rounded-[2px]"
              style={c ? { background: c, borderColor: c } : undefined}
            />
          ))}
        </span>
      ))}
      {over > 0 && <span className="text-xs font-bold text-red-600">+{over} fazla</span>}
    </div>
  );
}

export function KotaBoard({ state }: { state: KotaState }) {
  const colors = state.points.map(p => p.color);
  const hasSplit = !!state.config.splitTitle;
  return (
    <div className="space-y-3">
      {hasSplit && (
        <section className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <h3 className="bg-gray-100 px-3 py-1.5 text-sm font-bold">{state.config.splitTitle}</h3>
          <div className="divide-y divide-gray-100">
            {state.config.split.map(s => {
              const left = splitRemaining(state, s.key);
              return (
                <div key={s.key} className="px-3 py-1.5 flex items-center justify-between text-sm">
                  <span className="font-semibold">{s.key}</span>
                  <span className={left <= 0 ? 'text-red-600 font-bold' : 'font-bold'}>
                    {left < 0 ? `FAZLA ${-left}` : left === 0 ? 'TAMAM' : `${left} kaldı`}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {state.config.sections.map(sec => (
        <section key={sec.title} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <h3 className="bg-gray-100 px-3 py-1.5 text-sm font-bold">{sec.title}</h3>
          <div className="divide-y divide-gray-100">
            {sec.options.map(o => {
              const r = remainingOf(state, sec.title, o.label);
              const done = state.doneBy[sec.title]?.[o.label] ?? [];
              const anyOver = Object.values(r.per).some(v => v < 0);
              return (
                <div key={o.label} className="px-3 py-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold leading-tight break-words">{o.label}</div>
                      {hasSplit && (
                        <div className="text-[11px] text-gray-500 leading-tight mt-0.5 whitespace-nowrap">
                          {state.config.split.map(s => (
                            <span key={s.key} className={`mr-2 ${r.per[s.key] <= 0 ? 'text-red-600 font-semibold' : ''}`}>
                              {s.key}: {r.per[s.key] < 0 ? `+${-r.per[s.key]}` : r.per[s.key]}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className={`shrink-0 text-right font-bold leading-none ${r.total === 0 ? 'text-red-600 text-xs pt-1' : 'text-lg'}`}>
                      {r.total === 0 ? (anyOver ? 'FAZLA' : 'TAMAM') : r.total}
                    </div>
                  </div>
                  {r.base > 0 && <div className="mt-1.5"><Boxes base={r.base} inBase={r.inBase} done={done} colors={colors} /></div>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export function entrySummary(state: KotaState, e: KotaEntry): string {
  const parts = state.config.sections.map(s => e.answers[s.title]).filter(Boolean);
  if (e.split && e.split !== NO_SPLIT) parts.unshift(e.split);
  return parts.join(' · ');
}

export function EntryList({
  state, canUndo, onUndo, onFix, busyId,
}: {
  state: KotaState;
  canUndo: (e: KotaEntry) => boolean;
  onUndo: (e: KotaEntry, restore: boolean) => void;
  onFix?: (e: KotaEntry) => void;
  busyId?: string | null;
}) {
  const colorOf = new Map(state.points.map(p => [p.id, p.color]));
  const list = state.entries;
  if (!list.length) return <p className="text-sm text-gray-500 px-1">Henüz kayıt yok.</p>;
  return (
    <ul className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
      {list.map(e => {
        const mine = canUndo(e);
        return (
          <li key={e.id} className={`px-3 py-2 flex items-start gap-2 ${e.undoneAt ? 'opacity-60' : ''}`}>
            <span className="mt-1 w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colorOf.get(e.pointId) }} />
            <div className="flex-1 min-w-0">
              <div className="text-xs text-gray-500">
                {fmtTr(e.createdAt)} · {e.pointName}
                {e.interviewer ? ` · ${e.interviewer}` : ''}
                {!e.counted && !e.undoneAt ? ' · kota yüklenmeden önce' : ''}
              </div>
              <div className={`text-sm leading-snug ${e.undoneAt ? 'line-through' : ''}`}>{entrySummary(state, e)}</div>
              {e.undoneAt && <div className="text-xs text-red-600">Geri alındı {fmtTr(e.undoneAt, false)}</div>}
            </div>
            {mine && (
              <div className="flex flex-col gap-1 shrink-0">
                {e.undoneAt ? (
                  <button
                    disabled={busyId === e.id}
                    onClick={() => onUndo(e, true)}
                    className="text-xs px-2 py-1 rounded-md border border-gray-300 hover:bg-gray-50"
                  >Geri getir</button>
                ) : (
                  <>
                    <button
                      disabled={busyId === e.id}
                      onClick={() => onUndo(e, false)}
                      className="text-xs px-2 py-1 rounded-md border border-red-300 text-red-700 hover:bg-red-50"
                    >Geri al</button>
                    {onFix && (
                      <button
                        disabled={busyId === e.id}
                        onClick={() => onFix(e)}
                        className="text-xs px-2 py-1 rounded-md border border-gray-300 hover:bg-gray-50"
                      >Düzelt</button>
                    )}
                  </>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
