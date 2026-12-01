/**
 * A számítási jegyzőkönyv ábrái SVG-ként (pdfmake `svg` elem): havi energiamérleg, hőveszteség megoszlása,
 * primerenergia felhasználási célonként, szoláris nyereség tájolásonként, szerkezetek U-értéke a követelményhez képest.
 */
import { mintaJel, retegJel, retegMinta, type Tegl } from './abrak/retegJel';
import type { Sraffozas } from './katalogus';

const SZ = { tus: '#1D2B33', sraff: '#A2ADB2', halk: '#4B5A61', halkabb: '#75848A', vonal: '#C9D1CF', vonal2: '#E1E6E4', jo: '#2F8F5B', rossz: '#C2362F' };
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const szam = (v: number, t = 0) => v.toLocaleString('hu-HU', { minimumFractionDigits: t, maximumFractionDigits: t }).replace('\u2212', '-');
const txt = (x: number, y: number, s: string, o: { m?: number; szin?: string; b?: boolean; a?: 'start' | 'middle' | 'end' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${o.m ?? 7}" fill="${o.szin ?? SZ.halk}"${o.b ? ' font-weight="bold"' : ''}${o.a ? ` text-anchor="${o.a}"` : ''}>${esc(s)}</text>`;

/** „Szép” tengelylépés. */
function lepes(max: number, db = 4): number {
  const n = max / db, e = 10 ** Math.floor(Math.log10(n || 1)), r = n / e;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * e;
}
function jelmagyarazat(x: number, y: number, t: [string, string][]): string {
  let s = '', xx = x;
  for (const [szin, nev] of t) { s += `<rect x="${xx}" y="${y - 6}" width="8" height="8" fill="${szin}"/>` + txt(xx + 11, y + 1, nev); xx += 16 + nev.length * 3.6; }
  return s;
}

export interface HaviAdat { Qtr: number; Qszell: number; Qsd: number; Qb: number; eta: number; QFnet: number }
/** Havi mérleg: veszteség (transzmisszió + szellőzés) és hasznosított nyereség (szoláris + belső) oszlopai, QF,net jelölővel. */
export function haviMerlegSvg(havi: HaviAdat[], W = 515, H = 190): string {
  const HO = ['jan', 'feb', 'márc', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szept', 'okt', 'nov', 'dec'];
  const bal = 40, lent = 34, fent = 10, jobb = 6;
  const max = Math.max(1, ...havi.map((h) => Math.max(h.Qtr + h.Qszell, h.eta * (h.Qsd + h.Qb))));
  const lp = lepes(max), ymax = Math.ceil(max / lp) * lp;
  const ph = H - lent - fent, pw = W - bal - jobb, y = (v: number) => fent + ph - (v / ymax) * ph;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  for (let v = 0; v <= ymax + 1e-9; v += lp) s += `<line x1="${bal}" x2="${W - jobb}" y1="${y(v)}" y2="${y(v)}" stroke="${SZ.vonal2}" stroke-width="0.5"/>` + txt(bal - 4, y(v) + 2.5, szam(v / 1000, lp < 1000 ? 1 : 0), { a: 'end', m: 6.5 });
  s += txt(4, fent + 4, 'MWh', { m: 6.5 });
  const cw = pw / 12, bw = cw * 0.32;
  havi.forEach((h, i) => {
    const x0 = bal + i * cw + cw * 0.15;
    s += `<rect x="${x0}" y="${y(h.Qtr)}" width="${bw}" height="${y(0) - y(h.Qtr)}" fill="#3E6E8E"/>`;
    s += `<rect x="${x0}" y="${y(h.Qtr + h.Qszell)}" width="${bw}" height="${y(h.Qtr) - y(h.Qtr + h.Qszell)}" fill="#8FB3C9"/>`;
    const sd = h.eta * h.Qsd, b = h.eta * h.Qb, x1 = x0 + bw + 1.5;
    s += `<rect x="${x1}" y="${y(sd)}" width="${bw}" height="${y(0) - y(sd)}" fill="#E3A72F"/>`;
    s += `<rect x="${x1}" y="${y(sd + b)}" width="${bw}" height="${y(sd) - y(sd + b)}" fill="#F2D27E"/>`;
    if (h.QFnet > 0) { const cx = x0 + bw + 0.75, cy = y(h.QFnet); s += `<polygon points="${cx},${cy - 3.5} ${cx + 3.5},${cy} ${cx},${cy + 3.5} ${cx - 3.5},${cy}" fill="${SZ.rossz}"/>`; }
    s += txt(bal + i * cw + cw / 2, y(0) + 9, HO[i]!, { a: 'middle', m: 6.5 });
  });
  s += jelmagyarazat(bal, H - 6, [['#3E6E8E', 'transzmisszió'], ['#8FB3C9', 'szellőzés'], ['#E3A72F', 'hasznosított szoláris'], ['#F2D27E', 'hasznosított belső'], [SZ.rossz, 'QF,net (nettó fűtési igény)']]);
  return s + '</svg>';
}

/** Vízszintes sávdiagram (megoszlás): címke, sáv, érték és százalék. */
export function savokSvg(sorok: { nev: string; ertek: number; szin?: string; resz?: [number, string][] }[], egyseg: string, W = 515, tized = 0): string {
  const sorM = 15, felso = 4, cimkeW = 150, ertekW = 110;
  const H = felso + sorok.length * sorM + 4;
  const max = Math.max(1e-9, ...sorok.map((r) => r.ertek));
  const ossz = sorok.reduce((t, r) => t + Math.max(0, r.ertek), 0);
  const sw = W - cimkeW - ertekW;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  sorok.forEach((r, i) => {
    const y = felso + i * sorM;
    s += txt(0, y + 9, r.nev, { m: 7.5, szin: SZ.tus });
    if (r.resz) { let x = cimkeW; for (const [v, szin] of r.resz) { const w = (Math.max(0, v) / max) * sw; s += `<rect x="${x}" y="${y + 1.5}" width="${w}" height="${sorM - 5}" fill="${szin}"/>`; x += w; } }
    else s += `<rect x="${cimkeW}" y="${y + 1.5}" width="${(Math.max(0, r.ertek) / max) * sw}" height="${sorM - 5}" fill="${r.szin ?? '#3E6E8E'}"/>`;
    s += txt(W, y + 9, `${szam(r.ertek, tized)} ${egyseg}${ossz > 0 && r.ertek > 0 ? `  (${szam((r.ertek / ossz) * 100, 0)}%)` : ''}`, { a: 'end', m: 7.5 });
  });
  return s + '</svg>';
}

/** Szerkezetek U-értéke a megengedett értékhez képest (vízszintes sávok, függőleges jel a követelménynél). */
export function uErtekSvg(sorok: { nev: string; U: number; Umax: number | null }[], W = 515): string {
  const sorM = 14, felso = 14, cimkeW = 210, ertekW = 70;
  const H = felso + sorok.length * sorM + 4;
  // a tengely a követelményértékekhez igazodik (egy-egy nagyon rossz szerkezet ne nyomja össze a többit); a túllógó sáv levágva
  const umaxok = sorok.map((r) => r.Umax ?? 0).filter((v) => v > 0);
  const max = (umaxok.length ? Math.max(...umaxok) * 1.6 : Math.max(0.1, ...sorok.map((r) => r.U)) * 1.08);
  const sw = W - cimkeW - ertekW, x = (v: number) => cimkeW + (v / max) * sw;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  s += jelmagyarazat(cimkeW, 8, [[SZ.jo, 'U ≤ Umax'], [SZ.rossz, 'U > Umax'], [SZ.tus, 'követelmény (Umax)']]);
  sorok.forEach((r, i) => {
    const y = felso + i * sorM, ok = r.Umax === null || r.U <= r.Umax + 1e-9;
    s += txt(0, y + 8.5, r.nev.length > 52 ? r.nev.slice(0, 50) + '…' : r.nev, { m: 7, szin: SZ.tus });
    const xv = Math.min(x(r.U), cimkeW + sw);
    s += `<rect x="${cimkeW}" y="${y + 1.5}" width="${xv - cimkeW}" height="${sorM - 5}" fill="${ok ? SZ.jo : SZ.rossz}" fill-opacity="0.85"/>`;
    if (x(r.U) > cimkeW + sw) s += `<polyline points="${xv - 6},${y + 1} ${xv - 3},${y + sorM - 3} ${xv - 3},${y + 1} ${xv},${y + sorM - 3}" fill="none" stroke="#FFFFFF" stroke-width="1.2"/>`;
    if (r.Umax !== null) s += `<rect x="${x(r.Umax) - 0.8}" y="${y}" width="1.6" height="${sorM - 2}" fill="${SZ.tus}"/>`;
    s += txt(W, y + 8.5, `${szam(r.U, 3)}${r.Umax !== null ? ` / ${szam(r.Umax, 2)}` : ''}`, { a: 'end', m: 7 });
  });
  return s + '</svg>';
}

const RETEG_SZIN: Record<string, string> = {
  beton: '#A7ADB0', burkolat: '#B9A48C', fa: '#C8A26B', falazat: '#C9785A', folia: '#3B4B55',
  hoszigeteles_hab: '#F2D27E', hoszigeteles_szalas: '#E9C46A', vakolat: '#E3DCCF',
};
/**
 * Rétegrend kis metszetrajza a hőmérséklet-lefutással (θi belső, θe külső méretezési hőmérséklet, állandósult állapot).
 * Falnál a rétegek függőlegesek (belül balra, kívül jobbra); födémnél, tetőnél, padlónál vízszintesek, ahogy a metszeten:
 * felfelé irányuló hőáramnál (födém, tető) a belső tér alul, lefelé irányulónál (padló) felül.
 * `ff`: fekete-fehér – a program anyagjelölésével (sraffozás, mint a képernyőn), különben színes kitöltés.
 */
export function retegrendSvg(retegek: { dCm: number; R: number; sraffozas?: string; legreteg?: boolean; nev?: string }[], Rsi: number, Rse: number, thetaI = 20, thetaE = -13, W = 170, H = 92, talaj = false,
  o: { irany?: 'vizszintes' | 'felfele' | 'lefele'; ff?: boolean; azon?: string } = {}): string {
  const fugg = (o.irany ?? 'vizszintes') === 'vizszintes', belulAlul = o.irany === 'felfele';
  const bal = fugg ? 22 : 30, jobb = fugg ? 22 : 30, fent = fugg ? 8 : 10, lent = fugg ? 14 : 10;
  const d = retegek.map((r) => Math.max(0, r.dCm));
  const ossz = d.reduce((t, x) => t + x, 0) || 1;
  // a vékony rétegek is látsszanak: legalább 1,6 pt
  const teljes = fugg ? W - bal - jobb : H - fent - lent, minW = 1.6;
  const w0 = d.map((x) => (x / ossz) * teljes), kicsi = w0.filter((x) => x < minW).length;
  const nagyW = w0.filter((x) => x >= minW).reduce((t, x) => t + x, 0) || 1;
  const w = w0.map((x) => (x < minW ? minW : (x * (teljes - kicsi * minW)) / nagyW));
  const mely = [0]; w.forEach((x, i) => mely.push(mely[i]! + x));
  const Rtot = Rsi + Rse + retegek.reduce((t, r) => t + r.R, 0);
  const q = (thetaI - thetaE) / Rtot;
  const tMin = Math.min(thetaE, 0) - 2, tMax = thetaI + 2;
  const sav = (m0: number, m1: number): Tegl => fugg ? { x: bal + m0, y: fent, w: m1 - m0, h: H - fent - lent }
    : belulAlul ? { x: bal, y: H - lent - m1, w: W - bal - jobb, h: m1 - m0 } : { x: bal, y: fent + m0, w: W - bal - jobb, h: m1 - m0 };
  const hoK = (t: number) => (fugg ? fent + ((tMax - t) / (tMax - tMin)) * (H - fent - lent) : bal + ((t - tMin) / (tMax - tMin)) * (W - bal - jobb));
  const pont = (m: number, t: number) => (fugg ? `${(bal + m).toFixed(2)},${hoK(t).toFixed(2)}` : `${hoK(t).toFixed(2)},${(belulAlul ? H - lent - m : fent + m).toFixed(2)}`);
  const azon = o.azon ?? Math.random().toString(36).slice(2, 8);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  const k = 0.42; // a sraffozás léptéke a kis rajzon
  retegek.forEach((r, i) => {
    const t = sav(mely[i]!, mely[i + 1]!);
    const rect = `x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" width="${t.w.toFixed(2)}" height="${t.h.toFixed(2)}"`;
    if (!o.ff) { s += `<rect ${rect} fill="${r.legreteg ? '#FFFFFF' : RETEG_SZIN[r.sraffozas ?? ''] ?? '#D7DCDA'}" stroke="#FFFFFF" stroke-width="0.4"/>`; return; }
    const { sraff, minta } = retegMinta(r.nev ?? '', r.sraffozas as Sraffozas | undefined, !!r.legreteg);
    s += `<rect ${rect} fill="#FFFFFF"/>`;
    if (sraff === 'folia') {
      s += fugg ? `<rect x="${(t.x + t.w / 2 - 0.6).toFixed(2)}" y="${t.y}" width="1.2" height="${t.h}" fill="${SZ.tus}"/>` : `<rect x="${t.x}" y="${(t.y + t.h / 2 - 0.6).toFixed(2)}" width="${t.w}" height="1.2" fill="${SZ.tus}"/>`;
    } else if (sraff !== 'legreteg') {
      // a kis rajzon a jelölés léptéke: a vonalakat nagyított téglalapon számoljuk, majd visszakicsinyítjük
      const nagy: Tegl = { x: t.x / k, y: t.y / k, w: t.w / k, h: t.h / k };
      const jel = minta === sraff ? retegJel(sraff, nagy, fugg) : null;
      const mj = jel ? null : mintaJel(minta, nagy);
      s += `<clipPath id="r${azon}${i}"><rect ${rect}/></clipPath><g clip-path="url(#r${azon}${i})"><g transform="scale(${k})">`;
      if (jel) s += `<path d="${jel}" fill="none" stroke="${SZ.sraff}" stroke-width="${sraff.startsWith('hoszigeteles') ? 0.6 : 0.45}"/>`;
      if (mj?.vonal) s += `<path d="${mj.vonal}" fill="none" stroke="${SZ.sraff}" stroke-width="0.45"/>`;
      for (const [cx, cy, rr] of mj?.pont ?? []) s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(rr * 1.15).toFixed(2)}" fill="${SZ.sraff}"/>`;
      s += '</g></g>';
    }
    s += `<rect ${rect} fill="none" stroke="${SZ.tus}" stroke-width="0.35"/>`;
  });
  s += `<rect x="${bal}" y="${fent}" width="${W - bal - jobb}" height="${H - fent - lent}" fill="none" stroke="${o.ff ? SZ.tus : SZ.halkabb}" stroke-width="0.5"/>`;
  const vonalSzin = o.ff ? SZ.tus : SZ.rossz, felirat = o.ff ? SZ.tus : SZ.rossz;
  const kulsoNev = talaj ? 'talaj' : 'kívül';
  if (fugg) {
    if (talaj) return s + txt(bal, H - 3, 'belül', { m: 6 }) + txt(W - jobb, H - 3, 'talaj', { m: 6, a: 'end' }) + txt(W / 2, H - 3, `${szam(ossz, 1)} cm`, { m: 6, a: 'middle' }) + '</svg>';
    if (tMin < 0) s += `<line x1="${bal - 4}" x2="${W - jobb + 4}" y1="${hoK(0)}" y2="${hoK(0)}" stroke="${SZ.halkabb}" stroke-width="0.4" stroke-dasharray="2 2"/>`;
  } else if (!talaj && tMin < 0) s += `<line y1="${fent - 4}" y2="${H - lent + 4}" x1="${hoK(0)}" x2="${hoK(0)}" stroke="${SZ.halkabb}" stroke-width="0.4" stroke-dasharray="2 2"/>`;
  if (!talaj) {
    // hőmérséklet-lefutás: levegő → felület (Rsi), rétegenként lineáris, felület → levegő (Rse)
    let t = thetaI - q * Rsi;
    const pts: string[] = [fugg ? `${bal - 12},${hoK(thetaI)}` : `${hoK(thetaI)},${belulAlul ? H - 1 : 1}`, pont(0, t)];
    retegek.forEach((r, i) => { t -= q * r.R; pts.push(pont(mely[i + 1]!, t)); });
    pts.push(fugg ? `${W - jobb + 12},${hoK(thetaE)}` : `${hoK(thetaE)},${belulAlul ? 1 : H - 1}`);
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${vonalSzin}" stroke-width="1.3"/>`;
  }
  if (fugg) {
    s += txt(2, hoK(thetaI) + 2.5, `${szam(thetaI)}°`, { m: 6.5, szin: felirat });
    s += txt(W - 2, hoK(thetaE) + 2.5, `${szam(thetaE)}°`, { m: 6.5, szin: felirat, a: 'end' });
    return s + txt(bal, H - 3, 'belül', { m: 6 }) + txt(W - jobb, H - 3, kulsoNev, { m: 6, a: 'end' }) + txt(W / 2, H - 3, `${szam(ossz, 1)} cm`, { m: 6, a: 'middle' }) + '</svg>';
  }
  // vízszintes rétegek: bal oldalt a belső és a külső tér neve (+ hőmérséklet), jobbra a vastagság
  const yBel = belulAlul ? H - 3 : 7, yKul = belulAlul ? 7 : H - 3;
  s += txt(2, yBel, `belül${talaj ? '' : ` ${szam(thetaI)}°`}`, { m: 6, szin: talaj ? SZ.halk : felirat });
  s += txt(2, yKul, `${kulsoNev}${talaj ? '' : ` ${szam(thetaE)}°`}`, { m: 6, szin: talaj ? SZ.halk : felirat });
  s += txt(W - 2, H / 2 + 2, `${szam(ossz, 1)} cm`, { m: 6, a: 'end' });
  return s + '</svg>';
}
