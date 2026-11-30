import type { ComponentChildren } from 'preact';
import { useState, useEffect, useRef } from 'preact/hooks';

export function Mezo(p: { cim: string; sugo?: string; szeles?: boolean; rovid?: boolean; children: ComponentChildren }) {
  return (
    <label class={`mezo${p.szeles ? ' szeles' : ''}${p.rovid ? ' rovid' : ''}${!p.rovid && !p.szeles && (p.sugo?.length ?? 0) > 50 ? ' ket' : ''}`}>
      <span>{p.cim}</span>
      {/* (pontosan három rész – felirat, beviteli rész, súgó –: a rácsban a beviteli mezők egy vonalban futnak) */}
      {Array.isArray(p.children) && p.children.filter((c) => c !== null && c !== undefined && c !== false && c !== '').length > 1 ? <div class="mezo-be">{p.children}</div> : p.children}
      {p.sugo && <small>{p.sugo}</small>}
    </label>
  );
}

export function Szoveg(p: { ertek: string; valt: (v: string) => void; hely?: string }) {
  return <input type="text" value={p.ertek} placeholder={p.hely} onInput={(e) => p.valt((e.target as HTMLInputElement).value)} />;
}

/** Tizedesvesszős számmező: gépelés közben a beírt szöveget tartja, elhagyáskor magyar formára alakít. */
/**
 * Gépelés közbeni újraszámolásnál a mező fölötti tartalom (eredmények, figyelmeztetések) magassága változhat: a mező a
 * képernyőn ugyanott marad (a görgetés a változással együtt korrigálódik), hogy a lap ne „ugorjon”.
 */
export function helybenTart(el: HTMLElement, f: () => void) {
  const y0 = el.getBoundingClientRect().top;
  f();
  const igazit = () => {
    if (!el.isConnected) return;
    const d = el.getBoundingClientRect().top - y0;
    if (Math.abs(d) < 1) return;
    let p: HTMLElement | null = el.parentElement;
    while (p && p !== document.body) { const st = getComputedStyle(p); if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight) { p.scrollTop += d; return; } p = p.parentElement; }
    window.scrollBy(0, d);
  };
  // a Preact a módosítást a következő mikrotaszkban rajzolja ki
  requestAnimationFrame(() => { igazit(); requestAnimationFrame(igazit); });
}

/**
 * Számmező kifejezése (Balázs, 2026-11-30: „lehessen kifejezést adni a számító mezőkben, négy alapművelettel”):
 * + − × ÷ (a szorzás `*`, `x`, `×`, `·`; az osztás `/`, `:`, `÷`), zárójel, tizedesvessző vagy -pont, szóközök.
 * Érvénytelen kifejezésre NaN. (Nem `eval` – saját, rekurzív leszálló elemző.)
 */
export function kifejezesErtek(t: string): number {
  const s = t.replace(/\s+/g, '').replace(/[−–]/g, '-').replace(/[x×·*]/gi, '*').replace(/[:÷]/g, '/').replace(/,/g, '.');
  if (!s || !/^[\d.+\-*/()]+$/.test(s)) return NaN;
  let i = 0;
  const szam = (): number => {
    if (s[i] === '(') { i++; const v = osszeg(); if (s[i] !== ')') throw 0; i++; return v; }
    if (s[i] === '-') { i++; return -szam(); }
    if (s[i] === '+') { i++; return szam(); }
    const m = /^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\.?/i.exec(s.slice(i));
    if (!m) throw 0; i += m[0].length; return parseFloat(m[0]);
  };
  const szorzat = (): number => { let v = szam(); while (s[i] === '*' || s[i] === '/') { const o = s[i++]; const w = szam(); v = o === '*' ? v * w : v / w; } return v; };
  const osszeg = (): number => { let v = szorzat(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; const w = szorzat(); v = o === '+' ? v + w : v - w; } return v; };
  try { const v = osszeg(); return i === s.length && Number.isFinite(v) ? v : NaN; } catch { return NaN; }
}
/** Van-e a szövegben művelet (nem csak egy – esetleg előjeles – szám). */
const muveletE = (t: string) => /\d\s*[-−–+*/x×·:÷]|[()]/i.test(t.trim().replace(/^[-−–+]/, ''));

