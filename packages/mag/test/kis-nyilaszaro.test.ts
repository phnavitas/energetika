import { describe, it, expect } from 'vitest';
import { alkalmazandoKovetelmeny } from '../src/tablak/kovetelmeny';

// 9/2023. ÉKM r. 1. melléklet 1.1.: a 10., 11., 14., 15. sor „> 0,5 m²” – a kisebb ablakra nincs elemi követelmény
describe('kis nyílászáró elemi követelménye', () => {
  it('0,5 m² felett 1,1 (fa / PVC)', () => { expect(alkalmazandoKovetelmeny('ablak_fa_pvc', 0.51)?.Umax).toBe(1.1); });
  it('0,5 m²-en és alatta nincs', () => { expect(alkalmazandoKovetelmeny('ablak_fa_pvc', 0.5)).toBeUndefined(); expect(alkalmazandoKovetelmeny('tetosik_ablak', 0.3)).toBeUndefined(); });
  it('ajtóra, üvegtéglára a méret nem számít', () => { expect(alkalmazandoKovetelmeny('ajto', 0.4)?.Umax).toBe(1.4); expect(alkalmazandoKovetelmeny('kulonleges_uvegezes', 0.4)?.Umax).toBe(1.2); });
});
