import { describe, expect, it } from 'vitest';
import { ajtoReszek, nyilaszaroAdatok, nyilaszaroHibak, type NyilaszaroTipus, type Projekt } from './modell';

const ajto = (extra: Partial<NyilaszaroTipus> = {}): NyilaszaroTipus => ({ id: 'a', nev: 'Bejárati ajtó', kovetelmenyKod: 'ajto', szelesseg: 1.0, magassag: 2.1, uwKezi: 0.87, gn: 0, ...extra });

describe('bejárati ajtó: tömör vagy oldal- és felülvilágítóval', () => {
  it('tömör ajtó: U az ajtótípusé, nincs üvegezett felület', () => {
    const d = nyilaszaroAdatok(ajto());
    expect(d.U).toBeCloseTo(0.87);
    expect(d.Au).toBe(0);
  });
  it('egy oldal- és felülvilágító: területarányos U, a világítók 70 %-a üveg', () => {
    const n = ajto({ szelesseg: 1.4, magassag: 2.6, gn: 0.5, vilagito: { oldal: 1, oldalSzel: 0.4, felul: true, felulMag: 0.5, Uw: 1.1 } });
    const r = ajtoReszek(n);
    expect(r.lapSzel).toBeCloseTo(1.0); expect(r.lapMag).toBeCloseTo(2.1);
    expect(r.Alap).toBeCloseTo(2.1); expect(r.Avil).toBeCloseTo(1.4 * 2.6 - 2.1);
    const d = nyilaszaroAdatok(n);
    expect(d.U).toBeCloseTo((2.1 * 0.87 + r.Avil * 1.1) / (1.4 * 2.6), 6);
    expect(d.Au).toBeCloseTo(r.Avil * 0.7, 6);
  });
  it('két oldalvilágító felülvilágító nélkül', () => {
    const r = ajtoReszek(ajto({ szelesseg: 1.8, magassag: 2.1, vilagito: { oldal: 2, oldalSzel: 0.4, felul: false, felulMag: 0.5, Uw: 1.1 } }));
    expect(r.lapSzel).toBeCloseTo(1.0); expect(r.lapMag).toBeCloseTo(2.1);
  });
  it('túl kicsi ajtólap: hiba a nyílászáró-listában', () => {
    const p = { nyilaszarok: [ajto({ vilagito: { oldal: 1, oldalSzel: 0.6, felul: true, felulMag: 0.5, Uw: 1.1 } })] } as unknown as Projekt;
    expect(nyilaszaroHibak(p)[0]?.hiba).toMatch(/ajtólap/);
  });
});
