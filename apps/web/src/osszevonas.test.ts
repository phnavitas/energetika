import { describe, expect, it } from 'vitest';
import { azonosFeluletek, feluletekOsszevon, type Felulet, type Projekt } from './modell';

const fal = (id: string, taj: Felulet['tajolas'], hossz: number, extra: Partial<Felulet> = {}): Felulet =>
  ({ id, nev: `Homlokzati fal – ${taj}`, fajta: 'opak', retegrendId: 'r1', hatar: 'kulso', tajolas: taj, hajlasszog: 90, meret: { hossz, magassag: 2.7 }, A: hossz * 2.7, ...extra });
const projekt = (): Projekt => ({
  feluletek: [fal('a', 'É', 10), fal('b', 'É', 4), fal('c', 'D', 10), fal('d', 'K', 6, { meret: { hossz: 6, magassag: 3 }, A: 18 }),
    { id: 'n1', nev: 'Ablak', fajta: 'nyilaszaro', nyilaszaroId: 'w', hatar: 'kulso', tajolas: 'D', hajlasszog: 90, szuloId: 'c', darab: 1 },
    { id: 'n2', nev: 'Ablak', fajta: 'nyilaszaro', nyilaszaroId: 'w', hatar: 'kulso', tajolas: 'É', hajlasszog: 90, szuloId: 'a', darab: 1 }],
  nyilaszarok: [], retegrendek: [], helyisegek: [],
} as unknown as Projekt);
const osszA = (p: Projekt) => p.feluletek.filter((f) => f.fajta === 'opak').reduce((s, f) => s + (f.A ?? 0), 0);

describe('azonos felületek összevonása: tájolás szerint / összesen', () => {
  it('tájolás szerint: csak az azonos égtájúak', () => {
    const p = projekt();
    expect(azonosFeluletek(p).length).toBe(1);
    expect(feluletekOsszevon(p)).toBe(1);
    const e = p.feluletek.find((f) => f.id === 'a')!;
    expect(e.meret!.hossz).toBe(14); expect(e.tajolas).toBe('É');
    expect(p.feluletek.filter((f) => f.fajta === 'opak')).toHaveLength(3);
  });
  it('összesen: minden azonos falszerkezet egy sorba, tájolás nélkül; a felület összege és a nyílászárók megmaradnak', () => {
    const p = projekt(); const A0 = osszA(p);
    expect(feluletekOsszevon(p, undefined, 'osszesen')).toBe(3);
    const op = p.feluletek.filter((f) => f.fajta === 'opak');
    expect(op).toHaveLength(1);
    expect(op[0]!.tajolas).toBeNull();
    expect(op[0]!.nev).toBe('Homlokzati fal');
    expect(osszA(p)).toBeCloseTo(A0, 6);
    // a nyílászárók tájolásonként maradnak, a szülő az összevont fal
    const ny = p.feluletek.filter((f) => f.fajta === 'nyilaszaro');
    expect(ny.map((f) => [f.tajolas, f.szuloId])).toEqual([['D', 'a'], ['É', 'a']]);
  });
});
