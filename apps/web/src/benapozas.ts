/**
 * Benapozásvizsgálat (energetikai): a környező épületek, a terep, a növényzet és egyéb tárgyak, valamint az előtetők /
 * erkélyek és az oldalfalak árnyékoló hatása a nyílászárók szoláris nyereségére (Balázs, 2026-12-01: „energetikai árnyékolási
 * tényező, növényzet, épületek, előtetők, egyéb árnyékoló objektumok figyelembe vételével”).
 *
 * A számítás a 9/2023 ÉKM 1. függ. 6.25 egyszerűsített módszere (Fárny = Fh · Fv · Ff, a 2. függ. 1.3. pont táblázataival);
 * a szögeket a megadott méretekből számoljuk:
 * - horizont: az árnyékvető magassága az üvegezés alsó síkjától és távolsága az üvegezés síkjától → arctg(Δh / d);
 * - vízszintes árnyékvető (előtető, erkélylemez): kinyúlása az üvegezés síkjától és távolsága az üvegezés felső síkjától
 *   → arctg(kinyúlás / távolság) (az üveg tetején induló előtető 90°);
 * - függőleges árnyékvető (oldalfal, kiugró épületrész): ugyanígy az üvegezés oldalsó síkjától.
 * A növényzet árnyékoló hatása figyelembe vehető (1. függ. 3.4): a lombozat havi áteresztésével (lombhullatónál télen nagy,
 * nyáron kicsi). A nem teljes szélességű tárgy (pl. egy fa, keskeny épület) a nyílászáró előtti látómezőnek csak egy részét
 * takarja: a takart hányad a napsugárzás iránya szerint súlyozva sin(arctg(sz / 2d)) – a tárgy a nyílászáró előtt középen.
 */
import { arnyekolas } from '@mag/index';
import type { Tajolas } from '@mag/tablak/klima';
import type { Felulet, Projekt } from './modell';

export type ObjektumTipus = 'epulet' | 'terep' | 'lombhullato' | 'orokzold' | 'egyeb';

/** Környező árnyékvető tárgy egy vagy több homlokzat előtt. */
export interface KornyezetiObjektum {
  id: string; nev: string; tipus: ObjektumTipus;
  /** Mely tájolású homlokzatok előtt áll (a homlokzat síkjára merőlegesen mért távolságban). */
  tajolasok: Tajolas[];
  /** Távolság a homlokzat síkjától, m. */
  tavolsag: number;
  /** A tárgy legmagasabb pontja a terepszint felett, m (fánál a lombkorona teteje). */
  magassag: number;
  /** A tárgy szélessége a homlokzattal párhuzamosan, m; nincs: a homlokzat teljes szélességében (pl. szemközti beépítés). */
  szelesseg?: number;
}

export interface BenapozasBeallitas {
  objektumok: KornyezetiObjektum[];
  /** A földszinti padló magassága a terepszint felett, m (alap 0,3). */
  fszPadlo?: number;
  /** Szintenként a padló magassága a terepszint felett, m – kézi (a többi a belmagasságokból becsült). */
  szintPadlo?: Record<string, number>;
}

/** Nyílászárónkénti geometria. */
export interface NyilasBenapozas {
  /** Az üvegezés alsó síkja a terepszint felett, m – kézi (egyébként a szintből és a parapetből becsült). */
  uvegAlja?: number;
  /** Előtető, erkélylemez: kinyúlás az üvegezés síkjától és távolság az üvegezés felső síkjától, m. */
  eloteto?: { kinyulas: number; tav: number };
  /** Oldalfal, kiugró épületrész: kinyúlás az üvegezés síkjától és távolság az üvegezés oldalsó síkjától, m. */
  oldalfal?: { kinyulas: number; tav: number };
}

/** Havi áteresztés (jan–dec): a lombozat a napsugárzás ekkora hányadát engedi át (szakirodalmi jellemző értékek). */
export const OBJEKTUM_TIPUSOK: Record<ObjektumTipus, { nev: string; atereszt: readonly number[] }> = {
  epulet: { nev: 'Épület', atereszt: Array(12).fill(0) },
  terep: { nev: 'Terep, domb, támfal', atereszt: Array(12).fill(0) },
  lombhullato: { nev: 'Lombhullató fa, növényzet', atereszt: [0.6, 0.6, 0.5, 0.35, 0.2, 0.2, 0.2, 0.2, 0.25, 0.4, 0.55, 0.6] },
  orokzold: { nev: 'Örökzöld fa, növényzet', atereszt: Array(12).fill(0.15) },
  egyeb: { nev: 'Egyéb (kerítés, fal, tárgy)', atereszt: Array(12).fill(0) },
};

