import { describe, expect, it } from 'vitest';
import { csomagLista, csomagokRogzit, csomagIntezkedesei, penzaram, npv, type FelujitasBeallitas } from './felujitas';

const b = (): FelujitasBeallitas => ({
  arak: {} as never, penzugy: { kamat: 4, energiaArNovekedes: 3, idoszak: 30, afa: 27 },
  intezkedesek: [{ id: 'a', tipus: 'legzaras', nev: 'A', aktiv: true, ar: 1 }, { id: 'b', tipus: 'legzaras', nev: 'B', aktiv: false, ar: 1 }, { id: 'c', tipus: 'legzaras', nev: 'C', aktiv: true, ar: 1 }],
});

describe('felújítási csomagok', () => {
  it('régi projekt: egy csomag a bejelölt intézkedésekből; rögzítéskor kiíródik', () => {
    const x = b();
    expect(csomagLista(x).map((c) => c.intezkedesIds)).toEqual([['a', 'c']]);
    csomagokRogzit(x).push({ id: 'k2', nev: '2. csomag', intezkedesIds: ['b'] });
    expect(csomagLista(x)).toHaveLength(2);
    expect(csomagIntezkedesei(x, csomagLista(x)[1]!).map((m) => m.nev)).toEqual(['B']);
  });
  it('a halmozott pénzáram utolsó értéke a nettó jelenérték', () => {
    const f = b().penzugy;
    const p = penzaram(1e6, 80000, f);
    expect(p).toHaveLength(31); expect(p[0]).toBe(-1e6);
    expect(p[30]!).toBeCloseTo(npv(1e6, 80000, f), 6);
  });
});