export function Szam(p: { ertek: number | undefined; valt: (v: number) => void; egyseg?: string; lepes?: number; min?: number; cimke?: string; /** csak kilépéskor / Enterre ír vissza (pl. származtatott összeg) */ kilepeskor?: boolean }) {
  const [szerk, setSzerk] = useState<string | null>(null);
  /** Az utolsó kifejezés és az eredménye: újra belekattintva a kifejezés szerkeszthető, amíg az érték nem változott máshonnan. */
  const kif = useRef<{ t: string; v: number } | null>(null);
  const megj = p.ertek === undefined || Number.isNaN(p.ertek) ? '' : String(Number(p.ertek.toFixed(6))).replace('.', ',');
  const ertelmez = (t: string) => kifejezesErtek(t);
  const vegleges = (t: string) => { const v = ertelmez(t); if (!Number.isNaN(v) && t !== megj) p.valt(v); };
  const kifAktiv = kif.current && p.ertek !== undefined && Math.abs(kif.current.v - p.ertek) < 1e-9 ? kif.current.t : null;
  const elonezet = szerk !== null && muveletE(szerk) ? ertelmez(szerk) : NaN;
  const input = (
    <input
      type="text" inputMode="decimal" aria-label={p.cimke} class={`szammezo${kifAktiv && szerk === null ? ' kifejezes' : ''}`}
      title={kifAktiv && szerk === null ? `= ${kifAktiv}` : 'Kifejezés is megadható: + − × ÷ és zárójel (pl. 3,5*2,7 − 1,2*1,5)'}
      value={szerk ?? megj}
      onFocus={() => setSzerk(kifAktiv ?? megj)}
      onBlur={(e) => {
        const t = (e.target as HTMLInputElement).value;
        if (p.kilepeskor) vegleges(t);
        const v = ertelmez(t);
        kif.current = muveletE(t) && !Number.isNaN(v) ? { t, v } : null;
        setSzerk(null);
      }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      onInput={(e) => {
        const t = (e.target as HTMLInputElement).value;
        setSzerk(t);
        if (p.kilepeskor) return;
        const v = ertelmez(t);
        if (!Number.isNaN(v) && (p.min === undefined || v >= p.min)) helybenTart(e.target as HTMLElement, () => p.valt(v));
      }}
    />
  );
  // szerkesztés közben a kifejezés eredménye a mértékegység helyén (kilépéskor a mező is az eredményt mutatja)
  const eredm = Number.isNaN(elonezet) ? null : `= ${String(Math.round(elonezet * 1e4) / 1e4).replace('.', ',')}`;
  return p.egyseg ? <div class="egyseg">{input}<em class={eredm ? 'kif-eredmeny' : undefined} aria-live="polite">{eredm ? `${eredm} ${p.egyseg}` : p.egyseg}</em></div> : input;
}

export function Valaszto<T extends string>(p: { ertek: T | undefined; valt: (v: T) => void; opciok: readonly { ertek: T; nev: string }[]; ures?: string; cimke?: string;
  /** A kiválasztott név tördelve, több sorban is teljesen látszik (a natív lista ugyanúgy nyílik) – hosszú nevekhez (rétegrend). */
  tobbsoros?: boolean }) {
  const nev = p.opciok.find((o) => o.ertek === p.ertek)?.nev;
  const sel = (
    <select aria-label={p.cimke} title={nev} onChange={(e) => p.valt((e.target as HTMLSelectElement).value as T)}>
      {p.ures !== undefined && <option value="" selected={!p.ertek}>{p.ures}</option>}
      {p.opciok.map((o) => <option value={o.ertek} selected={o.ertek === p.ertek}>{o.nev}</option>)}
    </select>
  );
  if (!p.tobbsoros) return sel;
  return <span class="tobbsoros-valaszto"><span class="tv-szoveg" aria-hidden="true">{nev ?? p.ures ?? ''}</span>{sel}</span>;
}

export const sz = (x: number | undefined | null, tizedes = 2) =>
  x === undefined || x === null || Number.isNaN(x) ? '–' : x.toLocaleString('hu-HU', { minimumFractionDigits: tizedes, maximumFractionDigits: tizedes });

/** Követelményérték kiírása tizedesvesszővel, felesleges nullák nélkül. */
export const kov = (x: number) => x.toLocaleString('hu-HU', { maximumFractionDigits: 3 });

/** Lista fejléce: mind / egyik sem jelölés (részleges kijelölésnél „–” állapot). */
export function MindJelolo(p: { db: number; ossz: number; valt: (be: boolean) => void; szoveg?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = p.db > 0 && p.db < p.ossz; }, [p.db, p.ossz]);
  const doboz = <input ref={ref} type="checkbox" title={p.db >= p.ossz ? 'Egyik sem' : 'Mind'} aria-label="Mind / egyik sem" disabled={!p.ossz} checked={p.ossz > 0 && p.db >= p.ossz} onChange={() => p.valt(p.db < p.ossz)} />;
  return p.szoveg ? <label class="jelolo" style="font-size:12px;font-weight:400">{doboz} {p.szoveg}</label> : doboz;
}

/** „Összes törlése” – kétlépéses megerősítéssel (a visszavonás is működik). */
export function OsszesTorles(p: { db: number; mit: string; torol: () => void; megjegyzes?: string }) {
  const [kerdes, setKerdes] = useState(false);
  if (!p.db) return null;
  return kerdes
    ? <span class="gombsor" style="display:inline-flex;gap:6px;align-items:center">
        <span class="halkabb">Törlöd mind a {p.db} {p.mit}?{p.megjegyzes ? ` ${p.megjegyzes}` : ''}</span>
        <button class="gomb veszely" onClick={() => { p.torol(); setKerdes(false); }}>Igen, törlés</button>
        <button class="gomb halk-gomb" onClick={() => setKerdes(false)}>Mégse</button>
      </span>
    : <button class="gomb halk-gomb" onClick={() => setKerdes(true)}>Összes törlése ({p.db})</button>;
}
