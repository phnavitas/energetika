import { describe, it, expect } from 'vitest';
import { uvegteglaMezok, type VonalIndex } from '../src/homlokzat';

// 1:100, 1 pt = 0,0353 m: 20 cm ≈ 5,67 pt
const m = 0.0352778, pt = (v: number) => v / m;
function halo(x0: number, y0: number, nx: number, ny: number, s: number): VonalIndex {
  const fugg: VonalIndex['fugg'] = [], vizsz: VonalIndex['vizsz'] = [];
  for (let i = 0; i <= nx; i++) fugg.push({ x: pt(x0 + i * s), a: pt(y0), b: pt(y0 + ny * s) });
  for (let j = 0; j <= ny; j++) vizsz.push({ y: pt(y0 + j * s), a: pt(x0), b: pt(x0 + nx * s) });
  return { mPerPt: m, fugg, vizsz };
}
describe('üvegtégla a homlokzaton', () => {
  it('20 cm-es 5 × 6-os háló: egy mező, 1,0 × 1,2 m', () => {
    const k = uvegteglaMezok(halo(2, 3, 5, 6, 0.2));
    expect(k).toHaveLength(1); expect(k[0]!.szel).toBeCloseTo(1.0, 1); expect(k[0]!.mag).toBeCloseTo(1.2, 1);
  });
  it('a 60 cm-es ablakosztás nem üvegtégla', () => { expect(uvegteglaMezok(halo(2, 3, 3, 3, 0.6))).toHaveLength(0); });
  it('a nem négyzetes (20 × 40 cm) háló nem üvegtégla', () => {
    const ix = halo(2, 3, 5, 6, 0.2); ix.vizsz = ix.vizsz.filter((_, j) => j % 2 === 0);
    expect(uvegteglaMezok(ix)).toHaveLength(0);
  });
});

import { toresJelekbol } from '../src/metszetGeom';
// Tata, Baji u. (A-A metszet): alul 59°, a törés fölött 22°; eresz +6,16, törés +8,70, gerinc +10,26
describe('tört (manzárd) tető a szintjelekből', () => {
  // (a jelek gyakorisága a metszeteken és homlokzatokon: a törés +8,70 nyolcszor, a +8,58 födémjel egyszer)
  const j = ([[6.16, 4], [8.7, 8], [10.26, 6], [9.03, 1], [8.58, 1]] as const).map(([v, db]) => ({ v, db, hom: true }));
  it('a 10 m széles tetőtesten megtalálja a hármast', () => {
    expect(toresJelekbol(j, 59, 22, 10, 5.5)).toMatchObject({ zEresz: 6.16, zTores: 8.7, gerinc: 10.26 });
  });
  it('egyetlen hajlással (a2 ≥ a1) nincs', () => { expect(toresJelekbol(j, 22, 59, 10, 5.5)).toBeNull(); });
  it('túl keskeny tetőtesthez nem illik', () => { expect(toresJelekbol(j, 59, 22, 5, 5.5)).toBeNull(); });
});
