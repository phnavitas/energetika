/**
 * A felújítási csomagok ábrái SVG-szövegként – ugyanaz a rajz a képernyőn és az egyoldalas PDF-összefoglalóban
 * (pdfmake `svg`). A nevek (csomag, intézkedés) a felhasználóéi: minden szöveg escape-elve kerül a rajzba.
 */

const OSZTALYOK = ['A+++', 'A++', 'A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
/** Energiaosztály-skála színei (zöldtől pirosig), mint a jegyzőkönyvben. */
const OSZTALY_SZIN = ['#14693B', '#1E7A46', '#2F8F4E', '#4AA145', '#7DB33A', '#B5BE2E', '#D9B526', '#E39A22', '#E07B21', '#D65A22', '#C63D24', '#A92A25', '#842022'];
export const osztalySzin = (o: string) => OSZTALY_SZIN[OSZTALYOK.indexOf(o)] ?? '#75848A';
/** A csomagok sorozatszínei (a jelenlegi állapot szürke). */
export const CSOMAG_SZIN = ['#1D5FA8', '#C2362F', '#2F8F5B', '#8A4FB0', '#D98B19', '#14858A'];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const szam = (x: number, t = 0) => x.toLocaleString('hu-HU', { minimumFractionDigits: t, maximumFractionDigits: t });
const TUS = '#1D2B33', HALK = '#4B5A61', VONAL = '#C9D1CF', VONAL2 = '#E1E6E4';

/** Összesített energetikai jellemző (Ep) vízszintes sávokkal: jelenlegi állapot + csomagonként, az osztály színével. */
export function epSavSvg(sorok: { nev: string; ep: number; osztaly: string }[], W = 260, sorMag = 22): string {
  const bal = 92, jobb = 70, fent = 6, H = fent + sorok.length * sorMag + 16;
  const max = Math.max(...sorok.map((s) => s.ep), 1) * 1.02;
  const x = (v: number) => bal + (v / max) * (W - bal - jobb);
  const ki: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Helvetica, sans-serif">`];
  sorok.forEach((s, i) => {
    const y = fent + i * sorMag, h = sorMag - 8;
    const nev = s.nev.length > 16 ? `${s.nev.slice(0, 15)}…` : s.nev;
    ki.push(`<text x="${bal - 6}" y="${y + h / 2 + 3.2}" font-size="8.5" text-anchor="end" fill="${i ? TUS : HALK}">${esc(nev)}</text>`);
    ki.push(`<rect x="${bal}" y="${y}" width="${Math.max(1, x(s.ep) - bal)}" height="${h}" fill="${osztalySzin(s.osztaly)}"/>`);
    ki.push(`<text x="${x(s.ep) + 4}" y="${y + h / 2 + 3.2}" font-size="8.5" fill="${TUS}"><tspan font-weight="bold">${esc(s.osztaly)}</tspan>  ${szam(s.ep, 0)}</text>`);
  });
  ki.push(`<line x1="${bal}" x2="${bal}" y1="${fent - 2}" y2="${H - 14}" stroke="${VONAL}" stroke-width="0.8"/>`);
  ki.push(`<text x="${bal}" y="${H - 3}" font-size="7.5" fill="${HALK}">kWh/m²a (összesített energetikai jellemző)</text>`);
  ki.push('</svg>');
  return ki.join('');
}

/** Halmozott diszkontált pénzáram évenként csomagonként: a nullvonal átlépése a megtérülés. */
export function penzaramSvg(sorozatok: { nev: string; ertekek: number[]; szin: string }[], W = 260, H = 150): string {
  const bal = 46, jobb = 8, fent = 8, lent = 22;
  const n = Math.max(...sorozatok.map((s) => s.ertekek.length - 1), 1);
  const osszes = sorozatok.flatMap((s) => s.ertekek);
  let min = Math.min(0, ...osszes), max = Math.max(0, ...osszes);
  if (max - min < 1) max = min + 1;
  // kerek osztás (millió Ft-ban)
  const lepesek = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].map((x) => x * 1e6);
  const lep = lepesek.find((l) => (max - min) / l <= 5) ?? 2e8;
  min = Math.floor(min / lep) * lep; max = Math.ceil(max / lep) * lep;
  const x = (t: number) => bal + (t / n) * (W - bal - jobb);
  const y = (v: number) => fent + (1 - (v - min) / (max - min)) * (H - fent - lent);
  const ki: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Roboto, Helvetica, sans-serif">`];
  for (let v = min; v <= max + 1; v += lep) {
    ki.push(`<line x1="${bal}" x2="${W - jobb}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? HALK : VONAL2}" stroke-width="${v === 0 ? 0.9 : 0.5}"/>`);
    ki.push(`<text x="${bal - 4}" y="${y(v) + 2.8}" font-size="7.5" text-anchor="end" fill="${HALK}">${szam(v / 1e6, lep < 1e6 ? 1 : 0)}</text>`);
  }
  const tl = n <= 15 ? 5 : 10;
  for (let t = 0; t <= n; t += tl) ki.push(`<text x="${x(t)}" y="${H - lent + 11}" font-size="7.5" text-anchor="middle" fill="${HALK}">${t}</text>`);
  ki.push(`<text x="${W - jobb}" y="${H - 2}" font-size="7.5" text-anchor="end" fill="${HALK}">év · millió Ft (halmozott, diszkontált)</text>`);
  for (const s of sorozatok) {
    ki.push(`<polyline fill="none" stroke="${s.szin}" stroke-width="1.6" points="${s.ertekek.map((v, t) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`);
    // megtérülés: az első átlépés a nullán
    const t = s.ertekek.findIndex((v, k) => k > 0 && v >= 0 && s.ertekek[k - 1]! < 0);
    if (t > 0) { const a = s.ertekek[t - 1]!, b = s.ertekek[t]!; const tt = t - 1 + -a / (b - a); ki.push(`<circle cx="${x(tt)}" cy="${y(0)}" r="2.6" fill="${s.szin}"/>`); }
  }
  ki.push('</svg>');
  return ki.join('');
}
