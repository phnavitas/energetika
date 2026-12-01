/**
 * Az épület hőtároló képessége a szerkezetek tömegéből (Balázs, 2026-12-01: „belső szerkezet … Az épület tömegéhez számoljuk
 * csak hozzá … egy gombnyomással is lehessen a köztes födémek és válaszfalak tömegét is hozzáadni, hogy az épület tömeg
 * alapján besorolásához”).
 *
 * 9/2023 ÉKM 1. függ. 6.6: a Cm,eff részletesen az MSZ EN ISO 52016-1 / MSZ EN ISO 13786 szerint, vagy egyszerűsítve a 6.5.
 * táblázat kategóriáiból (95 / 190 / 280 / 560 kJ/m²K). Itt az MSZ EN ISO 13786 egyszerűsített („vastagsági”) módszere:
 * szerkezetenként κ = Σ ρ·c·d a belső felülettől az első hőszigetelő rétegig, legfeljebb 10 cm-ig és legfeljebb a szerkezet
 * feléig; a belső (nem határoló) szerkezetnél mindkét oldalról. Cm,eff = Σ κ·A; Cm,eff/AN a 6.5. táblázat kategóriáival
 * vethető össze (a legközelebbi kategória a javaslat).
 *
 * Testsűrűség: a katalógus megnevezésében / forrásában / megjegyzésében szereplő ρ (pl. „ρ=1800”), ennek hiányában az
 * anyagcsoport jellemző értéke (MSZ EN ISO 10456:2008 3. táblázat szerinti nagyságrend – becslés, a felületen jelölve).
 * Fajhő: az anyagcsoport értéke (MSZ EN ISO 10456 3. táblázat).
 */
import { anyag } from './katalogus';
import { feluletNettoA, nemHatarolo, type Projekt, type Retegrend } from './modell';
import { epuletfizika } from '@mag/index';

export interface RoC { ro: number; c: number; becsult: boolean }

/** Anyagcsoport → jellemző ρ [kg/m³] és c [J/kgK] (a név mintája szerint, sorrendben). */
const CSOPORT: { minta: RegExp; ro: number; c: number }[] = [
  { minta: /acél|acel/i, ro: 7800, c: 450 },
  { minta: /alumínium/i, ro: 2800, c: 880 },
  { minta: /vasbeton/i, ro: 2400, c: 1000 },
  { minta: /pórusbeton|gázbeton|ytong|porobeton|könnyűbeton|habbeton/i, ro: 500, c: 1000 },
  { minta: /esztrich|aljzat/i, ro: 2000, c: 1000 },
  { minta: /beton/i, ro: 2200, c: 1000 },
  { minta: /vályog|valyog|döngölt/i, ro: 1600, c: 1000 },
  { minta: /mészhomok/i, ro: 1800, c: 1000 },
  { minta: /tömör tégla|kisméretű|tomor tegla|klinker/i, ro: 1800, c: 1000 },
  { minta: /vázkerámia|porotherm|blokk|leier|thermo|üreges tégla|b30|uniform/i, ro: 850, c: 1000 },
  { minta: /kő|gránit|mészkő|homokkő|márvány/i, ro: 2400, c: 1000 },
  { minta: /gipszkarton|gipszrost/i, ro: 900, c: 1000 },
  { minta: /gipsz/i, ro: 1200, c: 1000 },
  { minta: /mészcement/i, ro: 1700, c: 1000 },
  { minta: /cement.*vakolat|cementes/i, ro: 1800, c: 1000 },
  { minta: /vakolat|habarcs|tapasz/i, ro: 1600, c: 1000 },
  { minta: /kerámia|greslap|járólap|csempe/i, ro: 2300, c: 840 },
  { minta: /osb/i, ro: 650, c: 1700 },
  { minta: /parketta|keményfa|tölgy|bükk/i, ro: 700, c: 1600 },
  { minta: /fa\b|fenyő|deszka|léc|szarufa|gerenda|rétegelt|faforgács|fagyapot/i, ro: 500, c: 1600 },
  { minta: /kavics|homok|zúzott|feltöltés|salak|föld/i, ro: 1800, c: 910 },
  { minta: /bitumen|vízszigetel/i, ro: 1100, c: 1000 },
  { minta: /fólia|pe\b|pvc/i, ro: 950, c: 1800 },
  { minta: /xps/i, ro: 35, c: 1450 },
  { minta: /eps|polisztirol/i, ro: 20, c: 1450 },
  { minta: /pir|pur|poliuretán/i, ro: 35, c: 1400 },
  { minta: /kőzetgyapot|ásványgyapot|üveggyapot|gyapot/i, ro: 80, c: 1030 },
  { minta: /cellul/i, ro: 50, c: 1600 },
];
const KATEGORIA: Record<string, { ro: number; c: number }> = {
  Falazat: { ro: 1200, c: 1000 }, Beton: { ro: 2200, c: 1000 }, Vakolat: { ro: 1600, c: 1000 }, Hőszigetelés: { ro: 50, c: 1300 },
  Fa: { ro: 500, c: 1600 }, Burkolat: { ro: 1500, c: 1000 }, Feltöltés: { ro: 1800, c: 910 }, Födém: { ro: 1500, c: 1000 }, Fólia: { ro: 950, c: 1800 }, Egyéb: { ro: 1000, c: 1000 },
};

