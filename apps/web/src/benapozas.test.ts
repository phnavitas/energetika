import { describe, expect, it } from 'vitest';
import { benapozasArnyek, szogMeretbol, szintPadlok, targyHatasok, uvegAlja } from './benapozas';
import { arnyekolas } from '@mag/index';
import type { Felulet, Projekt } from './modell';

const atl = (l: number[], h = [0, 1, 2, 3, 9, 10, 11]) => h.reduce((s, m) => s + l[m]!, 0) / h.length;

function projekt(obj: Projekt['benapozas']): Projekt {
  return {
    helyisegek: [{ id: 'h1', nev: 'Szoba', kategoria: 'lakas', A: 20, h: 2.65, szint: 'Földszint' }, { id: 'h2', nev: 'Szoba', kategoria: 'lakas', A: 20, h: 2.65, szint: '1. emelet' }],
    feluletek: [], nyilaszarok: [{ id: 'n', nev: 'ablak', kovetelmenyKod: 'ablak_fa_pvc', szelesseg: 1.5, magassag: 1.5, gn: 0.5 }],
    benapozas: obj,
  } as unknown as Projekt;
}
const ablak = (h: string, extra: Partial<Felulet> = {}): Felulet => ({ id: 'f', nev: 'ablak', fajta: 'nyilaszaro', nyilaszaroId: 'n', hatar: 'kulso', helyisegId: h, tajolas: 'D', hajlasszog: 90, ...extra });

describe('benapozás', () => {
  it('a szintek padlója és az üvegalj a belmagasságból', () => {
    const p = projekt({ objektumok: [] });
    const sz = szintPadlok(p);
    expect(sz.get('Földszint')!.z).toBeCloseTo(0.3);
    expect(sz.get('1. emelet')!.z).toBeCloseTo(0.3 + 2.65 + 0.35);
    expect(uvegAlja(p, ablak('h2'), '1. emelet').z).toBeCloseTo(3.3 + 0.95);
  });
  it('szemközti épület: horizontszög, a felső szinten kisebb árnyékolás', () => {
    const p = projekt({ objektumok: [{ id: 'o', nev: 'szemközti ház', tipus: 'epulet', tajolasok: ['D'], tavolsag: 10, magassag: 9 }] });
    const h = targyHatasok(p, ablak('h1'), 1.25);
    expect(h[0]!.szog).toBeCloseTo((Math.atan2(9 - 1.25, 10) * 180) / Math.PI);
    const f0 = atl(benapozasArnyek(p, ablak('h1')).F), f1 = atl(benapozasArnyek(p, ablak('h2')).F);
    expect(f0).toBeLessThan(f1);
    expect(f1).toBeLessThan(1);
    // a teljes szélességű épület = a horizontszög a 6.25 táblázatával
    const t = arnyekolas.arnyekoltsag({ horizont: h[0]!.szog }, 'D', 90);
    expect(benapozasArnyek(p, ablak('h1')).F[0]).toBeCloseTo(t.F[0]!);
  });
  it('lombhullató fa: télen kevésbé árnyékol, mint nyáron; örökzöld jobban', () => {
    const fa = (tipus: 'lombhullato' | 'orokzold') => projekt({ objektumok: [{ id: 'o', nev: 'fa', tipus, tajolasok: ['D'], tavolsag: 6, magassag: 12, szelesseg: 8 }] });
    const l = benapozasArnyek(fa('lombhullato'), ablak('h1')), o = benapozasArnyek(fa('orokzold'), ablak('h1'));
    expect(l.F[0]!).toBeGreaterThan(o.F[0]!);
    const t = arnyekolas.arnyekoltsag({ horizont: (Math.atan2(12 - 1.25, 6) * 180) / Math.PI }, 'D', 90);
    // januárban a lombhullató a tömör tárgy hatásának (1 − 0,6)·takarás-szorosa
    const tak = Math.sin(Math.atan2(8, 12));
    expect(l.F[0]!).toBeCloseTo(1 - tak * 0.4 * (1 - t.F[0]!));
    // nyáron (hűtés) erősebb árnyékolás
    expect(l.FH[6]!).toBeLessThan(1 - tak * 0.5 * (1 - t.FH[6]!));
  });
  it('más homlokzat előtti tárgy nem számít; az előtető szöge a méretből', () => {
    const p = projekt({ objektumok: [{ id: 'o', nev: 'ház', tipus: 'epulet', tajolasok: ['É'], tavolsag: 5, magassag: 20 }] });
    expect(atl(benapozasArnyek(p, ablak('h1')).F)).toBe(1);
    expect(szogMeretbol(1.2, 0.3)).toBeCloseTo(75.96, 1);
    expect(szogMeretbol(1, 0)).toBe(90);
    const e = benapozasArnyek(p, ablak('h1', { benapozas: { eloteto: { kinyulas: 1.2, tav: 0.3 } } }));
    const t = arnyekolas.arnyekoltsag({ vizszintes: szogMeretbol(1.2, 0.3) }, 'D', 90);
    expect(e.F).toEqual(t.F);
  });
});

describe('referenciaépület', () => {
  it('csak a környezet árnyékol, az előtető nem', async () => {
    const { kornyezetArnyek } = await import('./benapozas');
    const p = projekt({ objektumok: [{ id: 'o', nev: 'ház', tipus: 'epulet', tajolasok: ['D'], tavolsag: 10, magassag: 9 }] });
    const f = ablak('h1', { benapozas: { eloteto: { kinyulas: 1.2, tav: 0.3 } } });
    const ref = kornyezetArnyek(p, f), tel = benapozasArnyek(p, f).F, kor = benapozasArnyek(p, ablak('h1')).F;
    expect(ref).toEqual(kor);
    expect(atl(tel)).toBeLessThan(atl(ref));
  });
});
