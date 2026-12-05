/**
 * Hőburok-körvonal az alaprajzon: a fűtött helyiségek összevont területének külső határa (a külső falak belső síkja).
 * A felhasználó a körvonalat szerkesztheti (pont elhúzása, beszúrása, törlése); ha szerkesztette, a homlokzati falak és
 * a külső nyílászárók a körvonal szerint kerülnek át: falhossz és tájolás az élekből, a nyílászárók a legközelebbi élhez.
 */
import type { Raszter } from './raszter';
import { foIrany } from './tetoModell';

/** Körvonal lapkoordinátában (pt), az óramutató járásával megegyező vagy ellentétes sorrendben. */
export type Poligon = [number, number][];

const lapX = (r: Raszter, gx: number) => r.x0 + (gx * r.px) / r.mPerPt;
const lapY = (r: Raszter, gy: number) => r.y0 + (gy * r.px) / r.mPerPt;

/** Douglas–Peucker egyszerűsítés zárt sokszögre. */
function egyszerusit(p: Poligon, eps: number): Poligon {
  if (p.length < 4) return p;
  const tav = (q: [number, number], a: [number, number], b: [number, number]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-9;
    return Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l;
  };
  const dp = (l: Poligon): Poligon => {
    if (l.length < 3) return l;
    let mx = 0, mi = 0;
    for (let i = 1; i < l.length - 1; i++) { const d = tav(l[i]!, l[0]!, l[l.length - 1]!); if (d > mx) { mx = d; mi = i; } }
    if (mx <= eps) return [l[0]!, l[l.length - 1]!];
    const a = dp(l.slice(0, mi + 1)), b = dp(l.slice(mi));
    return [...a.slice(0, -1), ...b];
  };
  // a legtávolabbi pontpárnál kettévágva
  let j = 0, d0 = 0;
  for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i]![0] - p[0]![0], p[i]![1] - p[0]![1]); if (d > d0) { d0 = d; j = i; } }
  const a = dp(p.slice(0, j + 1)), b = dp([...p.slice(j), p[0]!]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/**
 * Ferde fal lépcsőzetes rajzolata → egy ferde él. A rácsból kapott körvonalon a ferde falat (ablakfülkék, sarkok
 * miatt) rövid, egy irányba lépő „ugrások” tördelik; ahol legalább két ilyen ugrás (mind ugyanarra az oldalra,
 * egyenként < `ugras`, a köztük lévő menti élek ≤ `maxMenti`) egy legalább `minHossz` hosszú, tengelytől ≥ 3°-kal eltérő
 * egyenes mentén `tures`-en belül marad, a szakaszt egy ferde éllel helyettesítjük. Az ide-oda ugró (fülke, kiugrás),
 * ill. hosszú szakaszokkal lépcsőző (sorházas homlokzat) tengelyirányú fal marad.
 */
function ferdeOsszevon(p: Poligon, tures: number, ugras: number, minHossz: number, maxMenti: number): Poligon {
  const n = p.length; if (n < 6) return p;
  const tav = (q: [number, number], a: [number, number], b: [number, number]) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-9; return ((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l; };
  const jo = (i: number, j: number) => {
    const a = p[i]!, b = p[j % n]!; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < minHossz) return false;
    const szog = Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI) % 90; if (szog < 3 || szog > 87) return false;
    let elojel = 0, ugrasDb = 0;
    for (let k = i + 1; k < j; k++) if (Math.abs(tav(p[k % n]!, a, b)) > tures) return false;
    for (let k = i; k < j; k++) {
      const u = p[k % n]!, v = p[(k + 1) % n]!; const l = Math.hypot(v[0] - u[0], v[1] - u[1]);
      // az él iránya a ferde egyeneshez képest: menti (hosszú) vagy keresztirányú ugrás (rövid)
      const ex = (b[0] - a[0]) / L, ey = (b[1] - a[1]) / L; const menti = ((v[0] - u[0]) * ex + (v[1] - u[1]) * ey) / (l || 1);
      if (menti > 0.9) {
        if (l > maxMenti) {
          // hosszabb menti él csak akkor, ha maga is a ferde fal irányába dől (≥ 0,8°, azonos értelemben) – a pontosan
          // tengelyirányú, lépcsőzetes homlokzat (sorház) nem ferde fal
          const tenge = Math.abs(v[0] - u[0]) >= Math.abs(v[1] - u[1]); const elter = tenge ? (v[1] - u[1]) / (v[0] - u[0]) : (v[0] - u[0]) / (v[1] - u[1]);
          const lanc = tenge ? (b[1] - a[1]) / (b[0] - a[0]) : (b[0] - a[0]) / (b[1] - a[1]);
          if (l > 2 * maxMenti || Math.abs(Math.atan(elter)) < 0.8 * Math.PI / 180 || Math.sign(elter) !== Math.sign(lanc)) return false;
        }
        continue;
      }
      if (menti < -0.2 || l > ugras) return false;
      const sz = Math.sign((v[0] - u[0]) * -ey + (v[1] - u[1]) * ex); if (!sz) continue;
      if (elojel && sz !== elojel) return false; elojel = sz; ugrasDb++;
    }
    return ugrasDb >= 2;
  };
  const ki: Poligon = []; let i = 0;
  while (i < n) {
    let leg = -1;
    for (let j = i + 3; j <= n; j++) if (jo(i, j)) leg = j;
    ki.push(p[i]!);
    i = leg > 0 ? leg : i + 1;
  }
  return ki.length >= 3 ? ki : p;
}


/**
 * Ablakfülkék, falkiugrások simítása a rácskörvonalon (tengelyirányú élek): a fal síkjától legfeljebb `D` mélyen
 * kiugró / beugró, legfeljebb `W` hosszú szakasz (az ablak bélletébe kifolyt helyiség, a pillérbemélyedés, a sarkon
 * álló ablak fülkéje) a szomszédos, hosszabb fal síkjára kerül – a körvonal nem „harapja be” a sarkokat. Ismételve,
 * amíg van ilyen; a terület legfeljebb 3 %-kal változhat.
 */
function fulkeSimit(p: Poligon, D: number, W: number, befele: boolean, Dmin = 0, Lcel = 0, Dsek = 0, tart?: (sav: Poligon, cel: Poligon) => boolean): Poligon {
  // (derékszögűsített körvonal: a tengelyirányú élek pontosan tengelyirányúak; a ferde élek érintetlenek)
  const eq = (u: number, v: number) => Math.abs(u - v) < 1e-6;
  const tomor = (q: Poligon): Poligon => {
    const ki: Poligon = [];
    for (let i = 0; i < q.length; i++) {
      const a = q[(i - 1 + q.length) % q.length]!, b = q[i]!, c = q[(i + 1) % q.length]!;
      if ((eq(a[0], b[0]) && eq(b[0], c[0])) || (eq(a[1], b[1]) && eq(b[1], c[1]))) continue;
      if (eq(a[0], b[0]) && eq(a[1], b[1])) continue;
      ki.push(b);
    }
    return ki;
  };
  const tengely = (a: [number, number], b: [number, number]) => eq(a[0], b[0]) || eq(a[1], b[1]);
  let q = tomor(p);
  // tengelyhez közeli (≤ 12°), legfeljebb `D` oldaleltérésű ferde él két tengelyirányú él között: a sarkon álló ablak
  // fülkéje miatt a körvonal átlósan vágja a sarkot („beharapott sarok”) → derékszögű lépcső a fal belső (belső méretnél)
  // ill. külső (külső méretnél) oldalán; a lépcsőt a fülkesimítás utána a fal síkjára húzza
  if (Dmin === 0) {
    const ki: Poligon = [];
    for (let i = 0; i < q.length; i++) {
      const a = q[i]!, b = q[(i + 1) % q.length]!, e = q[(i - 1 + q.length) % q.length]!, c = q[(i + 2) % q.length]!;
      ki.push(a);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (tengely(a, b) || !tengely(e, a) || !tengely(b, c)) continue;
      const kicsi = Math.min(Math.abs(dx), Math.abs(dy)), nagy = Math.max(Math.abs(dx), Math.abs(dy));
      if (kicsi > Math.max(D, 1.7 * D) || kicsi > nagy * Math.tan(12 * Math.PI / 180)) continue;
      const c1: [number, number] = [a[0], b[1]], c2: [number, number] = [b[0], a[1]];
      // a lépcső hosszú ága a ferde éllel párhuzamos: azon az oldalon, ahol egy szomszédos, vele párhuzamos tengelyél
      // egyenese közelebb van (ahhoz igazodik majd); ennek híján a terület szerint
      const fugg = Math.abs(dy) > Math.abs(dx);
      const vonal = (u: [number, number], v: [number, number]) => (fugg ? (eq(u[0], v[0]) ? u[0] : null) : (eq(u[1], v[1]) ? u[1] : null));
      const szomsz = [vonal(q[(i - 2 + 2 * q.length) % q.length]!, e), vonal(c, q[(i + 3) % q.length]!)].filter((x): x is number => x !== null);
      const k1 = fugg ? a[0] : a[1], k2 = fugg ? b[0] : b[1];
      const tav = (k: number) => Math.min(Infinity, ...szomsz.map((x) => Math.abs(x - k)));
      if (szomsz.length && Math.abs(tav(k1) - tav(k2)) > 1e-6) { ki.push(fugg ? (tav(k1) < tav(k2) ? c1 : c2) : (tav(k1) < tav(k2) ? c2 : c1)); continue; }
      const t1 = [...ki, c1, ...q.slice(i + 1)], t2 = [...ki, c2, ...q.slice(i + 1)];
      const A1 = Math.abs(terulet(t1)), A2 = Math.abs(terulet(t2));
      ki.push(befele ? (A1 <= A2 ? c1 : c2) : (A1 >= A2 ? c1 : c2));
    }
    q = tomor(ki);
  }
  const A0 = Math.abs(terulet(p));
  const tiltott = new Set<string>();
  // egy lépés: e0 (fal) → e1 (rövid összekötő) → e2 (fülke / kiugrás); a fordított bejárással a tükörhelyzet is
  const lepes = (q: Poligon): Poligon | null => {
    const n = q.length; if (n < 6) return null;
    const hossz = (i: number) => { const a = q[i % n]!, b = q[(i + 1) % n]!; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
    const jeloltek: { i: number; L1: number; mit: 0 | 2 }[] = [];
    for (let i = 0; i < n; i++) {
      const L1 = hossz(i), L2 = hossz(i + 1), L0 = hossz(i - 1 + n);
      if (L1 > D || L1 < Dmin || Math.min(L0, L2) <= 0) continue;
      if (!tengely(q[(i - 1 + n) % n]!, q[i]!) || !tengely(q[i]!, q[(i + 1) % n]!) || !tengely(q[(i + 1) % n]!, q[(i + 2) % n]!)) continue;
      const a = q[i]!, b = q[(i + 1) % n]!; if (tiltott.has(`${a[0]},${a[1]}|${b[0]},${b[1]}`)) continue;
      // e2 az e0 egyenesére (ha e2 rövid), ill. e0 az e2 egyenesére (ha e0 rövid)
      // (a cél-fal – amelynek a síkjára kerül – legalább `Lcel` hosszú: a ferde fal rácslépcsőit nem húzza egyenesre)
      // (az elmozduló szakasz túlsó szomszédja is tengelyirányú – ferde élt nem tol el)
      // (sekély – ≤ 0,4 m – fülkénél a cél-fal lehet rövidebb is: az ablakbéllet a két falcsonk között)
      const arany = L1 <= Dsek ? 0 : 0.5;
      if (L2 <= W && L0 >= L2 * arany && L0 >= Lcel && tengely(q[(i + 2) % n]!, q[(i + 3) % n]!)) jeloltek.push({ i, L1, mit: 2 });
      if (L0 <= W && L2 >= L0 * arany && L2 >= Lcel && tengely(q[(i - 2 + 2 * n) % n]!, q[(i - 1 + n) % n]!)) jeloltek.push({ i, L1, mit: 0 });
    }
    jeloltek.sort((x, y) => x.L1 - y.L1);
    const At = Math.abs(terulet(q));
    for (const { i, mit } of jeloltek) {
      const a = q[i]!, b = q[(i + 1) % n]!; const dx = a[0] - b[0], dy = a[1] - b[1];
      const mozog = mit === 2 ? [(i + 1) % n, (i + 2) % n] : [(i - 1 + n) % n, i];
      const sx = mit === 2 ? dx : -dx, sy = mit === 2 ? dy : -dy;
      // (a levágandó sáv egy helyiség saját körvonalán belül: nem fülke, hanem a helyiség része – marad)
      if (tart && tart([q[mozog[0]!]!, q[mozog[1]!]!, [q[mozog[1]!]![0] + sx, q[mozog[1]!]![1] + sy], [q[mozog[0]!]![0] + sx, q[mozog[0]!]![1] + sy]],
        mit === 2 ? [q[(i - 1 + n) % n]!, q[i]!] : [q[(i + 1) % n]!, q[(i + 2) % n]!])) continue;
      const t = tomor(q.map((v, k) => (mozog.includes(k) ? [v[0] + sx, v[1] + sy] as [number, number] : v)));
      const At2 = Math.abs(terulet(t));
      // belső méret: csak befelé (a terület csökken – a falba kifolyt rész vissza a fal belső síkjára); külső méret: kifelé
      if (t.length >= 4 && (befele ? At2 <= At : At2 >= At) && Math.abs(At2 - A0) <= 0.03 * A0) return t;
    }
    for (const { i } of jeloltek) { const a = q[i]!, b = q[(i + 1) % n]!; tiltott.add(`${a[0]},${a[1]}|${b[0]},${b[1]}`); tiltott.add(`${b[0]},${b[1]}|${a[0]},${a[1]}`); }
    return null;
  };
  for (let kor = 0; kor < 300; kor++) {
    const t = lepes(q) ?? (() => { const v = lepes([...q].reverse()); return v ? v.reverse() : null; })();
    if (!t) break; q = t;
  }
  return q;
}

/**
 * Derékszögűsítés: a tengelyhez közeli (≤ 12°) élek pontosan tengelyirányúak (az él két végpontjának átlagos
 * koordinátáján), a két tengelyirányú él közötti rövid (< `letores`) ferde „letörés” (a rácsból adódó sarokcsapás)
 * elhagyva – a csúcsok a szomszédos élegyenesek metszéspontjai. A hosszú ferde él (valódi ferde fal) marad.
 */
function derekszog(p: Poligon, letores: number, tures: number): Poligon {
  type El = { a: [number, number]; b: [number, number]; t: 'v' | 'f' | 'x'; c: number };
  const tipus = (a: [number, number], b: [number, number]): El => {
    const dx = b[0] - a[0], dy = b[1] - a[1]; const sz = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI) % 180;
    // tengelyirányú, ha a végpontjai a tengelytől legfeljebb `tures`-nyire térnek el (rövid élnél ez akár 12°,
    // hosszú élnél csak kis szög – a valódi, enyhén ferde fal megmarad)
    if ((sz <= 12 || sz >= 168) && Math.abs(dy) <= Math.max(tures, Math.abs(dx) * Math.tan(Math.PI / 180))) return { a, b, t: 'v', c: (a[1] + b[1]) / 2 };
    if (Math.abs(sz - 90) <= 12 && Math.abs(dx) <= Math.max(tures, Math.abs(dy) * Math.tan(Math.PI / 180))) return { a, b, t: 'f', c: (a[0] + b[0]) / 2 };
    return { a, b, t: 'x', c: 0 };
  };
  let el: El[] = p.map((a, i) => tipus(a, p[(i + 1) % p.length]!));
  // rövid ferde letörések elhagyása
  for (let kor = 0; kor < 3; kor++) {
    const n = el.length; if (n < 4) break;
    const ki: El[] = [];
    for (let i = 0; i < n; i++) {
      const e = el[i]!, el0 = el[(i - 1 + n) % n]!, el1 = el[(i + 1) % n]!;
      const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      if (e.t === 'x' && L < letores && el0.t !== 'x' && el1.t !== 'x') continue;
      ki.push(e);
    }
    if (ki.length === el.length) break; el = ki;
  }
  // azonos irányú szomszédos tengelyélek: közel egy vonalban (≤ 3 rács) összevonva
  const n = el.length; if (n < 3) return p;
  const pont = (e1: El, e2: El): [number, number] => {
    if (e1.t === 'v' && e2.t === 'f') return [e2.c, e1.c];
    if (e1.t === 'f' && e2.t === 'v') return [e1.c, e2.c];
    // általános egyenesmetszés (ferde él), ill. párhuzamos élek: a közös csúcs
    const L1 = e1.t === 'v' ? { px: 0, py: e1.c, vx: 1, vy: 0 } : e1.t === 'f' ? { px: e1.c, py: 0, vx: 0, vy: 1 } : { px: e1.a[0], py: e1.a[1], vx: e1.b[0] - e1.a[0], vy: e1.b[1] - e1.a[1] };
    const L2 = e2.t === 'v' ? { px: 0, py: e2.c, vx: 1, vy: 0 } : e2.t === 'f' ? { px: e2.c, py: 0, vx: 0, vy: 1 } : { px: e2.a[0], py: e2.a[1], vx: e2.b[0] - e2.a[0], vy: e2.b[1] - e2.a[1] };
    const det = L1.vx * L2.vy - L1.vy * L2.vx;
    if (Math.abs(det) < 1e-6 * Math.hypot(L1.vx, L1.vy) * Math.hypot(L2.vx, L2.vy)) return e2.a;
    const t = ((L2.px - L1.px) * L2.vy - (L2.py - L1.py) * L2.vx) / det; return [L1.px + L1.vx * t, L1.py + L1.vy * t];
  };
  const ki: Poligon = [];
  for (let i = 0; i < n; i++) {
    const e0 = el[(i - 1 + n) % n]!, e1 = el[i]!;
    if (e0.t !== 'x' && e0.t === e1.t) {
      // párhuzamos tengelyélek: lépcső (ugrás) a két él között
      if (Math.abs(e0.c - e1.c) < 1e-9) continue;
      ki.push(e0.t === 'v' ? [e1.a[0], e0.c] : [e0.c, e1.a[1]]);
      ki.push(e0.t === 'v' ? [e1.a[0], e1.c] : [e1.c, e1.a[1]]);
      continue;
    }
    ki.push(pont(e0, e1));
  }
  // ellenőrzés: a terület legfeljebb 5 %-kal változhat, különben az eredeti
  return ki.length >= 3 && Math.abs(terulet(ki) - terulet(p)) <= 0.05 * Math.abs(terulet(p)) ? ki : p;
}

