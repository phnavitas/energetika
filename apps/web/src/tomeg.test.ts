import { describe, expect, it } from 'vitest';
import { anyagRoC, retegrendTomeg, hotaroloKategoria, belsoBecsles } from './tomeg';
import { SZEREP_ALAP, type Retegrend } from './modell';
import { mintaProjekt } from './minta';

const rr = (szerep: Retegrend['szerep'], retegek: [string, number][]): Retegrend => ({ id: 'x', nev: 'x', szerep, ...SZEREP_ALAP[szerep], retegek: retegek.map(([anyagId, dCm], i) => ({ id: `r${i}`, anyagId, dCm })) });

describe('épülettömeg, hőtároló képesség', () => {
  it('testsűrűség a katalógus szövegéből, különben csoport-érték (becsült)', () => {
    expect(anyagRoC('vasbeton_2500', undefined)).toEqual({ ro: 2500, c: 1000, becsult: false });
    expect(anyagRoC('tomor_tegla_falazat', undefined)?.ro).toBe(1800);
    const e = anyagRoC('eps_homlokzat', undefined)!; expect(e.becsult).toBe(true); expect(e.ro).toBeLessThan(40);
  });
  it('κ: 10 cm-ig, az első hőszigetelésig, a szerkezet feléig; belső szerkezet két oldalról', () => {
    // 20 cm vasbeton közbenső födém: oldalanként 10 cm × 2500 × 1000 → 250 kJ/m²K, két oldalról 500
    expect(retegrendTomeg(rr('kozbenso_fodem', [['vasbeton_2500', 20]])).kappa).toBeCloseTo(500, 6);
    // homlokzati fal: 1,5 cm vakolat + vázkerámia (belülről), 10 cm-ig
    const f = retegrendTomeg(rr('fal', [['vakolat_mc', 1.5], ['eps_homlokzat', 15], ['tomor_tegla_falazat', 30]]));
    const v = anyagRoC('vakolat_mc', undefined)!.ro;
    expect(f.kappa).toBeCloseTo((v * 1000 * 0.015) / 1000, 6); // a hőszigetelésnél megáll
    // 12 cm tégla válaszfal + 2×1,5 cm vakolat: oldalanként 7,5 cm (fele)
    const w = retegrendTomeg(rr('belso_fal', [['vakolat_mc', 1.5], ['tomor_tegla_falazat', 12], ['vakolat_mc', 1.5]]));
    expect(w.kappa).toBeCloseTo(2 * (v * 1000 * 0.015 + 1800 * 1000 * 0.06) / 1000, 6);
    expect(w.tomeg).toBeCloseTo(v * 0.03 + 1800 * 0.12, 6);
  });
  it('kategória a 6.5. táblázat legközelebbi értéke szerint', () => {
    expect(hotaroloKategoria(100)).toBe('konnyu'); expect(hotaroloKategoria(200)).toBe('kozepes');
    expect(hotaroloKategoria(300)).toBe('nehez'); expect(hotaroloKategoria(600)).toBe('nagyon_nehez');
  });
  it('belső szerkezetek felületének becslése a mintaprojekten', () => {
    const b = belsoBecsles(mintaProjekt());
    expect(b.falA).toBeGreaterThan(0);
    expect(b.fodemA).toBeGreaterThanOrEqual(0);
  });
});
