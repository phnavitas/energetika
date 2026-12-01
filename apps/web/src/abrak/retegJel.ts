/**
 * Rétegek anyagjelölése (sraffozás) – a képernyős metszet (Metszet.tsx) és a jegyzőkönyv kis metszetrajza
 * (jegyzokonyvAbrak.ts) közös, tiszta függvényei.
 */
import type { Sraffozas } from '../katalogus';

/** Téglalap a képernyőn. */
export type Tegl = { x: number; y: number; w: number; h: number };

/**
 * A réteg irányához igazodó jelölés útvonala (szálas / hab hőszigetelés, fa, burkolat), null: mintával töltött réteg.
 * `fugg`: a réteg függőleges (fal) – a réteg hossza függőleges, a vastagsága vízszintes.
 */
export function retegJel(sraff: Sraffozas | 'xps', t: Tegl, fugg: boolean): string | null {
  // helyi koordináták: u a réteg mentén, v a vastagságban
  const L = fugg ? t.h : t.w, D = fugg ? t.w : t.h;
  const pt = (u: number, v: number) => (fugg ? `${(t.x + v).toFixed(1)} ${(t.y + u).toFixed(1)}` : `${(t.x + u).toFixed(1)} ${(t.y + D - v).toFixed(1)}`);
  if (D < 3) return null;
  if (sraff === 'hoszigeteles_szalas') {
    // szálas hőszigetelés (DIN 1356-1 / MSZ): a két szélen felváltva körívek (csepp alak); egy csepp két nyakából a
    // vonalak a szemközti oldal szomszédos cseppjeihez futnak, a csepp előtt keresztezve egymást – egy hullám a teljes
    // vastagságban
    const R = D * 0.2, s = D * 0.2, g = Math.PI / 2; // a nyak a két szomszédos csepp érintési pontján: a vonalak ott találkoznak, nem kereszteznek
    let p = '';
    for (let k = -1; (k - 1) * s < L + R; k++) {
      const also = k % 2 === 0; const cu = k * s, cv = also ? R : D - R, be = also ? 1 : -1;
      // a ferde vonal pontosan fél osztásnyit lép (meredek): az egyik oldalon a csepp hátsó nyakán be, elsőn ki, a
      // másikon fordítva – így a vonalak a csepp előtt keresztezik egymást
      const elore = Math.atan2(be * Math.cos(g), Math.sin(g)), hatra = Math.atan2(be * Math.cos(g), -Math.sin(g)), aSzel = Math.atan2(-be, 0);
      const aBe = also ? hatra : elore, aKi = also ? elore : hatra;
      const n = (v: number) => ((v % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      let d = n(aKi - aBe); if (!(n(aSzel - aBe) <= d)) d -= 2 * Math.PI;
      for (let i = 0; i <= 20; i++) { const a = aBe + (d * i) / 20; p += `${p ? ' L' : 'M'} ${pt(cu + R * Math.cos(a), cv + R * Math.sin(a))}`; }
    }
    return p;
  }
  if (sraff === 'xps') {
    // extrudált polisztirol: kettős (kereszt) ferde vonalkázás
    return null;
  }
  if (sraff === 'hoszigeteles_hab') {
    // cikcakk a teljes vastagságban
    const lep = Math.max(4, Math.min(D * 0.8, 24));
    let p = `M ${pt(0, 0.5)}`;
    for (let u = lep / 2, i = 1; u <= L + lep / 2; u += lep / 2, i++) p += ` L ${pt(u, i % 2 ? D - 0.5 : 0.5)}`;
    return p;
  }
  if (sraff === 'fa') {
    // évgyűrűk a réteg mentén (hosszmetszet): enyhén hullámzó párhuzamos vonalak
    const db = Math.max(1, Math.min(4, Math.floor(D / 5)));
    let p = '';
    for (let k = 1; k <= db; k++) { const v = (D * k) / (db + 1); p += ` M ${pt(0, v)}`; for (let u = 0; u < L; u += 16) p += ` Q ${pt(u + 8, v + (k % 2 ? 1.6 : -1.6))} ${pt(u + 16, v)}`; }
    return p;
  }
  if (sraff === 'burkolat') {
    // a rétegre merőleges osztás (lapok, hézagok)
    let p = '';
    for (let u = 8; u < L; u += 12) p += ` M ${pt(u, 0)} L ${pt(u, D)}`;
    return p;
  }
  return null;
}


/** A réteg jelölése az anyag neve és sraffozása alapján (vasbeton, talaj, XPS külön mintát kap). */
export function retegMinta(nev: string, sraffozas: Sraffozas | undefined, legreteg: boolean): { sraff: Sraffozas; minta: string } {
  const vasbeton = sraffozas === 'beton' && /vasbeton|vb\.|monolit/i.test(nev);
  const talaj = /kavics|homok|zúzott|talaj|feltöltés/i.test(nev);
  const xps = /xps|extrud/i.test(nev);
  const sraff: Sraffozas = legreteg ? 'legreteg' : sraffozas ?? (/gyapot|cellul|szálas/i.test(nev) ? 'hoszigeteles_szalas' : /szigetel|eps|xps|pir/i.test(nev) ? 'hoszigeteles_hab' : 'vakolat');
  return { sraff, minta: vasbeton ? 'vasbeton' : talaj ? 'talaj' : xps ? 'xps' : sraff };
}

/**
 * A mintával töltött rétegek (falazat, beton, vasbeton, vakolat, XPS, talaj) jelölése kifejezett vonalakként / pontokként
 * – a PDF-be (a minta nem minden megjelenítőben biztos). A téglalapra vágást a hívó végzi (clipPath). `k`: lépték (1 = képernyő).
 */
export function mintaJel(minta: string, t: Tegl, k = 1): { vonal: string; pont: [number, number, number][] } {
  let vonal = '';
  const pont: [number, number, number][] = [];
  const ferde = (koz: number, eltol = 0, irany = 1) => {
    // y = irany·(x − x0) + c vonalak a téglalapon át (45°)
    const lo = -(t.w + t.h), hi = t.w + t.h;
    for (let c = lo + eltol; c <= hi; c += koz) {
      const x1 = t.x + (irany > 0 ? c : -c), y1 = t.y;
      vonal += ` M ${x1.toFixed(2)} ${(y1 - (irany > 0 ? 0 : 0)).toFixed(2)} L ${(x1 + irany * (t.w + t.h) * 1).toFixed(2)} ${(y1 + (t.w + t.h)).toFixed(2)}`;
    }
  };
  switch (minta) {
    case 'falazat': ferde(7 * k * 1.414); break;
    case 'vasbeton': ferde(8 * k * 1.414); ferde(8 * k * 1.414, 2.2 * k * 1.414); break;
    case 'xps': ferde(9 * k * 1.414); ferde(9 * k * 1.414, 0, -1); break;
    case 'talaj': ferde(12 * k * 1.414); for (let x = t.x + 6 * k; x < t.x + t.w; x += 12 * k) for (let y = t.y + 6 * k; y < t.y + t.h; y += 12 * k) pont.push([x, y, 0.7 * k]); break;
    case 'beton':
      for (let x = t.x; x < t.x + t.w; x += 14 * k) for (let y = t.y; y < t.y + t.h; y += 14 * k) {
        pont.push([x + 3 * k, y + 4 * k, 0.9 * k], [x + 10 * k, y + 9 * k, 0.9 * k], [x + 6 * k, y + 12 * k, 0.6 * k]);
        vonal += ` M ${(x + 9 * k).toFixed(2)} ${(y + 2 * k).toFixed(2)} l ${(2.5 * k).toFixed(2)} ${(3.5 * k).toFixed(2)} h ${(-5 * k).toFixed(2)} z`;
      }
      break;
    case 'vakolat': for (let x = t.x; x < t.x + t.w; x += 5 * k) for (let y = t.y; y < t.y + t.h; y += 5 * k) pont.push([x + 1.5 * k, y + 1.5 * k, 0.55 * k], [x + 4 * k, y + 3.8 * k, 0.45 * k]); break;
  }
  return { vonal, pont };
}
