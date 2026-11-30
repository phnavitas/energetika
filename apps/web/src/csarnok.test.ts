import { describe, expect, it } from 'vitest';
import { csarnokAlap, csarnokAlkalmaz, falkazettaDU } from './csarnok';
import { retegrendSzamitas, retegrendAutoNev, SZEREP_ALAP, type Retegrend } from './modell';

let n = 0; const id = () => `t${n++}`;
const U0 = (r: Retegrend) => retegrendSzamitas({ ...r, kezidU: undefined }).U;
const uj = (szerep: 'fal' | 'teto'): Retegrend => ({ id: id(), nev: '', nevKezi: false, szerep, ...SZEREP_ALAP[szerep], retegek: [] });

describe('csarnokszerkezetek', () => {
  it('szendvicspanel: a gyártói deklarált U-t adja (Balex PIR 100 mm 0,22; MW 150 mm 0,27)', () => {
    const r = uj('fal'); csarnokAlkalmaz(r, { ...csarnokAlap('szendvics_fal'), magMm: 100 }, id, U0);
    expect(retegrendSzamitas(r).U).toBeCloseTo(0.226, 2);
    const m = uj('fal'); csarnokAlkalmaz(m, { ...csarnokAlap('szendvics_fal'), magAnyag: 'szendvics_mag_mw', magMm: 150 }, id, U0);
    expect(retegrendSzamitas(m).U).toBeCloseTo(0.273, 2);
    expect(retegrendAutoNev(m)).toBe('Szendvicspanel fal, kőzetgyapot mag 150 mm');
  });
  it('falkazetta: ΔU becslés (takaró nélkül 0,30; 40 mm 0,10; 80 mm 0,07), a rétegrendben ΔU-ként', () => {
    expect(falkazettaDU({ tipus: 'falkazetta' })).toBe(0.3);
    expect(falkazettaDU({ tipus: 'falkazetta', takaroMm: 40 })).toBe(0.1);
    expect(falkazettaDU({ tipus: 'falkazetta', takaroMm: 60 })).toBe(0.085);
    expect(falkazettaDU({ tipus: 'falkazetta', takaroMm: 120 })).toBe(0.07);
    const r = uj('fal'); csarnokAlkalmaz(r, csarnokAlap('falkazetta'), id, U0);
    const e = retegrendSzamitas(r);
    expect(e.U - e.U0).toBeCloseTo(0.3, 6);
    expect(r.retegek.map((x) => x.anyagId)).toEqual(['acel_lemez', 'asvanygyapot', 'acel_lemez']);
  });
  it('gyártói U: pontosan az számít', () => {
    const r = uj('teto'); csarnokAlkalmaz(r, { ...csarnokAlap('trapez_teto'), gyartoiU: 0.18 }, id, U0);
    expect(retegrendSzamitas(r).U).toBeCloseTo(0.18, 4);
  });
});