export const terulet = (p: Poligon) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

export function bennE(p: Poligon, x: number, y: number): boolean {
  let be = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i]!, [xj, yj] = p[j]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) be = !be;
  }
  return be;
}

/**
 * A fűtött helyiségek (raszterindexek) körvonala: a helyiségek közti belső falakat (≤ ~0,7 m) lezárva, a külső falak
 * belső síkján. Csak a külső határvonal (a belső, fűtetlen „szigetek” nélkül), 4 m²-nél kisebb foltok nélkül.
 */
/**
 * Fűtött zsebek: a helyiségként fel nem ismert, zárt terek (pl. tetőtérben a fürdő és a vastag külső fal közötti,
 * az 1,90 m-es belmagasság-vonallal levágott sáv), amelyeket csak vékony (≤ 0,2 m) vonal / válaszfal választ el fűtött
 * helyiségtől, a külső tértől és más (nem fűtött) helyiségtől viszont vastag fal. Legfeljebb 20 m², és nincs benne
 * megnevező felirat (`tilto`: a lap szöveges feliratainak helye).
 */
function futottZsebek(r: Raszter, futott: ReadonlySet<number>, tilto: { x: number; y: number }[]): number[] {
  const { w, h } = r; const N = w * h;
  // megnevezett tér (pl. „PADLÁS – TÁROLÓTÉR” felirat a zsebben): nem fűtött zseb
  const tiltoK = new Set(tilto.map((t) => { const x = Math.floor((t.x - r.x0) * r.mPerPt / r.px), y = Math.floor((t.y - r.y0) * r.mPerPt / r.px); return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1; }).filter((k) => k >= 0));
  // a falak ≤ 0,2 m-es rései (dilatáció, két falréteg közti hézag) zárva: ezeken át a külső tér nem „folyik be” a zsebbe
  const R = Math.max(1, Math.round(0.1 / r.px));
  const tagit = (be: Uint8Array, ertek: number) => {
    const tmp = new Uint8Array(N), ki = new Uint8Array(N);
    for (let y = 0; y < h; y++) { let u = -1e9; for (let x = 0; x < w; x++) { if (be[y * w + x] === ertek) u = x; if (x - u <= R) tmp[y * w + x] = 1; } u = 1e9; for (let x = w - 1; x >= 0; x--) { if (be[y * w + x] === ertek) u = x; if (u - x <= R) tmp[y * w + x] = 1; } }
    for (let x = 0; x < w; x++) { let u = -1e9; for (let y = 0; y < h; y++) { if (tmp[y * w + x]) u = y; if (y - u <= R) ki[y * w + x] = 1; } u = 1e9; for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) u = y; if (u - y <= R) ki[y * w + x] = 1; } }
    return ki;
  };
  const fal0 = new Uint8Array(N); for (let k = 0; k < N; k++) fal0[k] = r.fal[k] || r.nyilas[k] ? 1 : 0;
  const dil = tagit(fal0, 1); const nem = new Uint8Array(N); for (let k = 0; k < N; k++) nem[k] = dil[k] ? 0 : 1;
  const er = tagit(nem, 1); const fal = new Uint8Array(N); for (let k = 0; k < N; k++) fal[k] = er[k] ? 0 : 1;
  for (let k = 0; k < N; k++) if (r.cimke[k]! >= 2) fal[k] = 0; // helyiségbe nem nő bele
  const latott = new Uint8Array(N); const ki: number[] = [];
  const lepMax = Math.max(1, Math.round(0.2 / r.px)); const maxDb = 20 / (r.px * r.px);
  const szabad = (k: number) => r.cimke[k]! < 2 && !fal[k];
  for (let i = 0; i < N; i++) {
    if (latott[i] || !szabad(i)) continue;
    const komp = [i]; latott[i] = 1; let rossz = false; let futottDb = 0; let hatar = 0; let vastagDb = 0;
    for (let t = 0; t < komp.length; t++) {
      const q = komp[t]!, x = q % w, y = (q / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) { rossz = true; continue; }
        const n = ny * w + nx;
        if (szabad(n)) { if (!latott[n]) { latott[n] = 1; komp.push(n); } continue; }
        hatar++;
        // a határon túl (vékony falon át) mi van
        let xx = nx, yy = ny, l = 0;
        while (l < lepMax && xx >= 0 && yy >= 0 && xx < w && yy < h && fal[yy * w + xx]) { xx += dx; yy += dy; l++; }
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || fal[yy * w + xx]) { vastagDb++; continue; } // vastag fal
        const c = r.cimke[yy * w + xx]!;
        // vékony vonalon (szaggatott belmagasság-vonal, válaszfal) túli szabad tér: ugyanannak a zsebnek a része (a külső
        // tér is – akkor a zseb a lap széléig ér, és elvetjük)
        if (c >= 2) { if (futott.has(c - 2)) futottDb++; else rossz = true; } else { const m2 = yy * w + xx; if (!latott[m2]) { latott[m2] = 1; komp.push(m2); } }
      }
      if (komp.length > maxDb) rossz = true;
    }
    // a zseb határának legalább negyede vékony vonalon át fűtött helyiséggel közös (a két épületrész közötti, ajtóval
    // csatlakozó fűtetlen tér nem zseb)
    // … és legalább negyede vastag (külső) fal: a korláttal, vékony vonallal határolt erkély, loggia nem zseb
    if (!rossz && futottDb * r.px >= 0.5 && futottDb >= 0.25 * hatar && vastagDb >= 0.25 * hatar && !komp.some((k) => tiltoK.has(k))) ki.push(...komp);
  }
  return ki;
}

/**
 * A kifolyt rész nyitott (fal nélküli) kapcsolatban áll egy másik fűtött helyiséggel – közlekedő, nyitott lépcsőtér,
 * előtér, amelynek csak egy része kapott pecsétet (2026-12-05, felmérési alaprajz: az előszoba–lépcsőtér–előtér sávban
 * három pecsét, a lépcsőtér pecsét nélkül): a túlfolyás fűtött belső tér, nem kivágandó.
 */
function nyitottFutott(r: Raszter, ri: number, cellak: number[], futott: ReadonlySet<number>): boolean {
  if (!cellak.length) return false;
  const W = r.w, N = W * r.h; let db = 0;
  for (const k of cellak) {
    const x = k % W;
    for (const n of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) {
      if (n < 0 || n >= N) continue; const c = r.cimke[n]!;
      if (c >= 2 && c - 2 !== ri && futott.has(c - 2) && ++db >= Math.max(3, Math.round(0.5 / r.px))) return true;
    }
  }
  return false;
}

/**
 * A helyiség raszterének „kifolyt” része: ha a felismert terület jóval nagyobb a pecsétben írtnál (a válaszfal vagy egy
 * át nem hidalt nyílás résén át a szomszédos, helyiségként fel nem ismert térbe folyt), a ≤ 0,9 m-es nyakon túli
 * részek közül azok, amelyek a pecsét pontját nem tartalmazzák. A levágás csak akkor érvényes, ha a maradék a
 * pecsétterülethez közelebb van.
 */
export function kifolytCellak(r: Raszter, ri: number, Avart: number, px: number, py: number, bb?: [number, number, number, number, number]): number[] {
  // egyre szélesebb nyakkal (ajtónyílás, áthidalatlan falrés): az első, amelyik a pecséthez közelebbi maradékot ad
  for (const Rm of [0.45, 0.6, 0.8]) { const k = kifolytR(r, ri, Avart, px, py, Rm, bb); if (k.length) return k; }
  return [];
}
function kifolytR(r: Raszter, ri: number, Avart: number, px: number, py: number, Rm: number, bb?: [number, number, number, number, number]): number[] {
  const W = r.w; const c0 = ri + 2;
  // a helyiség befoglalója (rácspont) és cellaszáma – megadva, vagy egy menetben
  let [bx0, by0, bx1, by1, db] = bb ?? [Infinity, Infinity, -1, -1, 0];
  if (!bb) for (let k = 0; k < W * r.h; k++) if (r.cimke[k] === c0) { const x = k % W, y = (k / W) | 0; db++; if (x < bx0) bx0 = x; if (y < by0) by0 = y; if (x > bx1) bx1 = x; if (y > by1) by1 = y; }
  const A = db * r.px * r.px;
  if (!(Avart > 0) || !db || A < 1.4 * Avart + 1) return [];
  // részrács a befoglaló körül (a morfológia csak itt)
  const R = Math.max(1, Math.round(Rm / r.px)); const ox = Math.max(0, bx0 - 1), oy = Math.max(0, by0 - 1);
  const w = Math.min(W, bx1 + 2) - ox, h = Math.min(r.h, by1 + 2) - oy; const N = w * h;
  const gk = (k: number) => (oy + ((k / w) | 0)) * W + ox + (k % w);
  const m = new Uint8Array(N); for (let k = 0; k < N; k++) m[k] = r.cimke[gk(k)] === c0 ? 1 : 0;
  const morf = (be: Uint8Array, erozio: boolean) => {
    const tmp = new Uint8Array(N), ki = new Uint8Array(N); const cel = erozio ? 0 : 1;
    for (let y = 0; y < h; y++) { let u = -1e9; for (let x = 0; x < w; x++) { if (be[y * w + x] === cel) u = x; if (x - u <= R) tmp[y * w + x] = 1; } u = 1e9; for (let x = w - 1; x >= 0; x--) { if (be[y * w + x] === cel) u = x; if (u - x <= R) tmp[y * w + x] = 1; } }
    for (let x = 0; x < w; x++) { let u = -1e9; for (let y = 0; y < h; y++) { if (tmp[y * w + x]) u = y; if (y - u <= R) ki[y * w + x] = 1; } u = 1e9; for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) u = y; if (u - y <= R) ki[y * w + x] = 1; } }
    if (erozio) for (let k = 0; k < N; k++) ki[k] = ki[k] ? 0 : 1;
    return ki;
  };
  const er = morf(m, true); for (let k = 0; k < N; k++) if (!m[k]) er[k] = 0;
  const ny = morf(er, false); for (let k = 0; k < N; k++) if (!m[k]) ny[k] = 0;
  // a pecsétpontot tartalmazó (nyitás utáni) mag, és a maszkon belül tőle legfeljebb R + 2 rácslépésre eső cellák
  // (a nyitás által lekerekített sarkok) – a többi a kifolyt rész (a nyakon túli tér, ill. a keskeny kifolyás)
  const komp = new Int32Array(N); let kn = 0;
  for (let i = 0; i < N; i++) {
    if (!ny[i] || komp[i]) continue; kn++; komp[i] = kn; const q = [i];
    for (let t = 0; t < q.length; t++) { const a2 = q[t]!, x = a2 % w; for (const n of [x > 0 ? a2 - 1 : -1, x < w - 1 ? a2 + 1 : -1, a2 - w, a2 + w]) if (n >= 0 && n < N && ny[n] && !komp[n]) { komp[n] = kn; q.push(n); } }
  }
  if (!kn) return [];
  const gx = Math.floor((px - r.x0) * r.mPerPt / r.px) - ox, gy = Math.floor((py - r.y0) * r.mPerPt / r.px) - oy;
  let tart = gx >= 0 && gy >= 0 && gx < w && gy < h ? komp[gy * w + gx]! : 0;
  const meret = new Map<number, number>(); for (let k = 0; k < N; k++) if (komp[k]) meret.set(komp[k]!, (meret.get(komp[k]!) ?? 0) + 1);
  if (!tart) {
    // a pecsétpont nem a magban (a nyitás lecsípte): a hozzá legközelebbi mag
    let leg = Infinity; for (let k = 0; k < N; k++) if (komp[k]) { const d = Math.hypot((k % w) - gx, ((k / w) | 0) - gy); if (d < leg) { leg = d; tart = komp[k]!; } }
  }
  const tav = new Int32Array(N).fill(-1); const q: number[] = [];
  for (let k = 0; k < N; k++) if (komp[k] === tart) { tav[k] = 0; q.push(k); }
  for (let t = 0; t < q.length; t++) { const a2 = q[t]!, x = a2 % w; if (tav[a2]! >= R + 2) continue; for (const n of [x > 0 ? a2 - 1 : -1, x < w - 1 ? a2 + 1 : -1, a2 - w, a2 + w]) if (n >= 0 && n < N && m[n] && tav[n] < 0) { tav[n] = tav[a2]! + 1; q.push(n); } }
  let marad = 0; for (let k = 0; k < N; k++) if (m[k] && tav[k] >= 0) marad++;
  const maradA = marad * r.px * r.px;
  // csak ha a maradék a pecséthez érdemben közelebb van, és nem lett túl kicsi
  if (maradA < 0.6 * Avart || Math.abs(maradA - Avart) >= 0.8 * Math.abs(A - Avart)) return [];
  const ki: number[] = []; for (let k = 0; k < N; k++) if (m[k] && tav[k] < 0) ki.push(gk(k));
  return ki;
}

/** A maszk azon összefüggő foltjai maradnak, amelyekben van fűtött helyiség pecsétpontja (a pecsét nélküli folt
 * – a helyiség raszterének résen át kifolyt, leszakadt része – nem fűtött tér). */
/**
 * A fűtött terekhez fal nélkül csatlakozó belső zsebek: címke nélküli vagy a külső térként jelölt, de falakkal körülzárt
 * terület (a zónából kihagyott, 1,9 m alatti tetőtéri sáv a térdfalig, a zónán kívüli lépcső), ill. a fűtött helyiség
 * pecsétnél nagyobbra kifolyt, de falakkal körülzárt része. Falak, nyílások és fűtött terek zárják körül; a lap szélét,
 * a külső teret és fűtetlen helyiséget nem érinti, nyíláson / résen át sem nyílik a külső térre (behúzott bejárat,
 * fedett terasz nem ilyen).
 */
function belsoZsebek(r: Raszter, m: Uint8Array, futott: ReadonlySet<number>, tilto?: { x: number; y: number }[]): number[] {
  const { w, h } = r; const N = w * h; const latott = new Uint8Array(N); const ki: number[] = [];
  const tiltoK = new Set((tilto ?? []).map((t) => { const x = Math.floor((t.x - r.x0) * r.mPerPt / r.px), y = Math.floor((t.y - r.y0) * r.mPerPt / r.px); return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1; }));
  const zseb = (k: number) => !m[k] && !r.fal[k] && !r.nyilas[k] && (r.cimke[k]! <= 1 || futott.has(r.cimke[k]! - 2));
  for (let i = 0; i < N; i++) {
    if (latott[i] || !zseb(i)) continue;
    const q = [i]; latott[i] = 1; let jo = true, erint = false; const nyCell: number[] = [];
    for (let t = 0; t < q.length; t++) {
      const a = q[t]!, x = a % w, y = (a / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) jo = false;
      for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) {
        if (n < 0 || n >= N) continue;
        if (m[n]) { erint = true; continue; }
        if (r.nyilas[n]) { nyCell.push(n); continue; }
        if (r.fal[n]) continue;
        if (!zseb(n)) { jo = false; continue; }
        if (!latott[n]) { latott[n] = 1; q.push(n); }
      }
    }
    if (!jo || !erint || q.length * r.px * r.px < 0.5) continue;
    // (a fal menti hajszálrés és a kitöltetlen falmag – a zóna és a fal hőszigetelése közti, ≤ 0,45 m széles sáv – nem
    // zseb: a cellák legalább ötöde 0,2 m-nél messzebb van a zseb szélétől)
    const benne = new Set(q); const R = Math.max(1, Math.round(0.2 / r.px));
    const magC = q.filter((a) => { const x = a % w; for (let d = 1; d <= R; d++) if (!benne.has(a - d) || !benne.has(a + d) || !benne.has(a - d * w) || !benne.has(a + d * w) || x - d < 0 || x + d >= w) return false; return true; });
    if (magC.length * 5 < q.length) continue;
    // (a széles részhez – lépcső – csatlakozó keskeny falmag-sávok nem: csak a mag R-es környezete marad – nyitás)
    const tart = new Set<number>();
    for (const a of magC) { const x = a % w; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { if (x + dx < 0 || x + dx >= w) continue; const b = a + dy * w + dx; if (benne.has(b)) tart.add(b); } }
    q.splice(0, q.length, ...tart); if (q.length * r.px * r.px < 0.5) continue;
    // (a raszter szerint külső térnek vett zseb – lépcső, lépcsőház – csak kicsi, és a fűtött tér felőli oldalán kívül
    // döntően fal határolja: nem a rajz körüli fák, terepvonalak közé zárt terület)
    // (a rajzi vonalak – méretvonal, telekhatár, terepvonal – közé zárt, felirat nélküli terület sem zseb: 2 m² fölött a
    // fűtött tér felőli oldalán kívül döntően fal határolja – Tb-barlang: a konyha melletti, fal nélküli sáv a burokban)
    const falHatar = () => { let fal = 0, mas = 0;
      for (const a of q) { const x = a % w; for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) { if (n < 0 || n >= N || benne.has(n) || m[n]) continue; if (r.fal[n]) fal++; else mas++; } }
      return fal >= 2 * mas; };
    if (q.some((a) => r.cimke[a] === 1)) {
      // (megnevezett – feliratos – külső tér: erkély, terasz, loggia)
      if (q.length * r.px * r.px > 15 || q.some((a) => tiltoK.has(a))) continue;
      if (!falHatar()) continue;
    } else if (q.length * r.px * r.px > 2 && !falHatar()) continue;
    // nyíláson át (áthidalt rés, ajtó, ablak) nem nyílik a külső térre: a nyíláscellákon túl nincs külső tér / lapszél
    const nyL = new Set<number>(nyCell); const sor = [...nyL]; let kifele = false;
    for (let t = 0; t < sor.length && !kifele && t < 50000; t++) {
      const a = sor[t]!, x = a % w, y = (a / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { kifele = true; break; }
      for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) {
        if (n < 0 || n >= N || nyL.has(n) || benne.has(n) || m[n] || r.fal[n]) continue;
        if (r.nyilas[n]) { nyL.add(n); sor.push(n); continue; }
        if (r.cimke[n] === 1 || (r.cimke[n]! >= 2 && !futott.has(r.cimke[n]! - 2))) { kifele = true; break; }
      }
    }
    // (ablak a zseb falában – lépcsőház ablaka – nem nyitott oldal: csak a kerület ≥ ¼-ét kitevő nyílás / áthidalt rés az)
    if (kifele) { let el = 0; for (const a of q) { const x = a % w; for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (n >= 0 && n < N && !benne.has(n)) el++; } if (nyCell.length * 4 >= el) continue; }
    ki.push(...q);
  }
  return ki;
}

