/**
 * Pontos benapozásvizsgálat (9/2023 ÉKM 1. függ. 6.2.5: „MSZ EN ISO 52016-1 vagy azzal egyenértékű többdimenziós
 * árnyékolásvizsgálat”): a nap havi pályája a helyszín szélességén, a nyílászáró üvegfelületének pontjaiból sugárkövetés a
 * környező tárgyakig (dobozok, lombkorona-ellipszoidok, előtető- és oldalfallemezek), a direkt és a szórt sugárzás külön.
 *
 * Havonta: F = (Bárny + Dárny + R) / (B + D + R), ahol
 * - B: a direkt sugárzás az üveg síkján (tiszta égbolt Meinel-modellje szerinti alak, a hónap napjain 10 percenként),
 *   Bárny ugyanez az árnyékvetők átengedésével (fa: a lombozat havi áteresztése, tömör tárgy: 0);
 * - D: a szórt égboltsugárzás (izotróp), Dárny = D × az égbolt látható (súlyozott) hányada;
 * - R: a talajról visszavert sugárzás (ρ = 0,2) – árnyékolatlannak véve.
 * A direkt és szórt arány a havi jellemző szórt hányad (Kd, magyarországi átlag) szerint.
 *
 * Koordináták a homlokzathoz: x a homlokzat mentén (a homlokzattal szemben állva jobbra), y a homlokzat síkjára merőlegesen
 * kifelé, z függőlegesen a terepszinttől. A nyílászáró üvegfelülete az y = 0 síkban.
 */

export interface Doboz { tipus: 'doboz'; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; atereszt: readonly number[] }
export interface Ellipszoid { tipus: 'ellipszoid'; cx: number; cy: number; cz: number; rx: number; ry: number; rz: number; atereszt: readonly number[] }
export type Test = Doboz | Ellipszoid;

export interface PontosBemenet {
  /** Földrajzi szélesség, °. */
  lat: number;
  /** A homlokzat (üvegezés) normálisának azimutja északtól az óramutató járásával, °. */
  azimut: number;
  /** Az üvegezés hajlásszöge a vízszintestől, ° (90 = függőleges). */
  hajlas: number;
  /** Az üvegfelület: középpont a homlokzat mentén (x), alsó éle (z) és mérete, m. */
  x: number; zAlja: number; szel: number; mag: number;
  testek: Test[];
  /** Kézi horizontszög, ° (a nyílászáró előtt minden irányban). */
  horizont?: number;
}

const RAD = Math.PI / 180;
const NAPOK = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Havi jellemző szórt hányad (szórt / globális vízszintes) – Magyarország, sokéves átlag (PVGIS-SARAH jellegű értékek). */
export const KD = [0.64, 0.56, 0.5, 0.46, 0.44, 0.41, 0.38, 0.38, 0.43, 0.5, 0.6, 0.67];
const RHO = 0.2;

/** A nap iránya (ENU egységvektor) a nap sorszámán (1–365) és az óraszögön (°, délben 0). */
function napIrany(lat: number, nap: number, ora: number): [number, number, number] {
  const d = 23.45 * Math.sin((360 * (284 + nap) / 365) * RAD) * RAD;
  const f = lat * RAD, w = ora * RAD;
  const sinh = Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(w);
  const h = Math.asin(sinh);
  // azimut északtól: cos A = (sin d − sin h sin f) / (cos h cos f)
  let A = Math.acos(Math.max(-1, Math.min(1, (Math.sin(d) - sinh * Math.sin(f)) / (Math.cos(h) * Math.cos(f) || 1e-9))));
  if (w > 0) A = 2 * Math.PI - A;
  return [Math.sin(A) * Math.cos(h), Math.cos(A) * Math.cos(h), sinh];
}

/** A sugár (p + t·v, t > 0) által metszett testek sorszáma. */
function talalatok(p: readonly number[], v: readonly number[], testek: readonly Test[]): number[] {
  const ki: number[] = [];
  for (let ti = 0; ti < testek.length; ti++) {
    const t = testek[ti]!;
    if (t.tipus === 'doboz') {
      let tmin = 1e-6, tmax = Infinity, ok = true;
      const lo = [t.x0, t.y0, t.z0], hi = [t.x1, t.y1, t.z1];
      for (let i = 0; i < 3 && ok; i++) {
        if (Math.abs(v[i]!) < 1e-12) { if (p[i]! < lo[i]! || p[i]! > hi[i]!) ok = false; continue; }
        let a = (lo[i]! - p[i]!) / v[i]!, b = (hi[i]! - p[i]!) / v[i]!;
        if (a > b) [a, b] = [b, a];
        tmin = Math.max(tmin, a); tmax = Math.min(tmax, b);
        if (tmin > tmax) ok = false;
      }
      if (!ok) continue;
    } else {
      const ox = (p[0]! - t.cx) / t.rx, oy = (p[1]! - t.cy) / t.ry, oz = (p[2]! - t.cz) / t.rz;
      const dx = v[0]! / t.rx, dy = v[1]! / t.ry, dz = v[2]! / t.rz;
      const a = dx * dx + dy * dy + dz * dz, b = 2 * (ox * dx + oy * dy + oz * dz), c = ox * ox + oy * oy + oz * oz - 1;
      const D = b * b - 4 * a * c;
      if (D <= 0) continue;
      if ((-b + Math.sqrt(D)) / (2 * a) <= 1e-6) continue;
    }
    ki.push(ti);
  }
  return ki;
}
const atengedes = (hit: readonly number[], testek: readonly Test[], ho: number) => hit.reduce((s, i) => s * (testek[i]!.atereszt[ho] ?? 0), 1);