/** A réteg anyagának testsűrűsége és fajhője (null: légréteg / ismeretlen). */
export function anyagRoC(anyagId: string | undefined, nev: string | undefined): RoC | null {
  const a = anyagId ? anyag(anyagId) : undefined;
  const szoveg = `${a?.nev ?? nev ?? ''}`;
  const minden = `${szoveg} ${a?.megjegyzes ?? ''} ${a?.forras ?? ''}`;
  const cs = CSOPORT.find((x) => x.minta.test(szoveg)) ?? (a ? { ...KATEGORIA[a.kategoria] ?? KATEGORIA.Egyéb!, minta: /./ } : null);
  if (!cs) return null;
  const m = /ρ\s*=?\s*(\d{2,4})(?![\d,.]*\s*(?:mm|cm))/.exec(minden);
  const ro = m ? Number(m[1]) : cs.ro;
  return { ro, c: cs.c, becsult: !m };
}

const hoszigetelo = (anyagId: string | undefined, nev: string | undefined) => {
  const a = anyagId ? anyag(anyagId) : undefined;
  return a?.kategoria === 'Hőszigetelés' || /hőszigetel|polisztirol|kőzetgyapot|ásványgyapot|üveggyapot|xps|eps|pir\b/i.test(a?.nev ?? nev ?? '');
};

/** Egy oldalról (a rétegek a megadott sorrendben, a felülettől befelé) a hatásos hőtároló képesség [kJ/m²K]. */
function kappaOldal(retegek: Retegrend['retegek'], hatar: number): { kappa: number; becsult: boolean } {
  let d0 = 0, k = 0, becsult = false;
  for (const r of retegek) {
    if (d0 >= hatar - 1e-9) break;
    if (hoszigetelo(r.anyagId, r.nev)) break;
    const d = Math.min(r.dCm / 100, hatar - d0);
    if (!r.legreteg) {
      const rc = anyagRoC(r.anyagId, r.nev);
      if (rc) { k += (rc.ro * rc.c * d) / 1000; becsult ||= rc.becsult; }
    }
    d0 += d;
  }
  return { kappa: k, becsult };
}

/** A rétegrend tömege [kg/m²] és hatásos hőtároló képessége [kJ/m²K] (belső szerkezetnél mindkét oldalról). */
export function retegrendTomeg(r: Retegrend): { tomeg: number; kappa: number; becsult: boolean } {
  const vastag = r.retegek.reduce((s, x) => s + x.dCm / 100, 0);
  let tomeg = 0, becsult = false;
  for (const x of r.retegek) { if (x.legreteg) continue; const rc = anyagRoC(x.anyagId, x.nev); if (rc) { tomeg += rc.ro * x.dCm / 100; becsult ||= rc.becsult; } }
  const ket = nemHatarolo(r.szerep);
  // MSZ EN ISO 13786 (vastagsági módszer): a legkisebb a szerkezet fele, az első hőszigetelő rétegig, 0,10 m
  const hatar = Math.min(0.1, vastag / 2);
  const b = kappaOldal(r.retegek, hatar);
  const k = ket ? kappaOldal([...r.retegek].reverse(), hatar) : { kappa: 0, becsult: false };
  return { tomeg, kappa: b.kappa + k.kappa, becsult: becsult || b.becsult || k.becsult };
}

export const HOTAROLO_KAT = epuletfizika.HOTAROLO_KEPESSEG;
export type HotaroloKat = keyof typeof HOTAROLO_KAT;
/** A Cm,eff/AN-hez legközelebbi 6.5. táblázati kategória (a szomszédos értékek számtani közepe a határ). */
export function hotaroloKategoria(fajl: number): HotaroloKat {
  return fajl < 142.5 ? 'konnyu' : fajl < 235 ? 'kozepes' : fajl < 420 ? 'nehez' : 'nagyon_nehez';
}