function pecsetesFoltok(r: Raszter, m: Uint8Array, pontok: { x: number; y: number }[]): void {
  const { w, h } = r; const N = w * h; const komp = new Int32Array(N); let kn = 0; const tag: number[][] = [[]];
  for (let i = 0; i < N; i++) {
    if (!m[i] || komp[i]) continue; kn++; komp[i] = kn; const q = [i];
    for (let t = 0; t < q.length; t++) { const a = q[t]!, x = a % w; for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (n >= 0 && n < N && m[n] && !komp[n]) { komp[n] = kn; q.push(n); } }
    tag.push(q);
  }
  if (kn < 2) return;
  const jo = new Set<number>();
  for (const p of pontok) {
    const cx = Math.floor((p.x - r.x0) * r.mPerPt / r.px), cy = Math.floor((p.y - r.y0) * r.mPerPt / r.px);
    // a pecsétpont 0,5 m-es környezetében lévő folt
    const R = Math.round(0.5 / r.px);
    for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < w && y < h && komp[y * w + x]) jo.add(komp[y * w + x]!); }
  }
  if (!jo.size) return;
  for (let c = 1; c <= kn; c++) if (!jo.has(c)) for (const k of tag[c]!) m[k] = 0;
}

export function burokAuto(r: Raszter, futott: ReadonlySet<number>, zsebTilto?: { x: number; y: number }[], vart?: { ri: number; A: number; x: number; y: number }[]): Poligon[] {
  const { w, h } = r;
  let m = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) { const c = r.cimke[k]!; if (c >= 2 && futott.has(c - 2)) m[k] = 1; }
  // a pecsétnél jóval nagyobbra kifolyt helyiségek túlfolyt része nem a burok része
  if (vart) {
    // a helyiségek befoglalója és cellaszáma egy menetben
    const bb = new Map<number, [number, number, number, number, number]>();
    for (let k = 0; k < w * h; k++) { const c = r.cimke[k]!; if (c < 2) continue; const x = k % w, y = (k / w) | 0; const b = bb.get(c - 2); if (!b) bb.set(c - 2, [x, y, x, y, 1]); else { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; b[4]++; } }
    for (const v of vart) { const b = bb.get(v.ri); if (!b || !futott.has(v.ri) || b[4] * r.px * r.px < 1.4 * v.A + 1) continue; const kc = kifolytCellak(r, v.ri, v.A, v.x, v.y, b); if (!nyitottFutott(r, v.ri, kc, futott)) for (const k of kc) m[k] = 0; }
  }
  if (zsebTilto) for (const k of futottZsebek(r, futott, zsebTilto)) m[k] = 1;
  for (const k of belsoZsebek(r, m, futott, zsebTilto)) m[k] = 1;
  // zárás (dilatáció + erózió) a belső falak vastagságáig: a szomszédos fűtött helyiségek egy foltba kerülnek
  const R = Math.max(1, Math.round(0.36 / r.px));
  const tagit = (be: Uint8Array, ertek: 0 | 1) => {
    // négyzetes szerkezeti elem, soronként majd oszloponként
    const ki = new Uint8Array(w * h), tmp = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      let utolso = -1e9;
      for (let x = 0; x < w; x++) { if (be[y * w + x] === ertek) utolso = x; if (x - utolso <= R) tmp[y * w + x] = 1; }
      utolso = 1e9;
      for (let x = w - 1; x >= 0; x--) { if (be[y * w + x] === ertek) utolso = x; if (utolso - x <= R) tmp[y * w + x] = 1; }
    }
    for (let x = 0; x < w; x++) {
      let utolso = -1e9;
      for (let y = 0; y < h; y++) { if (tmp[y * w + x]) utolso = y; if (y - utolso <= R) ki[y * w + x] = 1; }
      utolso = 1e9;
      for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) utolso = y; if (utolso - y <= R) ki[y * w + x] = 1; }
    }
    return ki;
  };
  const dil = tagit(m, 1);
  const kulso = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) kulso[k] = dil[k] ? 0 : 1;
  const er = tagit(kulso, 1);
  m = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) m[k] = er[k] ? 0 : 1;
  if (vart) pecsetesFoltok(r, m, vart.filter((v) => futott.has(v.ri)));
  return maszkKorvonal(r, m, true, helyisegSavVedo(r, futott));
}

/**
 * A burok fülkesimításához: a levágandó sáv (rácskoordináta) egy fűtött helyiség belseje, és a fal külső síkja is
 * lépcsőzik – pl. egy helyiség kiugrása (≤ 0,7 m) a bejárati fülke mögötti szomszédhoz képest nem simítandó fülke.
 */
function helyisegSavVedo(r: Raszter, futott: ReadonlySet<number>): (sav: Poligon, cel: Poligon) => boolean {
  let pol: Poligon[] | null = null;
  const falE = (x: number, y: number) => { const cx = Math.floor(x), cy = Math.floor(y); return cx >= 0 && cy >= 0 && cx < r.w && cy < r.h && !!(r.fal[cy * r.w + cx] || r.nyilas[cy * r.w + cx]); };
  // az él mögötti fal külső síkja (m, medián): az élről kifelé haladva az első 15 cm-en kezdődő fal- / nyíláscellák vége
  const falVastag = (p0: [number, number], p1: [number, number], kx: number, ky: number): number | null => {
    const v: number[] = []; const lep = r.px / 2;
    for (let k = 1; k <= 19; k++) {
      const t = k / 20, x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] + (p1[1] - p0[1]) * t;
      // (a fal rétegei közti rajzi rés – pl. fehér hőszigetelés két vonal között – legfeljebb 15 cm: a fal folytatódik)
      let kezd = -1, utolso = -1;
      for (let m = 0; m <= 1.5; m += lep) { const f = falE(x + (kx * m) / r.px, y + (ky * m) / r.px); if (f) { if (kezd < 0) { if (m > 0.15) break; kezd = m; } utolso = m; } else if (kezd >= 0 && m - utolso > 0.15) break; }
      if (kezd >= 0 && utolso >= kezd) v.push(utolso + lep);
    }
    if (v.length < 8) return null; v.sort((a, b) => a - b); return v[v.length >> 1]!;
  };
  return (sav, cel) => {
    // a levágandó (kiugró) rész és a cél-él (ahová a körvonal kerülne) mögötti fal külső síkja: ha az is lépcsőzik
    // (≥ 15 cm), a lépcső valódi (pl. bejárati fülke a szomszéd helyiség előtt); ha a külső sík egy vonalban van (csak a
    // fal vastagsága változik), a szokásos simítás
    const [a0, b0, , d0] = sav as [[number, number], [number, number], [number, number], [number, number]];
    const D = Math.hypot(d0[0] - a0[0], d0[1] - a0[1]); if (D < 1e-9) return false;
    const kx = -(d0[0] - a0[0]) / D, ky = -(d0[1] - a0[1]) / D;
    const t0 = falVastag(cel[0]!, cel[1]!, kx, ky), t2 = falVastag(a0, b0, kx, ky);
    // (a 40 cm-nél sekélyebb belső lépcső jellemzően csak a falrétegek eltérése – a rajzi rétegek a raszterben nem mindig
    // egyformán falcellák –, az marad simítva)
    if (D * r.px < 0.4 || t0 === null || t2 === null || Math.abs(D * r.px + t2 - t0) < 0.15) return false;
    pol ??= [...futott].flatMap((ri) => helyisegKorvonal(r, ri));
    // a sáv egy fűtött helyiség belseje (nem a falba kifolyt rész)
    let be = 0;
    for (let k = 1; k <= 9; k++) {
      const t = k / 10; const x = (a0[0] + (b0[0] - a0[0]) * t + d0[0] + (sav[2]![0] - d0[0]) * t) / 2, y = (a0[1] + (b0[1] - a0[1]) * t + d0[1] + (sav[2]![1] - d0[1]) * t) / 2;
      if (pol.some((p) => bennE(p, lapX(r, x), lapY(r, y)))) be++;
    }
    return be >= 8;
  };
}

/** Egy helyiség körvonala(i) a raszterből, lapkoordinátában (pt) – a fal belső síkján, egyszerűsítve. */
export function helyisegKorvonal(r: Raszter, ri: number): Poligon[] {
  const m = new Uint8Array(r.w * r.h); const c0 = ri + 2;
  for (let k = 0; k < r.w * r.h; k++) if (r.cimke[k] === c0) m[k] = 1;
  return maszkKorvonal(r, m);
}

/**
 * Ferde élek ellenőrzése (a csatlakozások túlnyomó többsége derékszögű – a rácskörvonal egyszerűsítése a lépcsős
 * sarkot, a beharapást ferde éllel vágja le): a tengelytől ≥ 3°-kal eltérő, legalább 1 m-es él csak akkor marad,
 * ha a rajzon fal kíséri – a hossza legalább 85 %-án 0,25 m-en belül falcella (a ferde fal rajzolata). Különben a két
 * derékszögű változat (a két sarokpont) közül az, amelyik a maszkhoz (a helyiség / burok celláihoz) jobban illik.
 */
function pontPoligonban(p: Poligon, x: number, y: number): boolean {
  let be = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i]!, [xj, yj] = p[j]!; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) be = !be; }
  return be;
}
function ferdeEllenoriz(p: Poligon, r: Raszter, m: Uint8Array): Poligon {
  // (a lap tengelyeihez képest elforgatott épületen – a körvonal főiránya ≥ 3° – nem: ott a derékszög más tengelyű)
  if (Math.abs(foIrany(p)) >= 3) return p;
  const { w, h } = r; const fal = r.fal, fv = r.falVonal;
  const R = Math.max(1, Math.round(0.25 / r.px));
  const falKozel = (x: number, y: number) => {
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = cx + dx, yy = cy + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const k = yy * w + xx; if (fal[k] || fv?.[k]) return true; }
    return false;
  };
  // a háromszög celláinak maszk szerinti száma (benne, kívül)
  const harom = (a: [number, number], b: [number, number], c: [number, number]) => {
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const s = (p1: [number, number], p2: [number, number], x: number, y: number) => (p2[0] - p1[0]) * (y - p1[1]) - (p2[1] - p1[1]) * (x - p1[0]);
    let be = 0, ki = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5; const d1 = s(a, b, px, py), d2 = s(b, c, px, py), d3 = s(c, a, px, py);
      if ((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) continue;
      if (m[y * w + x]) be++; else ki++;
    }
    return { be, ki };
  };
  const ki: Poligon = [];
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i]!, b = p[(i + 1) % n]!; ki.push(a);
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    const sz = (Math.abs(Math.atan2(dy, dx)) * 180) / Math.PI % 90;
    if (L * r.px < 1.0 || sz < 3 || sz > 87) continue;
    const N = Math.max(4, Math.ceil(L)); let tam = 0, db = 0;
    for (let k = 1; k < N; k++) { const t = k / N; if (t < 0.1 || t > 0.9) continue; db++; if (falKozel(a[0] + dx * t, a[1] + dy * t)) tam++; }
    if (db && tam >= 0.85 * db) continue;
    // derékszögű változatok: a sarok (b.x, a.y) vagy (a.x, b.y); a változat hibája: a hozzávett háromszög maszkon kívüli
    // cellái + az elhagyott háromszög maszkon belüli cellái
    const c1: [number, number] = [b[0], a[1]], c2: [number, number] = [a[0], b[1]];
    const t1 = harom(a, c1, b), t2 = harom(a, c2, b);
    // (az a → c1 → b út mindkét háromszöget a c2 felőli oldalra teszi, és fordítva: ha a c1 felőli oldal a belső, a c2-n
    // át mindkettő bent, a c1-en át mindkettő kint marad – a kettő közül a maszkhoz jobban illő)
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ox = (c1[0] - mx), oy = (c1[1] - my), ol = Math.hypot(ox, oy) || 1;
    const c1Bent = pontPoligonban(p, mx + (ox / ol) * 0.5, my + (oy / ol) * 0.5);
    const bentHiba = t1.ki + t2.ki, kintHiba = t1.be + t2.be;
    ki.push(bentHiba <= kintHiba ? (c1Bent ? c2 : c1) : (c1Bent ? c1 : c2));
  }
  return ki;
}

/**
 * Beharapás a burok szélén vagy sarkán: a körvonal derékszögű bemélyedése (oldalt: két egymást követő homorú csúcs,
 * a két torkolati csúcs egy vonalban; sarkon: egy homorú csúcs két domború között), amelynek a bemélyedést határoló
 * élei mentén nincs fal (a hosszuk ≥ 50 %-án 0,25 m-en belül sem fal-, sem nyíláscella) – burokhatár fal nélkül nem
 * lehet, a bemélyedés a felismerés hibája (a fal nélküli sáv kimaradt): kitöltjük. 30 m² fölött csak akkor, ha a
 * torkolatát (a hiányzó oldal(aka)t) legalább 60 %-ban fal / nyílás zárja; oldalanként ≤ 30 m. Ha a bemélyedés legalább
 * 20 %-a más (a burokon kívüli) helyiség, a bemélyedés valódi.
 */
function beharapasKitolt(p0: Poligon, r: Raszter): Poligon {
  const { w, h } = r; const fal = r.fal, fv = r.falVonal, ny = r.nyilas;
  const R = Math.max(1, Math.round(0.25 / r.px));
  const tamasz = (x: number, y: number) => {
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = cx + dx, yy = cy + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const k = yy * w + xx; if (fal[k] || fv?.[k] || ny[k]) return true; }
    return false;
  };
  const falArany = (els: [[number, number], [number, number]][]) => {
    let db = 0, van = 0;
    for (const [a, b] of els) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const N = Math.max(2, Math.ceil(L)); for (let k = 1; k < N; k++) { db++; if (tamasz(a[0] + ((b[0] - a[0]) * k) / N, a[1] + ((b[1] - a[1]) * k) / N)) van++; } }
    return db ? van / db : 1;
  };
  const tengely = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) < 0.5 || Math.abs(a[1] - b[1]) < 0.5;
  // (a bemélyedésben más – a burokon kívüli, pl. fűtetlen – helyiség: a bemélyedés valódi, marad)
  const masHelyiseg = (pts: [number, number][]) => {
    const x0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[0])))), x1 = Math.min(w, Math.ceil(Math.max(...pts.map((q) => q[0]))));
    const y0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[1])))), y1 = Math.min(h, Math.ceil(Math.max(...pts.map((q) => q[1]))));
    let db = 0, hely = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { db++; if (r.cimke[y * w + x]! >= 2) hely++; }
    return db > 0 && hely >= 0.2 * db;
  };
  const maxA = 30 / (r.px * r.px), maxL = 30 / r.px;
  let p = p0.slice();
  for (let kor = 0; kor < 20; kor++) {
    const n = p.length; if (n < 5) break;
    const T = p.reduce((t, a, i) => { const b = p[(i + 1) % n]!; return t + a[0] * b[1] - b[0] * a[1]; }, 0);
    // (homorú csúcs: a fordulás a körüljárással ellentétes)
    const homoru = (i: number) => { const a = p[(i - 1 + n) % n]!, b = p[i]!, c = p[(i + 1) % n]!; const x = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); return Math.abs(x) > 1e-6 && Math.sign(x) !== Math.sign(T); };
    let valt = false;
    for (let i = 0; i < n && !valt; i++) {
      if (!homoru(i)) continue;
      const A = p[(i - 1 + n) % n]!, B = p[i]!, C = p[(i + 1) % n]!;
      if (!tengely(A, B) || !tengely(B, C)) continue;
      if (homoru((i + 1) % n)) {
        // oldalsó bemélyedés: P → A → B → C → D → Q, a torkolat A és D egy vonalban
        const D = p[(i + 2) % n]!;
        if (homoru((i - 1 + n) % n) || homoru((i + 2) % n) || !tengely(C, D)) continue;
        const melyA = Math.hypot(B[0] - A[0], B[1] - A[1]), melyD = Math.hypot(D[0] - C[0], D[1] - C[1]), szel = Math.hypot(C[0] - B[0], C[1] - B[1]);
        if (Math.abs(melyA - melyD) > 0.15 / r.px || melyA > maxL || szel > maxL) continue;
        if (falArany([[A, B], [B, C], [C, D]]) >= 0.5) continue;
        // (nagyobb bemélyedés csak akkor, ha a torkolatát fal / nyílás zárja – a bemélyedés az épületen belül van)
        if (melyA * szel > maxA && falArany([[A, D]]) < 0.6) continue;
        if (masHelyiseg([A, B, C, D])) continue;
        // a két homorú csúcs (B, C) elhagyva – A és D közvetlenül
        p = p.filter((_, k) => k !== i && k !== (i + 1) % n); valt = true;
      } else {
        // sarki beharapás: A → B (homorú) → C, A és C domború; a hiányzó sarok X = A + (C − B)
        if (homoru((i - 1 + n) % n) || homoru((i + 1) % n)) continue;
        const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]);
        if (l1 > maxL || l2 > maxL) continue;
        if (falArany([[A, B], [B, C]]) >= 0.5) continue;
        const X: [number, number] = [A[0] + C[0] - B[0], A[1] + C[1] - B[1]];
        if (l1 * l2 > maxA && falArany([[A, X], [X, C]]) < 0.6) continue;
        if (masHelyiseg([A, B, C, X])) continue;
        // (A és C helyett a sarok: a P → A és C → Q élek meghosszabbodnak)
        const ia = (i - 1 + n) % n, ic = (i + 1) % n;
        p = p.flatMap((q, k) => (k === i ? [X] : k === ia || k === ic ? [] : [q])); valt = true;
      }
    }
    if (!valt) break;
  }
  return p;
}

