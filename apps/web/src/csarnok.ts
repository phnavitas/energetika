/**
 * Csarnokszerkezetek a rétegrendeknél (Balázs, 2026-11-30: „csarnok szerkezetek a rétegrendeknél legyenek kialakítva
 * (szendvicspanel - anyag - vast, falkazetta - anyag - vast, egyebek)”): paraméteres szerkezetek – a típus, az anyag és a
 * vastagság megadásával a rétegek és a korrekció maguktól állnak elő; a rétegrendnél bármikor átállíthatók.
 *
 * - Szendvicspanel (fal, tető): acéllemez + mag + acéllemez. A mag λ-ja egyenértékű (a gyártói panel-U-ból, az
 *   illesztésekkel – `alapkatalogus.ts`, CSARNOK_ANYAGOK); a konkrét termék teljesítménynyilatkozata szerinti U megadható.
 * - Falkazetta: belső acélkazetta + kitöltő ásványgyapot (a kazetta mélységében) + esetleg külső takaró hőszigetelés +
 *   külső trapézlemez. A kazetta gerincei a hőszigetelésen átmenő fém hőhidak – az MSZ EN ISO 6946 rétegszámítása erre
 *   nem érvényes, ezért ΔU korrekció kell (becslés lent, vagy a gyártói / IFBS-számítás szerinti U).
 * - Trapézlemez lapostető (meleg tető): acél trapézlemez + párazáró + hőszigetelés + vízszigetelő lemez.
 */
import type { Retegrend, Szerep } from './modell';

export type CsarnokTipus = 'szendvics_fal' | 'szendvics_teto' | 'falkazetta' | 'trapez_teto';

export interface CsarnokParam {
  tipus: CsarnokTipus;
  /** Szendvicspanel: a mag anyaga (katalógus-azonosító) és vastagsága; a burkolólemezek vastagsága (mm). */
  magAnyag?: string; magMm?: number; lemezMm?: number;
  /** Falkazetta: a kazetta mélysége = a kitöltő hőszigetelés vastagsága (mm), anyaga; a kazetta szélessége (mm); a külső
   *  takaró hőszigetelés (a kazetta övei előtt, 0 = nincs) vastagsága és anyaga. */
  kazettaMm?: number; kitoltoAnyag?: string; kazettaSzelMm?: number; takaroMm?: number; takaroAnyag?: string;
  /** Trapézlemez lapostető: a hőszigetelés anyaga és vastagsága (mm). */
  szigAnyag?: string; szigMm?: number;
  /** A gyártó teljesítménynyilatkozata / számítása szerinti U (W/m²K) – ha megadott, ez számít (a különbség ΔU-ként). */
  gyartoiU?: number;
}

export const CSARNOK_TIPUSOK: { tipus: CsarnokTipus; nev: string; szerep: Szerep; kovetelmenyKod: string }[] = [
  { tipus: 'szendvics_fal', nev: 'Szendvicspanel fal', szerep: 'fal', kovetelmenyKod: 'homlokzati_fal' },
  { tipus: 'falkazetta', nev: 'Falkazetta (acélkazettás fal) trapézlemez burkolattal', szerep: 'fal', kovetelmenyKod: 'homlokzati_fal' },
  { tipus: 'szendvics_teto', nev: 'Szendvicspanel tető', szerep: 'teto', kovetelmenyKod: 'lapostető' },
  { tipus: 'trapez_teto', nev: 'Trapézlemez lapostető (meleg tető) hőszigeteléssel', szerep: 'teto', kovetelmenyKod: 'lapostető' },
];

export const SZENDVICS_MAGOK = [
  { ertek: 'szendvics_mag_pir', nev: 'PIR / PUR hab' },
  { ertek: 'szendvics_mag_mw', nev: 'Kőzetgyapot (MW)' },
];

export function csarnokAlap(tipus: CsarnokTipus): CsarnokParam {
  switch (tipus) {
    case 'szendvics_fal': return { tipus, magAnyag: 'szendvics_mag_pir', magMm: 100, lemezMm: 0.5 };
    case 'szendvics_teto': return { tipus, magAnyag: 'szendvics_mag_pir', magMm: 150, lemezMm: 0.5 };
    case 'falkazetta': return { tipus, kazettaMm: 160, kitoltoAnyag: 'asvanygyapot', kazettaSzelMm: 600, takaroMm: 0, takaroAnyag: 'kozetgyapot_homlokzati' };
    case 'trapez_teto': return { tipus, szigAnyag: 'rw_hardrock_max', szigMm: 200 };
  }
}