const fok = (r: number) => (r * 180) / Math.PI;
/** Szög a kinyúlásból és a távolságból (0 távolság: 90°). */
export const szogMeretbol = (kinyulas: number, tav: number) => (kinyulas > 0 ? Math.min(90, fok(Math.atan2(kinyulas, Math.max(0, tav)))) : 0);

/** A szintek sorrendje a nevükből (pince −1, földszint 0, n. emelet n, tetőtér a végén). */
export function szintRang(n: string): number {
  const s = n.toLowerCase();
  if (/pince|alagsor|szuterén/.test(s)) return -1;
  if (/földszint|fsz|^fszt/.test(s)) return 0;
  const m = /(\d+)\.?\s*emelet/.exec(s); if (m) return Number(m[1]);
  if (/emelet/.test(s)) return 1;
  if (/tetőtér|padlás/.test(s)) return 50;
  return 10;
}

/** A szintek padlójának magassága a terepszint felett (m): kézi, vagy a földszinttől a szintek átlagos belmagassága + 0,35 m födém. */
export function szintPadlok(p: Projekt): Map<string, { z: number; becsult: boolean }> {
  const b = p.benapozas, z0 = b?.fszPadlo ?? 0.3;
  const nevek = new Set<string>();
  for (const h of p.helyisegek) if (h.szint) nevek.add(h.szint);
  for (const f of p.feluletek) for (const s of f.szintek ?? []) nevek.add(s);
  const sor = [...nevek].sort((a, c) => szintRang(a) - szintRang(c));
  const hSzint = (s: string) => { const h = p.helyisegek.filter((x) => x.szint === s && x.h > 0); return h.length ? h.reduce((t, x) => t + x.h * x.A, 0) / (h.reduce((t, x) => t + x.A, 0) || 1) : 2.7; };
  const ki = new Map<string, { z: number; becsult: boolean }>();
  let z = z0;
  for (const s of sor.filter((x) => szintRang(x) >= 0)) {
    const kezi = b?.szintPadlo?.[s];
    if (kezi !== undefined) z = kezi;
    ki.set(s, { z, becsult: kezi === undefined });
    z += hSzint(s) + 0.35;
  }
  let zl = z0;
  for (const s of sor.filter((x) => szintRang(x) < 0).reverse()) {
    zl -= hSzint(s) + 0.35;
    const kezi = b?.szintPadlo?.[s];
    if (kezi !== undefined) zl = kezi;
    ki.set(s, { z: zl, becsult: kezi === undefined });
  }
  return ki;
}

/** A nyílászáró szintjei: a helyiségéé, vagy a tervből beolvasott szintek; ismeretlen: [null] (földszint). */
export function nyilasSzintek(p: Projekt, f: Felulet): (string | null)[] {
  if (f.szintek?.length) return f.szintek;
  const h = f.helyisegId ? p.helyisegek.find((x) => x.id === f.helyisegId) : undefined;
  return [h?.szint ?? null];
}

/** Az üvegezés alsó síkja a terepszint felett (m) egy szinten: a padló + parapet (ajtónál 0) + ~5 cm keret. */
export function uvegAlja(p: Projekt, f: Felulet, szint: string | null, padlok = szintPadlok(p)): { z: number; becsult: boolean } {
  if (f.benapozas?.uvegAlja !== undefined) return { z: f.benapozas.uvegAlja, becsult: false };
  const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId);
  const ajto = !!n && n.magassag >= 2;
  const padlo = szint ? padlok.get(szint)?.z : undefined;
  return { z: (padlo ?? p.benapozas?.fszPadlo ?? 0.3) + (ajto ? 0 : 0.9) + 0.05, becsult: true };
}

export interface TargyHatas { obj: KornyezetiObjektum; szog: number; takaras: number }