/**
 * Fal nélküli kiugrás a burok szélén (Balázs: „zárd be a nem zárt modellrészt … automatikusan is"): a körvonal egy éle
 * mentén nincs fal (a hossza ≥ 70 %-án 0,15 m-en belül sem fal-, sem nyíláscella), a két szomszéd éle befelé fut, és
 * befelé, legfeljebb 6 m-en belül (a szomszéd élek hosszán belül) van vele párhuzamos, ≥ 60 %-ban legalább 0,2 m vastag
 * fallal / nyílással fedett sáv (a homlokzati fal): a kiugrás a rajz kifolyása (méretvonalak, telekhatár közé zárt sáv),
 * az él a falsáv külső síkjáig visszahúzva – ha a levágott sávban nincs fűtött helyiség felirata és ≤ 40 m².
 * (rácskoordinátában; feliratok: a fűtött helyiségek pecsétpontjai lapkoordinátában)
 */
function kiugrasLevag(p0: Poligon, r: Raszter, feliratok: { x: number; y: number }[]): Poligon {
  const { w, h } = r; const fal = r.fal, fv = r.falVonal, ny = r.nyilas;
  const ptPx = r.mPerPt / r.px;
  const F = feliratok.map((t) => [(t.x - r.x0) * ptPx, (t.y - r.y0) * ptPx] as [number, number]);
  const cel = (x: number, y: number) => { const xx = Math.floor(x), yy = Math.floor(y); if (xx < 0 || yy < 0 || xx >= w || yy >= h) return false; const k = yy * w + xx; return !!(fal[k] || fv?.[k] || ny[k]); };
  const R = Math.max(1, Math.round(0.15 / r.px));
  const tamaszAr = (a: [number, number], b: [number, number]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), N = Math.max(2, Math.ceil(L)); let db = 0, van = 0;
    for (let k = 1; k < N; k++) { const x = a[0] + ((b[0] - a[0]) * k) / N, y = a[1] + ((b[1] - a[1]) * k) / N; db++;
      let ok = false; for (let dy = -R; dy <= R && !ok; dy++) for (let dx = -R; dx <= R && !ok; dx++) if (cel(x + dx, y + dy)) ok = true; if (ok) van++; }
    return db ? van / db : 1;
  };
  const V = Math.max(1, Math.round(0.2 / r.px)), S = Math.max(1, Math.round(0.3 / r.px));
  const falSav = (a: [number, number], b: [number, number], n: [number, number]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), N = Math.max(2, Math.ceil(L)); let db = 0, van = 0;
    for (let k = 1; k < N; k++) { const x = a[0] + ((b[0] - a[0]) * k) / N, y = a[1] + ((b[1] - a[1]) * k) / N; db++;
      let c = 0; for (let t = -S; t <= S; t++) if (cel(x + n[0] * t, y + n[1] * t)) c++; if (c >= V) van++; }
    return db ? van / db : 0;
  };
  const dbg = (globalThis as { KLDBG?: unknown }).KLDBG;
  const maxD = 6 / r.px, maxA = 40 / (r.px * r.px), minL = 1 / r.px;
  let p = p0.slice();
  for (let kor = 0; kor < 10; kor++) {
    const n = p.length; if (n < 5) break;
    const T = p.reduce((t, a, i) => { const b = p[(i + 1) % n]!; return t + a[0] * b[1] - b[0] * a[1]; }, 0);
    let valt = false;
    for (let i = 0; i < n && !valt; i++) {
      const P = p[(i - 1 + n) % n]!, A = p[i]!, B = p[(i + 1) % n]!, Q = p[(i + 2) % n]!;
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < minL) continue;
      const tengelyes = (u: [number, number], v: [number, number]) => Math.abs(u[0] - v[0]) < 1 || Math.abs(u[1] - v[1]) < 1;
      if (!tengelyes(A, B)) continue;
      const ex = (B[0] - A[0]) / L, ey = (B[1] - A[1]) / L; const nrm: [number, number] = T > 0 ? [-ey, ex] : [ey, -ex];
      // kifelé mutató normális ellenőrzése: az él közepétől kifelé lépve a sokszögön kívül
      const mx = (A[0] + B[0]) / 2 + nrm[0] * 2, my = (A[1] + B[1]) / 2 + nrm[1] * 2;
      if (pontBenneP(p, mx, my)) { nrm[0] = -nrm[0]; nrm[1] = -nrm[1]; }
      const lp = (A[0] - P[0]) * nrm[0] + (A[1] - P[1]) * nrm[1], lq = (B[0] - Q[0]) * nrm[0] + (B[1] - Q[1]) * nrm[1];
      const tA = tamaszAr(A, B);
      if (dbg) console.log('KLDBG el', Math.round(L * r.px * 100) / 100, 'tamasz', Math.round(tA * 100) / 100, 'lp', Math.round(lp * r.px * 100) / 100, 'lq', Math.round(lq * r.px * 100) / 100);
      if (lp < 0.2 / r.px || lq < 0.2 / r.px || tA >= 0.3) continue;
      const dMax = Math.min(maxD, lp, lq);
      let d = -1;
      for (let t = Math.round(0.2 / r.px); t <= dMax; t++) { const a: [number, number] = [A[0] - nrm[0] * t, A[1] - nrm[1] * t], b: [number, number] = [B[0] - nrm[0] * t, B[1] - nrm[1] * t]; if (falSav(a, b, nrm) >= 0.6) { d = t; break; } }
      if (dbg) console.log('KLDBG befele', d * r.px);
      if (d < 0 || d * L > maxA) continue;
      // (a falsáv külső síkja: a talált vonaltól kifelé, amíg a vonal ≥ 60 %-ban fal – a burok a fal külső síkján fut)
      let dd = d; while (dd > 0) { const t = dd - 1; if (tamaszAr([A[0] - nrm[0] * t, A[1] - nrm[1] * t], [B[0] - nrm[0] * t, B[1] - nrm[1] * t]) < 0.6) break; dd--; }
      const benne = F.some(([x, y]) => { const s0 = (x - A[0]) * ex + (y - A[1]) * ey, t0 = (A[0] - x) * nrm[0] + (A[1] - y) * nrm[1]; return s0 >= 0 && s0 <= L && t0 >= 0 && t0 <= dd; });
      if (dbg) console.log('KLDBG levag', dd * r.px, 'felirat a sávban', benne);
      if (benne) continue;
      const A2: [number, number] = [A[0] - nrm[0] * dd, A[1] - nrm[1] * dd], B2: [number, number] = [B[0] - nrm[0] * dd, B[1] - nrm[1] * dd];
      p = p.map((q, k) => (k === i ? A2 : k === (i + 1) % n ? B2 : q));
      p = p.filter((b, k) => { const a = p[(k - 1 + p.length) % p.length]!; return Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5; });
      p = p.filter((b, k) => { const a = p[(k - 1 + p.length) % p.length]!, c = p[(k + 1) % p.length]!; return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-6; });
      valt = true;
    }
    if (!valt) break;
  }
  return p;
}
const pontBenneP = (p: Poligon, x: number, y: number) => { let b = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i]!, [xj, yj] = p[j]!; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) b = !b; } return b; };

/** A maszk (rácscellák) külső körvonalai lapkoordinátában, egyszerűsítve (Douglas–Peucker, ferde fal, derékszög). */
/** A maszk nyers (cellahatár menti, lépcsős) körvonalai rácsegységben – a külsők pozitív előjelűek. */
function nyersHurkok(r: Raszter, m: Uint8Array): Poligon[] {
  const { w, h } = r;
  // határélek: a maszkos cella bal oldalán haladva (y lefelé nő) – irányított élek csúcsról csúcsra
  const be = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  const kov = new Map<number, number[]>();
  const kulcs = (x: number, y: number) => y * (w + 1) + x;
  const el = (x1: number, y1: number, x2: number, y2: number) => { const a = kulcs(x1, y1); const l = kov.get(a); if (l) l.push(kulcs(x2, y2)); else kov.set(a, [kulcs(x2, y2)]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!be(x, y)) continue;
    if (!be(x, y - 1)) el(x, y, x + 1, y);
    if (!be(x + 1, y)) el(x + 1, y, x + 1, y + 1);
    if (!be(x, y + 1)) el(x + 1, y + 1, x, y + 1);
    if (!be(x - 1, y)) el(x, y + 1, x, y);
  }
  const hurkok: Poligon[] = [];
  for (const [start] of kov) {
    if (!kov.get(start)?.length) continue;
    const pts: [number, number][] = [];
    let a = start;
    for (let n = 0; n < 4 * w * h; n++) {
      const l = kov.get(a); if (!l || !l.length) break;
      const b = l.pop()!;
      pts.push([a % (w + 1), Math.floor(a / (w + 1))]);
      a = b; if (a === start) break;
    }
    if (pts.length >= 4) hurkok.push(pts);
  }
  return hurkok;
}
function maszkKorvonal(r: Raszter, m: Uint8Array, befele = true, tart?: (sav: Poligon, cel: Poligon) => boolean, feliratok?: { x: number; y: number }[], ivMagok?: [number, number][][]): Poligon[] {
  const hurkok = nyersHurkok(r, m);
  const min = 4 / (r.px * r.px);
  const kulsok = hurkok.filter((p) => terulet(p) > min); // a cella bal oldali bejárásánál a külső határ pozitív előjelű
  return kulsok.map((p) => { const g = globalThis as any; let q = g.NOFS ? p : fulkeSimit(p, 0.7 / r.px, 6 / r.px, befele, 0.15 / r.px, 1.5 / r.px, 0, tart); q = egyszerusit(q, 0.12 / r.px); if (!g.NOFO) q = ferdeOsszevon(q, 0.6 / r.px, 0.7 / r.px, 2.5 / r.px, 3.0 / r.px); if (!g.NODR) q = derekszog(q, 1.5 / r.px, 0.2 / r.px); if (!g.NOFS && !g.NODR) q = fulkeSimit(q, 0.7 / r.px, 6 / r.px, befele, 0, 0, 0.4 / r.px, tart); if (!g.NOFE) q = ferdeEllenoriz(q, r, m); if (!befele && !g.NOBH) q = beharapasKitolt(q, r); if (feliratok && !g.NOKL) q = kiugrasLevag(q, r, feliratok); if (!g.NOIV) q = ivekBeilleszt(q, g.NOIVK ? ivekKeres(p, r.px) : ivKiterjeszt(r, [...(ivMagok ?? []), ...ivekKeres(p, r.px)]), r.px); return q.map(([gx, gy]) => [Math.round(lapX(r, gx) * 10) / 10, Math.round(lapY(r, gy) * 10) / 10] as [number, number]); })
    .filter((p) => p.length >= 3);
}

/** Él kifelé mutató normálisa lapirányban (0 = fel, 90 = jobbra), egész fokra kerekítve. */
export function elIrany(p: Poligon, i: number): number {
  const a = p[i]!, b = p[(i + 1) % p.length]!;
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  let nx = dy / l, ny = -dx / l;
  if (bennE(p, mx + nx * 2, my + ny * 2)) { nx = -nx; ny = -ny; }
  let ir = ((Math.round((Math.atan2(nx, -ny) * 180) / Math.PI) % 360) + 360) % 360;
  // a tengelyhez közeli (±4°) él a tengely irányába (a körvonal-egyszerűsítés apró ferdeségei)
  const t = Math.round(ir / 90) * 90; if (Math.abs(ir - t) <= 4) ir = t % 360;
  return ir;
}

export interface BurokEl {
  /** A körvonal élének sorszáma és lapiránya (kifelé). */
  i: number; irany: number;
  /** A fal belső síkja mentén mért (nettó) hossz, m – a szomszédos élek belső síkjainak metszéspontjai között. */
  hossz: number;
  /** A rajzolt él hossza (m). */
  rajzolt: number;
  /** A mért falvastagság (m, a belső és a külső sík között), ha a falsáv megtalálható. */
  vastag: number | null;
  /** Az él mintapontjainak hányadában találtunk falsávot (0…1); kevés → a falhossz bizonytalan. */
  lefedett: number;
  /** A belső sík szakasza (pt) – megjelenítéshez. */
  belso: [[number, number], [number, number]];
}

/**
 * A körvonal (felismert vagy kézzel rajzolt hőburok) csak irány: élenként a valódi falsávot keressük meg a raszterben
 * (az éltől befelé 1,5 m-ig, kifelé 1 m-ig, 25 cm-enként merőlegesen), és a fal belső síkján mérünk. A belső síkok
 * az élek eltolt egyenesei (a mintapontok mediánja), a sarkok ezek metszéspontjai – így a falvastagság nem kerül a
 * hosszba, és a pontatlanul lerakott sarokpont sem torzít. Nyílás (ablak, ajtó) is falsávnak számít.
 */
/** A körvonal éleinél a falsáv a raszterben: élenként a befelé mutató normális, a sáv külső (dKi) és belső (dIn) síkjának
 * távolsága a rajzolt éltől (m, befelé pozitív; mediánok), és hogy a mintapontok hányadánál volt meg. A legfeljebb 4 cm-es
 * réssel csatlakozó réteg (a falra rajzolt hőszigetelés külön kontúrja) a sáv része. */
/**
 * Külső sraffozott felületek (járda, térkő, kavicsterítés, burkolt udvar): a raszter „fal” cellái közül azok, amelyek
 * 1,2 m-nél szélesebb összefüggő foltban állnak (nyitás 0,6 m-es négyzettel) – épületfal ilyen vastag nem lehet.
 * A burok falsáv-keresése ezeket nem tekinti falnak, a rétegnézet külön színnel mutatja.
 */
const sraffTar = new WeakMap<Raszter, Uint8Array>();
export function kulsoSraff(r: Raszter): Uint8Array {
  const t = sraffTar.get(r); if (t) return t;
  const { w, h } = r; const N = w * h; const R = Math.max(1, Math.round(0.6 / r.px));
  const morf = (be: Uint8Array, cel: number) => {
    const tmp = new Uint8Array(N), ki = new Uint8Array(N);
    for (let y = 0; y < h; y++) { let u = -1e9; for (let x = 0; x < w; x++) { if (be[y * w + x] === cel) u = x; if (x - u <= R) tmp[y * w + x] = 1; } u = 1e9; for (let x = w - 1; x >= 0; x--) { if (be[y * w + x] === cel) u = x; if (u - x <= R) tmp[y * w + x] = 1; } }
    for (let x = 0; x < w; x++) { let u = -1e9; for (let y = 0; y < h; y++) { if (tmp[y * w + x]) u = y; if (y - u <= R) ki[y * w + x] = 1; } u = 1e9; for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) u = y; if (u - y <= R) ki[y * w + x] = 1; } }
    return ki;
  };
  const fal = new Uint8Array(N); for (let k = 0; k < N; k++) fal[k] = r.fal[k] ? 1 : 0;
  const hatter = morf(fal, 0); const er = new Uint8Array(N); for (let k = 0; k < N; k++) er[k] = fal[k] && !hatter[k] ? 1 : 0;
  // (a széles folt magjának kitöltési stílusai: a hozzá érő, más stílusú falsáv – a járda / kavicssáv / térkő mellett
  // álló, szürkével kitöltött homlokzati fal – nem lesz külső felület; Tata-Kálvária: a teljes külső fal „sraff” volt)
  const magSt = new Map<number, number>(); let magN = 0;
  for (let k = 0; k < N; k++) if (er[k]) { magN++; const st = r.stilus?.[k] ?? 0; magSt.set(st, (magSt.get(st) ?? 0) + 1); }
  const magStilus = new Set([...magSt.entries()].filter(([, n]) => n >= Math.max(20, 0.1 * magN)).map(([st]) => st));
  const ny = morf(er, 1); for (let k = 0; k < N; k++) { const st = r.stilus?.[k] ?? 0; ny[k] = ny[k] && fal[k] && (magN < 20 || magStilus.has(st)) ? 1 : 0; }
  // keskenyebb külső sáv (épület körüli járda, kavicssáv): az a kitöltési stílus, amely sehol nem határos helyiséggel,
  // és a foltjai átlagosan 25 cm-nél szélesebbek (a hőszigetelés vékonyabb, a falazat helyiséggel határos)
  const db = new Map<number, number>(), kerul = new Map<number, number>(), helyMellett = new Map<number, number>();
  for (let k = 0; k < N; k++) {
    const st = r.stilus[k]!; if (!fal[k] || !st) continue;
    db.set(st, (db.get(st) ?? 0) + 1);
    const x = k % w; let hm = false;
    for (const n of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
      if (n < 0 || n >= N) continue;
      if (r.stilus[n] !== st || !fal[n]) kerul.set(st, (kerul.get(st) ?? 0) + 1);
      if (r.cimke[n]! >= 2) hm = true;
    }
    if (hm) helyMellett.set(st, (helyMellett.get(st) ?? 0) + 1);
  }
  const kulsoSt = new Set<number>();
  for (const [st, n] of db) {
    const vast = (2 * n) / Math.max(1, kerul.get(st) ?? 0) * r.px;
    if (n * r.px * r.px >= 0.5 && (helyMellett.get(st) ?? 0) <= 0.002 * n && vast >= 0.25) kulsoSt.add(st);
  }
  if (kulsoSt.size) for (let k = 0; k < N; k++) if (fal[k] && kulsoSt.has(r.stilus[k]!)) ny[k] = 1;
  sraffTar.set(r, ny); return ny;
}