/** A rétegek belülről kifelé (a sablonokéval azonos sorrendben). */
export function csarnokRetegek(c: CsarnokParam): { anyagId: string; dCm: number }[] {
  const acel = (mm: number) => ({ anyagId: 'acel_lemez', dCm: mm / 10 });
  switch (c.tipus) {
    case 'szendvics_fal': case 'szendvics_teto': {
      const l = c.lemezMm ?? 0.5;
      return [acel(l), { anyagId: c.magAnyag ?? 'szendvics_mag_pir', dCm: (c.magMm ?? 100) / 10 }, acel(l)];
    }
    case 'falkazetta': return [
      acel(0.88), { anyagId: c.kitoltoAnyag ?? 'asvanygyapot', dCm: (c.kazettaMm ?? 160) / 10 },
      ...((c.takaroMm ?? 0) > 0 ? [{ anyagId: c.takaroAnyag ?? 'kozetgyapot_homlokzati', dCm: c.takaroMm! / 10 }] : []),
      acel(0.75),
    ];
    case 'trapez_teto': return [acel(0.75), { anyagId: 'pe_folia', dCm: 0.02 }, { anyagId: c.szigAnyag ?? 'rw_hardrock_max', dCm: (c.szigMm ?? 200) / 10 }, { anyagId: 'pvc_vizszig_lemez', dCm: 0.15 }];
  }
}

/**
 * Falkazetta: a kazettagerincek és a távtartó csavarok hőhídhatása (ΔU, W/m²K) – BECSLÉS a ROCKWOOL „Dämmung von
 * Stahlkassettenwänden” (2018) IFBS-nomogrammal számolt példáiból (kazetta 120/600/0,88, hőszigetelés λ 0,035,
 * 4 távtartó csavar / m²): takaró nélkül, 3 mm hőhídmegszakító szalaggal U = 0,58; 40 mm takaróval 0,31; 80 mm-rel 0,24
 * W/m²K. Ugyanezekre a rétegszámítás (Rsi 0,13, Rse 0,04) 0,278 / 0,211 / 0,170 → ΔU ≈ 0,30 / 0,10 / 0,07. Takaró
 * nélkül a gerinc vonalmenti hőhíd: a kazettaszélességgel fordítottan arányos; köztes takarónál lineáris közelítés,
 * 80 mm fölött 0,07 (a csavarok maradnak). Pontosan: a gyártói / IFBS-számítás szerinti U (gyartoiU).
 */
export function falkazettaDU(c: CsarnokParam): number {
  const b = Math.max(300, c.kazettaSzelMm ?? 600), t = Math.max(0, c.takaroMm ?? 0);
  const dU0 = 0.30 * 600 / b;
  const dU = t <= 0 ? dU0 : t < 40 ? dU0 + (0.10 - dU0) * (t / 40) : t < 80 ? 0.10 - 0.03 * ((t - 40) / 40) : 0.07;
  return Math.round(dU * 1000) / 1000;
}

/** Az automatikus név (a rétegrend neve, ha nem kézi). */
export function csarnokNev(c: CsarnokParam, anyagNev: (id: string) => string | undefined): string {
  const mm = (x: number | undefined) => `${String(Math.round((x ?? 0) * 10) / 10).replace('.', ',')} mm`;
  switch (c.tipus) {
    case 'szendvics_fal': case 'szendvics_teto':
      return `${c.tipus === 'szendvics_fal' ? 'Szendvicspanel fal' : 'Szendvicspanel tető'}, ${c.magAnyag === 'szendvics_mag_mw' ? 'kőzetgyapot' : 'PIR/PUR'} mag ${mm(c.magMm)}`;
    case 'falkazetta':
      return `Falkazetta ${mm(c.kazettaMm)} ${(anyagNev(c.kitoltoAnyag ?? '') ?? 'hőszigetelés').split(/[(–,]/)[0]!.trim().toLowerCase()}${(c.takaroMm ?? 0) > 0 ? ` + ${mm(c.takaroMm)} takaró` : ''}, trapézlemez burkolat`;
    case 'trapez_teto':
      return `Trapézlemez lapostető, ${mm(c.szigMm)} ${(anyagNev(c.szigAnyag ?? '') ?? 'hőszigetelés').split(/[(–,]/)[0]!.trim().toLowerCase()}`;
  }
}

/**
 * A paraméterekből a rétegek és a ΔU: falkazettánál a becsült hőhídhatás; ha gyártói U adott, a ΔU = gyártói U − a rétegekből
 * számolt U (így a számításba pontosan a gyártói érték kerül). `rU`: a rétegrend U-ja ΔU nélkül (a modell számolja).
 */
export function csarnokAlkalmaz(r: Retegrend, c: CsarnokParam, ujId: () => string, rU: (r: Retegrend) => number) {
  r.csarnok = c;
  r.retegek = csarnokRetegek(c).map((x) => ({ id: ujId(), anyagId: x.anyagId, dCm: x.dCm }));
  delete r.kezidU;
  if (c.gyartoiU && c.gyartoiU > 0) {
    const U0 = rU(r);
    r.kezidU = Math.round((c.gyartoiU - U0) * 10000) / 10000;
  } else if (c.tipus === 'falkazetta') r.kezidU = falkazettaDU(c);
}
