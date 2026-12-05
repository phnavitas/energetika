/**
 * Metszet elemzése (2. kör): rétegrend-feliratok („F01 KÜLSŐ FAL RÉTEGREND” fejléc alatt „vastagság + megnevezés”
 * sorok), a szerkezet szerepe és rétegei az anyagkatalógusra képezve; szintmagasság-jelek alapján szintszám és belmagasság.
 */
import type { Szoveg } from './kinyeres';
import { szovegJavit, szamErtek } from './alaprajz';
import type { Szerep, RetegUI } from './tipusok';

export interface TervReteg {
  /** Vastagság cm-ben; null: „--” (pl. termett talaj) vagy nincs megadva. */
  dCm: number | null;
  /** „3 rtg.” – rétegszámmal megadott vékony bevonat (festés, glett). */
  rtg?: number;
  leiras: string;
}
export interface TervRetegrend {
  kod: string; cim: string; retegek: TervReteg[];
  x: number; y: number;
}

const FEJLEC_KOD = /^[A-ZÁÉ]{1,3}[-. ]?\d{1,3}(?:\.\d{1,2})?[a-z]?[*'’´`]{0,3}\.?$/;
const FEJLEC_CIM = /rétegrend|rétegfelépítés|réteg-?rend/i;
/** Szerkezetnév a rétegrend-fejlécben („homlokzati fal”, „emelet födém”, „zöldtető”). */
const SZERKEZET_SZO = /fal\b|fal |padló|padlo|födém|fodem|tető|teto|lemez|aljzat|szerkezet|rétegrend/i;
const VASTAG = /^(?:[>≥]\s*)?(\d+(?:[,.]\d+)?)\s*(cm|mm|m)\.?$|^(\d+)\s*rtg\.?$|^-{1,3}$|^–$/i;

/** Faszelvény-jellegű réteg („4,5/14,4 cm szarufa”, „5/19 fa tartóváz közötte …”): a per jel utáni szám a magasság. */
const FA_SZELVENY = /szaru|gerend|palló|pallo|tartóváz|tartovaz|\bváz\b|borda|\bléc|lécez|fa ?váz|faváz|párnafa|szelemen|fogópár|\bfa\b/i;
function vastagsag(s: string, leiras = ''): { dCm: number | null; rtg?: number } | null {
  // faszelvény („5/15 cm födémgerenda közötte …”, „5/19” mértékegység nélkül): a réteg vastagsága a szelvény magassága
  const szelv = /^(\d+(?:[,.]\d+)?)\s*\/\s*(\d+(?:[,.]\d+)?)\s*(cm)?\.?$/i.exec(s.trim());
  if (szelv && FA_SZELVENY.test(leiras)) return { dCm: szamErtek(szelv[2]!) };
  // „10+8 cm” → 18 cm; „2-6 cm” (lejtésben) → 4 cm átlag
  // „> 200 mm”, „≥ 70 mm” (lejtésben legalább) → a megadott érték
  s = s.trim().replace(/^[>≥]\s*/, '').replace(/^\(\s*/, '').replace(/\)+$/, '')
    // „22+ cm” (lejtésképzés: legalább) → 22 cm
    .replace(/^(\d+(?:[,.]\d+)?)\s*\+\s*(?=cm|mm|m\b)/, '$1 ')
    // „30-37,5-40 cm” (falszakaszonként eltérő vastagság): a legkisebb
    .replace(/^(\d+(?:[,.]\d+)?)(?:\s*[-–]\s*\d+(?:[,.]\d+)?){2,}(?=\s*(?:cm|mm|m)\b)/, '$1')
    // „0/5 cm” (változó vastagság) → átlag
    .replace(/^(\d+(?:[,.]\d+)?)\s*\/\s*(\d+(?:[,.]\d+)?)/, (_m, a: string, b: string) => String((szamErtek(a) + szamErtek(b)) / 2).replace('.', ','))
    .replace(/^(\d+(?:[,.]\d+)?)\s*\+\s*(\d+(?:[,.]\d+)?)/, (_m, a: string, b: string) => String(szamErtek(a) + szamErtek(b)).replace('.', ','))
    .replace(/^(\d+(?:[,.]\d+)?)\s*[-–]\s*(\d+(?:[,.]\d+)?)/, (_m, a: string, b: string) => String((szamErtek(a) + szamErtek(b)) / 2).replace('.', ','));
  const m = VASTAG.exec(s);
  if (!m) return null;
  if (m[1]) { const v = szamErtek(m[1]); const e = m[2]!.toLowerCase(); return { dCm: Math.round((e === 'mm' ? v / 10 : e === 'm' ? v * 100 : v) * 1000) / 1000 }; }
  if (m[3]) return { dCm: null, rtg: Number(m[3]) };
  return { dCm: null };
}

/** Egy sorba eső szövegdarabok összefűzése (a közel érintkezőket szóköz nélkül: „hőszigetelé” + „s”). */
function sorFuz(t: Szoveg[]): string {
  const r = [...t].sort((a, b) => a.x - b.x);
  let s = '';
  for (let i = 0; i < r.length; i++) {
    const elozo = r[i - 1];
    const res = elozo ? r[i]!.x - (elozo.x + elozo.szel) : 0;
    s += (i && res > r[i]!.meret * 0.15 ? ' ' : '') + szovegJavit(r[i]!.s);
  }
  return s.replace(/\s+/g, ' ').trim();
}

/** Egy szövegdarabba írt „vastagság + leírás” („1,8 mm PVC vízszigetelés”, „5+2 cm kerámia burkolat”) két darabra bontva. */
const EGYBEN_SOR = /^(\(?\s*\d+(?:[,.]\d+)?(?:\s*[-–+/]\s*\d+(?:[,.]\d+)?)?\s*\+?\s*(?:cm|mm|m)\.?|\(?\s*\d+\s*rtg\.?)\s+(\p{L}.*)$/u;
function egybenBont(t: Szoveg): Szoveg[] {
  const m = EGYBEN_SOR.exec(t.s.trim());
  if (!m) return [t];
  const n = Math.max(1, t.s.trim().length), xL = t.x + t.szel * (t.s.trim().length - m[2]!.length) / n;
  return [{ ...t, s: m[1]!, szel: t.szel * m[1]!.length / n }, { ...t, s: m[2]!, x: xL, szel: t.x + t.szel - xL }];
}

function fejlecBlokkok(sz: Szoveg[]): TervRetegrend[] {
  const vsz = sz.filter((t) => Math.abs(t.szog) < 2).flatMap(egybenBont);
  const fejlecek: { kod: Szoveg; cim: Szoveg; fejNelkul?: boolean; cim2?: Szoveg }[] = [];
  for (const k of vsz) {
    const egyben = /^([A-ZÁÉ]{1,3}[-.]?\d{1,3}[a-z]?)\.?\s+(\S.{3,})$/.exec(szovegJavit(k.s));
    if (egyben && SZERKEZET_SZO.test(egyben[2]!)) {
      const kodResz = k.szel * egyben[1]!.length / Math.max(1, szovegJavit(k.s).length);
      fejlecek.push({ kod: { ...k, s: egyben[1]!, szel: kodResz }, cim: { ...k, s: egyben[2]!, x: k.x + kodResz + k.meret * 0.3, szel: k.szel - kodResz } });
      continue;
    }
    if (!FEJLEC_KOD.test(k.s.trim())) {
      // jel nélküli fejléc („Oromfal rétegrend”, „Külső térelhatároló fal rétegrend”): sor eleji cím, alatta a rétegek
      // (fölötte / előtte nem áll jel – az a jeles fejléc címe)
      const ks = k.s.trim();
      if (ks.length <= 60 && /(?:^|\s)(?:rétegrend|rétegfelépítés)\s*:?$/i.test(ks) && /\p{L}{3}/u.test(ks.replace(/rétegrend|rétegfelépítés/gi, ''))
        && !vsz.some((t) => t !== k && FEJLEC_KOD.test(t.s.trim()) && ((Math.abs(t.y - k.y) < Math.max(k.meret, t.meret) * 0.4 && t.x < k.x && k.x - t.x < k.meret * 25) || (t.y < k.y && k.y - t.y < k.meret * 2.2 && Math.abs(t.x - k.x) < k.meret * 1.5)))
        // (két soros jeles cím második sora: „R06 ALÚRÓL HŰLŐ” / „KÖZBENSŐ FÖDÉM RÉTEGREND”)
        && !vsz.some((t) => t !== k && t.y < k.y && k.y - t.y < k.meret * 2.2 && t.x < k.x + k.szel && t.x + t.szel > k.x - k.meret * 6 && FEJLEC_KOD.test((t.s.trim().split(/\s+/)[0] ?? '').replace(/\.$/, ''))))
        fejlecek.push({ kod: { ...k, s: '' }, cim: k });
      continue;
    }
    let cim = vsz.filter((t) => t !== k && Math.abs(t.y - k.y) < k.meret * 0.4 && t.x > k.x && t.x - (k.x + k.szel) < k.meret * 6)
      .sort((a, b) => a.x - b.x)[0];
    // a jel alatti sorban álló cím („R1” / „Padló rétegrend”)
    if (!cim) cim = vsz.filter((t) => t !== k && t.y > k.y + k.meret * 0.6 && t.y < k.y + k.meret * 2.2 && Math.abs(t.x - k.x) < k.meret * 1.5 && /\p{L}{3}/u.test(t.s)
      && (FEJLEC_CIM.test(t.s) || SZERKEZET_SZO.test(t.s)) && !VASTAG.test(t.s.trim())).sort((a, b) => a.y - b.y)[0];
    // a fejléc több szövegdarabból is állhat („Általános” + „FÖDÉM RÉTEGREND”)
    let cimT = cim;
    while (cimT) {
      const c = cimT;
      const kov = vsz.filter((t) => t !== c && t !== k && Math.abs(t.y - c.y) < c.meret * 0.3 && t.x > c.x + c.szel - c.meret * 0.5 && t.x - (c.x + c.szel) < c.meret * 1.5 && Math.abs(t.meret - c.meret) < c.meret * 0.15)
        .sort((a, b) => a.x - b.x)[0];
      if (!kov) break;
      cimT = { ...c, s: c.s + ' ' + kov.s, szel: kov.x + kov.szel - c.x };
      if (cimT.s.length > 80) break;
    }
    if (cimT) cim = cimT;
    if (cim && (FEJLEC_CIM.test(cim.s) || (cim.s === cim.s.toUpperCase() && /\p{L}{4}/u.test(cim.s)) || (cim.meret >= k.meret * 0.9 && SZERKEZET_SZO.test(cim.s)))) {
      // két soros nagybetűs cím („ALÚRÓL HŰLŐ” / „KÖZBENSŐ FÖDÉM RÉTEGREND”): a második sor is a cím része, nem réteg
      const c0 = cim;
      const c2 = !/(rétegrend|rétegfelépítés)\s*:?$/i.test(c0.s) && c0.s === c0.s.toUpperCase() ? vsz.find((t) => t !== c0 && t !== k && t.y > c0.y + c0.meret * 0.6 && t.y < c0.y + c0.meret * 1.6
        && Math.abs(t.x - c0.x) < c0.meret && Math.abs(t.meret - c0.meret) < c0.meret * 0.15 && t.s.trim() === t.s.trim().toUpperCase() && /\p{Lu}{4}/u.test(t.s) && !VASTAG.test(t.s.trim())
        && /(rétegrend|rétegfelépítés)\s*:?$/i.test(t.s.trim())) : undefined;
      fejlecek.push({ kod: k, cim: c2 ? { ...c0, s: `${c0.s.trim()} ${c2.s.trim()}` } : c0, ...(c2 ? { cim2: c2 } : {}) }); continue;
    }
    // cím nélküli fejléc: a jel alatti sor már réteg, a vastagsága a sor végén („R2” / „Lindab ROOF tetőpanel …… 10 cm”)
    {
      const alatta = vsz.filter((t) => t !== k && t.y > k.y + k.meret * 0.6 && t.y < k.y + k.meret * 2.2 && Math.abs(t.x - k.x) < k.meret * 1.5 && /\p{L}{3}/u.test(t.s) && !VASTAG.test(t.s.trim()))
        .sort((a, b) => a.y - b.y)[0];
      // (a jel sorában jobbra álló következő jel – a szomszéd tábla – a blokk jobb széle)
      const kovJel = Math.min(Infinity, ...vsz.filter((t) => t !== k && Math.abs(t.y - k.y) < k.meret * 0.4 && t.x > k.x && FEJLEC_KOD.test(t.s.trim())).map((t) => t.x));
      if (alatta && alatta.meret < k.meret * 0.9 && !vsz.some((t) => t !== k && Math.abs(t.y - k.y) < k.meret * 0.4 && t.x > k.x && t.x - (k.x + k.szel) < k.meret * 6)
        && vsz.some((t) => t !== alatta && Math.abs(t.y - alatta.y) < alatta.meret * 0.4 && t.x > alatta.x + alatta.szel && t.x - (alatta.x + alatta.szel) < alatta.meret * 15 && /^(?:\d+(?:[,.]\d+)?\s*(?:cm|mm)|\d+\s*rtg)\.?$/i.test(t.s.trim())
          // (a sor végén: utána a sorban nincs leírás – különben a szomszéd tábla bal oldali vastagsága)
          && !vsz.some((u) => u !== t && Math.abs(u.y - t.y) < t.meret * 0.4 && u.x > t.x && u.x < kovJel - k.meret * 0.5 && u.x - (t.x + t.szel) < t.meret * 25 && /\p{L}{3}/u.test(u.s.replace(/\b(cm|mm|rtg)\b/gi, ''))))) {
        fejlecek.push({ kod: k, cim: { ...alatta, s: '' } }); continue;
      }
    }
    // cím nélküli blokk: a jel sorában rögtön a réteg vastagsága („P1.1  10 mm  greslap”) – az első réteg a jel sorában
    const sorban = vsz.filter((t) => t !== k && Math.abs(t.y - k.y) < k.meret * 0.4 && t.x > k.x && t.x - (k.x + k.szel) < k.meret * 4).sort((a, b) => a.x - b.x);
    if (sorban[0] && VASTAG.test(sorban[0].s.trim()) && !/^-{1,3}$|^–$/.test(sorban[0].s.trim())) {
      const leiras = vsz.filter((t) => t !== k && Math.abs(t.y - k.y) < k.meret * 0.4 && t.x > sorban[0]!.x && t.x - (k.x + k.szel) < k.meret * 15 && /\p{L}{3}/u.test(t.s.replace(/\b(cm|mm|rtg)\b\.?/gi, ''))).sort((a, b) => a.x - b.x)[0];
      if (leiras) fejlecek.push({ kod: k, cim: { ...leiras, s: '' }, fejNelkul: true });
    } else if (!sorban.length || /\p{L}{3}/u.test(sorban[0]!.s)) {
      const sorban2 = vsz.filter((t) => t !== k && Math.abs(t.y - k.y) < k.meret * 0.4 && t.x > k.x && t.x - (k.x + k.szel) < k.meret * 15).sort((a, b) => a.x - b.x);
      if (!sorban2[0] || !/\p{L}{3}/u.test(sorban2[0].s)) continue;
      // „F1  külső vékonyvakolat rendszer” (vastagság nélküli első réteg), a következő sor a vastagság-oszlopban kezdődik
      const kov = vsz.filter((t) => t.y > k.y + k.meret * 0.6 && t.y < k.y + k.meret * 3.6 && t.x >= k.x - k.meret && t.x < sorban2[0]!.x - k.meret * 0.3); // (a következő 1–3 sor egyikében)
      if (kov.some((t) => VASTAG.test(t.s.trim()) && !/^-{1,3}$|^–$/.test(t.s.trim()))) fejlecek.push({ kod: k, cim: { ...sorban2[0], s: '' }, fejNelkul: true });
    }
  }
  const ki: TervRetegrend[] = [];
  for (const { kod, cim, fejNelkul, cim2 } of fejlecek) {
    const xV = kod.x, xL0 = cim.x;
    // a blokk szélessége: a következő, azonos sorban jobbra lévő fejlécig
    // oszlopszélesség: a fejlécek oszlopainak távolsága (a legjobb szélső oszlopnál a szomszédé)
    const oszlopX = [...new Set(fejlecek.map((f) => Math.round(f.kod.x / 5) * 5))].sort((a, b) => a - b);
    const lepes = oszlopX.slice(1).map((v, i) => v - oszlopX[i]!).filter((d) => d > kod.meret * 5);
    const szel = lepes.length ? Math.min(...lepes) : kod.meret * 30;
    const jobb = fejlecek.filter((f) => f.kod !== kod && Math.abs(f.kod.y - kod.y) < kod.meret && f.kod.x > kod.x).map((f) => f.kod.x).sort((a, b) => a - b)[0] ?? kod.x + szel;
    const lent = fejlecek.filter((f) => f.kod !== kod && Math.abs(f.kod.x - kod.x) < kod.meret * 2 && f.kod.y > kod.y).map((f) => f.kod.y).sort((a, b) => a - b)[0] ?? Infinity;
    const tagok = vsz.filter((t) => t.s.trim() && t.y > kod.y + (fejNelkul ? -kod.meret * 0.4 : kod.meret * 0.4) && t.y < lent - kod.meret * 0.4 && t.x >= xV - kod.meret && t.x < jobb - kod.meret * 0.5 && t !== cim && t !== kod && t !== cim2);
    // csak a rétegsorok betűméretével egyező szövegek (a mellette lévő rajzpecsét, megjegyzés nem)
    {
      const m = tagok.filter((t) => VASTAG.test(t.s.trim()) || /^(cm|mm|rtg\.?)$/i.test(t.s.trim()) || /^\d+(?:[,.]\d+)?$/.test(t.s.trim())).map((t) => t.meret).sort((a, b) => a - b);
      const med = m[m.length >> 1];
      if (med) for (let i = tagok.length - 1; i >= 0; i--) if (Math.abs(tagok[i]!.meret - med) > med * 0.1) tagok.splice(i, 1);
    }
    // a leírások oszlopa: a sorok betűs (nem mértékegység) szövegeinek bal széle
    const betus = tagok.filter((t) => /\p{L}{3}/u.test(t.s) && !/^(cm|mm|rtg\.?)$/i.test(t.s.trim()) && !VASTAG.test(t.s.trim()));
    // a leírásoszlop bal széle: a betűs darabok leggyakoribb kezdő x-e (egy-egy oszlopon kívül írt sor ne tolja el)
    let xL = xL0;
    if (betus.length) {
      const db = new Map<number, number>([[Math.round(xL0 / (kod.meret * 0.5)), 1]]); // a fejléc címe is szavaz
      for (const t of betus) { const kx = Math.round(t.x / (kod.meret * 0.5)); db.set(kx, (db.get(kx) ?? 0) + 1); }
      const leggy = [...db.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
      xL = Math.min(...betus.filter((t) => Math.abs(t.x / (kod.meret * 0.5) - leggy) <= 1).map((t) => t.x));
    }
    // a sor végén, jobbra igazított vastagság-oszlop („Ipari beton padló …… 15 cm”)
    const jobbV = new Set<Szoveg>();
    {
      const jo = tagok.filter((t) => t.x > xL + kod.meret * 3 && VASTAG.test(t.s.trim()) && !/^-{1,3}$|^–$/.test(t.s.trim())
        && tagok.some((u) => u !== t && Math.abs(u.y - t.y) < t.meret * 0.45 && u.x < t.x && u.x <= xL + kod.meret * 12 && t.x - (u.x + u.szel) < kod.meret * 15 && /\p{L}{3}/u.test(u.s)));
      const vegek = jo.map((t) => t.x + t.szel).sort((a, b) => a - b); const med = vegek[vegek.length >> 1];
      if (med !== undefined) for (const t of jo) if (Math.abs(t.x + t.szel - med) < kod.meret * 1.5) jobbV.add(t);
      if (jobbV.size < 1 || tagok.filter((t) => t.x < xL - kod.meret * 0.3 && VASTAG.test(t.s.trim())).length >= jobbV.size) jobbV.clear();
    }
    // a leírásoszlopon túl kezdődő szöveg (szomszédos rajzpecsét, megjegyzés) nem a blokk része
    for (let i = tagok.length - 1; i >= 0; i--) if (tagok[i]!.x > xL + kod.meret * 12 && !jobbV.has(tagok[i]!)) tagok.splice(i, 1);
    // sorokba rendezés
    const sorok: Szoveg[][] = [];
    for (const t of [...tagok].sort((a, b) => a.y - b.y)) {
      const s = sorok.find((r) => Math.abs(r[0]!.y - t.y) < t.meret * 0.45);
      if (s) s.push(t); else sorok.push([t]);
    }
    // a tábla vége: nagy függőleges hézag a sorok között (alatta már a rajzpecsét, megjegyzés)
    {
      const kozok = sorok.slice(1).map((r, i) => r[0]!.y - sorok[i]![0]!.y).sort((a, b) => a - b);
      const tipikus = kozok.length ? kozok[kozok.length >> 1]! : kod.meret * 1.3;
      const elso = sorok.length ? sorok[0]![0]!.y - kod.y : 0;
      for (let i = 1; i < sorok.length; i++) if (sorok[i]![0]!.y - sorok[i - 1]![0]!.y > Math.max(tipikus * 2.5, kod.meret * 2.5)) { sorok.splice(i); break; }
      if (sorok.length && elso > Math.max(tipikus * 3, kod.meret * 4)) sorok.splice(0);
    }
    // rajzpecsét / cégadat sorok (cégnév, cím, adószám, telefon) nem rétegek
    for (let i = sorok.length - 1; i >= 0; i--) { const t = sorok[i]!.map((x) => x.s).join(' '); if (/adósz|adószám|\bkft\.?|\bbt\.?\b|\bzrt\.?|\bnyrt|\btel\.?:|telefon|e-?mail|@|\bhrsz|^\d{4}\s+\p{Lu}\p{Ll}+$|\bu\.\s*\d+|utca\s+\d|tervező|megrendelő|építtető/iu.test(t)) sorok.splice(i, 1); }
    const retegek: TervReteg[] = [];
    let elozoY = kod.y;
    // jelölt táblázat: minden réteg sora a vastagság-oszlopban kezdődik („8 cm”, „1 rtg”, vagy „-” vastagság nélkül);
    // ilyenkor a jelölés nélküli sor mindig az előző réteg leírásának folytatása
    const jeloltSor = (r: Szoveg[]) => r.some((t) => t.x < xL - kod.meret * 0.3 && /^(?:-{1,3}|–|\d+(?:[,.]\d+)?\s*(?:cm|mm|m)|\d+\s*rtg\.?)$/i.test(t.s.trim()));
    const kotojeles = sorok.filter((r) => r.some((t) => t.x < xL - kod.meret * 0.3 && /^(-{1,3}|–)$/.test(t.s.trim()))).length;
    const jelolt = kotojeles >= 2;
    for (const r of sorok) {
      const y = r[0]!.y;
      if (y - elozoY > kod.meret * 2.6) break; // a blokk vége
      elozoY = y;
      // vastagság: a leírásoszloptól balra eső, betűt (a mértékegységen kívül) nem tartalmazó darabok
      const betuE = (t: Szoveg) => /\p{L}{3}/u.test(t.s.replace(/\b(cm|mm|rtg)\b\.?/gi, ''));
      const bal = r.filter((t) => (t.x < xL - kod.meret * 0.3 && !betuE(t)) || jobbV.has(t));
      const jobbR = r.filter((t) => !bal.includes(t));
      // a vastagság-oszlopban kezdődő leírás („kültéri vakolat”) önálló réteg, nem az előző folytatása
      const balraKezd = jobbR.some((t) => t.x < xL - kod.meret * 0.3);
      const leiras = sorFuz(jobbR).replace(/^[.,]$/, '').replace(/\)\s*\)$/, ')');
      const v = bal.length ? vastagsag(sorFuz(bal), leiras) : null;
      if (!v && /:$/.test(leiras)) continue; // „vizeshelyiségben:” – feltétel-felirat
      if (!leiras && !v) continue;
      if (jelolt && !jeloltSor(r) && retegek.length) { retegek.at(-1)!.leiras += ' ' + leiras; continue; }
      if (v) retegek.push({ ...v, leiras });
      else if (balraKezd) retegek.push({ dCm: null, leiras });
      else if (retegek.length && retegek.at(-1)!.leiras.endsWith(',')) retegek.at(-1)!.leiras += ' ' + leiras;
      else if (retegek.length && /^[a-záéíóöőúüű(]/.test(leiras)) retegek.at(-1)!.leiras += ' ' + leiras;
      // számmal kezdődő folytatás („0,034 W/mK hővezetési tényezővel …”, „20 cm-rel túlfuttatott …”)
      else if (retegek.length && /^\d+(?:[,.]\d+)?\s*(?:W\/mK|cm-|mm-|kg|°|%)/.test(leiras)) retegek.at(-1)!.leiras += ' ' + leiras;
      else retegek.push({ dCm: null, leiras });
    }
    // valódi rétegrend-tábla: legalább két réteg vastagsággal (a rajzon álló szerkezetjelölő felirat nem ilyen)
    // (kifejezetten „rétegrend” fejlécű táblánál egy is elég)
    // szerkezetnevű fejlécnél (pl. „homlokzati falszerkezet”) egy vastagságos réteg is elég, ha a blokk legalább 3 soros
    const egyEleg = FEJLEC_CIM.test(cim.s) || (SZERKEZET_SZO.test(cim.s) && retegek.length >= 3);
    // („Acél tartószerkezet – statikailag méretezett”: a vastagságát a statikai terv adja – méretezett rétegnek számít)
    if (retegek.filter((r) => r.dCm !== null || r.rtg || /statikai(?:lag)?\s+(?:méretezett|terv)/i.test(r.leiras)).length >= (egyEleg ? 1 : 2) && retegek.some((r) => r.dCm !== null || r.rtg)) ki.push({ kod: kod.s.trim().replace(/\.$/, ''), cim: sorFuz([cim]).replace(/\s*:\s*$/, '').replace(/\s*rétegrend(je)?\s*:?\s*$/i, '').trim(), retegek, x: kod.x, y: kod.y });
  }
  return ki;
}

/** Rétegsor-jellegű szöveg: vastagsággal kezdődik („30 cm fagyapot”, „1 rtg PE fólia”, „3/5 cm cserépléc”). */
const RETEG_SOR = /^-{1,3}\s+(\S.*)$|^(?:[>≥]\s*)?(\d+(?:[,.]\d+)?)(?:\s*[/+-]\s*\d+(?:[,.]\d+)?)?\s*(cm|mm)\.?\s+(\S.*)$|^(\d+)\s*rtg\.?\s+(\S.*)$/i;
/** Hátul álló vastagság („Ellenlécezés  3,5 cm”, „Páraáteresztő fólia  1 rtg.”). */
const RETEG_SOR_HATUL = /^(\D\S.*?)\s+(?:(\d+(?:[,.]\d+)?)\s*(cm|mm)|(\d+)\s*rtg)\.?$/i;
/** Egy rétegsor olvasása: vastagság + leírás, vagy null (nem rétegsor). */
function retegOlvas(s0: string): TervReteg | null {
  const s = s0.trim();
  const m = RETEG_SOR.exec(s);
  if (m) {
    if (m[1] !== undefined) return { dCm: null, leiras: m[1].trim().replace(/^[-–\s]+/, '') };
    if (m[5]) return { dCm: null, rtg: Number(m[5]), leiras: m[6]!.trim() };
    const v = vastagsag(s.slice(0, s.length - m[4]!.length).trim(), m[4]);
    return { dCm: v?.dCm ?? (m[3]!.toLowerCase() === 'mm' ? Number(m[2]!.replace(',', '.')) / 10 : Number(m[2]!.replace(',', '.'))), ...(v?.rtg ? { rtg: v.rtg } : {}), leiras: m[4]!.trim() };
  }
  const h = RETEG_SOR_HATUL.exec(s);
  if (h && /\p{L}{3}/u.test(h[1]!)) {
    if (h[4]) return { dCm: null, rtg: Number(h[4]), leiras: h[1]!.trim() };
    const d = Number(h[2]!.replace(',', '.'));
    return { dCm: h[3]!.toLowerCase() === 'mm' ? d / 10 : d, leiras: h[1]!.trim() };
  }
  return null;
}
/** Építőanyag / rétegszó: vastagság nélküli rétegsor felismeréséhez. */
const ANYAG_SZO = /szigetel|vakolat|beton|esztrich|aljzat|fólia|folia|lemez|gipszkarton|burkolat|falazat|tégla|porotherm|ytong|kavics|homok|zúzottkő|zúzott|talaj|cserép|zsindely|fedés|léc|deszka|osb|gyapot|\beps\b|\bxps\b|\bpir\b|ragasztó|tapasz|glett|festés|parketta|kerámia|szelemen|szaru|fedélszék|tartószerkezet|födém|vasbeton|habarcs|geotext/i;

/**
 * Rétegrendek a tartalomból (fejléctől függetlenül): egymás alá írt, azonos bal szélű sorok csoportja, amelynek
 * sorai jellemzően vastagsággal + anyagnévvel kezdődnek. A csoport fölötti (nem rétegsor) sor a cím, benne a jel.
 */
export function tartalmiBlokkok(sz: Szoveg[]): TervRetegrend[] {
  const vsz = sz.filter((t) => Math.abs(t.szog) < 2 && t.s.trim());
  // sorok: azonos alapvonalú, egymást közel követő szövegdarabok
  const sorok: { t: Szoveg[]; x: number; y: number; m: number; s: string; zart?: boolean }[] = [];
  for (const t of [...vsz].sort((a, b) => a.y - b.y || a.x - b.x)) {
    // a sor végi vastagság (külön oszlopban, a leírás után) lezárja a sort: a mellette kezdődő szöveg már a szomszédos tábla
    const r = sorok.find((q) => !q.zart && Math.abs(q.y - t.y) < t.meret * 0.4 && Math.abs(q.m - t.meret) < t.meret * 0.2 && t.x > q.t.at(-1)!.x && t.x - (q.t.at(-1)!.x + q.t.at(-1)!.szel) < t.meret * 3);
    const csakVastag = /^(?:\d+(?:[,.]\d+)?\s*(?:cm|mm)|\d+\s*rtg)\.?$/i.test(t.s.trim());
    // (a közvetlenül utána álló leírás előtti vastagság a következő tábla sorának eleje, nem az előző sor vége)
    // – kivéve, ha annak a leírásnak a sor végén saját vastagsága van (akkor ez az előző tábla sor végi oszlopa)
    const VO = /^(?:\d+(?:[,.]\d+)?\s*(?:cm|mm)|\d+\s*rtg)\.?$/i;
    // (ha az utána álló leírás oszlopának más soraiban a vastagság a sor végén áll – „Lindab ROOF tetőpanel …… 10 cm” –,
    // ez a bal oldali tábla sor végi oszlopa)
    const sorVegVastag = (u: Szoveg) => vsz.some((v) => v !== t && Math.abs(v.y - u.y) < u.meret * 0.4 && v.x > u.x + u.szel && v.x - (u.x + u.szel) < u.meret * 25 && VO.test(v.s.trim()));
    const utana = csakVastag && vsz.some((u) => u !== t && Math.abs(u.y - t.y) < t.meret * 0.4 && u.x > t.x && u.x - (t.x + t.szel) < t.meret * 3 && /\p{L}{3}/u.test(u.s.replace(/\b(cm|mm|rtg)\b/gi, ''))
      && !sorVegVastag(u) && !vsz.some((w) => w !== u && Math.abs(w.x - u.x) < u.meret * 0.5 && Math.abs(w.y - u.y) < u.meret * 6 && /\p{L}{3}/u.test(w.s) && sorVegVastag(w)));
    const zar = csakVastag && !utana && sorok.some((q) => q !== r && Math.abs(q.y - t.y) < t.meret * 0.4 && q.t.at(-1)!.x < t.x && t.x - (q.t.at(-1)!.x + q.t.at(-1)!.szel) < t.meret * 25 && /\p{L}{3}/u.test(q.s));
    if (r && !(zar && /\p{L}{3}/u.test(r.s) === false && r.t.length === 0)) { r.t.push(t); r.s = sorFuz(r.t); if (csakVastag && /\p{L}{3}/u.test(r.s.replace(/\b(cm|mm|rtg)\b/gi, ''))) r.zart = true; }
    else sorok.push({ t: [t], x: t.x, y: t.y, m: t.meret, s: szovegJavit(t.s), zart: zar });
  }
  // a sor végén, külön oszlopban álló vastagság („Ellenlécezés …… 3,5 cm”) a sorhoz tartozik
  for (let i = sorok.length - 1; i >= 0; i--) {
    const q = sorok[i]!; if (!q.zart || !/^(?:\d+(?:[,.]\d+)?\s*(?:cm|mm)|\d+\s*rtg)\.?$/i.test(q.s.trim())) continue;
    const bal = sorok.filter((u) => u !== q && Math.abs(u.y - q.y) < q.m * 0.4 && Math.abs(u.m - q.m) < q.m * 0.2 && u.t.at(-1)!.x < q.x && q.x - (u.t.at(-1)!.x + u.t.at(-1)!.szel) < q.m * 25 && /\p{L}{3}/u.test(u.s))
      .sort((a, b) => b.t.at(-1)!.x - a.t.at(-1)!.x)[0];
    if (bal) { bal.t.push(...q.t); bal.s = bal.s + '  ' + q.s.trim(); sorok.splice(i, 1); }
  }
  const retegSor = (s: string) => retegOlvas(s) !== null;
  const anyagSor = (s: string) => ANYAG_SZO.test(s) && s.length < 90;
  // a sor alapvonalán, tőle balra (legfeljebb ~25 betűnyire) szerkezetjel áll („F1”, „R2”): a sor a jel címe
  const jelSorban = (q: (typeof sorok)[number]) => sorok.some((c) => c !== q && Math.abs(c.y - q.y) < q.m * 0.5 && c.x < q.x && q.x - c.x < Math.max(c.m, q.m) * 25 && FEJLEC_KOD.test(c.s.trim()));
  // a jel sorában jobbra álló cím (a jel után, a következő jel előtt)
  const jelCime = (jel: (typeof sorok)[number]) => {
    const jobbra = sorok.filter((c) => c !== jel && Math.abs(c.y - jel.y) < jel.m * 0.5 && c.x > jel.x && c.x - jel.x < jel.m * 25).sort((a, b) => a.x - b.x);
    const c = jobbra[0];
    return c && !FEJLEC_KOD.test(c.s.trim()) && /\p{L}{3}/u.test(c.s) && !retegSor(c.s) ? c.s.trim() : '';
  };
  const ki: TervRetegrend[] = [];
  const hasznalt = new Set<number>();
  const rend = sorok.map((r, i) => ({ r, i })).sort((a, b) => a.r.x - b.r.x || a.r.y - b.r.y);
  for (const { r: kezd, i: ki0 } of rend) {
    if (hasznalt.has(ki0) || !retegSor(kezd.s)) continue;
    // a csoport: azonos bal szélű (± fél betű), lefelé legfeljebb 2,2 sortávolságra következő sorok; felfelé is bővül
    const tag = [ki0];
    // a leírásoszlop bal széle (a vastagság külön, jobbra igazított szövegben is állhat)
    const leirX = (q: (typeof sorok)[number]) => (q.t.find((u) => /\p{L}{3}/u.test(u.s.replace(/\b(cm|mm|rtg)\b\.?/gi, ''))) ?? q.t[0]!).x;
    const igazodik = (q: (typeof sorok)[number]) => (Math.abs(q.x - kezd.x) < kezd.m * 1.6 || Math.abs(leirX(q) - leirX(kezd)) < kezd.m * 0.6) && Math.abs(q.m - kezd.m) < kezd.m * 0.2;
    for (const irany of [1, -1]) {
      let akt = kezd;
      for (;;) {
        const kov = sorok.map((q, j) => ({ q, j })).filter(({ q, j }) => !tag.includes(j) && !hasznalt.has(j) && igazodik(q) && (irany > 0 ? q.y > akt.y : q.y < akt.y) && Math.abs(q.y - akt.y) < akt.m * 2.2)
          .sort((a, b) => Math.abs(a.q.y - akt.y) - Math.abs(b.q.y - akt.y))[0];
        // a következő tábla jeles címsora („10 Alacsony hajlású tető”, „P2 Padlásfödém”) nem réteg
        if (!kov || (!retegSor(kov.q.s) && /^(?:[A-ZÁÉ]{1,3}[-.]?\d{1,3}(?:\.\d{1,2})?\.?|\d{1,2}\.?)\s+\p{Lu}/u.test(kov.q.s.trim()))) break;
        // a jellel egy sorban, attól jobbra álló (kisbetűs) cím („F1 ……… homlokzati fal”) sem réteg
        if (!retegSor(kov.q.s) && jelSorban(kov.q)) break;
        // a „… RÉTEGREND” fejlécsor (két soros cím második sora) sem réteg
        if (!retegSor(kov.q.s) && /(?:rétegrend|rétegfelépítés)\s*:?$/i.test(kov.q.s.trim())) break;
        if (!(retegSor(kov.q.s) || anyagSor(kov.q.s) || /^[a-záéíóöőúüű(]/.test(kov.q.s))) {
          // terméknévvel kezdődő sor („ISO-LINE NEGRO C 4,5 Plast”): ha lefelé néhány sortávon belül újra rétegsor
          // következik ugyanebben az oszlopban (cím nélkül), a tábla folytatódik
          const tovabb = irany > 0 && sorok.some((q, j) => !tag.includes(j) && !hasznalt.has(j) && igazodik(q) && q.y > kov.q.y && q.y - kov.q.y < akt.m * 8 && retegSor(q.s)
            && !sorok.some((w) => igazodik(w) && w.y > kov.q.y && w.y < q.y && jelSorban(w)) && !jelSorban(kov.q));
          if (!tovabb) break;
        }
        tag.push(kov.j); akt = kov.q;
      }
    }
    const tagok = tag.map((j) => sorok[j]!).sort((a, b) => a.y - b.y);
    const vastagDb = tagok.filter((q) => retegSor(q.s) && !/^-{1,3}\s/.test(q.s.trim())).length;
    if (vastagDb < 2 || tagok.length < 3) continue;
    for (const j of tag) hasznalt.add(j);
    const retegek: TervReteg[] = [];
    for (const q of tagok) {
      const rr = retegOlvas(q.s);
      // zárójeles sor („(közte: 20 cm szálas hőszigetelés)”, „(alsó rétege …”) az előző réteg leírásának része
      if (retegek.length && /^\(/.test(q.s.trim())) { retegek.at(-1)!.leiras += ' ' + q.s.trim(); continue; }
      if (rr) retegek.push(rr);
      else if (retegek.length && (!anyagSor(q.s) || retegek.at(-1)!.leiras.endsWith(','))) retegek.at(-1)!.leiras += ' ' + q.s.trim();
      else retegek.push({ dCm: null, leiras: q.s.trim() });
    }
    // cím: a csoport fölötti, közeli, nem rétegsor (a jel vele egy sorban vagy tőle balra)
    const elso = tagok[0]!;
    // (legfeljebb két sor: „P1. TALAJON FEKVŐ PADLÓ RÉTEGREND” + „LAKÓTÉR” alcím – a jelet tartalmazó a fő cím)
    const cimJel = sorok.filter((q) => q.y < elso.y && elso.y - q.y < elso.m * 4.5 && q.x < elso.x + elso.m * 2 && q.x + q.t.reduce((t, u) => t + u.szel, 0) > elso.x - elso.m * 4 && !retegSor(q.s) && !VASTAG.test(q.s.trim()) && !/^\d+\s*rtg\.?$/i.test(q.s.trim()))
      .sort((a, b) => b.y - a.y).slice(0, 2);
    const cimSor = cimJel.find((q) => /^(?:[A-ZÁÉ]{1,3}[-.]?\d{1,3}|\d{1,2}\s+\p{L})/u.test(q.s.trim())) ?? cimJel.find((q) => elso.y - q.y < elso.m * 2.8);
    const alcim = cimSor && cimJel[0] !== cimSor && cimJel[0] && !(Math.abs(cimJel[0].y - cimSor.y) < cimSor.m * 0.5) ? cimJel[0].s.trim() : '';
    let kod = '', cim = '';
    if (cimSor) {
      const km = /^([A-ZÁÉ]{1,3}[-.]?\d{1,3}(?:\.\d{1,2})?[a-z]?|\d{1,2})\.?\s*[-–:]?\s*(\p{L}.*)$/u.exec(cimSor.s.trim());
      if (km) { kod = km[1]!; cim = km[2]!; }
      else if (FEJLEC_KOD.test(cimSor.s.trim())) { kod = cimSor.s.trim().replace(/\.$/, ''); cim = jelCime(cimSor); }
      else cim = cimSor.s.trim();
      // a jel a cím előtt külön szövegként (balra, azonos sorban)
      if (!kod) { const jel = vsz.find((t) => Math.abs(t.y - cimSor.y) < t.meret * 0.5 && t.x < cimSor.x && cimSor.x - (t.x + t.szel) < t.meret * 6 && FEJLEC_KOD.test(t.s.trim())); if (jel) kod = jel.s.trim().replace(/\.$/, ''); }
    }
    cim = cim.replace(/\s*:\s*$/, '').replace(/\s*rétegrend(je)?\s*:?\s*$/i, '').trim();
    if (alcim && !retegOlvas(alcim)) cim = /(?:rétegrend|rétegfelépítés)\s*:?$/i.test(alcim) ? `${cim} ${alcim.replace(/\s*(?:rétegrend(?:je)?|rétegfelépítés)\s*:?\s*$/i, '')}`.trim() : `${cim} – ${alcim.replace(/\s*:\s*$/, '')}`;
    // a csoport első sora fejléc („TALAJON FEKVŐ PADLÓ - Csarnoktér:”): cím
    if (retegek[0] && retegek[0].dCm === null && !retegek[0].rtg && /:\s*$/.test(retegek[0].leiras) && /^\p{Lu}{4}/u.test(retegek[0].leiras)) { cim = cim || retegek[0].leiras.replace(/\s*:\s*$/, ''); retegek.shift(); }
    if (!kod && FEJLEC_KOD.test(cim)) { kod = cim.replace(/\.$/, ''); cim = ''; }
    // nem rétegrend: jelmagyarázat; bekezdés közepéről induló csoport (kisbetűs első sor); a cím maga is rétegsor-tartalom
    if (/jelmagyar|jelkulcs|anyagjel/i.test(cim) || (retegek[0] && retegek[0].dCm === null && !retegek[0].rtg && !/^[-–]/.test(tagok[0]!.s.trim()) && /^[a-záéíóöőúüű]/.test(retegek[0].leiras)) || /\d+\s*(?:cm|mm|rtg)\b/i.test(cim)) continue;
    if (retegek.filter((r) => r.dCm !== null || r.rtg).length < 2) continue;
    const alair = JSON.stringify(retegek);
    if (ki.some((k) => JSON.stringify(k.retegek) === alair)) continue; // ugyanaz a tábla többször (több metszetlapon, kivágatban)
    ki.push({ kod: kod || `R${ki.length + 1}`, cim, retegek, x: cimSor?.x ?? elso.x, y: cimSor?.y ?? elso.y });
  }
  // egy másik tábla része (a tábla közepén megszakadt csoport): kimarad
  const lk = (r: TervReteg) => r.leiras.toLowerCase().slice(0, 25);
  return ki.filter((b) => !ki.some((c) => c !== b && c.retegek.length > b.retegek.length && b.retegek.filter((r) => c.retegek.some((q) => lk(q) === lk(r))).length >= 0.8 * b.retegek.length));
}

/** Rétegrend-táblák a lapon: a tartalom szerint (egymás alatti rétegsorok) és a fejléc szerint; az átfedők közül a fejléces. */
const vastagDb = (rs: TervReteg[]) => rs.filter((r) => r.dCm !== null || r.rtg).length;
export function retegrendBlokkok(sz: Szoveg[]): TervRetegrend[] {
  const fej = fejlecBlokkok(sz);
  const tart = tartalmiBlokkok(sz);
  const kulcs = (l: string) => l.toLowerCase().replace(/\s+/g, ' ').slice(0, 25);
  const ki = [...fej];
  for (const b of tart) {
    const sajat = new Set(b.retegek.map((r) => kulcs(r.leiras)));
    const fi = fej.findIndex((f) => f.retegek.filter((r) => sajat.has(kulcs(r.leiras))).length >= Math.min(2, sajat.size) || (!/^R\d+$/.test(b.kod) && f.kod.replace(/[\s.]/g, '') === b.kod.replace(/[\s.]/g, '')));
    // átfedésnél a fejléces olvasat marad (a jel, cím és a több soros leírások tagolása ott megbízhatóbb) – kivéve, ha
    // ugyanaz a tábla (azonos jel), és a tartalmi olvasat több sort különít el (a fejléces összevonta őket)
    if (fi < 0) ki.push(b);
    else if (!/^R\d+$/.test(b.kod) && ki[fi]!.kod.replace(/[\s.]/g, '') === b.kod.replace(/[\s.]/g, '') && vastagDb(b.retegek) > vastagDb(ki[fi]!.retegek)
      && ki[fi]!.retegek.some((r) => b.retegek.filter((q) => r.leiras.includes(q.leiras) && q.leiras.length >= 4).length >= 2)) ki[fi] = { ...ki[fi]!, retegek: b.retegek };
  }
  // vastagság nélküli folytatósor („– AT-L2)”, „– Austrotherm GRAFIT REFLEX)”): az előző réteg nyitott zárójelét zárja – annak
  // a leírásához tartozik, nem külön réteg
  const nyitott = (l: string) => (l.match(/\(/g)?.length ?? 0) > (l.match(/\)/g)?.length ?? 0);
  return ki.map((rr) => {
    const r2: TervReteg[] = [];
    for (const r of rr.retegek) {
      const el = r2.at(-1);
      if (el && r.dCm === null && !r.rtg && nyitott(el.leiras) && /\)/.test(r.leiras) && r.leiras.length <= 60) { r2[r2.length - 1] = { ...el, leiras: `${el.leiras} ${r.leiras.replace(/^[–-]\s*/, '')}` }; continue; }
      r2.push(r);
    }
    return r2.length === rr.retegek.length ? rr : { ...rr, retegek: r2 };
  });
}

// ——— szerep és anyag ———

export interface SzerepBecsles {
  szerep: Szerep | null;
  /** Nem a hőburok része (válaszfal, terasz, tetőfedés hideg padlás fölött) – alapból nem kerül át. */
  kihagy?: string;
  /** Feltételesen hőburok: terepszint alatti fűtött helyiségnél (fűtött pince) a talajjal érintkező fal, ill. padló – akkor átkerül. */
  feltetel?: 'terepAlatt';
  kovetelmenyKod: string;
  hoaramIrany: 'vizszintes' | 'felfele' | 'lefele';
  kulsoOldal: 'kulso' | 'futetlen' | 'belso';
}

export function szerepBecsles(rr: TervRetegrend, mind: TervRetegrend[]): SzerepBecsles {
  const c = (rr.cim + ' ' + rr.kod).toLowerCase();
  const reteg = rr.retegek.map((r) => r.leiras.toLowerCase()).join(' | ');
  const vanPadlasfodem = mind.some((m) => /padlás ?födém|padlas ?fodem/i.test(m.cim));
  // rétegek sorrendje (a táblában kívülről befelé / felülről lefelé): hőszigetelés a födém fölött vagy alatt
  const fodemI = rr.retegek.map((r) => /vasbeton|födém|fodem|monolit|zárófödém/i.test(r.leiras)).lastIndexOf(true);
  const hoszI = rr.retegek.flatMap((r, i) => /hőszigetel|hoszigetel|\bxps\b|\beps\b|\bpir\b|kőzetgyapot|rockwool|ásványgyapot|üveggyapot/i.test(r.leiras) && (r.dCm ?? 0) >= 8 ? [i] : []);
  const vizsz = /vízszigetel|vizszigetel|csapadékvíz|pvc|bitumenes/i.test(reteg);
  const lapostetoRetegek = fodemI >= 0 && vizsz && hoszI.some((i) => i < fodemI);
  const alulSzigetelt = fodemI >= 0 && hoszI.some((i) => i > fodemI) && !hoszI.some((i) => i < fodemI);
  // „HOMLOKZATI FAL – TETŐRÁÉPÍTÉS”: a cím eleje a szerkezet (fal), a többi a beavatkozás / épületrész
  if (/^\s*[-–]?\s*(homlokzati fal|külső fal|külső főfal|külső térelhatároló fal|térelhatároló fal)/.test(rr.cim.toLowerCase())) return { szerep: 'fal', kovetelmenyKod: 'homlokzati_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' };
  if (/terasz|erkély/.test(c) && (/tető|teto/.test(c) || lapostetoRetegek)) return { szerep: 'teto', kovetelmenyKod: 'lapostető', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  // cím nélkül is: térkő / kerti burkolat hőszigetelés nélkül – külső burkolt felület (járda, behajtó, fedett terasz)
  if (/térkő|terko|gyephézagos|járdalap|kerti burkolat/.test(reteg) && !/hőszigetel|hoszigetel|\beps\b|\bxps\b|\bpir\b|kőzetgyapot|üveggyapot/.test(reteg)) return { szerep: null, kihagy: 'Külső burkolat, nem a hőburok része.', kovetelmenyKod: '', hoaramIrany: 'lefele', kulsoOldal: 'kulso' };
  if (/terasz|járda|erkély|burkolt felület/.test(c)) return { szerep: null, kihagy: 'Külső burkolat, nem a hőburok része.', kovetelmenyKod: '', hoaramIrany: 'lefele', kulsoOldal: 'kulso' };
  if (/válaszfal|valaszfal/.test(c)) return { szerep: 'belso', kihagy: 'Belső válaszfal – két fűtött tér között.', kovetelmenyKod: '', hoaramIrany: 'vizszintes', kulsoOldal: 'belso' };
  if (/belső teherhordó|belső fal|teherhordó fal/.test(c) && !/külső|homlokzat/.test(c)) return { szerep: 'belso', kihagy: 'Belső fal – fűtött terek között nincs hőáram (fűtetlen helyiség, pl. garázs felé a határolásnál választható).', kovetelmenyKod: '', hoaramIrany: 'vizszintes', kulsoOldal: 'belso' };
  if (/lakáselválasztó|lakaselvalaszto|elválasztó fal/.test(c)) return { szerep: 'belso', kihagy: 'Fűtött lakások közötti fal (azonos hőmérsékletű terek között nincs hőáram).', kovetelmenyKod: 'szomszedos_futott', hoaramIrany: 'vizszintes', kulsoOldal: 'belso' };
  // (cím nélküli blokk: az első, vastagság nélküli „réteg” a szerkezet megnevezése – „külső lábazati fal – hőszigetelt
  // terepszint alatt”, Tarján)
  if (/lábazat|labazat|pincefal|talajjal érintkező fal/.test(c) || (!rr.cim.trim() && rr.retegek[0]?.dCm === null && /lábazati fal|pincefal|talajjal érintkező fal/i.test(rr.retegek[0].leiras)) || (!rr.cim.trim() && /lábazati gerenda/.test(reteg) && !/falazat|falazóblokk|tégla|vázkerámia|porotherm|ytong/.test(reteg))) return { szerep: 'fal', kihagy: 'Lábazati / talajjal érintkező fal – fűtött pince esetén a pincefal (talajjal érintkező fal) rétegrendje, egyébként a padló kerületi hőszigetelésénél (perem) vehető figyelembe.', feltetel: 'terepAlatt', kovetelmenyKod: 'talajjal_erintkezo_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' };
  if (/garázs felett|garazs felett|pince felett/.test(c) && /tető|teto/.test(c)) return { szerep: null, kihagy: 'Fűtetlen garázs / pince feletti tető – nem a fűtött hőburok része.', kovetelmenyKod: '', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  if (/garázs felett|garazs felett|pince felett|pince feletti|pincefödém/.test(c) && /födém|fodem|padló|padlo/.test(c)) return { szerep: 'pincefodem', kovetelmenyKod: 'also_zarofodem', hoaramIrany: 'lefele', kulsoOldal: 'futetlen' };
  if (/konzol|áthajtó|árkád|kiugr|külső tér felett|kültér felett|külső levegő felett|szabad levegő felett/.test(c) && /födém|fodem/.test(c)) return { szerep: 'pincefodem', kovetelmenyKod: 'arkadfodem', hoaramIrany: 'lefele', kulsoOldal: 'kulso' };
  // „Földszint feletti vízszintes záró szerkezet”: a legfelső fűtött szint fölötti zárófödém (hideg padlás felé)
  if (/vízszintes záró|vizszintes zaro|záró ?szerkezet|zárószerkezet/.test(c) && hoszI.length && !vizsz) return { szerep: 'padlas', kovetelmenyKod: 'padlasfodem', hoaramIrany: 'felfele', kulsoOldal: 'futetlen' };
  // „közbenső födém tetőszerkezet alatt”: a fedélszék alatti (hideg padlás felé) födém
  if (/(tető ?szerkezet|tetőszerk|fedélszék|fedélszerkezet|tető) alatt/.test(c) && /födém|fodem/.test(c)) return { szerep: 'padlas', kovetelmenyKod: 'padlasfodem', hoaramIrany: 'felfele', kulsoOldal: 'futetlen' };
  // „alulról hűlő (közbenső) födém”: alatta fűtetlen tér / külső levegő – alsó zárófödém
  if (/al[uú]l?r[oó]l h[uű]l[oő]/.test(c)) return { szerep: 'pincefodem', kovetelmenyKod: 'also_zarofodem', hoaramIrany: 'lefele', kulsoOldal: 'futetlen' };
  if (/emelet/.test(c) && /padló|padlo/.test(c) && lapostetoRetegek) return { szerep: 'teto', kovetelmenyKod: 'lapostető', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  if (/(emelet|közbenső|kozbenso|szintek közötti|általános)/.test(c) && /födém|fodem|padló|padlo/.test(c) && !/padlás|padlas|talaj|záró|zaro/.test(c)) return { szerep: 'belso', kihagy: 'Fűtött szintek közötti födém – nincs hőáram.', kovetelmenyKod: '', hoaramIrany: 'lefele', kulsoOldal: 'belso' };
  if (/padlás fal|padlas fal|padlástér felé|padlásfal/.test(c)) return { szerep: 'fal', kovetelmenyKod: 'futott_futetlen_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'futetlen' };
  if (/garázs|garazs/.test(c) && /padló|padlo/.test(c)) return { szerep: 'padlo', kihagy: 'Garázs / pince padlója – csak a terepszint alatti fűtött helyiségek (pl. pincei lépcsőház, gépészet) alatt hőburok.', feltetel: 'terepAlatt', kovetelmenyKod: 'talajon_fekvo_padlo', hoaramIrany: 'lefele', kulsoOldal: 'kulso' };
  if (/pincefal|terepszint alatt|terepszint alatti/.test(c)) return { szerep: 'fal', kihagy: 'Pincefal (terepszint alatt) – fűtött pince esetén a talajjal érintkező falként kerül át.', feltetel: 'terepAlatt', kovetelmenyKod: 'talajjal_erintkezo_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' };
  // tetőtér vízszintes része (kalapfödém): „magastető vízszintes belső felülettel” – fölötte kis hideg padlástér
  if (/magastető|magasteto/.test(c) && /vízszintes|vizszintes|kalap/.test(c)) return { szerep: 'padlas', kovetelmenyKod: 'padlasfodem', hoaramIrany: 'felfele', kulsoOldal: 'futetlen' };
  // zárófödém csapadékvíz elleni szigeteléssel (a hőszigetelés fölött): lapostető
  if (/zárófödém|zarofodem|záró födém/.test(c) && /vízszigetel|vizszigetel|csapadékvíz|\bpvc\b|\btpo\b|\bfpo\b|elasztomerbitum|bitumenes (?:vastag)?lemez/.test(reteg) && !/padlás|padlas/.test(c)) return { szerep: 'teto', kovetelmenyKod: 'lapostető', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  if (/padlás ?födém|padlas ?fodem|zárófödém/.test(c)) return { szerep: 'padlas', kovetelmenyKod: 'padlasfodem', hoaramIrany: 'felfele', kulsoOldal: 'futetlen' };
  if (/lapostető|lapos tető|járható tető|nem járható tető|zöldtető|zöld tető|alacs\.? hajlású|alacsony hajlású/.test(c)) return { szerep: 'teto', kovetelmenyKod: 'lapostető', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  if (/magastető|tető|teto|cserépfedés|cserepfedes|tetőfedés|fedés\b|héjazat/.test(c)) {
    if (vanPadlasfodem || /padlás|padlas/.test(c) || /padlástér|padlas/.test(reteg)) return { szerep: 'teto', kihagy: 'Hideg padlás fölötti tetőfedés – a hőburok a padlásfödém.', kovetelmenyKod: 'futott_tetoter', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
    return { szerep: 'teto', kovetelmenyKod: 'futott_tetoter', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  }
  // könnyűszerkezetes / fa födém vastag (≥ 12 cm) hőszigeteléssel, a fenti esetek (közbenső, pince, garázs) nélkül:
  // a legfelső szint fölötti zárófödém (padlásfödém)
  if (/födém|fodem/.test(c) && rr.retegek.some((r) => /hőszig|hoszig|gyapot|cellul|\beps\b|\bxps\b|\bpir\b/i.test(r.leiras) && (r.dCm ?? 0) >= 12)) return { szerep: 'padlas', kovetelmenyKod: 'padlasfodem', hoaramIrany: 'felfele', kulsoOldal: 'futetlen' };
  if (/pincefödém|pince feletti/.test(c)) return { szerep: 'pincefodem', kovetelmenyKod: 'also_zarofodem', hoaramIrany: 'lefele', kulsoOldal: 'futetlen' };
  if (/padló|padlo|aljzat/.test(c)) return { szerep: 'padlo', kovetelmenyKod: 'talajon_fekvo_padlo', hoaramIrany: 'lefele', kulsoOldal: 'kulso' };
  if (/fal/.test(c)) return { szerep: 'fal', kovetelmenyKod: 'homlokzati_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' };
  // a címből nem derül ki (pl. cím nélküli, csak jellel azonosított blokk) – a rétegekből:
  // talaj, tömörített feltöltés a rétegek között → talajon fekvő padló
  if (/termett talaj|tömörített|feltöltés|talajvisszatöltés|kavicságy/.test(reteg)) return { szerep: 'padlo', kovetelmenyKod: 'talajon_fekvo_padlo', hoaramIrany: 'lefele', kulsoOldal: 'kulso' };
  // szendvicspanel: tetőpanel → tető, falpanel → homlokzati fal (csarnok)
  if (/tetőpanel|tetopanel|roof ?panel/.test(reteg)) return { szerep: 'teto', kovetelmenyKod: 'futott_tetoter', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  if (/falpanel|wall ?panel|homlokzati panel/.test(reteg)) return { szerep: 'fal', kovetelmenyKod: 'homlokzati_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' };
  // falazat / vázkerámia / pórusbeton réteg, födém nélkül → homlokzati fal
  if (/falazat|porotherm|vázkerámia|vazkeramia|kitöltő fal|tégla|ytong|pórusbeton|porusbeton|zsalukő|vasbeton fal|vb\. fal/.test(reteg) && fodemI < 0) return { szerep: 'fal', kovetelmenyKod: 'homlokzati_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' };
  // csapadékvíz elleni szigetelés + hőszigetelés → (lapos / terasz-) tető, a táblázat sorrendjétől függetlenül
  const hoszNev = rr.retegek.some((r) => /hőszigetel|hoszigetel|\bxps\b|\beps\b|\bpir\b|kőzetgyapot|ásványgyapot|üveggyapot/i.test(r.leiras));
  if (vizsz && /csapadékvíz|csapadekviz|tetőszigetel|vízszigetelő lemez|pvc|epdm|bitumenes/.test(reteg) && hoszNev && !/lépéshang|lepeshang/.test(reteg)) return { szerep: 'teto', kovetelmenyKod: 'lapostető', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  // födém lépéshang-szigeteléssel, esztrichhel, vízszigetelés nélkül → fűtött szintek közötti födém
  if (fodemI >= 0 && /lépéshang|lepeshang|úsztatott|esztrich/.test(reteg) && !vizsz && !hoszI.length) return { szerep: 'belso', kihagy: 'Fűtött szintek közötti födém – nincs hőáram.', kovetelmenyKod: '', hoaramIrany: 'lefele', kulsoOldal: 'belso' };
  // födém fölötti hőszigetelés + vízszigetelés → lapostető; csak a födém alatti → fűtetlen tér / külső levegő feletti födém
  if (lapostetoRetegek) return { szerep: 'teto', kovetelmenyKod: 'lapostető', hoaramIrany: 'felfele', kulsoOldal: 'kulso' };
  if (alulSzigetelt) return { szerep: 'pincefodem', kovetelmenyKod: 'also_zarofodem', hoaramIrany: 'lefele', kulsoOldal: 'futetlen' };
  return { szerep: null, kihagy: 'A szerkezet szerepe nem állapítható meg a címből.', kovetelmenyKod: '', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' };
}

/** Rétegleírás → katalógusanyag. `kimarad`: a réteg a hőtechnikai számításban nem szerepel (indoklással). */
export function anyagKepez(leiras: string, dCm: number | null, szerep: Szerep | null): { anyagId?: string; legreteg?: 'zart' | 'intenziv'; kimarad?: string; megjegyzes?: string } {
  const n = leiras.toLowerCase();
  if (/^[–-]?\s*(festés|glettelés|glett\b|alapozó)/.test(n) || (/festés|glettelés|alapozó/.test(n) && !/vakolat|gipszkarton|beton|falazat/.test(n))) return { kimarad: 'Bevonat – elhanyagolható hővezetési ellenállás.' };
  if (/alumínium|aluminium|fémlemez|trapézlemez|hpl|kompozit/.test(n) && /burkolat|lemez/.test(n)) return { kimarad: 'Átszellőztetett homlokzatburkolat – a légrésen kívüli réteg nem számít.' };
  if (/termett talaj|talaj$|^talaj/.test(n)) return { kimarad: 'Talaj – a talajon fekvő padló számítása (MSZ EN ISO 13370) külön veszi figyelembe.' };
  if (/feltöltés/.test(n) && szerep === 'padlo') return { kimarad: 'Talajra kerülő feltöltés – a talajjal együtt a padlószámítás része.' };
  if (/cserép|cserepfed|lécezés|ellenléc|tetőfólia/.test(n)) return { kimarad: 'Átszellőztetett tetőfedés rétege.' };
  if (/padlástér|padlásté/.test(n)) return { kimarad: 'Fűtetlen padlástér.' };
  if (/légrés/.test(n)) return { legreteg: /kiszellőz|átszellőz|szellőztetett/.test(n) ? 'intenziv' : 'zart' };
  if (/kent vízszig|kenhető|kent szigetelés/.test(n)) return { kimarad: 'Kent vízszigetelés – elhanyagolható vastagság.' };
  if ((/filc|geotextil|szűrőréteg|szuroreteg|üvegszövet|háló\b/.test(n)) && !/beton|esztrich|aljzat|vakolat|habarcs/.test(n)) return { kimarad: 'Vékony elválasztó / szűrő / erősítő réteg – elhanyagolható hővezetési ellenállás.' };
  if (/vízelvezető|vizelvezeto|vízmegtartó|szivárgó|szivargo|drain|dombor/.test(n)) return { kimarad: 'Vízelvezető / szivárgó réteg – a hőtechnikai számításban nem vesszük figyelembe.' };
  if (/kultúrkeverék|ültetőközeg|termőföld|földvisszatöltés|visszatöltés|vegetáció/.test(n)) return { kimarad: 'Zöldtető-ültetőközeg / visszatöltés – a hőtechnikai számításban nem vesszük figyelembe.' };
  // visszatapadó (előre felhordott) talajvíz elleni szigetelés: HDPE (Preprufe) vagy FPO (SikaProof) lemez
  if (/sikaproof|\bfpo\b|\btpo\b/.test(n)) return { anyagId: 'fpo_vizszig_lemez' };
  if (/preprufe|hdpe|pehd|visszatapadó/.test(n)) return { anyagId: 'hdpe_vizszig_lemez' };
  // PVC vízszigetelő lemez: hőtechnikailag elhanyagolható, de a páradiffúziós vizsgálatban a külső oldali párafékező réteg – ezért anyagként kerül át
  if (/\bpvc\b/.test(n) && /lemez|szig/.test(n)) return { anyagId: 'pvc_vizszig_lemez' };
  if (/(szelemen|gerenda|fedélszerkezet|fedélszék|rácsos|tartóváz|váz|léc).*(közte|között)/.test(n)) return { kimarad: 'Teherhordó váz – a közte lévő hőszigetelés külön rétegként szerepel; a fa részarányát ellenőrizd.', megjegyzes: 'Inhomogén réteg.' };
  if (/cd profil|ud profil|cw ?profil|direktrögzítő|álmennyezeti váz|gipszkarton tartószerkezet|gipszkarton tartóváz|gipszk\. vázszerkezet|gipszkarton vázszerkezet/.test(n)) return { legreteg: 'zart', megjegyzes: 'Álmennyezeti szerelőváz – zárt légrétegként.' };
  if (/elasztomer|bitumen|bit\. ?lemez|talajnedv|talajvíz|vízszig|vízzáró|visszatapadó/.test(n)) return { anyagId: 'bitumenes_lemez' };
  if (/pe fólia|polietilén|pe párazáró|párazáró|technológiai szig|védőfólia|páraáteresztő|tetőfólia|hőtükör|alu ?fólia|alumínium fólia/.test(n) && !/vakolat|habarcs|festék|festés/.test(n)) return { anyagId: 'pe_folia' };
  if (/gipszkarton|gipszrost/.test(n)) return { anyagId: /rost/.test(n) ? 'gipszrost' : 'gipszkarton_rb' };
  if (/\bosb\b/.test(n)) return { anyagId: 'osb' };
  if (/heratekta|tektalan/.test(n)) {
    // többrétegű fagyapot lap: a gyártói R a lapvastagság szerint; a legközelebbi (a vastagabbnál nem nagyobb) lap egyenértékű λ-jával
    const d = dCm ?? 0;
    const tekt = /tektalan|kőzetgyapot|smarttec/.test(n);
    const sor = tekt ? [5, 7.5, 10, 12.5, 15, 20] : [5, 7.5, 10, 12.5, 15];
    const v = sor.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a));
    const id = tekt ? `tektalan_a2_st_${Math.round(v * 10)}` : `heratekta_c3_031_${Math.round(v * 10)}`;
    return { anyagId: id, megjegyzes: `${tekt ? 'Tektalan A2-SmartTec (kőzetgyapot magos)' : 'Heratekta C3 031 (grafitos EPS magos)'} ${String(v).replace('.', ',')} cm-es lap gyártói R-je alapján${Math.abs(v - d) > 0.5 ? ` – a ${String(d).replace('.', ',')} cm-es vastagsághoz egyenértékű λ-val; ellenőrizd a terv szerinti terméket (kőzetgyapot vagy EPS mag)` : ''}.` };
  }
  // fagyapot: lap (Heraklith, építőlemez) – vagy vastag (≥ 10 cm) laza / befújt „fagyapot hőszigetelés” padláson, ahol a
  // terv a szálas (farost / cellulóz jellegű) hőszigetelést nevezi így – ez λ ≈ 0,04 körüli
  if (/cellul/.test(n)) return { anyagId: 'celluloz_befujt' };
  if (/fagyapot/.test(n) && !/heraklith|lap\b|tábla|építőlemez/.test(n) && (dCm ?? 0) >= 10) return { anyagId: 'celluloz_befujt', megjegyzes: 'A terv „fagyapot hőszigetelés”-t ír vastag, laza rétegben: szálas (cellulóz / farost jellegű) hőszigetelésként – ellenőrizd a terméket (fagyapot lapnál λ ≈ 0,09).' };
  if (/fagyapot|heraklith/.test(n)) return { anyagId: 'fagyapot_heraklith' };
  if (/laminált|parketta/.test(n)) return { anyagId: 'parketta' };
  // általános / meg nem nevezett padlóburkolat: greslap / kerámia
  if (/klinker|tégla ?burkolat|téglaburkolat|burkolótégla/.test(n)) return { anyagId: 'tomor_tegla_falazat', megjegyzes: 'Téglaburkolat – ha mögötte átszellőztetett légrés van, a burkolat kimarad.' };
  if (/zúzott ?kő|kavics/.test(n)) return { anyagId: 'kavics_homok' };
  if (/burkolat|greslap|gres\b/.test(n) && !/fal ?burkolat|tető|térburkol/.test(n)) return { anyagId: 'keramia' };
  if (/kerámia padló|krámia|kerámia burkolat|járólap|greslap|csempe/.test(n)) return { anyagId: 'keramia' };
  if (/vasalt (beton)?aljzat|vasalt beton/.test(n)) return { anyagId: 'vasbeton_2300' };
  if (/esztrich|aljzatbeton|aljzatkiegyenlít/.test(n)) return { anyagId: 'esztrich_cement' };
  if (/betonaljzat/.test(n)) return { anyagId: 'beton_2200' };
  if (/lejtbeton|szerelőbeton|szerelobeton|kavicsbeton|beton ágyazat/.test(n)) return { anyagId: 'beton_2200' };
  if (/\be[- ]?gerendás|e-gerenda|béléstest/.test(n)) return { anyagId: 'tt_vasbeton_gerendas_fodem_1_cm_vakolat', megjegyzes: 'Előregyártott gerendás, béléstestes födém – egyenértékű hővezetési tényezővel.' };
  if (/felbeton/.test(n)) return { anyagId: 'vasbeton_2300' };
  if (/kellősít|kellosit/.test(n)) return { kimarad: 'Kellősítő bevonat – elhanyagolható hővezetési ellenállás.' };
  if (/techn\.?\s*szig/.test(n)) return { anyagId: 'pe_folia' };
  // betonosztály („C20/25-XC2-16-F3”), „beton – tartószerkezet”: vasbeton
  if (/\bc\d{2}\/\d{2}\b/.test(n) || /beton\s*[-–]?\s*tartószerkezet|tartószerkezeti beton/.test(n)) return { anyagId: 'vasbeton_2300' };
  if (/vasalt aljzat|vasbeton|monolit beton|alaplemez|\bmon\.\s*vb\b|\bvb\.?\s*(?:födém|lemez|fal|koszorú|gerenda|aljzat)|\bvb\.\s/.test(n)) return { anyagId: 'vasbeton_2300' };
  if (/zsalukő|zsaluelem/.test(n)) return { anyagId: 'zsalufal_leier_beton' };
  if (/zúzott ?kő|kavics/.test(n)) return { anyagId: 'kavics_homok' };
  if (/xps|extrudált/.test(n)) {
    const d = dCm ?? 0;
    if (/top ?70/.test(n)) return { anyagId: d <= 6 ? 'at_xps70_50_60' : 'at_xps70_80_140' };
    if (/top ?50/.test(n)) return { anyagId: 'at_xps50tb' };
    if (/top ?30/.test(n) || (/top/.test(n) && !/top ?p/.test(n))) return { anyagId: d <= 6 ? 'at_xps30_30_60' : d <= 12 ? 'at_xps30_70_120' : 'at_xps30_140_160', megjegyzes: d > 16 ? 'XPS TOP 30: 160 mm felett nincs gyártói érték, a 140–160 mm-es λ-val (a többrétegű fektetés miatt).' : undefined };
    return { anyagId: 'xps_labazati' };
  }
  if (/grafit ?reflex/.test(n)) return { anyagId: 'at_grafit_reflex' };
  if (/fixrock/.test(n)) return { anyagId: 'rw_fixrock_fb1' };
  if (/multirock/.test(n)) return { anyagId: 'rw_multirock' };
  if (/deltarock/.test(n)) return { anyagId: 'rw_deltarock' };
  if (/hardrock/.test(n)) return { anyagId: 'rw_hardrock_max' };
  if (/steprock/.test(n)) return { anyagId: 'rw_steprock_nd' };
  if (/stroprock/.test(n)) return { anyagId: 'rw_stroprock_g' };
  // szendvicspanel (tető- / falpanel): a hőszigetelő mag a réteg – típus nélkül PIR maggal (ásványgyapot magnál λ ≈ 0,04)
  if (/szendvics ?panel|tetőpanel|tetopanel|falpanel|roof ?panel|wall ?panel|\b(?:roof|wall)\b.*panel|hőszigetelt panel/.test(n)) return { anyagId: /gyapot|kőzet|mw\b|mineral/.test(n) ? 'asvanyiyapot_lemez_padlas' : 'pir_alu', megjegyzes: 'Szendvicspanel: a hőszigetelő mag szerint számolva (típus nélkül PIR) – a gyártói U / λ értékét ellenőrizd.' };
  if (/\bpir\b|poliizocianur/.test(n)) return { anyagId: /kingspan|therma/.test(n) ? 'kingspan_tr26' : 'bauder_pir_fa' };
  // Austrotherm AT-N100 / ATN 100 / AT-N150…: lépésálló EPS
  // Austrotherm jelölések: AT-N100 / ATN 100 / AT N150 (lépésálló EPS), AT-H80 (homlokzati EPS), AT-L… (EPS)
  const at = /\bat[- ]?([nhl])[- ]?(\d{1,3})\b/.exec(n);
  if (at && !/xps/.test(n)) {
    const v = Number(at[2]);
    if (at[1] === 'n') return { anyagId: v >= 200 ? 'at_n200' : v >= 150 ? 'at_n150' : 'eps100_feher' };
    return { anyagId: /grafit/.test(n) ? (v >= 100 ? 'eps100_grafit' : 'eps80_grafit') : v >= 100 ? 'eps100_feher' : 'eps80_feher' };
  }
  // EPS kereskedelmi / köznapi nevei: hungarocell, nikecell, styropor, polisztirolhab
  if (/hungarocell|nikecell|styropor|polisztirol|polystyrol/.test(n) && !/xps|extrud/.test(n)) return { anyagId: szerep === 'padlo' || /lépésálló|terhel/.test(n) ? (/grafit/.test(n) ? 'eps100_grafit' : 'eps100_feher') : (/grafit/.test(n) ? 'eps80_grafit' : 'eps80_feher') };
  // „grafit L5 hőszigetelés”, „grafitos hőszigetelés”: szürke (grafitos) EPS
  if (/grafit/.test(n) && /hőszig|hoszig|szigetel/.test(n) && !/xps|kőzet|gyapot/.test(n)) return { anyagId: szerep === 'padlo' ? 'eps100_grafit' : 'eps80_grafit' };
  if (/eps ?100|lépésálló/.test(n)) return { anyagId: /grafit/.test(n) ? 'eps100_grafit' : 'eps100_feher' };
  if (/eps ?80|eps ?70|homlokzati eps|hőszigetelő vakolatrendszer/.test(n)) return { anyagId: /grafit/.test(n) ? 'eps80_grafit' : 'eps80_feher' };
  if (/eps|polisztirol/.test(n)) return { anyagId: szerep === 'padlo' ? (/grafit/.test(n) ? 'eps100_grafit' : 'eps100_feher') : (/grafit/.test(n) ? 'eps80_grafit' : 'eps80_feher') };
  if (/kőzetgyapot|közetgyapot|kozetgyapot|ásványgyapot|üveggyapot|rockwool|isover|\bursa\b|knauf insulation|szálas (?:hő)?szigetel/.test(n)) {
    const tartoval = /szeglemez|szarufa|gerenda|fa ?váz|tetőszerkezet|profil/.test(n);
    const id = szerep === 'fal' ? 'kozetgyapot_homlokzati' : szerep === 'teto' ? 'asvanyiyapot_szarufa' : 'asvanyiyapot_lemez_padlas';
    return { anyagId: id, megjegyzes: tartoval ? 'Inhomogén réteg (faszerkezet a hőszigetelés síkjában) – a fa részarányát ellenőrizd, szükség esetén csökkentsd a λ-t vagy vedd fel kétirányú rétegként.' : undefined };
  }
  // anyagmegnevezés nélküli („sima”) hőszigetelés: EPS – padlóban, terhelt helyen lépésálló
  if (/hőszig|hoszig|hőszigetel/.test(n) && !/gyapot|cellul|perlit|kender|szalma|fa ?rost|farost|xps|extrud|pir\b|pur\b|poliuretán|habüveg|üveghab|vakolat|fólia|lemez|aerogél|vákuum|porotherm|vázkerámia|tégla|blokk|falaz|ytong|pórusbeton|beton|alátámaszt|rögzít|tartó|keresztmetszet/.test(n)) return { anyagId: szerep === 'padlo' || /lépésálló|terhel/.test(n) ? 'eps100_feher' : 'eps80_feher', megjegyzes: 'Anyag nélküli „hőszigetelés”: EPS-ként (hungarocell) vettük – ellenőrizd.' };
  if (/vázkerámia|porotherm|kerámia falaz|hanggátló/.test(n)) {
    const d = dCm ?? 0;
    if (/hanggátló/.test(n)) return { megjegyzes: 'Hanggátló falazóblokk – λ-ját a gyártói adatlapból add meg.' };
    if (/x-?th/.test(n)) {
      const rapid = /rapid|dryx|dryfix/.test(n);
      if (Math.abs(d - 30) < 1) return { anyagId: rapid ? 'pth30_xtherm_rapid' : 'pth30_xtherm_m5l', megjegyzes: rapid ? undefined : 'Porotherm 30 X-therm M5L habarccsal – Rapid (Dryx) falazásnál válts a Rapid változatra.' };
      if (Math.abs(d - 38) < 1) return { anyagId: rapid ? 'pth38_xtherm_rapid' : 'porotherm_38_xtherm_m5l' };
      if (Math.abs(d - 44) < 1) return { anyagId: rapid ? 'porotherm_44_xtherm_rapid' : 'pth44_xtherm_m5l' };
      if (Math.abs(d - 50) < 1) return { anyagId: 'pth50_xtherm_rapid' };
    }
    if (Math.abs(d - 30) < 1) return { anyagId: 'vazkeramia_30' };
    if (Math.abs(d - 38) < 1) return { anyagId: 'porotherm_38_nf_m25' };
    if (Math.abs(d - 44) < 1) return { anyagId: 'porotherm_44_xtherm_rapid' };
    if (Math.abs(d - 25) < 1) return { anyagId: 'tt_porotherm_25' };
    return { megjegyzes: 'Ehhez a vastagsághoz nincs katalógusbeli vázkerámia – λ-t adj meg.' };
  }
  if (/pórusbeton|ytong|gázbeton/.test(n)) return { anyagId: (dCm ?? 0) >= 37 ? 'ytong_classic_375' : 'ytong_p2_05_30' };
  if (/tömör tégla|kisméretű tégla/.test(n)) return { anyagId: 'tomor_tegla_falazat' };
  if (/mészhomok|silka/.test(n)) return { anyagId: 'meszhomok_silka_1800' };
  if (/nemesvakolat|vékonyvakolat|szilikon|lábazati vakolat|külső .*vakolat/.test(n) && (dCm === null || dCm < 1)) return { anyagId: 'nemesvakolat' };
  if (/cementvakolat|cementhabarcs/.test(n)) return { anyagId: 'cement_vakolat' };
  if (/gipsz ?vakolat|glettvakolat/.test(n)) return { anyagId: 'gipsz_vakolat' };
  if (/vakolat/.test(n)) return { anyagId: 'meszcement_vakolat' };
  if (/gipszkarton|gipszrost/.test(n)) return { anyagId: /rost/.test(n) ? 'gipszrost' : 'gipszkarton_rb' };
  if (/osb/.test(n)) return { anyagId: 'osb' };
  if (/clt/.test(n)) return { anyagId: 'clt' };
  if (/deszka|deszkáz|fenyő|puhafa|szarufa|gerenda|faléc/.test(n)) return { anyagId: 'puhafa' };
  if (/térkő|térburkoló/.test(n)) return { kimarad: 'Külső burkolat.' };
  // csemperagasztó, ragasztóhabarcs (≥ 5 mm)
  if (/ragasztó|ragaszto|ragasztás/.test(n) && !/fólia|lemez|szalag|dübel|hőszig/.test(n) && (dCm ?? 0) <= 2) return { anyagId: 'cement_vakolat', megjegyzes: 'Ragasztóhabarcs – cementhabarccsal számolva.' };
  // fel nem ismert, 5 mm-nél vékonyabb réteg (lemez, fólia, bevonat): hővezetési ellenállása elhanyagolható
  if (dCm !== null && dCm < 0.5) return { kimarad: 'Vékony (5 mm alatti), fel nem ismert réteg – elhanyagolható hővezetési ellenállás; ellenőrizd.' };
  return {};
}

/** Alapértelmezett vastagság a „N rtg.” rétegekhez (cm), ha katalógusanyag van mögöttük. */
const RTG_CM: Record<string, number> = { pe_folia: 0.02, bitumenes_lemez: 0.4, gipszkarton_rb: 1.25, gipszrost: 1.25, nemesvakolat: 0.3 };

export interface TervRetegUI extends RetegUI { forras: string; kimarad?: string; megjegyzes?: string }

/** Rétegrend → program-rétegek (belülről kifelé, ahogy a modell várja). */
const BORDA_SZO = /szarufa|szaruzat|tartóváz|tartovaz|\bpalló|fogópár|fogopar|gerend|fedélszék|fedelszek|fedélszerkezet|szeglemez|szelemen|faváz|fa váz|pallóváz|párnafa|ellenléc|\bléc|bordá|c-profil|cw[- ]?profil/i;
const KOZTE = /közt(?:e|ük)|közötte|között|\bközé\b/i;
const HOSZIG_SZO = /hőszig|hoszig|gyapot|ásványi alapanyag|ásványi szálas|szálas (?:hő)?szig|fújható|ömlesztett|cellulóz|celluloz|\beps\b|\bxps\b|\bpir\b|fagyapot|kender|szalma|perlit/i;
/**
 * A rétegben futó bordák (szarufa, fogópár, fedélszék, gerenda, léc) a tervszövegből: „10/15 cm szarufa, közte …
 * hőszigetelés”, ill. „szeglemezes fedélszék közötte:” + a következő hőszigetelés-sor. A méret a szövegből („10/15”),
 * különben jellemző érték – becsültként jelölve.
 */
function bordakTervbol(rr: TervRetegrend, ki: TervRetegUI[], szerep: Szerep | null = 'teto') {
  rr.retegek.forEach((r, j) => {
    const l = r.leiras;
    if (!BORDA_SZO.test(l) || !KOZTE.test(l)) return;
    const meret0 = /(\d+(?:[,.]\d+)?)\s*\/\s*(\d+(?:[,.]\d+)?)\s*(mm|cm)?/.exec(l);
    // („100/200 mm keresztmetszetű”: mm-ben megadott szelvény)
    const meret = meret0 && meret0[3]?.toLowerCase() === 'mm' ? [meret0[0], String(Number(meret0[1]!.replace(',', '.')) / 10), String(Number(meret0[2]!.replace(',', '.')) / 10)] as unknown as RegExpExecArray : meret0;
    const keskeny = /fedélszék|fedelszek|szeglemez|fogópár|fogopar|profil/i.test(l);
    const leces = /\bléc|ellenléc/i.test(l) && !/szarufa|gerend/i.test(l);
    const szel = meret ? Number(meret[1]!.replace(',', '.')) : keskeny ? 5 : leces ? 5 : 10;
    const tavM = /(\d+(?:[,.]\d+)?)\s*cm-(?:ként|enként|kent)|tengelyt[áa]v\w*\s*(\d+(?:[,.]\d+)?)/i.exec(l);
    const tav = tavM ? Number((tavM[1] ?? tavM[2])!.replace(',', '.')) : leces ? 60 : 90;
    const mag = meret ? Number(meret[2]!.replace(',', '.')) : undefined;
    const nev = (/(szarufa|fogópár|gerenda|fedélszék|ellenléc|léc|vázszerkezet|párnafa)/i.exec(l)?.[1] ?? (/szaruzat/i.test(l) ? 'szarufa' : /tartóváz|palló/i.test(l) ? 'vázszerkezet' : 'borda')).toLowerCase();
    const borda = (cel: TervRetegUI) => { cel.borda = { anyagId: /acél|profil/i.test(l) ? undefined : 'puhafa', ...(/acél|profil/i.test(l) ? { lambda: 50, nev: 'Acél profil' } : { nev: nev.charAt(0).toUpperCase() + nev.slice(1) }), szelCm: szel, tavCm: tav, ...(mag !== undefined && mag < cel.dCm ? { magCm: mag } : {}), becsult: true }; cel.megjegyzes = [cel.megjegyzes, `bordák a rétegben: ${nev} ${szel}${mag ? '/' + mag : ''} cm, ${tav} cm-enként (${tavM ? 'a terv szerint' : 'becsült tengelytáv'}) – ellenőrizd`].filter(Boolean).join(' · '); };
    // a sor maga a hőszigetelés („szarufa, közte … hőszigetelés”): a réteg anyaga a hőszigetelés, a borda benne
    if (HOSZIG_SZO.test(l)) {
      const cel = ki[j]!;
      const utan = l.split(KOZTE).slice(1).join(' ');
      const k = anyagKepez(utan.trim() || l, cel.dCm, szerep === 'fal' ? 'fal' : 'teto');
      if (k.anyagId && !k.kimarad) { cel.anyagId = k.anyagId; delete cel.nev; }
      delete cel.kimarad; // („ellenléc, közte … hőszigetelés”: a hőszigetelés a hőburok része, nem átszellőztetett fedésréteg)
      borda(cel);
      return;
    }
    // „… fedélszék közötte:” – a következő hőszigetelés-sor bordája; maga a sor nem folytonos réteg
    const kov = rr.retegek.findIndex((q, i) => i > j && HOSZIG_SZO.test(q.leiras));
    if (kov < 0 || kov > j + 2) return;
    // (a váz és a hőszigetelés között légrés: a váz az átszellőztetett burkolat tartója, nem a hőszigetelés bordája)
    if (rr.retegek.slice(j + 1, kov).some((q) => /légrés|legres|légréteg|legreteg/i.test(q.leiras))) return;
    borda(ki[kov]!);
    ki[j]!.kimarad = 'Borda (a hőszigetelés-rétegben figyelembe véve)';
  });
}

export function retegekEpit(rr: TervRetegrend, sz: SzerepBecsles, ujId: () => string): TervRetegUI[] {
  const ki: TervRetegUI[] = [];
  for (const r of rr.retegek) {
    // a leírásban említett kiegészítő szerkezetek („vasbeton merevítő szerkezetekkel”, „áthidalók”) nem a réteg anyaga
    const fo = r.leiras.replace(/[^,;.]*(merevítő|koszorú|áthidaló|pillér|túlfuttat)[^,;.]*/gi, ' ');
    const k = anyagKepez(fo.trim() ? fo : r.leiras, r.dCm, sz.szerep);
    // a leírásban megadott hővezetési tényező („0,08 W/mK hővezetési tényezőjű”) – az első említés a réteg anyagáé
    const lm = /(\d+[,.]\d+)\s*W\s*\/\s*m\s*K/i.exec(r.leiras);
    const lambda = lm ? Number(lm[1]!.replace(',', '.')) : undefined;
    // (vastagság nélküli bordasor, a közte lévő hőszigetelés vastagságával: „10/20 szaruzat (közte: 20,0 cm szálas hőszigetelés)”)
    const kozteVastag = (l: string) => { if (!(BORDA_SZO.test(l) || /szaruzat/i.test(l))) return null; const m = new RegExp(`(?:${KOZTE.source})` + String.raw`[^\d]{0,25}(\d+(?:[,.]\d+)?)\s*cm`, 'i').exec(l); return m ? m[1]! : null; };
    const lv = r.dCm === null && !r.rtg ? (/^(\d+(?:[,.]\d+)?)\s*cm\b/.exec(r.leiras)?.[1] ?? kozteVastag(r.leiras) ?? /\s(\d+(?:[,.]\d+)?)\s*cm\.?$/.exec(r.leiras)?.[1] ?? null) : null;
    const leirasVastag = lv ? [lv, lv] : null;
    // („2 rtg. (1,5cm+1,5 cm) OSB burkolat”: a rétegszám mellett zárójelben a lapvastagságok)
    const rtgOssz = r.dCm === null && r.rtg ? /\(\s*(\d+(?:[,.]\d+)?)\s*cm\s*\+\s*(\d+(?:[,.]\d+)?)\s*cm\s*\)/i.exec(r.leiras) : null;
    let dCm = r.dCm ?? (rtgOssz ? Number(rtgOssz[1]!.replace(',', '.')) + Number(rtgOssz[2]!.replace(',', '.')) : leirasVastag ? Number(leirasVastag[1]!.replace(',', '.')) : k.anyagId && r.rtg ? (RTG_CM[k.anyagId] ?? 0) * r.rtg : 0);
    if (k.anyagId === 'pe_folia' && r.dCm === null) dCm = 0.02;
    if (k.anyagId === 'gipszkarton_rb' && r.dCm === null && !r.rtg) dCm = 1.25; // vastagság nélkül: egy réteg 12,5 mm-es lap
    // vastag (> 4 cm) „gipszkarton” réteg: a lap(ok) a leírás szerinti vastagsággal („1x15 mm”, „2x12,5 mm”, ennek híján
    // 12,5 mm), a maradék a lap mögötti szerelőváz / függesztő légrése (zárt légréteg)
    if ((k.anyagId === 'gipszkarton_rb' || k.anyagId === 'gipszrost') && dCm > 4) {
      const lm2 = /(\d)\s*[x×]\s*(\d{1,2}(?:[,.]\d)?)\s*mm/i.exec(r.leiras);
      const lapCm = lm2 ? Math.round(Number(lm2[1]) * Number(lm2[2]!.replace(',', '.'))) / 10 : 1.25;
      const leg = Math.round((dCm - lapCm) * 100) / 100;
      const forras = `${String(r.dCm ?? dCm).replace('.', ',')} cm ${r.leiras}`;
      const lapR: TervRetegUI = { id: ujId(), anyagId: k.anyagId, dCm: lapCm, forras, megjegyzes: `a ${String(dCm).replace('.', ',')} cm-es rétegből: ${lm2 ? `${lm2[1]}×${lm2[2]} mm` : 'egy réteg 12,5 mm-es'} lap + ${String(leg).replace('.', ',')} cm zárt légréteg (szerelőváz)` };
      const legR: TervRetegUI = { id: ujId(), dCm: leg, legreteg: 'zart', forras, megjegyzes: 'a gipszkartonlap mögötti szerelőváz légrése' };
      // (a lap a belső oldalon: a tábla első sora → elöl, utolsó sora → hátul)
      const utolso = rr.retegek.indexOf(r) === rr.retegek.length - 1 && rr.retegek.length > 1;
      ki.push(...(utolso ? [legR, lapR] : [lapR, legR]));
      continue;
    }
    const forras = `${r.dCm !== null ? `${String(r.dCm).replace('.', ',')} cm` : r.rtg ? `${r.rtg} rtg.` : '–'} ${r.leiras}`;
    const sajatL = !k.kimarad && lambda !== undefined && lambda >= 0.01 && lambda <= 3 && dCm > 0 ? { lambda } : {};
    ki.push({ id: ujId(), anyagId: k.kimarad ? undefined : k.anyagId, nev: k.anyagId ? undefined : r.leiras, dCm: Math.round(dCm * 100) / 100, legreteg: k.legreteg, forras, kimarad: k.kimarad, ...sajatL, megjegyzes: lambda !== undefined && sajatL.lambda ? [k.megjegyzes, `λ a tervből: ${String(lambda).replace('.', ',')} W/mK`].filter(Boolean).join(' · ') : k.megjegyzes });
  }
  bordakTervbol(rr, ki, sz.szerep);
  // A tervlapok a rétegeket általában belülről kifelé (falnál) ill. felülről lefelé (padló, födém) sorolják.
  // A program rétegsorrendje: belső oldaltól a külső felé – padlónál és padlásfödémnél ez megegyezik a felülről/alulról olvasással:
  // padló: felülről (belső) lefelé (talaj) ✓; padlásfödém: a terv felülről (padlás, külső) sorol → megfordítjuk.
  // A sorrendet a tartalomból döntjük el: melyik végén van a belső (festés, belső vakolat, gipszkarton) ill. a külső
  // (vékonyvakolat, padlástér, kavics, cserép, talaj) réteg. Padlónál/pincefödémnél a felső (burkolat) oldal a belső.
  const BELSO = /belső|festés|glettel|gipszkarton|álmennyezet|parketta|padlóburkolat/;
  const KULSO = /padlástér|vékonyvakolat|nemesvakolat|szilikon|kavics|cserép|zöldtető|kultúrkeverék|talaj|lábazati vakolat|homlokzatburkolat|alumínium|teraszburkolat/;
  const elso = (rr.retegek[0]?.leiras ?? '').toLowerCase(), utolso = (rr.retegek.at(-1)?.leiras ?? '').toLowerCase();
  const pont = (t: string) => (BELSO.test(t) ? 1 : 0) - (KULSO.test(t) ? 1 : 0);
  if (sz.szerep === 'padlo' || sz.szerep === 'pincefodem') {
    if (pont(utolso) > pont(elso)) ki.reverse();
  } else if (pont(elso) < pont(utolso)) ki.reverse();
  else if (pont(elso) === pont(utolso) && (sz.szerep === 'padlas' || sz.szerep === 'teto') && !BELSO.test(elso)) ki.reverse();
  return ki;
}

// ——— szintek ———

export interface SzintEredmeny {
  /** Szintmagasság-jelek (m), oszloponként. */
  szintek: number[];
  /** Fűtött szintek száma. */
  szintszam: number;
  /** Belmagasság szintenként (m). */
  belmagassag: number[];
  /** Padlószintek (m). */
  padlo: number[];
  terepszint?: number;
  gerinc?: number;
  figyelmeztetes: string[];
}

// (a jel után megnevezés is állhat: „+8,43 gerinc”, „+3,99 tetősík/falsík”, „−0,50 terep” – 2026-12-05, felmérési metszet)
const SZINT = /^([±+\-−–]?)\s?(\d{1,3}[,.]\d{2,3})(?:\s*=\s*[\d.,\s]+m\s*Bf\.?)?(?:\s+(\p{L}[\p{L}\s/.\-]*))?$/iu;
/** A szintjel megnevezése szerint: gerinc, térdfal (tetősík és falsík metszése, eresz), terep. */
const JEL_GERINC = /gerinc/i, JEL_TERDFAL = /t[ée]rdfal|tet[őo]s[íi]k\s*\/\s*fals[íi]k|fals[íi]k\s*\/\s*tet[őo]s[íi]k|eresz/i, JEL_TEREP = /terep/i;

export function szintekKeres(sz: Szoveg[]): SzintEredmeny {
  const jelek = sz.filter((t) => Math.abs(t.szog) < 2).map((t) => ({ t, m: SZINT.exec(szovegJavit(t.s)) })).filter((x) => x.m && (x.m[1] || /,\d{2}$/.test(x.m[2]!)))
    .filter((x) => x.m![1] !== '' || x.t.s.includes('±'))
    .map((x) => ({ x: x.t.x, y: x.t.y, ertek: (x.m![1] === '-' || x.m![1] === '−' || x.m![1] === '–' ? -1 : 1) * szamErtek(x.m![2]!), meret: x.t.meret, cimke: x.m![3] ?? '' }))
    // a Balti (abszolút) magasság – „+ 198,716 mBf” – nem relatív szintjel (a felirattal együtt olvasott szintjel óta a
    // „mBf” címkének látszott, és a gerinc 198,7 m lett: Tarján-kenderesi)
    .filter((j) => !/^m?\s*Bf\b/i.test(j.cimke) && Math.abs(j.ertek) < 100);
  const fig: string[] = [];
  // függőleges méretszámok méterben („2,75”), ill. centiméterben („275” – felmérési metszet)
  const fuggoMeretek = sz.filter((t) => Math.abs(Math.abs(t.szog) - 90) < 3 && (/^\d,\d{2}$/.test(t.s.trim()) || /^\d{2,3}$/.test(t.s.trim())))
    .map((t) => (/^\d{2,3}$/.test(t.s.trim()) ? Number(t.s.trim()) / 100 : szamErtek(t.s))).filter((v) => v >= 0.2 && v <= 6);
  if (!jelek.length) return { szintek: [], szintszam: 1, belmagassag: [], padlo: [], figyelmeztetes: ['Szintmagasság-jelet (pl. „±0,00”, „+2,70”) nem találtam a metszeten.'] };
  // oszlopok: közel azonos x
  const oszlopok: (typeof jelek)[] = [];
  for (const j of [...jelek].sort((a, b) => a.x - b.x)) { const o = oszlopok.find((c) => Math.abs(c[0]!.x - j.x) < j.meret * 2); if (o) o.push(j); else oszlopok.push([j]); }
  // belső oszlop: van benne ±0,00 (a negatív értékei alapozási szintek lehetnek); külső: terepszint (negatív), ±0,00 nélkül
  const kulsoErtekek = new Set<number>();
  // (csak a negatív – terep alatti – értékek; a pozitív szintjelek a homlokzati oszlopban is valódi szintek lehetnek)
  for (const o of oszlopok) if (o.some((j) => j.ertek < 0) && !o.some((j) => j.ertek === 0)) for (const j of o) if (j.ertek < 0) kulsoErtekek.add(j.ertek);
  // a megnevezett terepszint, gerinc, térdfal sem padló- / födémszint
  for (const j of jelek) if (JEL_TEREP.test(j.cimke) || JEL_GERINC.test(j.cimke) || JEL_TERDFAL.test(j.cimke)) kulsoErtekek.add(j.ertek);
  const belso = oszlopok.filter((o) => o.some((j) => j.ertek === 0));
  const ertekek = [...new Set((belso.length ? belso.flat() : jelek).map((j) => j.ertek))].sort((a, b) => a - b);
  const belsoTiszta = ertekek.filter((v) => v === 0 || !kulsoErtekek.has(v) || !belso.length);
  // (±0,00 nélküli metszet – Tata, Baji u.: a legalacsonyabb jel az alapozás alja, −1,42: a lánc +2,10 / +5,21-re fut –: ha
  // a legalacsonyabb jelből induló szintláncban nincs ±0,6 m-en belüli padló, pedig ilyen jel van, a lánc onnan indul –
  // a leggyakoribb, egyenlőségnél a 0-hoz legközelebbi jelből. A pince – Malom, −3,54 → −0,35 – így megmarad.)
  const gyak = (v: number) => jelek.filter((j) => Math.abs(j.ertek - v) < 0.005).length;
  const kozel0 = belsoTiszta.filter((v) => v >= -0.6 && v <= 0.6).sort((a, b) => gyak(b) - gyak(a) || Math.abs(a) - Math.abs(b));
  const lanc = (f0: number) => {
    const padlo: number[] = [], bm: number[] = []; let f = f0;
    for (let k = 0; k < 6; k++) {
      // födém alsó síkja: a függőleges méretszámmal igazolt magasság, ill. amely fölött 15–80 cm-en belül újabb szint (födém teteje) van
      const legfelso = Math.max(...jelek.map((j) => j.ertek));
      // a belmagasság méretszámát a metszeten helyiségenként, többször is kiírják: a gyakoribb méretszám erősebb jelölt
      const db = (c: number) => fuggoMeretek.filter((m) => Math.abs(m - (c - f)) < 0.015).length;
      // (a szintmagasság – a következő padlószint – nem födémalsó: ha a kétszerese is szintjel, ismétlődő emelet)
      // (kivéve, ha a magasságot legalább két függőleges méretszám igazolja és a háromszorosa nem szintjel: az belmagasság, a
      // kétszeresénél álló jel véletlen egyezés, pl. ereszmagasság)
      const jelE = (v: number) => jelek.some((j) => Math.abs(j.ertek - v) < 0.02);
      const ismetlodo = (c: number) => jelE(f + 2 * (c - f)) && !(db(c) >= 2 && !jelE(f + 3 * (c - f)));
      // (a ±0,00 oszlopán kívüli szintjel is jelölt, ha függőleges méretszám igazolja – pl. a másik metszet-oszlop födémalsója)
      const merettel = jelek.map((j) => j.ertek).filter((v) => !kulsoErtekek.has(v) && fuggoMeretek.some((m) => Math.abs(m - (v - f)) < 0.015));
      const jeloltek0 = [...new Set([...belsoTiszta, ...merettel])].filter((v) => v >= f + 2.2 && v <= f + 4.2 && v < legfelso);
      const jeloltek = jeloltek0.filter((v) => !ismetlodo(v)).length ? jeloltek0.filter((v) => !ismetlodo(v)) : jeloltek0;
      const pont = (c: number) => 2 * db(c) + (belsoTiszta.some((v) => v > c + 0.15 && v <= c + 0.8) ? 1 : 0);
      const c = jeloltek.sort((a, b) => pont(b) - pont(a) || (db(a) && db(b) ? b - a : a - b))[0];
      if (c === undefined) break;
      padlo.push(f); bm.push(Math.round((c - f) * 100) / 100);
      const kov = belsoTiszta.find((v) => v > c && v <= c + 0.8);
      if (kov === undefined) break;
      f = kov;
    }
    return { padlo, bm };
  };
  let { padlo, bm } = lanc(belsoTiszta.includes(0) ? 0 : belsoTiszta[0]!);
  if (!belsoTiszta.includes(0) && kozel0.length && !padlo.some((v) => v >= -0.6 && v <= 0.6)) ({ padlo, bm } = lanc(kozel0[0]!));
  if (!bm.length) fig.push('A belmagasságot nem tudtam megállapítani a szintjelekből – add meg kézzel.');
  const terepJel = jelek.find((j) => JEL_TEREP.test(j.cimke) && j.ertek <= 0 && j.ertek > -2);
  const terep = terepJel ? terepJel.ertek : [...kulsoErtekek].filter((v) => v < 0 && v > -0.6).sort((a, b) => b - a)[0];
  const gerincJel = jelek.filter((j) => JEL_GERINC.test(j.cimke)).map((j) => j.ertek);
  const gerinc = gerincJel.length ? Math.max(...gerincJel) : Math.max(...jelek.map((j) => j.ertek));
  return { szintek: [...new Set(jelek.map((j) => j.ertek))].sort((a, b) => a - b), szintszam: Math.max(1, bm.length), belmagassag: bm, padlo, terepszint: terep, gerinc, figyelmeztetes: fig };
}

// ——— tetőtér ———

export interface TetoterAdat {
  /** A tető hajlásszöge (fok) – a metszet szögfeliratainak leggyakoribb 15–65°-os értéke. */
  hajlas: number;
  /** A térdfal magassága a tetőtéri padlótól (m), ha a metszeten „térdfal” felirat mellett szintjel áll. */
  terdfal: number | null;
  /** Térdfal-felirat híján becslés: a tetőtéri padló feletti 0,3–2,0 m-es, legalább kétszer azonos magasságban (egy
   * vonalban) kiírt szintjel – jellemzően az eresz / koszorú szintje. Csak javaslat (az átvételkor rákérdezünk). */
  terdfalTipp?: number | null;
  /** A térdfal forrása: a metszet rajzolata (födémre álló, a tetőbe futó fal) vagy a „térdfal” felirat melletti szintjel. */
  terdfalForras?: 'rajz' | 'felirat';
  /** A tetőtér belmagassága (kész padló – kalapfödém alsó síkja), ha megállapítható. */
  belmagassag: number | null;
  /** A tetőtéri kész padló szintje (m, ±0,00-hoz). */
  padlo: number | null;
}

/**
 * Tetőtér-beépítés adatai a metszetről: hajlásszög („38,00°”) és térdfalmagasság (a „térdfal” felirathoz legközelebbi,
 * a tetőtéri padló feletti 0,2–2,0 m-es szintjel). A tetőtéri padló a metszet legfelső padlószintje.
 */
export function tetoterKeres(sz: Szoveg[], szintek: SzintEredmeny): TetoterAdat | null {
  const szogek = new Map<number, number>();
  for (const t of sz) {
    const m = /(\d{1,2}(?:[,.]\d{1,2})?)\s*°/.exec(szovegJavit(t.s)); if (!m) continue;
    const v = Math.round(szamErtek(m[1]!) * 10) / 10; if (v < 15 || v > 65) continue;
    szogek.set(v, (szogek.get(v) ?? 0) + 1);
  }
  if (!szogek.size) return null;
  const hajlas = [...szogek.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]![0];
  const jelek = sz.map((t) => ({ t, m: /^\+\s?(\d{1,2}[,.]\d{2})(?:\s+(\p{L}[\p{L}\s/.\-]*))?$/u.exec(szovegJavit(t.s).trim()) })).filter((x) => x.m).map((x) => ({ x: x.t.x, y: x.t.y, v: szamErtek(x.m![1]!), cimke: x.m![2] ?? '' }));
  // a tetőtéri kész padló: a legfelső padlószint (a födém teteje) feletti 0,3 m-en belüli legmagasabb jel; a kalapfödém
  // alsó síkja a legfelső szint mennyezete
  const zf = szintek.padlo.at(-1), bmf = szintek.belmagassag.at(-1);
  const z0 = zf === undefined ? undefined : Math.max(zf, ...jelek.filter((j) => !j.cimke).map((j) => j.v).filter((v) => v > zf && v <= zf + 0.3));
  const belmagassag = zf !== undefined && bmf !== undefined && z0 !== undefined ? Math.round((zf + bmf - z0) * 100) / 100 : null;
  let terdfal: number | null = null;
  if (z0 !== undefined) {
    const db = new Map<number, number>();
    for (const c of sz.filter((t) => /térdfal|terdfal/i.test(t.s))) {
      const jo = jelek.map((j) => ({ ...j, d: Math.hypot(j.x - c.x, j.y - c.y) })).filter((j) => j.d < 120 && j.v - z0 >= 0.2 && j.v - z0 <= 2).sort((a, b) => a.d - b.d)[0];
      if (jo) { const h = Math.round((jo.v - z0) * 100) / 100; db.set(h, (db.get(h) ?? 0) + 1); }
    }
    if (db.size) terdfal = [...db.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    // a szintjel saját megnevezése: „+3,99 tetősík/falsík”, „+4,04 térdfal”, „eresz”
    if (terdfal === null) { const j = jelek.find((q) => JEL_TERDFAL.test(q.cimke) && q.v - z0 >= 0.2 && q.v - z0 <= 2); if (j) terdfal = Math.round((j.v - z0) * 100) / 100; }
  }
  let terdfalTipp: number | null = null;
  if (z0 !== undefined && terdfal === null) {
    const gy = new Map<number, number>();
    for (const j of jelek) {
      const h = Math.round((j.v - z0) * 100) / 100; if (h < 0.3 || h > 2.0) continue;
      // ugyanaz az érték legalább két helyen, közel azonos sorban (a metszet két homlokzati falánál)
      if (jelek.some((q) => q !== j && q.v === j.v && Math.abs(q.y - j.y) < 3 && Math.abs(q.x - j.x) > 20)) gy.set(h, (gy.get(h) ?? 0) + 1);
    }
    if (gy.size) terdfalTipp = [...gy.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
    // ennek híján: a tetőtéri padló feletti 0,3–2,0 m-es szintjel, amelynek magasságát egy függőleges méretszám is kiadja
    // (pl. „1,28” a +3,08-as padló és a +4,35-ös térdfal-tető között)
    if (terdfalTipp === null) {
      const fm = sz.filter((t) => Math.abs(Math.abs(t.szog) - 90) < 3 && /^\d,\d{2}$/.test(t.s.trim())).map((t) => ({ x: t.x, y: t.y, v: szamErtek(t.s) }));
      const jo = jelek.map((j) => ({ j, h: Math.round((j.v - z0) * 100) / 100 })).filter(({ j, h }) => h >= 0.3 && h <= 2.0 && fm.some((m) => Math.abs(m.v - h) < 0.015));
      if (jo.length) terdfalTipp = jo.sort((a, b) => a.h - b.h)[0]!.h;
    }
  }
  return { hajlas, terdfal, terdfalTipp, belmagassag, padlo: z0 ?? null };
}