function elSavok(r: Raszter, p: Poligon) {
  const sraff = kulsoSraff(r);
  const hid = ablakHidak(r);
  const gat = (x: number, y: number) => { const cx = Math.floor(((x - r.x0) * r.mPerPt) / r.px), cy = Math.floor(((y - r.y0) * r.mPerPt) / r.px); if (cx < 0 || cy < 0 || cx >= r.w || cy >= r.h) return false; const k = cy * r.w + cx; return !!((r.fal[k] && !sraff[k]) || r.nyilas[k] || hid[k]); };
  const n = p.length;
    const elek = p.map((a, i) => {
      const b = p[(i + 1) % n]!;
      const lm = Math.hypot(b[0] - a[0], b[1] - a[1]) * r.mPerPt;
      const ir = elIrany(p, i);
      // befelé mutató egységvektor (az él normálisa, pt-irányban)
      const dx = (b[0] - a[0]) / (lm / r.mPerPt || 1), dy = (b[1] - a[1]) / (lm / r.mPerPt || 1);
      let nx = -dy, ny = dx; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (!bennE(p, mx + nx * 2, my + ny * 2)) { nx = -nx; ny = -ny; }
      const be: number[] = [], ki: number[] = []; let db = 0;
      const lepes = Math.max(2, Math.round(lm / 0.25));
      for (let s = 1; s < lepes; s++) {
        const t = s / lepes, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        db++;
        // a falsáv: az élhez legközelebbi összefüggő gát-szakasz a −1 … +1,5 m tartományban (+ befelé)
        const lp = 0.02; let legD = Infinity, kezd: number | null = null, sav: [number, number] | null = null;
        for (let d = -1.0; d <= 1.5 + 1e-9; d += lp) {
          let g = gat(x + (nx * d) / r.mPerPt, y + (ny * d) / r.mPerPt);
          // ≤ 4 cm rés a sávon belül (rétegek határvonala, kontúrközi hézag): a sáv folytatódik
          if (!g && kezd !== null && d + 0.05 <= 1.5 && (gat(x + (nx * (d + 0.02)) / r.mPerPt, y + (ny * (d + 0.02)) / r.mPerPt) || gat(x + (nx * (d + 0.04)) / r.mPerPt, y + (ny * (d + 0.04)) / r.mPerPt))) g = true;
          if (g && kezd === null) kezd = d;
          if ((!g || d + lp > 1.5) && kezd !== null) {
            const veg = g ? d : d - lp;
            if (veg - kezd >= 0.06) { const tav = d < 0 ? Math.abs(veg) : kezd > 0 ? kezd : 0; if (tav < legD) { legD = tav; sav = [kezd, veg]; } }
            kezd = null;
          }
        }
        if (sav && sav[1] - sav[0] <= 1.0) { ki.push(sav[0]); be.push(sav[1]); }
      }
      const med = (v: number[]) => { const q = [...v].sort((u, w) => u - w); return q.length ? q[q.length >> 1]! : null; };
      return { i, ir, lm, a, b, nx, ny, dIn: med(be), dKi: med(ki), lefedett: db ? be.length / db : 0 };
    });
  return elek;
}

export function burokMeres(r: Raszter, pol: Poligon[]): BurokEl[][] {
  return pol.map((p) => {
    const n = p.length;
    const elek = elSavok(r, p);
    // a nem talált élek belső síkja: a körvonal mediánvastagságával a rajzolt éltől befelé
    const vast = elek.flatMap((e) => (e.dIn !== null && e.dKi !== null && e.lefedett >= 0.3 ? [e.dIn - e.dKi] : [])).sort((u, w) => u - w);
    const vMed = vast.length ? vast[vast.length >> 1]! : 0.4;
    const eltol = (e: (typeof elek)[number]) => (e.lefedett >= 0.3 && e.dIn !== null ? e.dIn : vMed);
    // a belső egyenesek metszéspontjai (párhuzamos szomszéd: a közös csúcs eltolva)
    const vonal = (e: (typeof elek)[number]) => { const d = eltol(e) / r.mPerPt; return { px: e.a[0] + e.nx * d, py: e.a[1] + e.ny * d, vx: e.b[0] - e.a[0], vy: e.b[1] - e.a[1] }; };
    const metsz = (e1: (typeof elek)[number], e2: (typeof elek)[number], csucs: [number, number]): [number, number] => {
      const A = vonal(e1), B = vonal(e2); const det = A.vx * B.vy - A.vy * B.vx;
      if (Math.abs(det) <= 1e-6 * Math.hypot(A.vx, A.vy) * Math.hypot(B.vx, B.vy)) { const d = eltol(e2) / r.mPerPt; return [csucs[0] + e2.nx * d, csucs[1] + e2.ny * d]; }
      const t = ((B.px - A.px) * B.vy - (B.py - A.py) * B.vx) / det; const q: [number, number] = [A.px + A.vx * t, A.py + A.vy * t];
      // közel párhuzamos élek metszése messzire eshet: legfeljebb 1,2 m-re a csúcstól, különben az eltolt csúcs
      if (!Number.isFinite(q[0]) || !Number.isFinite(q[1]) || Math.hypot(q[0] - csucs[0], q[1] - csucs[1]) * r.mPerPt > 1.2) { const d = eltol(e2) / r.mPerPt; return [csucs[0] + e2.nx * d, csucs[1] + e2.ny * d]; }
      return q;
    };
    return elek.map((e, k) => {
      const elozo = elek[(k - 1 + n) % n]!, kov = elek[(k + 1) % n]!;
      const p0 = metsz(elozo, e, e.a), p1 = metsz(e, kov, e.b);
      // a belső sík hossza (az él irányára vetítve, hogy a rossz metszés ne fordítsa meg)
      const h = ((p1[0] - p0[0]) * (e.b[0] - e.a[0]) + (p1[1] - p0[1]) * (e.b[1] - e.a[1])) / (Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1) * r.mPerPt;
      return { i: e.i, irany: e.ir, hossz: Math.max(0, Math.round(h * 100) / 100), rajzolt: Math.round(e.lm * 100) / 100, vastag: e.lefedett >= 0.3 && e.dIn !== null && e.dKi !== null ? Math.round((e.dIn - e.dKi) * 100) / 100 : null, lefedett: Math.round(e.lefedett * 100) / 100, belso: [p0, p1] as [[number, number], [number, number]] };
    });
  });
}

/**
 * Homlokzati falak a körvonal éleiből, a mögöttük lévő fűtött helyiséghez rendelve (raszterindex → [{irany, hossz}]).
 * Az él mentén 0,25 m-enként befelé (legfeljebb 1,5 m-ig) keressük a helyiséget.
 */
export function burokFalak(r: Raszter, pol: Poligon[], futott: ReadonlySet<number>, pecsetek?: ReadonlyMap<number, { x: number; y: number }>,
  kornyezet?: [number, number, ElKornyezet][][][], futetlenKi?: Map<number, number>, elenkent = false): Map<number, { irany: number; hossz: number; pontok?: [number, number][] }[]> {
  const ki = new Map<number, { irany: number; hossz: number; pontok?: [number, number][] }[]>();
  const cella = (x: number, y: number) => { const cx = Math.floor(((x - r.x0) * r.mPerPt) / r.px), cy = Math.floor(((y - r.y0) * r.mPerPt) / r.px); return cx < 0 || cy < 0 || cx >= r.w || cy >= r.h ? -1 : r.cimke[cy * r.w + cx]! - 2; };
  const meres = burokMeres(r, pol);
  meres.forEach((elek, pi) => { const p = pol[pi]!; for (const el of elek) {
    const lm = el.hossz; if (lm < 0.05) continue;
    // rövid (< 0,6 m), nem fő irányú él (a körvonal lépcsőzése): a leghosszabb szomszédos él irányába
    const foIr = (e: BurokEl) => e.irany % 45 === 0;
    const szomsz = [elek[(el.i - 1 + elek.length) % elek.length]!, elek[(el.i + 1) % elek.length]!].filter(foIr).sort((u, v) => v.hossz - u.hossz)[0];
    const ir = !foIr(el) && el.hossz < 0.6 && szomsz ? szomsz.irany : el.irany, rad = (el.irany * Math.PI) / 180, bx = -Math.sin(rad), by = Math.cos(rad); // befelé (pt-irány)
    const [a, b] = el.belso;
    const lepes = Math.max(1, Math.round(lm / 0.25)), dl = lm / lepes;
    const hozza = new Map<number, number>(); let maradek = 0;
    for (let s = 0; s < lepes; s++) {
      const t = (s + 0.5) / lepes, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      // (megadott környezetnél csak a külső tér felé néző rész homlokzati fal – a fűtetlen / szomszéd / fűtött felé eső nem)
      const kz = kornyezet?.[pi]?.[el.i], kf = kz?.find(([t0, t1, f]) => f !== 'kulso' && t >= t0 && t <= t1)?.[2];
      if (kf && kf !== 'futetlen') continue;
      // a belső síkba befutó belső fal (csatlakozás): a fal vastagságnyi rész nem homlokzati falfelület
      let fal = true;
      for (let d = 0.05; d <= 0.3 && fal; d += 0.05) { const kx = Math.floor(((x + (bx * d) / r.mPerPt - r.x0) * r.mPerPt) / r.px), ky = Math.floor(((y + (by * d) / r.mPerPt - r.y0) * r.mPerPt) / r.px); if (kx < 0 || ky < 0 || kx >= r.w || ky >= r.h || !r.fal[ky * r.w + kx]) fal = false; }
      if (fal) continue;
      let talalt = -1;
      for (let d = 0.05; d <= 1.5; d += 0.1) { const c = cella(x + (bx * d) / r.mPerPt, y + (by * d) / r.mPerPt); if (c >= 0 && futott.has(c)) { talalt = c; break; } }
      // (fűtetlen tér felé: külön gyűjtve, ha kérik – a homlokzati falba nem számít)
      if (kf === 'futetlen') { if (futetlenKi && talalt >= 0) futetlenKi.set(talalt, (futetlenKi.get(talalt) ?? 0) + dl); continue; }
      if (talalt >= 0) hozza.set(talalt, (hozza.get(talalt) ?? 0) + dl); else maradek += dl;
    }
    // a raszterben nem lezárt helyiség (pl. üvegfalas nappali): az él felezőpontjához legközelebbi, a burkon belüli fűtött pecsét
    if (!hozza.size && pecsetek) {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const jel = [...pecsetek.entries()].filter(([ri, q]) => futott.has(ri) && pol.some((pp) => bennE(pp, q.x, q.y)))
        .sort((u, v) => Math.hypot(u[1].x - mx, u[1].y - my) - Math.hypot(v[1].x - mx, v[1].y - my))[0];
      if (jel) hozza.set(jel[0], 0);
    }
    void p;
    if (!hozza.size) continue;
    // a hozzá nem rendelt rész (pl. falvég, nyílás előtti sáv) a legnagyobb részesedésű helyiséghez
    const fo = [...hozza.entries()].sort((x, y) => y[1] - x[1])[0]![0];
    hozza.set(fo, hozza.get(fo)! + maradek);
    // (élenként: külön tétel az él belső síkjának végpontjaival – pl. a homlokzat szerinti falmagassághoz)
    for (const [ri, hossz] of hozza) { const l = ki.get(ri) ?? []; const e = elenkent ? undefined : l.find((f) => f.irany === ir); if (e) e.hossz += hossz; else l.push({ irany: ir, hossz, ...(elenkent ? { pontok: [a, b] as [number, number][] } : {}) }); ki.set(ri, l); }
  } });
  for (const l of ki.values()) for (const f of l) f.hossz = Math.round(f.hossz * 100) / 100;
  return ki;
}

/** A nyílás (felirat helye, pt) legközelebbi körvonal-éle, ha legfeljebb `maxM` méterre van: az él iránya. */
export function nyilasEl(r: Raszter, pol: Poligon[], x: number, y: number, maxM = 1.3): number | null {
  let leg = Infinity, ir: number | null = null;
  for (const p of pol) for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!;
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
    const d = Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) * r.mPerPt;
    if (d < leg) { leg = d; ir = elIrany(p, i); }
  }
  return leg <= maxM ? ir : null;
}

/**
 * A hőburok a fal külső síkján (hőszigetelés külső felülete, ill. vastag fal külső síkja): a körvonal élei a mért
 * falsáv külső síkjára tolva, a sarkok a szomszédos külső síkok metszéspontjai. Ahol nincs falsáv, a körvonal
 * mediánvastagságával kifelé.
 */
export function kulsoSikra(r: Raszter, pol: Poligon[]): Poligon[] {
  return pol.map((p) => {
    const n = p.length; if (n < 3) return p;
    const elek = elSavok(r, p);
    // hihető falsáv: a belső síkja a rajzolt él közelében (a körvonal a helyiségek széle), a külső kifelé, és a
    // vastagsága 8–80 cm – a ennél vastagabb „sáv” a fal elé rajzolt külső sraffozással (járda, kavics) összenőtt
    const hiheto = (e: (typeof elek)[number]) => e.lefedett >= 0.3 && e.dKi !== null && e.dIn !== null && e.lm >= 0.3 && e.dIn >= -0.15 && e.dIn <= 0.35 && e.dKi <= 0.05 && e.dIn - e.dKi >= 0.08 && e.dIn - e.dKi <= 0.8;
    const vast = elek.flatMap((e) => (hiheto(e) ? [e.dIn! - e.dKi!] : [])).sort((u, w) => u - w);
    const vMed = vast.length ? vast[vast.length >> 1]! : 0.4;
    const jo = (e: (typeof elek)[number]) => hiheto(e) && e.dIn! - e.dKi! <= vMed + 0.15;
    const eltol = (e: (typeof elek)[number]) => (jo(e) ? e.dKi! : Math.min(e.dIn !== null && e.dIn >= -0.15 && e.dIn <= 0.35 ? e.dIn : 0, 0.1) - vMed);
    const vonal = (e: (typeof elek)[number]) => { const d = eltol(e) / r.mPerPt; return { px: e.a[0] + e.nx * d, py: e.a[1] + e.ny * d, vx: e.b[0] - e.a[0], vy: e.b[1] - e.a[1] }; };
    const maxEl = 1.2 / r.mPerPt; // a sarokpont legfeljebb 1,2 m-re mozdulhat (közel párhuzamos élek metszése)
    const ki: Poligon = elek.map((e, k) => {
      const elozo = elek[(k - 1 + n) % n]!;
      const A = vonal(elozo), B = vonal(e); const det = A.vx * B.vy - A.vy * B.vx;
      const d1 = eltol(elozo) / r.mPerPt, d2 = eltol(e) / r.mPerPt;
      const atlag: [number, number] = [e.a[0] + (elozo.nx * d1 + e.nx * d2) / 2, e.a[1] + (elozo.ny * d1 + e.ny * d2) / 2];
      let q: [number, number] = atlag;
      if (Math.abs(det) > 0.05 * Math.hypot(A.vx, A.vy) * Math.hypot(B.vx, B.vy)) {
        const t = ((B.px - A.px) * B.vy - (B.py - A.py) * B.vx) / det; const m: [number, number] = [A.px + A.vx * t, A.py + A.vy * t];
        if (Math.hypot(m[0] - e.a[0], m[1] - e.a[1]) <= maxEl) q = m;
      }
      return [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10] as [number, number];
    });
    // ha az eltolás kifordítaná vagy önmetszővé tenné a körvonalat, marad az eredeti
    const metszo = () => { for (let i = 0; i < ki.length; i++) for (let j = i + 2; j < ki.length; j++) { if (i === 0 && j === ki.length - 1) continue; if (szakaszMetsz(ki[i]!, ki[(i + 1) % ki.length]!, ki[j]!, ki[(j + 1) % ki.length]!)) return true; } return false; };
    return Math.sign(terulet(ki)) === Math.sign(terulet(p)) && Math.abs(terulet(ki)) >= Math.abs(terulet(p)) * 0.95 && !metszo() ? ki : p;
  });
}
function szakaszMetsz(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): boolean {
  const o = (p: [number, number], q: [number, number], r2: [number, number]) => Math.sign((q[0] - p[0]) * (r2[1] - p[1]) - (q[1] - p[1]) * (r2[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/**
 * Belső falak csatlakozása a (belső méretű) körvonal éleihez: az él mentén 5 cm-enként, 15 cm-re befelé falcella van
 * (válaszfal, belső teherhordó fal). Élenként a csatlakozási szakaszok az él hosszának arányában [t0, t1], a sarkok
 * 10 cm-es környezete nélkül. Belső méretes számításnál ezek a falszakaszok nem a külső fal részei (levonódnak).
 */
export function csatlakozasok(r: Raszter, pol: Poligon[]): [number, number][][][] {
  return pol.map((p) => {
    const n = p.length;
    const A0 = p.reduce((t, [x, y], i) => { const [x2, y2] = p[(i + 1) % n]!; return t + x * y2 - x2 * y; }, 0);
    const el = Math.sign(A0) || 1;
    return p.map((a, i) => {
      const b = p[(i + 1) % n]!; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) * r.mPerPt; if (L < 0.3) return [];
      const ux = (b[0] - a[0]) / (L / r.mPerPt), uy = (b[1] - a[1]) / (L / r.mPerPt); const bx = -el * uy, by = el * ux; // befelé
      const ki: [number, number][] = []; let kezd: number | null = null;
      const lep = 0.05;
      for (let d = 0.1; d <= L - 0.1 + 1e-9; d += lep) {
        const x = a[0] + (ux * d + bx * 0.15) / r.mPerPt, y = a[1] + (uy * d + by * 0.15) / r.mPerPt;
        const cx = Math.floor((x - r.x0) * r.mPerPt / r.px), cy = Math.floor((y - r.y0) * r.mPerPt / r.px);
        const k = cy * r.w + cx; const fal = cx >= 0 && cy >= 0 && cx < r.w && cy < r.h && !!r.fal[k] && !r.nyilas[k];
        if (fal && kezd === null) kezd = d;
        if (!fal && kezd !== null) { if (d - kezd >= 0.06) ki.push([kezd / L, d / L]); kezd = null; }
      }
      if (kezd !== null && L - 0.1 - kezd >= 0.06) ki.push([kezd / L, (L - 0.1) / L]);
      return ki;
    });
  });
}

/** Négyzetes szerkezeti elemű tágítás (R rács): a `cel` értékű cellák R-es környezete. */
function tagitR(be: Uint8Array, w: number, h: number, R: number, cel = 1): Uint8Array {
  const N = w * h, tmp = new Uint8Array(N), ki = new Uint8Array(N);
  for (let y = 0; y < h; y++) { let u = -1e9; for (let x = 0; x < w; x++) { if (be[y * w + x] === cel) u = x; if (x - u <= R) tmp[y * w + x] = 1; } u = 1e9; for (let x = w - 1; x >= 0; x--) { if (be[y * w + x] === cel) u = x; if (u - x <= R) tmp[y * w + x] = 1; } }
  for (let x = 0; x < w; x++) { let u = -1e9; for (let y = 0; y < h; y++) { if (tmp[y * w + x]) u = y; if (y - u <= R) ki[y * w + x] = 1; } u = 1e9; for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) u = y; if (u - y <= R) ki[y * w + x] = 1; } }
  return ki;
}
const zar = (m: Uint8Array, w: number, h: number, R: number) => { const d = tagitR(m, w, h, R, 1); const e = tagitR(d, w, h, R, 0); const ki = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) ki[k] = e[k] ? 0 : 1; return ki; };
const nyit = (m: Uint8Array, w: number, h: number, R: number) => { const e = tagitR(m, w, h, R, 0); const er = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) er[k] = e[k] ? 0 : 1; return tagitR(er, w, h, R, 1).map((v, k) => (v && m[k] ? 1 : 0)) as Uint8Array; };

