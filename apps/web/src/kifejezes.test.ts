import { describe, expect, it } from 'vitest';
import { kifejezesErtek } from './ui';

describe('számmező kifejezése', () => {
  it('szám tizedesvesszővel / -ponttal', () => { expect(kifejezesErtek('12,5')).toBe(12.5); expect(kifejezesErtek(' 3.25 ')).toBe(3.25); expect(kifejezesErtek('-0,5')).toBe(-0.5); });
  it('négy alapművelet, precedencia, zárójel', () => {
    expect(kifejezesErtek('3,5*2,7 - 1,2*1,5')).toBeCloseTo(7.65, 9);
    expect(kifejezesErtek('3,5x2,7−1,2×1,5')).toBeCloseTo(7.65, 9);
    expect(kifejezesErtek('(4+6)/4')).toBe(2.5);
    expect(kifejezesErtek('10:4')).toBe(2.5);
    expect(kifejezesErtek('2*-3')).toBe(-6);
    expect(kifejezesErtek('1+2+3+4')).toBe(10);
  });
  it('érvénytelen → NaN', () => {
    for (const t of ['', '3*', '(1+2', 'abc', '1/0', '2**3', 'alert(1)']) expect(kifejezesErtek(t)).toBeNaN();
  });
});