/** A nyílászáró előtti tárgyak szöge és takarása az adott üvegalj-magasságból. */
export function targyHatasok(p: Projekt, f: Felulet, z: number): TargyHatas[] {
  const ki: TargyHatas[] = [];
  for (const o of p.benapozas?.objektumok ?? []) {
    if (!f.tajolas || !o.tajolasok.includes(f.tajolas) || !(o.tavolsag > 0)) continue;
    const dh = o.magassag - z;
    if (dh <= 0) continue;
    const szog = fok(Math.atan2(dh, o.tavolsag));
    const takaras = o.szelesseg && o.szelesseg > 0 ? Math.sin(Math.atan2(o.szelesseg, 2 * o.tavolsag)) : 1;
    ki.push({ obj: o, szog, takaras });
  }
  return ki;
}

/** Van-e a nyílászárónak benapozásvizsgálatból adódó árnyékolása. */
export function vanBenapozas(p: Projekt | undefined, f: Felulet): boolean {
  return !!f.benapozas?.eloteto || !!f.benapozas?.oldalfal || (!!p?.benapozas?.objektumok.length && !!f.tajolas);
}

/**
 * A nyílászáró havi árnyékoltsági tényezői (fűtés F, hűtés FH) a kézi szögekkel, a méretből számolt előtető / oldalfal
 * szögével és a környező tárgyakkal. Több szinten lévő nyílászárónál (a tervből „szintek”) a szintenkénti tényezők átlaga.
 */
export function benapozasArnyek(p: Projekt | undefined, f: Felulet): { F: number[]; FH: number[] } {
  const a: arnyekolas.Arnyekvetok = { ...(f.arnyekvetok ?? {}) };
  const g = f.benapozas;
  if (g?.eloteto) a.vizszintes = szogMeretbol(g.eloteto.kinyulas, g.eloteto.tav);
  if (g?.oldalfal) a.fuggoleges = szogMeretbol(g.oldalfal.kinyulas, g.oldalfal.tav);
  const szintek = p ? nyilasSzintek(p, f) : [null];
  const padlok = p ? szintPadlok(p) : new Map();
  const F = Array(12).fill(0) as number[], FH = Array(12).fill(0) as number[];
  for (const sz of szintek) {
    const z = p ? uvegAlja(p, f, sz, padlok).z : 0;
    const hat = p ? targyHatasok(p, f, z) : [];
    // a teljes szélességű, nem áttetsző tárgyak közül a legmagasabb szög a horizont; a többi részleges / áttetsző tárgy
    const tomor = hat.filter((h) => h.takaras >= 1 && OBJEKTUM_TIPUSOK[h.obj.tipus].atereszt.every((x) => x === 0));
    const hor = Math.max(a.horizont ?? 0, ...tomor.map((h) => h.szog));
    const targyak = hat.filter((h) => !tomor.includes(h)).map((h) => ({ szog: h.szog, takaras: h.takaras, atereszt: OBJEKTUM_TIPUSOK[h.obj.tipus].atereszt }));
    const t = arnyekolas.arnyekoltsag({ ...a, horizont: hor > 0 ? hor : undefined }, f.tajolas ?? null, f.hajlasszog ?? 90, targyak);
    for (let m = 0; m < 12; m++) { F[m] += t.F[m]! / szintek.length; FH[m] += t.FH[m]! / szintek.length; }
  }
  return { F, FH };
}

/**
 * A referenciaépülethez (5. melléklet 1.7.3, 1.8.6): csak a környezet – környező tárgyak, a kézi horizontszög és a kézi
 * (pl. növényzet) tényező – árnyékol; az előtető, az erkélylemez és az oldalfal nem (a referencia nyílászárói napsütöttek).
 */
export function kornyezetArnyek(p: Projekt | undefined, f: Felulet): number[] {
  const g = f.benapozas?.uvegAlja !== undefined ? { uvegAlja: f.benapozas.uvegAlja } : undefined;
  const hor = f.arnyekvetok?.horizont;
  const k = f.arnyekolas !== undefined && f.arnyekolas < 1 ? Math.max(0, f.arnyekolas) : 1;
  return benapozasArnyek(p, { ...f, arnyekvetok: hor ? { horizont: hor } : undefined, benapozas: g }).F.map((x) => x * k);
}