/**
 * Üvegfal / nagy nyílás hídja: ahol a helyiség széle és a külső tér között nincs falkitöltés (csak az üvegezés
 * vékony vonalai), de a nyílás két végén ugyanabban a sávban falcsonk áll, a két falcsonk összetartozik – a köztük
 * lévő sáv (legfeljebb 6 m hosszan, 0,7 m mélyen) a fal része. Egy oszlop/sor nem-fal futama akkor híd, ha mindkét
 * végén fal van, és minden cellájától a fal-sávra merőlegesen, falon át nem haladva 0,7 m-en belül helyiség kezdődik
 * (a loggia, bejárati fülke hátsó fala mögötti helyiség nem: oda falon át vezet az út).
 */
const hidTar = new WeakMap<Raszter, Uint8Array>();
export function ablakHidak(r: Raszter): Uint8Array {
  const kesz = hidTar.get(r); if (kesz) return kesz;
  const { w, h } = r; const N = w * h;
  const sraff = kulsoSraff(r);
  let F: Uint8Array = new Uint8Array(N); for (let k = 0; k < N; k++) if ((r.fal[k] && !sraff[k]) || r.nyilas[k]) F[k] = 1;
  F = nyit(F, w, h, Math.max(1, Math.round(0.08 / r.px))); // az üvegezés, tok vékony vonalai nem fal
  const szoba = (k: number) => r.cimke[k]! >= 2;
  const L = Math.round(6 / r.px), D = Math.max(2, Math.round(0.7 / r.px));
  const ki = new Uint8Array(N);
  // fuggo: oszloponként (függőleges falsáv), különben soronként
  for (const fuggo of [true, false]) {
    const A = fuggo ? w : h, B = fuggo ? h : w;
    const idx = (a: number, b: number) => (fuggo ? b * w + a : a * w + b);
    for (let a = 0; a < A; a++) {
      let b = 0;
      while (b < B) {
        if (F[idx(a, b)] || szoba(idx(a, b))) { b++; continue; }
        const b0 = b; while (b < B && !F[idx(a, b)] && !szoba(idx(a, b))) b++;
        const b1 = b - 1;
        if (b0 === 0 || b >= B || !F[idx(a, b0 - 1)] || !F[idx(a, b)] || b1 - b0 + 1 > L || (b1 - b0 + 1) * r.px < 0.6) continue;
        // merőlegesen (a ± irányban) helyiség 0,7 m-en belül, falon át nem
        const oldal = (s: number) => { let db = 0; for (let t = b0; t <= b1; t++) { for (let d = 1; d <= D; d++) { const aa = a + s * d; if (aa < 0 || aa >= A) break; const k = idx(aa, t); if (szoba(k)) { db++; break; } if (F[k]) break; } } return db; };
        const n = b1 - b0 + 1;
        if (oldal(1) >= 0.9 * n || oldal(-1) >= 0.9 * n) for (let t = b0; t <= b1; t++) ki[idx(a, t)] = 1;
      }
    }
  }
  hidTar.set(r, ki); return ki;
}

/**
 * A hőburok a falak külső síkján, az épülettömegből: a fűtött helyiségek + a köréjük (0,9 m-en belül) eső falsávok
 * (hőszigeteléssel, a külső sraffozott burkolatok nélkül), a lyukak kitöltve. A kisebb (≤ 1 m²) beugrásokat kitölti –
 * az épületsarkot pozitívnak feltételezi –, a nagyobb, külső térre nyíló beugrás (bejárati fülke, loggia) megmarad.
 * A fűtetlen helyiségek (garázs, tároló, padlás) és a pecsétnél jóval nagyobbra kifolyt helyiségrészek kimaradnak,
 * a velük közös fal a burok része (a fal fűtetlen felőli síkja a határ).
 */
export function burokTomeg(r: Raszter, futott: ReadonlySet<number>, zsebTilto?: { x: number; y: number }[], vart?: { ri: number; A: number; x: number; y: number }[], feliratok?: { x: number; y: number }[]): Poligon[] {
  const { w, h } = r; const N = w * h;
  const H = new Uint8Array(N); for (let k = 0; k < N; k++) { const c = r.cimke[k]!; if (c >= 2 && futott.has(c - 2)) H[k] = 1; }
  if (vart) {
    const bb = new Map<number, [number, number, number, number, number]>();
    for (let k = 0; k < N; k++) { const c = r.cimke[k]!; if (c < 2) continue; const x = k % w, y = (k / w) | 0; const b = bb.get(c - 2); if (!b) bb.set(c - 2, [x, y, x, y, 1]); else { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; b[4]++; } }
    for (const v of vart) { const b = bb.get(v.ri); if (!b || !futott.has(v.ri) || b[4] * r.px * r.px < 1.4 * v.A + 1) continue; const kc = kifolytCellak(r, v.ri, v.A, v.x, v.y, b); if (!nyitottFutott(r, v.ri, kc, futott)) for (const k of kc) H[k] = 0; }
  }
  if (zsebTilto) for (const k of futottZsebek(r, futott, zsebTilto)) H[k] = 1;
  // (feliratok: a lap megnevező feliratai – a feliratos külső zseb – erkély, terasz – nem belső tér)
  for (const k of belsoZsebek(r, H, futott, feliratok ?? zsebTilto)) H[k] = 1;
  const sraff = kulsoSraff(r);
  // falsávok a fűtött terek körül (legfeljebb 0,9 m vastag fal + hőszigetelés)
  const kozel = tagitR(H, w, h, Math.max(1, Math.round(0.9 / r.px)));
  let M: Uint8Array = new Uint8Array(N);
  const hid = ablakHidak(r);
  for (let k = 0; k < N; k++) if (H[k] || (kozel[k] && r.cimke[k]! < 2 && ((r.fal[k] && !sraff[k]) || r.nyilas[k] || hid[k]))) M[k] = 1;
  // a fűtött terekkel nem összefüggő falfoltok (kerítés, szomszéd épület) kimaradnak: csak a fűtött cellát tartalmazó komponensek
  const komp = new Int32Array(N); let kn = 0; const jo = new Set<number>();
  for (let i = 0; i < N; i++) {
    if (!M[i] || komp[i]) continue; kn++; komp[i] = kn; const q = [i]; let fut = false;
    for (let t = 0; t < q.length; t++) { const a = q[t]!, x = a % w; if (H[a]) fut = true; for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (n >= 0 && n < N && M[n] && !komp[n]) { komp[n] = kn; q.push(n); } }
    if (fut) jo.add(kn);
  }
  for (let k = 0; k < N; k++) if (M[k] && !jo.has(komp[k]!)) M[k] = 0;
  // apró rések zárása (0,2 m), vékony nyúlványok (vonalak) levágása
  M = zar(M, w, h, Math.max(1, Math.round(0.1 / r.px)));
  M = nyit(M, w, h, Math.max(1, Math.round(0.08 / r.px)));
  for (let k = 0; k < N; k++) if (H[k]) M[k] = 1;
  // lyukak kitöltése: a laphatárról el nem érhető nem-tömeg cellák
  const kint = new Uint8Array(N); const q0: number[] = [];
  for (let x = 0; x < w; x++) { for (const y of [0, h - 1]) { const k = y * w + x; if (!M[k] && !kint[k]) { kint[k] = 1; q0.push(k); } } }
  for (let y = 0; y < h; y++) { for (const x of [0, w - 1]) { const k = y * w + x; if (!M[k] && !kint[k]) { kint[k] = 1; q0.push(k); } } }
  for (let t = 0; t < q0.length; t++) { const a = q0[t]!, x = a % w; for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (n >= 0 && n < N && !M[n] && !kint[n]) { kint[n] = 1; q0.push(n); } }
  // a fűtetlen helyiségek (és kifolyt részek) belseje nem lyuk: ki is marad
  for (let k = 0; k < N; k++) if (!kint[k] && !(r.cimke[k]! >= 2 && !H[k])) M[k] = 1;
  // apró kiugrások (pillér, lábazati csonk, falvég – 0,7 m-nél keskenyebb) levágása; a fűtött tér marad
  M = nyit(M, w, h, Math.max(1, Math.round(0.35 / r.px)));
  for (let k = 0; k < N; k++) if (H[k]) M[k] = 1;
  // pozitív sarok: a kis (≤ 1,5 m²) beugrások kitöltve
  const Z = zar(M, w, h, Math.max(1, Math.round(1.0 / r.px)));
  const latott = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!Z[i] || M[i] || latott[i]) continue;
    const q = [i]; latott[i] = 1;
    for (let t = 0; t < q.length; t++) { const a = q[t]!, x = a % w; for (const n of [x > 0 ? a - 1 : -1, x < w - 1 ? a + 1 : -1, a - w, a + w]) if (n >= 0 && n < N && Z[n] && !M[n] && !latott[n]) { latott[n] = 1; q.push(n); } }
    // fűtetlen helyiséget nem tölt ki
    if (q.length * r.px * r.px <= 1.5 && !q.some((k) => r.cimke[k]! >= 2 && !H[k])) for (const k of q) M[k] = 1;
  }
  if (vart) pecsetesFoltok(r, M, vart.filter((v) => futott.has(v.ri)));
  return maszkKorvonal(r, M, false, fulkeFalVedo(r), vart?.filter((v) => futott.has(v.ri)), kulsoIvMagok(r, H));
}

/**
 * Az épülettömeg (külső sík) kézzel szerkesztett hőburokkal: a szerkesztett körvonal és a fűtetlen helyiségek tömege
 * (garázs, tároló – `burokTomeg` a nem fűtött terekre) együtt. Fűtetlen tér nélkül maga a szerkesztett körvonal.
 */
export function burokTomegKezi(r: Raszter, burok: Poligon[], futetlen: ReadonlySet<number>): Poligon[] {
  if (!futetlen.size) return burok;
  const tobbi = burokTomeg(r, futetlen); if (!tobbi.length) return burok;
  const { w, h } = r; const M = new Uint8Array(w * h);
  for (const p of [...burok, ...tobbi]) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const gx0 = Math.max(0, Math.floor(((x0 - r.x0) * r.mPerPt) / r.px)), gx1 = Math.min(w - 1, Math.ceil(((x1 - r.x0) * r.mPerPt) / r.px));
    const gy0 = Math.max(0, Math.floor(((y0 - r.y0) * r.mPerPt) / r.px)), gy1 = Math.min(h - 1, Math.ceil(((y1 - r.y0) * r.mPerPt) / r.px));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) if (!M[gy * w + gx] && bennE(p, lapX(r, gx + 0.5), lapY(r, gy + 0.5))) M[gy * w + gx] = 1;
  }
  // (a két tömeg közti rés – a közös fal síkja – zárva)
  return maszkKorvonal(r, zar(M, w, h, Math.max(1, Math.round(0.1 / r.px))), false, fulkeFalVedo(r));
}

/**
 * Az eltolt él végén maradt „fog” levágása: két egymást követő rövid (< 0,6 m), egymásra merőleges él, amelyet két hosszú,
 * egymásra merőleges él fog közre (sarokba szorult falvastagságnyi kiugrás vagy bemélyedés) – a sarok a két hosszú él
 * egyenesének metszése lesz. Csak a módosítással keletkezett fogat (legalább egy csúcsára `uj` igaz) – a rajz valódi
 * lépcsői maradnak. (`m`: 1 m a körvonal egységében.)
 */
export function fogSimit(p: [number, number][], m: number, uj: (v: [number, number]) => boolean): [number, number][] {
  const rovid = 0.6 * m, hosszu = 0.6 * m;
  const hossz = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const fugg = (a: [number, number], b: [number, number]) => Math.abs(b[0] - a[0]) < 1e-6 * m + 0.02 * hossz(a, b);
  for (let kor = 0; kor < 4 && p.length > 4; kor++) {
    let volt = false;
    for (let j = 0; j < p.length && p.length > 4; j++) {
      const n = p.length, A = p[(j - 1 + n) % n]!, B = p[j]!, C = p[(j + 1) % n]!, D = p[(j + 2) % n]!, E = p[(j + 3) % n]!;
      if (hossz(B, C) >= rovid || hossz(C, D) >= rovid || hossz(A, B) < hosszu || hossz(D, E) < hosszu) continue;
      if (!uj(B) && !uj(C) && !uj(D)) continue;
      const ab = fugg(A, B), de = fugg(D, E); if (ab === de) continue; // a két hosszú él merőleges
      const X: [number, number] = ab ? [B[0], D[1]] : [D[0], B[1]];
      // B, C, D helyett X (a körbejárás sorrendjében)
      const k = [j, (j + 1) % n, (j + 2) % n].sort((u, v) => v - u);
      const hely = j - k.filter((t) => t < j).length;
      for (const t of k) p.splice(t, 1);
      p.splice(hely, 0, X);
      volt = true; break;
    }
    if (!volt) break;
  }
  return p;
}

/**
 * A hőburok falon kívülre lógó részének levágása (kattintás a kilógó részre): a kattintott ponttól a burkon belül, falat,
 * nyílást és helyiséget nem érintve elárasztott terület (pl. a támfal és a pincefal közti akna, a falon túli járda) kimarad,
 * a hozzá csak vékony (≤ 0,3 m) fallal kapcsolódó maradék (a támfal) is; az új körvonal a fal külső síkján fut.
 * null: a pont nem burkon belüli, helyiségen és falon kívüli terület, vagy a levágás a burok felénél többet vinne el.
 */