export interface TomegSor { nev: string; A: number; tomeg: number; kappa: number; becsult: boolean; belso: boolean; retegrendId: string }
/** Az épület szerkezetei: a határoló opak felületek (nettó felülettel, belülről) és a belső szerkezetek (mindkét oldalról). */
export function epuletHotarolo(p: Projekt, AN: number): { sorok: TomegSor[]; Cm: number; fajl: number | null; tomegFajl: number | null } {
  const csop = new Map<string, TomegSor>();
  for (const f of p.feluletek) {
    if ((f.fajta !== 'opak' && f.fajta !== 'padlo') || !f.retegrendId) continue;
    const r = p.retegrendek.find((x) => x.id === f.retegrendId);
    if (!r) continue;
    const A = f.fajta === 'padlo' ? f.A ?? 0 : feluletNettoA(p, f);
    const s = csop.get(r.id);
    if (s) { s.A += A; continue; }
    const t = retegrendTomeg(r);
    csop.set(r.id, { nev: r.nev, A, ...t, belso: false, retegrendId: r.id });
  }
  for (const b of p.belsoSzerkezetek ?? []) {
    const r = p.retegrendek.find((x) => x.id === b.retegrendId);
    if (!r) continue;
    const t = retegrendTomeg(r);
    csop.set(`b|${b.id}`, { nev: r.nev, A: b.A, ...t, belso: true, retegrendId: r.id });
  }
  const sorok = [...csop.values()];
  const Cm = sorok.reduce((s, x) => s + x.kappa * x.A, 0);
  const M = sorok.reduce((s, x) => s + x.tomeg * x.A, 0);
  return { sorok, Cm, fajl: AN > 0 ? Cm / AN : null, tomegFajl: AN > 0 ? M / AN : null };
}

/** A helyiségek szintjeinek sorrendje (pince < földszint < emeletek < tetőtér). */
function szintRang(n: string): number {
  const s = n.toLowerCase();
  if (/pince|alagsor|szuterén/.test(s)) return -1;
  if (/földszint|fsz|^fszt/.test(s)) return 0;
  const m = /(\d+)\.?\s*emelet/.exec(s); if (m) return Number(m[1]);
  if (/emelet/.test(s)) return 1;
  if (/tetőtér|padlás/.test(s)) return 50;
  return 10;
}

/**
 * A közbenső födémek és a belső falak felületének becslése a helyiségekből: födém – a legalsó szint fölötti szintek
 * helyiségeinek alapterülete (szint nélkül AN·(szintszám−1)/szintszám); belső fal – négyzetes helyiségekkel a kerületek
 * összegéből a homlokzati falhossz levonva, a felét véve (a fal két helyiséghez tartozik), szorozva a belmagassággal.
 */
export function belsoBecsles(p: Projekt): { fodemA: number; falA: number; fodemMagyar: string; falMagyar: string } {
  const h = p.helyisegek.filter((x) => x.kategoria !== 'gyengen_kapcsolt' && x.A > 0);
  const AN = h.reduce((s, x) => s + x.A, 0);
  const szintek = [...new Set(h.map((x) => x.szint).filter((x): x is string => !!x))];
  let fodemA: number, fodemMagyar: string;
  if (szintek.length > 1) {
    const also = szintek.reduce((a, b) => (szintRang(b) < szintRang(a) ? b : a));
    fodemA = h.filter((x) => x.szint && x.szint !== also).reduce((s, x) => s + x.A, 0);
    fodemMagyar = `a(z) ${also} fölötti szintek helyiségeinek alapterülete`;
  } else {
    const n = Math.max(1, p.meta.szintek || 1);
    fodemA = n > 1 ? (AN * (n - 1)) / n : 0;
    fodemMagyar = n > 1 ? `AN × (${n} − 1) / ${n} (szintek száma az Épület lépésből)` : 'egyszintes épület – nincs közbenső födém';
  }
  const hAtl = h.length ? h.reduce((s, x) => s + x.h * x.A, 0) / (AN || 1) : 2.7;
  const kulsoFalA = p.feluletek.filter((f) => f.fajta === 'opak' && p.retegrendek.find((r) => r.id === f.retegrendId)?.szerep === 'fal').reduce((s, f) => s + (f.A ?? 0), 0);
  // a homlokzati fal (bruttó) felülete / szintmagasság (belmagasság + ~0,3 m födém) = a szintek külső kerületének összege
  const Lkulso = kulsoFalA / (hAtl + 0.3);
  const L = Math.max(0, (h.reduce((s, x) => s + 4 * Math.sqrt(x.A), 0) - Lkulso) / 2);
  return { fodemA, falA: L * hAtl, fodemMagyar, falMagyar: `négyzetes helyiségekkel: (Σ 4·√A − homlokzati falhossz) / 2 ≈ ${L.toFixed(1).replace('.', ',')} m × ${hAtl.toFixed(2).replace('.', ',')} m belmagasság` };
}