/** Az égbolt-mintavétel irányai (a felső félgömb, egyenletes térszög szerint), egyszer számolva. */
const EG_IRANYOK: [number, number, number][] = (() => {
  const ki: [number, number, number][] = [];
  const nz = 8, na = 24;
  for (let i = 0; i < nz; i++) {
    const z = (i + 0.5) / nz; // cos(zenit) egyenletes → egyenletes térszög
    const r = Math.sqrt(1 - z * z);
    for (let j = 0; j < na; j++) { const a = ((j + 0.5 * (i % 2)) / na) * 2 * Math.PI; ki.push([r * Math.sin(a), r * Math.cos(a), z]); }
  }
  return ki;
})();

const tar = new Map<string, number[]>();

/** Havi árnyékoltsági tényező (12 érték) a pontos módszerrel. */
export function pontosArnyekoltsag(b: PontosBemenet): number[] {
  const kulcs = JSON.stringify(b);
  const volt = tar.get(kulcs); if (volt) return volt;
  const Af = b.azimut * RAD;
  const ey: [number, number, number] = [Math.sin(Af), Math.cos(Af), 0];
  const ex: [number, number, number] = [-Math.cos(Af), Math.sin(Af), 0];
  const be = b.hajlas * RAD;
  const n: [number, number, number] = [0, Math.sin(be), Math.cos(be)]; // homlokzati koordinátákban
  const homl = (s: readonly number[]): [number, number, number] => [s[0]! * ex[0] + s[1]! * ex[1], s[0]! * ey[0] + s[1]! * ey[1], s[2]!];
  // üvegpontok 3 × 3
  const pontok: [number, number, number][] = [];
  for (const fx of [-1 / 3, 0, 1 / 3]) for (const fz of [1 / 6, 1 / 2, 5 / 6]) {
    // dőlt üvegnél a pont a lejtő mentén (a homlokzati síktól befelé dől) – közelítés: függőleges vetület
    pontok.push([b.x + fx * b.szel, 0.02 + (b.hajlas < 90 ? -Math.cos(be) * fz * b.mag : 0), b.zAlja + fz * b.mag * (b.hajlas < 90 ? Math.sin(be) : 1)]);
  }
  const horSin = b.horizont && b.horizont > 0 ? Math.sin(b.horizont * RAD) : -1;
  /** Pontonként a metszett testek; null: a horizont / talaj takarja. */
  const hitek = (v: readonly number[]): number[][] | null => {
    if (v[2]! <= 0) return null;
    if (v[1]! > 0 && v[2]! < horSin) return null;
    return pontok.map((p) => talalatok(p, v, b.testek));
  };
  const latszik = (h: number[][] | null, ho: number) => (h ? h.reduce((s, x) => s + atengedes(x, b.testek, ho), 0) / h.length : 0);
  // szórt: az égbolt az üveg síkja előtt, cos(beesési szög) szerint súlyozva
  const egSuly = EG_IRANYOK.map((d) => { const v = homl(d); return { v, c: Math.max(0, v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) }; }).filter((x) => x.c > 0).map((x) => ({ ...x, h: hitek(x.v) }));
  const egOssz = egSuly.reduce((s, x) => s + x.c, 0);
  const F: number[] = [];
  let napSorszam = 0;
  for (let ho = 0; ho < 12; ho++) {
    let B = 0, Bs = 0, Hb = 0;
    for (let nap = 2; nap <= NAPOK[ho]!; nap += 3) {
      const ns = napSorszam + nap;
      for (let w = -180; w < 180; w += 5) {
        const s = napIrany(b.lat, ns, w);
        if (s[2] <= 0.02) continue;
        const am = 1 / (s[2] + 0.50572 * Math.pow(Math.asin(s[2]) / RAD + 6.07995, -1.6364));
        const dni = 1353 * Math.pow(0.7, Math.pow(am, 0.678));
        Hb += dni * s[2];
        const v = homl(s);
        const c = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
        if (c <= 0) continue;
        B += dni * c;
        Bs += dni * c * latszik(hitek(v), ho);
      }
    }
    napSorszam += NAPOK[ho]!;
    const Hd = (Hb * KD[ho]!) / (1 - KD[ho]!);
    const D = (Hd * (1 + Math.cos(be))) / 2, R = (RHO * (Hb + Hd) * (1 - Math.cos(be))) / 2;
    const Ds = egOssz > 0 ? D * egSuly.reduce((s, x) => s + x.c * latszik(x.h, ho), 0) / egOssz : D;
    const ossz = B + D + R;
    F.push(ossz > 0 ? Math.min(1, (Bs + Ds + R) / ossz) : 1);
  }
  if (tar.size > 400) tar.clear();
  tar.set(kulcs, F);
  return F;
}