export function burokLevag(r: Raszter, burok: Poligon[], x: number, y: number): Poligon[] | null {
  const { w, h } = r; const N = w * h; const M = new Uint8Array(N);
  for (const p of burok) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [px, py] of p) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    const gx0 = Math.max(0, Math.floor(((x0 - r.x0) * r.mPerPt) / r.px)), gx1 = Math.min(w - 1, Math.ceil(((x1 - r.x0) * r.mPerPt) / r.px));
    const gy0 = Math.max(0, Math.floor(((y0 - r.y0) * r.mPerPt) / r.px)), gy1 = Math.min(h - 1, Math.ceil(((y1 - r.y0) * r.mPerPt) / r.px));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) if (!M[gy * w + gx] && bennE(p, lapX(r, gx + 0.5), lapY(r, gy + 0.5))) M[gy * w + gx] = 1;
  }
  // (a nyíláscella is átjárható, ha az összefüggő nyílásfolt nem érint helyiséget – a kilógó sávot tagoló áthidalás; a
  // helyiség falában lévő ablak, ajtó nem)
  const nyKomp = new Int32Array(N).fill(-1); const nyHely: boolean[] = [];
  for (let i = 0; i < N; i++) {
    if (!r.nyilas[i] || nyKomp[i] >= 0) continue; const id = nyHely.length; let hely = false; const qq = [i]; nyKomp[i] = id;
    for (let t = 0; t < qq.length; t++) { const a = qq[t]!, ax = a % w; for (const n of [ax > 0 ? a - 1 : -1, ax < w - 1 ? a + 1 : -1, a - w, a + w]) { if (n < 0 || n >= N) continue; if (r.cimke[n]! >= 2) hely = true; if (r.nyilas[n] && nyKomp[n] < 0) { nyKomp[n] = id; qq.push(n); } } }
    nyHely.push(hely);
  }
  const szabad = (k: number) => M[k] === 1 && !r.fal[k] && r.cimke[k]! < 2 && (!r.nyilas[k] || !nyHely[nyKomp[k]!]);
  // a kezdőcella: a kattintás helye, vagy a legközelebbi szabad cella 0,1 m-en belül (a kattintás nyílásvonalra esett)
  const cx = Math.floor(((x - r.x0) * r.mPerPt) / r.px), cy = Math.floor(((y - r.y0) * r.mPerPt) / r.px);
  let kezd = -1; const Rk = Math.max(1, Math.round(0.1 / r.px));
  for (let d = 0; d <= Rk && kezd < 0; d++) for (let dy = -d; dy <= d && kezd < 0; dy++) for (let dx = -d; dx <= d; dx++) {
    const gx = cx + dx, gy = cy + dy; if (gx < 0 || gy < 0 || gx >= w || gy >= h) continue; if (szabad(gy * w + gx)) { kezd = gy * w + gx; break; }
  }
  if (kezd < 0) return null;
  const Z = new Uint8Array(N); const q = [kezd]; Z[kezd] = 1;
  for (let t = 0; t < q.length; t++) { const a = q[t]!, ax = a % w; for (const n of [ax > 0 ? a - 1 : -1, ax < w - 1 ? a + 1 : -1, a - w, a + w]) if (n >= 0 && n < N && !Z[n] && szabad(n)) { Z[n] = 1; q.push(n); } }
  let mDb = 0; for (let k = 0; k < N; k++) if (M[k]) mDb++;
  if (q.length * 2 > mDb) return null;
  for (let k = 0; k < N; k++) if (Z[k]) M[k] = 0;
  // a levágott rész túloldalán maradt vékony falsáv (támfal) le: nyitás 0,15 m-rel (a vastag tömeg marad)
  const R = Math.max(1, Math.round(0.15 / r.px));
  const er = tagitR(M, w, h, R, 0); const E = new Uint8Array(N); for (let k = 0; k < N; k++) E[k] = M[k] && !er[k] ? 1 : 0;
  const D = tagitR(E, w, h, R, 1); for (let k = 0; k < N; k++) M[k] = M[k] && D[k] ? 1 : 0;
  // csak a helyiséget tartalmazó összefüggő részek maradnak
  const lat = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (!M[i] || lat[i]) continue; const qq = [i]; lat[i] = 1; let hely = false;
    for (let t = 0; t < qq.length; t++) { const a = qq[t]!, ax = a % w; if (r.cimke[a]! >= 2) hely = true; for (const n of [ax > 0 ? a - 1 : -1, ax < w - 1 ? a + 1 : -1, a - w, a + w]) if (n >= 0 && n < N && M[n] && !lat[n]) { lat[n] = 1; qq.push(n); } }
    if (!hely) for (const a of qq) M[a] = 0;
  }
  const ki = maszkKorvonal(r, M, false, fulkeFalVedo(r));
  // a levágás szélén maradt falvastagságnyi fog (a régi körvonal lépcsője) is le: csak a levágott rész 0,25 m-es környezetében
  const Rz = Math.max(1, Math.round(0.25 / r.px)); const zKor = tagitR(Z, w, h, Rz, 1);
  const zKozel = (v: [number, number]) => { const gx = Math.round(((v[0] - r.x0) * r.mPerPt) / r.px), gy = Math.round(((v[1] - r.y0) * r.mPerPt) / r.px);
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const xx = gx + dx, yy = gy + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && zKor[yy * w + xx]) return true; } return false; };
  const sim = ki.map((p) => fogSimit(p.map((v) => [v[0], v[1]] as [number, number]), 1 / r.mPerPt, zKozel));
  return sim.length ? sim : null;
}

/**
 * A külső körvonal fülkesimításához: a nagyobb (> 1,5 m²) beugrás, amelynek az alja fal (a beugrás alján, befelé
 * 0,1–0,25 m-en fal- vagy nyílászárócella – nem rácslépcső), valódi fülke (bejárati fülke, loggia): nem tölthető ki.
 */
function fulkeFalVedo(r: Raszter): (sav: Poligon, cel: Poligon) => boolean {
  return (sav) => {
    const [a, b, c, d] = sav as [[number, number], [number, number], [number, number], [number, number]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), D = Math.hypot(d[0] - a[0], d[1] - a[1]);
    if (L * D * r.px * r.px <= 1.5 || D < 1e-9) return false;
    // befelé: a beugrás aljától (a – b) a kitolás (a → d) ellentétes irányába
    const nx = (a[0] - d[0]) / D, ny = (a[1] - d[1]) / D; let fal = 0, db = 0;
    for (let k = 1; k <= 19; k++) {
      const t = k / 20, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; db++;
      for (const m of [0.1, 0.17, 0.25]) { const cx = Math.floor(x + (nx * m) / r.px), cy = Math.floor(y + (ny * m) / r.px); if (cx >= 0 && cy >= 0 && cx < r.w && cy < r.h && (r.fal[cy * r.w + cx] || r.nyilas[cy * r.w + cx])) { fal++; break; } }
    }
    return fal >= 0.5 * db;
  };
}

export type ElKornyezet = 'kulso' | 'futetlen' | 'szomszed' | 'belso';
/**
 * A körvonal élein kívül mi van: élenként szakaszok [t0, t1, fajta]. Az élről kifelé haladva a falsávot (fal, nyílás,
 * legfeljebb 1,2 m) átlépve az első szabad cella dönt: fűtetlen helyiség → `futetlen`; külső tér → `kulso`; ha a falsáv
 * 1,2 m-en túl is tart (tűzfal, csatlakozó szomszéd épület), vagy a raszter szerint a szakasz szomszéd épület felé néz →
 * `szomszed`; fűtött helyiség (másik körvonal, pl. dilatációval elválasztott épületrész) → `belso` (nem határoló).
 */
export function elKornyezet(r: Raszter, pol: Poligon[], futott: ReadonlySet<number>): [number, number, ElKornyezet][][][] {
  const sraff = kulsoSraff(r);
  // a szomszéd épület felé néző falszakaszok pontjai (a helyiség-raszter szakaszaiból)
  const szomszedPont = new Set<number>();
  r.helyisegek.forEach((H) => H.szakaszok.forEach((sg) => { if (sg.szomszed) for (const [x, y] of sg.pontok) { const cx = Math.floor((x - r.x0) * r.mPerPt / r.px / 4), cy = Math.floor((y - r.y0) * r.mPerPt / r.px / 4); szomszedPont.add(cy * 100000 + cx); } }));
  const cella = (x: number, y: number) => { const cx = Math.floor((x - r.x0) * r.mPerPt / r.px), cy = Math.floor((y - r.y0) * r.mPerPt / r.px); return cx < 0 || cy < 0 || cx >= r.w || cy >= r.h ? -1 : cy * r.w + cx; };
  return pol.map((p) => {
    const n = p.length;
    const A0 = p.reduce((t, [x, y], i) => { const [x2, y2] = p[(i + 1) % n]!; return t + x * y2 - x2 * y; }, 0);
    const el = Math.sign(A0) || 1;
    return p.map((a, i) => {
      const b = p[(i + 1) % n]!; const Lpt = Math.hypot(b[0] - a[0], b[1] - a[1]); const L = Lpt * r.mPerPt;
      if (L < 0.05) return [[0, 1, 'kulso']];
      const ux = (b[0] - a[0]) / Lpt, uy = (b[1] - a[1]) / Lpt; const kx = el * uy, ky = -el * ux; // kifelé
      const db = Math.max(1, Math.round(L / 0.25)); const minta: ElKornyezet[] = [];
      for (let s = 0; s < db; s++) {
        const t = (s + 0.5) / db; const x0 = a[0] + (b[0] - a[0]) * t, y0 = a[1] + (b[1] - a[1]) * t;
        let fajta: ElKornyezet = 'kulso'; let d = -0.3; let falban = true; let sajat = -1; let falDb = 0;
        for (; d <= 1.6; d += 0.05) {
          const k = cella(x0 + kx * d / r.mPerPt, y0 + ky * d / r.mPerPt); if (k < 0) { falban = false; break; }
          if ((r.fal[k] && !sraff[k]) || r.nyilas[k]) { if (sajat >= 0 || d >= 0) falDb++; continue; }
          const c = r.cimke[k]!;
          // még a saját helyiség (belső méretű körvonal: az él a helyiség szélén, ill. kicsit beljebb)
          if (c >= 2 && futott.has(c - 2) && (falDb === 0 || c === sajat)) { if (falDb === 0) sajat = c; continue; }
          falban = false;
          if (c >= 2 && !futott.has(c - 2)) fajta = 'futetlen';
          // a fal (≥ 6 cm) túloldalán másik fűtött helyiség: belső fal (pl. dilatációval elválasztott épületrész), nem határoló
          // (csak ha az a helyiség nem ugyanennek a körvonalnak a belsejében van – az él egyszerűsítése levághat sarkot)
          else if (c >= 2 && falDb * 0.05 >= 0.06 && !bennE(p, x0 + kx * d / r.mPerPt, y0 + ky * d / r.mPerPt)) fajta = pol.some((q) => q !== p && bennE(q, x0 + kx * d / r.mPerPt, y0 + ky * d / r.mPerPt)) ? 'belso' : 'kulso';
          break;
        }
        if (falban && d > 1.2) fajta = 'szomszed';
        const sx = Math.floor((x0 - r.x0) * r.mPerPt / r.px / 4), sy = Math.floor((y0 - r.y0) * r.mPerPt / r.px / 4);
        if (fajta === 'kulso') for (let dy = -2; dy <= 2 && fajta === 'kulso'; dy++) for (let dx = -2; dx <= 2; dx++) if (szomszedPont.has((sy + dy) * 100000 + sx + dx)) { fajta = 'szomszed'; break; }
        minta.push(fajta);
      }
      // összefüggő szakaszok; az 1 mintás (≤ 0,25 m) kiugró érték a szomszédjához olvad
      for (let s = 1; s + 1 < minta.length; s++) if (minta[s] !== minta[s - 1] && minta[s - 1] === minta[s + 1]) minta[s] = minta[s - 1]!;
      const ki: [number, number, ElKornyezet][] = [];
      for (let s = 0; s < minta.length; s++) { const t0 = s / db, t1 = (s + 1) / db; const u = ki.at(-1); if (u && u[2] === minta[s]) u[1] = t1; else ki.push([t0, t1, minta[s]!]); }
      return ki;
    });
  });
}

/**
 * Vékony bevágás / nyúlvány eltávolítása a hőburokból (2026-11-29, Balázs: „tetőtérben a dupla hőburok vonal fura” –
 * Tata, Baji u. tetőtér: a gyerekszoba és a loggia közti fal 28 cm-es falazata és 15 cm-es hőszigetelése közt a burok
 * 4,5 m mélyen „be-ki” futott, így a falsáv külön keretet kapott). Ha három egymást követő él U alakot ad – az első és a
 * harmadik ellentétes irányú, közel egyforma hosszú, a középső (az U alja) maxW-nél rövidebb –, az U alját és két
 * csúcsát elhagyjuk: a bevágás betelik (a nyúlványhoz nem nyúlunk). Utána az egy egyenesbe eső csúcsok összevonása.
 */
export function vekonyUNelkul(p: Poligon, maxW: number): Poligon {
  let q = p.slice();
  for (let kor = 0; kor < 8; kor++) {
    let valt = false; const n = q.length; if (n < 6) break;
    let T = 0; for (let j = 0; j < n; j++) { const a = q[j]!, b = q[(j + 1) % n]!; T += a[0] * b[1] - b[0] * a[1]; }
    const ir = Math.sign(T);
    for (let i = 0; i < n; i++) {
      const B = q[i]!, C = q[(i + 1) % n]!, D = q[(i + 2) % n]!, E = q[(i + 3) % n]!;
      const l1 = Math.hypot(C[0] - B[0], C[1] - B[1]), l2 = Math.hypot(D[0] - C[0], D[1] - C[1]), l3 = Math.hypot(E[0] - D[0], E[1] - D[1]);
      if (!(l2 > 0 && l2 < maxW && l1 > 2 * l2 && l3 > 2 * l2)) continue;
      // (csak bevágás – az U alján mindkét csúcs homorú –: a burok a falat magába foglalja, a külső síkig)
      const kC = (C[0] - B[0]) * (D[1] - C[1]) - (C[1] - B[1]) * (D[0] - C[0]), kD = (D[0] - C[0]) * (E[1] - D[1]) - (D[1] - C[1]) * (E[0] - D[0]);
      if (Math.sign(kC) === ir || Math.sign(kD) === ir) continue;
      const cos = ((C[0] - B[0]) * (E[0] - D[0]) + (C[1] - B[1]) * (E[1] - D[1])) / (l1 * l3);
      if (cos > -0.98 || Math.abs(l1 - l3) > Math.max(maxW, 0.1 * Math.max(l1, l3))) continue;
      // (C és D elhagyása: B → E; ha az U két szára nem egyforma hosszú, E a B-n át, a szárakra merőlegesen vetítve)
      const ux = (C[0] - B[0]) / l1, uy = (C[1] - B[1]) / l1, t = (E[0] - B[0]) * ux + (E[1] - B[1]) * uy;
      const E2: [number, number] = [E[0] - t * ux, E[1] - t * uy];
      const ki = new Set([(i + 1) % n, (i + 2) % n]);
      q = q.map((v, j) => (j === (i + 3) % n ? E2 : v)).filter((_, j) => !ki.has(j));
      valt = true; break;
    }
    if (!valt) break;
  }
  // egy egyenesbe eső, ill. egybeeső csúcsok
  const ki: Poligon = [];
  for (let j = 0; j < q.length; j++) {
    const A = ki.length ? ki[ki.length - 1]! : q[q.length - 1]!, B = q[j]!, C = q[(j + 1) % q.length]!;
    if (Math.hypot(B[0] - A[0], B[1] - A[1]) < 1e-6) continue;
    const ker = (B[0] - A[0]) * (C[1] - B[1]) - (B[1] - A[1]) * (C[0] - B[0]);
    if (Math.abs(ker) < 1e-6 * Math.hypot(B[0] - A[0], B[1] - A[1]) * Math.hypot(C[0] - B[0], C[1] - B[1]) + 1e-9) continue;
    ki.push(B);
  }
  return ki.length >= 3 ? ki : p;
}

/**
 * ÍVES FAL (2026-11-29, Balázs: „íves falfelismerés nem jó” – Tata, Baji u.: a zárterkélyek R 4,00-s íves falán a hőburok
 * húrokkal, a falon át futott). A maszk nyers (lépcsős) körvonalát 0,3 m-en simítva, 0,1 m-enként mintavételezve
 * körívsorokat keresünk: legalább 1,5 m hosszú, R 1–20 m, a húrtól ≥ 8 cm-re eltérő, legfeljebb 4 cm (ill. egy cella)
 * hibával körre illő sor. Az egyszerűsített (derékszögesített) körvonalban az ív két végpontja közti szakaszt az ív
 * pontjaira cseréljük. Egyenes falon a sor nem görbül (R nagy), saroknál nem illik körre – ott nincs változás.
 */
function korIllesztes(Q: [number, number][]): { cx: number; cy: number; R: number; err: number } | null {
  const n = Q.length; if (n < 3) return null;
  let mx = 0, my = 0; for (const [x, y] of Q) { mx += x; my += y; } mx /= n; my /= n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const [x, y] of Q) { const u = x - mx, v = y - my; suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u; }
  const D = suu * svv - suv * suv; if (Math.abs(D) < 1e-12) return null;
  const b1 = (suuu + suvv) / 2, b2 = (svvv + svuu) / 2;
  const uc = (b1 * svv - b2 * suv) / D, vc = (b2 * suu - b1 * suv) / D;
  const cx = uc + mx, cy = vc + my, R = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  let err = 0; for (const [x, y] of Q) err = Math.max(err, Math.abs(Math.hypot(x - cx, y - cy) - R));
  return { cx, cy, R, err };
}
function ivekKeres(p: Poligon, px: number): [number, number][][] {
  const n0 = p.length; if (n0 < 20) return [];
  // simítás (a lépcső eltűnik) és ritkítás – rácsegységben
  const W = Math.max(1, Math.round(0.15 / px)), S = Math.max(1, Math.round(0.1 / px));
  const sim: [number, number][] = [];
  for (let i = 0; i < n0; i += S) { let x = 0, y = 0; for (let k = -W; k <= W; k++) { const q = p[(i + k + n0) % n0]!; x += q[0]; y += q[1]; } sim.push([(x / (2 * W + 1)) * px, (y / (2 * W + 1)) * px]); }
  const n = sim.length; if (n < 15) return [];
  // kezdés a legélesebb törésnél (sarok) – így ív nem esik ketté a bejárás elején
  let s0 = 0, tmax = -1;
  for (let i = 0; i < n; i++) { const a = sim[(i - 3 + n) % n]!, b = sim[i]!, c = sim[(i + 3) % n]!; const t = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); if (t > tmax) { tmax = t; s0 = i; } }
  const P = Array.from({ length: n }, (_, i) => sim[(s0 + i) % n]!);
  const tures = Math.max(0.04, px), jo = (f: ReturnType<typeof korIllesztes>) => !!f && f.err <= tures && f.R >= 1 && f.R <= 20;
  const ki: [number, number][][] = [];
  for (let i = 0; i < n - 10; ) {
    let j = i + 10; // ~1 m-es mag
    if (!jo(korIllesztes(P.slice(i, j + 1)))) { i++; continue; }
    while (j + 1 < n && jo(korIllesztes(P.slice(i, j + 2)))) j++;
    // (egyenletes görbület: a sor három harmada egyirányban, mindegyik a teljes irányváltozás ≥ 20 %-ával fordul – a
    // lépcső, fülke, falsarok simítva is körre illhet, de ott a fordulás egy helyre esik; a sor végei – az egyenes falba
    // átmenet – lerövidítve is próbálva)
    const ir = (a: [number, number], b: [number, number]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
    const iv = (Q: [number, number][]) => {
      const a = Q[0]!, b = Q[Q.length - 1]!, hb = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
      let nyil = 0; for (const [x, y] of Q) nyil = Math.max(nyil, Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / hb);
      const fordul = (u: number, v: number) => { const a0 = ir(Q[u]!, Q[Math.min(u + 3, v)]!), a1 = ir(Q[Math.max(v - 3, u)]!, Q[v]!); let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
      const nQ = Q.length - 1; if (nQ < 9) return false;
      const T = fordul(0, nQ), h3 = [fordul(0, Math.round(nQ / 3)), fordul(Math.round(nQ / 3), Math.round((2 * nQ) / 3)), fordul(Math.round((2 * nQ) / 3), nQ)];
      let L = 0; for (let k = 1; k < Q.length; k++) L += Math.hypot(Q[k]![0] - Q[k - 1]![0], Q[k]![1] - Q[k - 1]![1]);
      return L >= 1.5 && nyil >= 0.08 && h3.every((d) => Math.sign(d) === Math.sign(T) && Math.abs(d) >= 0.2 * Math.abs(T));
    };
    const Q0 = P.slice(i, j + 1); let talalt: [number, number][] | null = null;
    for (let v = 0; !talalt && 2 * v * 3 < Q0.length; v++) for (const [u0, u1] of [[v, v], [2 * v, 0], [0, 2 * v]] as [number, number][]) { const Q = Q0.slice(u0, Q0.length - u1); if (Q.length >= 10 && iv(Q)) { talalt = Q; break; } }
    if (talalt) { ki.push(talalt.map(([x, y]) => [x / px, y / px] as [number, number])); i = j; } else i++;
  }
  return ki;
}
/**
 * Az ív meghosszabbítása a körén: a nyers körvonal az íves fal ablakainál (ferde nyílás – a tengelyirányú ablakhíd nem
 * zárja) a falba benyúlik, így csak az ív egy-egy darabját követi. A kör mentén (0,05 m-enként) mindkét irányba
 * továbbmegyünk, amíg a falsáv (fal / nyílás – a kör falfelőli oldalán 0,6 m-en belül) folytatódik; legfeljebb 2,5 m-es
 * rés (ablak) után is, ha utána a fal folytatódik. Helyiségbe (a körön 0,15 m-en belül helyiségcella) nem fut.
 * Az azonos körű darabok egy ívvé olvadnak.
 */
const falSavTar = new WeakMap<Raszter, Uint8Array>();
function ivKiterjeszt(r: Raszter, ivek: [number, number][][]): [number, number][][] {
  if (!ivek.length) return ivek;
  const { w, h, px } = r; let F = falSavTar.get(r);
  if (!F) { const sraff = kulsoSraff(r); F = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) if ((r.fal[k] && !sraff[k]) || r.nyilas[k]) F[k] = 1; falSavTar.set(r, F); }
  const cel = (x: number, y: number) => { const cx = Math.floor(x), cy = Math.floor(y); return cx < 0 || cy < 0 || cx >= w || cy >= h ? -1 : cy * w + cx; };
  const ki: { cx: number; cy: number; R: number; t0: number; t1: number; mag: number }[] = [];
  for (const iv of ivek) {
    const k = korIllesztes(iv.map(([x, y]) => [x * px, y * px])); if (!k) continue;
    const cx = k.cx / px, cy = k.cy / px, R = k.R / px;
    // a szögek folytonosan (az ív bejárási irányában)
    const sz: number[] = []; for (const [x, y] of iv) { let a = Math.atan2(y - cy, x - cx); if (sz.length) { const e = sz[sz.length - 1]!; while (a - e > Math.PI) a -= 2 * Math.PI; while (a - e < -Math.PI) a += 2 * Math.PI; } sz.push(a); }
    const irany = Math.sign(sz[sz.length - 1]! - sz[0]!) || 1;
    // a fal melyik oldalon: kifelé (R+) vagy befelé (R−)
    const savban = (a: number, o: number) => { for (let t = 0.02; t <= 0.6; t += px / 2) { const q = cel(cx + Math.cos(a) * (R + o * t / px), cy + Math.sin(a) * (R + o * t / px)); if (q >= 0 && F![q]) return true; } return false; };
    let be = 0, kif = 0; for (const a of sz) { if (savban(a, -1)) be++; if (savban(a, 1)) kif++; }
    const o = be >= kif ? -1 : 1;
    const szobaban = (a: number) => { for (let t = -0.15; t <= 0.15; t += px) { const q = cel(cx + Math.cos(a) * (R + t / px), cy + Math.sin(a) * (R + t / px)); if (q >= 0 && r.cimke[q]! >= 2) return true; } return false; };
    // a kör a fal síkja: falfelől 0,2 m-en belül fal, a másik oldalon 0,06–0,2 m-en nincs
    const sav = (a: number, o2: number, t0: number, t1: number) => { for (let t = t0; t <= t1; t += px / 2) { const q = cel(cx + Math.cos(a) * (R + o2 * t / px), cy + Math.sin(a) * (R + o2 * t / px)); if (q >= 0 && F![q]) return true; } return false; };
    const sikon = (a: number) => sav(a, o, 0, 0.12) && !sav(a, -o, 0.06, 0.2);
    const lep = 0.05 / k.R, maxRes = 2.5, ivMax = Math.PI;
    const tovabb = (a0: number, s: number) => {
      let utolso = a0;
      for (let a = a0 + s * lep; Math.abs(a - a0) < ivMax; a += s * lep) {
        if (szobaban(a)) break;
        // (a rés utáni falnak legalább 0,15 m-en a síkon kell futnia – a kör egy keresztezett falat csak átszel)
        if (sikon(a) && (Math.abs(a - utolso) <= 1.5 * lep || [1, 2, 3].every((q) => sikon(a + s * q * lep)))) utolso = a;
        else if (Math.abs(a - utolso) * k.R > maxRes) break;
      }
      return utolso;
    };
    let t0 = tovabb(sz[0]!, -irany), t1 = tovabb(sz[sz.length - 1]!, irany);
    if (irany < 0) [t0, t1] = [t1, t0];
    // azonos ív (közeli kör): a hosszabb magú változat marad (a különböző körök szögtartománya nem vonható össze)
    const mag = Math.abs(sz[sz.length - 1]! - sz[0]!) * k.R;
    const m = ki.find((e) => Math.hypot(e.cx - cx, e.cy - cy) * px < 0.6 && Math.abs(e.R - R) * px < 0.5);
    if (m) { if (mag > m.mag) Object.assign(m, { cx, cy, R, t0, t1, mag }); }
    else ki.push({ cx, cy, R, t0, t1, mag });
  }
  return ki.map(({ cx, cy, R, t0, t1 }) => { const n = Math.max(2, Math.ceil(((t1 - t0) * R * px) / 0.1)); return Array.from({ length: n + 1 }, (_, i) => { const a = t0 + ((t1 - t0) * i) / n; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R] as [number, number]; }); });
}
/**
 * Íves fal külső síkjának magjai a fűtött terek körvonalából: a helyiség felőli (belső) falsík íve megbízhatóbb, mint
 * a tömegé (a tömeg körvonala az ablakoknál a falba lóg). Az ív körén kifelé a falsáv (fal / nyílás) vastagságának
 * mediánja adja a külső sík sugarát; az ív ezen a körön, ugyanabban a szögtartományban.
 */
function kulsoIvMagok(r: Raszter, H: Uint8Array): [number, number][][] {
  const { w, h, px } = r; const ki: [number, number][][] = [];
  let F = falSavTar.get(r);
  if (!F) { const sraff = kulsoSraff(r); F = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) if ((r.fal[k] && !sraff[k]) || r.nyilas[k]) F[k] = 1; falSavTar.set(r, F); }
  const cel = (x: number, y: number) => { const cx = Math.floor(x), cy = Math.floor(y); return cx < 0 || cy < 0 || cx >= w || cy >= h ? -1 : cy * w + cx; };
  for (const p of nyersHurkok(r, H)) {
    if (terulet(p) <= 4 / (px * px)) continue;
    for (const iv of ivekKeres(p, px)) {
      const k = korIllesztes(iv.map(([x, y]) => [x * px, y * px])); if (!k) continue;
      const cx = k.cx / px, cy = k.cy / px, R = k.R / px;
      const sz = iv.map(([x, y]) => Math.atan2(y - cy, x - cx));
      // csak a homorú oldal (a fal a körön kívül): a fal kifelé
      const kint = (a: number, t: number) => { const q = cel(cx + Math.cos(a) * (R + t / px), cy + Math.sin(a) * (R + t / px)); return q >= 0 && !!F![q]; };
      const vastag: number[] = [];
      for (const a of sz) { let t = 0.02, utolso = -1; for (; t <= 0.9; t += px / 2) { if (kint(a, t)) utolso = t; else if (utolso >= 0 && t - utolso > 0.05) break; else if (utolso < 0 && t > 0.1) break; } if (utolso >= 0.1) vastag.push(utolso); }
      if (vastag.length < 0.5 * sz.length) continue;
      vastag.sort((a, b) => a - b); const d = vastag[vastag.length >> 1]! / px;
      ki.push(iv.map(([x, y]) => { const a = Math.atan2(y - cy, x - cx); return [cx + Math.cos(a) * (R + d), cy + Math.sin(a) * (R + d)] as [number, number]; }));
    }
  }
  return ki;
}
/** A zárt körvonal p pontjához legközelebbi pont kerületi paramétere (és távolsága). */
function keruletiVetulet(q: Poligon, x: number, y: number): { t: number; d: number; L: number } {
  let L = 0, best = { t: 0, d: Infinity };
  for (let i = 0; i < q.length; i++) {
    const a = q[i]!, b = q[(i + 1) % q.length]!, dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
    const d = Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y); if (d < best.d) best = { t: L + u * l, d };
    L += l;
  }
  return { ...best, L };
}
function pontKeruleten(q: Poligon, t: number): [number, number] {
  for (let i = 0; i < q.length; i++) {
    const a = q[i]!, b = q[(i + 1) % q.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (t <= l || i === q.length - 1) { const u = l > 0 ? Math.min(1, t / l) : 0; return [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]; }
    t -= l;
  }
  return q[0]!;
}
/**
 * Az egyszerűsített körvonalba (q) az ívek (pontsorok, q egységében; px: m / egység): az ív két végpontja közti szakasz
 * helyére az ív pontjai (1 cm-es ritkítással).
 */
export function ivekBeilleszt(q: Poligon, ivek: [number, number][][], px: number): Poligon {
  // (a hosszabb ív előbb; a már beillesztettel átfedő – ugyanannak a falnak másik köre – kimarad)
  const hosszIv = (iv: [number, number][]) => iv.slice(1).reduce((t, v, k) => t + Math.hypot(v[0] - iv[k]![0], v[1] - iv[k]![1]), 0);
  const kesz: [number, number][] = [];
  for (const iv0 of [...ivek].sort((a, b) => hosszIv(b) - hosszIv(a))) {
    let iv = iv0;
    if (kesz.length && iv.filter(([x, y]) => kesz.some(([u, v]) => Math.hypot(u - x, v - y) * px < 0.3)).length > 0.3 * iv.length) continue;
    const A = keruletiVetulet(q, iv[0]![0], iv[0]![1]), B = keruletiVetulet(q, iv[iv.length - 1]![0], iv[iv.length - 1]![1]);
    const M = keruletiVetulet(q, iv[iv.length >> 1]![0], iv[iv.length >> 1]![1]);
    const a = iv[0]!, b = iv[iv.length - 1]!, hb = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let nyil = 0; for (const [x, y] of iv) nyil = Math.max(nyil, Math.abs((b[0] - a[0]) * (a[1] - y) - (a[0] - x) * (b[1] - a[1])) / hb);
    // az ív végei a körvonalon (0,6 m-en belül), a közepe legfeljebb a húrmagasságnyira (+0,3 m) – különben a körvonal
    // ott mást követ (levágott kiugrás, más szerkezet)
    // (valódi ív: a húrjától ≥ 8 cm-re tér el, és ≥ 15°-ot fordul – a majdnem egyenes „ív” csak lépcsőt vágna)
    const kr = korIllesztes(iv.map(([x, y]) => [x * px, y * px]));
    let ivH = 0; for (let k = 1; k < iv.length; k++) ivH += Math.hypot(iv[k]![0] - iv[k - 1]![0], iv[k]![1] - iv[k - 1]![1]);
    if (nyil * px < 0.08 || !kr || (ivH * px) / kr.R < (15 * Math.PI) / 180) continue;
    if (A.d > 0.6 / px || B.d > 0.6 / px || M.d > nyil + 0.3 / px) continue;
    const L = A.L, elore = (t0: number, t1: number) => (t1 - t0 + L) % L;
    let tA = A.t, tB = B.t;
    if (elore(tA, M.t) > elore(tA, tB)) { iv = [...iv].reverse(); [tA, tB] = [tB, tA]; }
    if (elore(tA, tB) > 0.5 * L) continue;
    // a megtartott rész: B-től előre A-ig a csúcsok; elé az ív (A' … B')
    const tartott: { t: number; v: [number, number] }[] = []; let t = 0;
    for (let i = 0; i < q.length; i++) {
      const v = q[i]!, e = elore(tB, t); if (e > 1e-6 && e < elore(tB, tA) - 1e-6) tartott.push({ t: e, v });
      const u = q[(i + 1) % q.length]!; t += Math.hypot(u[0] - v[0], u[1] - v[1]);
    }
    tartott.sort((x, y) => x.t - y.t);
    // ritkítás: 1 cm-es eltérésig
    const tol = 0.01 / px, ritka: [number, number][] = [];
    const dp = (pts: [number, number][]) => {
      const a0 = pts[0]!, b0 = pts[pts.length - 1]!; if (pts.length < 3) { ritka.push(a0); return; }
      const h0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1e-9; let leg = -1, li = 0;
      for (let k = 1; k < pts.length - 1; k++) { const [x, y] = pts[k]!; const d0 = Math.abs((b0[0] - a0[0]) * (a0[1] - y) - (a0[0] - x) * (b0[1] - a0[1])) / h0; if (d0 > leg) { leg = d0; li = k; } }
      if (leg > tol) { dp(pts.slice(0, li + 1)); dp(pts.slice(li)); } else ritka.push(a0);
    };
    const Ap = pontKeruleten(q, tA), Bp = pontKeruleten(q, tB);
    dp([Ap, ...iv.slice(1, -1), Bp]);
    q = [...ritka, Bp, ...tartott.map((e) => e.v)]; kesz.push(...iv);
  }
  return q;
}
/**
 * A körvonal ívláncai (ivekBeilleszt után): egymást követő rövid (≤ 1,5 m) élek, egyirányú 1–30°-os törésekkel, együtt
 * ≥ 1,5 m – a pontsoruk (a lánc két végpontjával). px: m / egység.
 */
export function ivLancok(p: Poligon, px: number): [number, number][][] {
  const n = p.length; if (n < 5) return [];
  const L = (i: number) => { const a = p[i % n]!, b = p[(i + 1) % n]!; return Math.hypot(b[0] - a[0], b[1] - a[1]) * px; };
  const tor = (i: number) => { const a = p[(i - 1 + n) % n]!, b = p[i % n]!, c = p[(i + 1) % n]!; return Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) * 180 / Math.PI; };
  // a csúcs „ívbeli”, ha a két szomszédos éle rövid és a törése 1–30°
  const ivb = Array.from({ length: n }, (_, i) => { const t = Math.abs(tor(i)); return L((i - 1 + n) % n) <= 1.5 && L(i) <= 1.5 && t >= 1 && t <= 30; });
  const s0 = ivb.findIndex((v) => !v); if (s0 < 0) return [];
  const ki: [number, number][][] = [];
  for (let k = 0; k < n; ) {
    const i = (s0 + k) % n; if (!ivb[i]) { k++; continue; }
    let k2 = k; const el = Math.sign(tor(i));
    while (k2 < n && ivb[(s0 + k2) % n] && Math.sign(tor((s0 + k2) % n)) === el) k2++;
    // a lánc: az első ívbeli csúcs előtti csúcstól az utolsó utániig
    const pts = Array.from({ length: k2 - k + 2 }, (_, q) => p[(s0 + k - 1 + q + n) % n]!);
    let H = 0; for (let q = 0; q + 1 < pts.length; q++) H += Math.hypot(pts[q + 1]![0] - pts[q]![0], pts[q + 1]![1] - pts[q]![1]) * px;
    if (k2 - k >= 3 && H >= 1.5) ki.push(pts.map((v) => [v[0], v[1]] as [number, number]));
    k = Math.max(k2, k + 1);
  }
  return ki;
}
