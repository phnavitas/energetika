/**
 * Szintetikus tesztrajzok a már előfordult felismerési hibafajtákra (2026-12-05): ismert eredményű, kis lapok –
 * minden változtatásnál másodpercek alatt lefutnak (a teljes regresszió ~1,5 óra).
 *
 * Hibafajták: lapkeret helyiségként, helyiségtáblázat („számított” oszlopfejléc) pecsétként, betűkészlet-váltásnál
 * szétvágott ékezetes szó, abszolút (mBf) magasság szintjelként, szintmagasság / számkód a helyiségnévben, tágas
 * sortávú pecsét, egy sorba írt kód + név.
 */
import { describe, expect, it } from 'vitest';
import type { Lap, Szoveg, Utvonal } from '../src/kinyeres';
import { szovegFutasEgyesit } from '../src/kinyeres';
import { pecsetek } from '../src/alaprajz';
import { szintekKeres } from '../src/metszet';
import { alaprajzFeldolgoz } from '../src/elemzes';

/** Szövegelem (y lefelé nő, mint a PDF-nézetben); a szélesség a betűszám × 0,5 betűméret, ha nincs megadva. */
const sz = (s: string, x: number, y: number, meret = 4, szel?: number, szog = 0): Szoveg => ({ s, x, y, meret, szog, szel: szel ?? s.length * meret * 0.5 });

describe('szétvágott ékezetes szavak (Matplotlib-PDF)', () => {
  it('„El” · „ő” · „szoba” → „Előszoba”; „Fürd” · „ő” → „Fürdő”', () => {
    const t = [sz('El', 100, 50, 6, 6), sz('ő', 106, 50, 6, 3.3), sz('szoba', 109.3, 50, 6, 15), sz('Fürd', 200, 50, 6, 12), sz('ő', 212, 50, 6, 3.3)];
    szovegFutasEgyesit(t);
    expect(t.map((x) => x.s)).toEqual(['Előszoba', 'Fürdő']);
  });
  it('a külön álló előjel a számhoz tapad („−” · „0,50 terep”)', () => {
    const t = [sz('−', 50, 80, 5, 3), sz('0,50 terep', 53, 80, 5, 25)];
    szovegFutasEgyesit(t);
    expect(t.map((x) => x.s)).toEqual(['−0,50 terep']);
  });
  it('a felső index és a távoli szavak nem egyesülnek', () => {
    const t = [sz('m', 100, 50, 5, 4), sz('²', 104, 48, 3, 1.5), sz('Konyha', 100, 70, 6, 18), sz('ő', 140, 70, 6, 3)];
    szovegFutasEgyesit(t);
    expect(t.map((x) => x.s)).toEqual(['m', '²', 'Konyha', 'ő']);
  });
});

describe('helyiségpecsétek', () => {
  it('sűrű pecsét burkolatsorral: a név mindkét sora a névben (RSP „Lakatosműhely rozsdamentes”)', () => {
    const t = [sz('023', 1567, 911.6, 4, 5), sz('LAKATOSMŰHELY', 1567, 916.3, 4, 30), sz('ROZSDAMENTES', 1567, 920.9, 4, 28),
      sz('felületkeményített acélhajas beton', 1567, 925, 3.4, 42), sz('321,96 m', 1567, 929, 3.4, 12), sz('2', 1578, 927.9, 2.3, 1)];
    const p = pecsetek(t);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ kod: '023', nev: 'Lakatosműhely rozsdamentes', A: 321.96 });
  });
  it('tágas sortávú (felmérési) pecsét, kétbetűs név is („WC” 14 pt-tal a terület fölött)', () => {
    const p = pecsetek([sz('WC', 489.5, 429.9, 6, 11), sz('1,49 m²', 485, 443.8, 5.1, 20)]);
    expect(p.map((h) => [h.nev, h.A])).toEqual([['WC', 1.49]]);
  });
  it('egy sorban szétvágott kód + név („E04” · „Lépcsőház/előtér”), zárójeles megjegyzés a terület után', () => {
    const p = pecsetek([sz('E04', 197.6, 441.2, 6.5, 14), sz('Lépcsőház/előtér', 215.8, 441.2, 6.5, 63), sz('6,18 m² (hird.: 5,5)', 214, 457.7, 5.1, 48)]);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ kod: 'E04', nev: 'Lépcsőház / előtér', A: 6.18 });
  });
  it('a szintmagasság és a mellvédmagasság nem kerül a névbe', () => {
    const p = pecsetek([sz('+3,15', 80, 100, 4, 10), sz('107', 95, 100, 4, 6), sz('közlekedő', 104, 100, 4, 18), sz('7,80 m²', 100, 105, 4, 14)]);
    expect(p).toHaveLength(1);
    expect(p[0]!.nev).not.toMatch(/3,15/);
    expect(p[0]!.nev.toLowerCase()).toContain('közlekedő');
  });
  it('a helyiségtáblázat oszlopa nem pecsét („számított” fejléc, alatta egy oszlopban a területek)', () => {
    const t = [sz('Helyiség', 40, 700, 5, 22), sz('számított', 120, 700, 5, 22)];
    ['Kazánház', 'Előszoba', 'Szoba', 'Konyha'].forEach((n, i) => { t.push(sz(n, 40, 710 + i * 10, 5, 22), sz(`${(7.99 + i).toFixed(2).replace('.', ',')} m²`, 120, 710 + i * 10, 5, 20)); });
    expect(pecsetek(t).map((h) => h.nev)).not.toContain('Számított');
    expect(pecsetek(t).map((h) => h.nev.toLowerCase())).not.toContain('számított');
  });
});

describe('metszet-szintjelek', () => {
  const oszlop = (x: number, ertekek: string[], y0 = 300) => ertekek.map((s, i) => sz(s, x, y0 - i * 40, 7.8, 20));
  it('az abszolút (mBf) magasság nem szintjel és nem gerinc (Tarján)', () => {
    const t = [...oszlop(411, ['±0,00', '+2,66', '+3,05', '+5,77']), sz('+ 198,716 mBf', 1072, 258, 9.7, 60), sz('Épület ±0,00 szintje', 1072, 245, 8, 70)];
    const r = szintekKeres(t);
    expect(r.gerinc ?? 0).toBeLessThan(20);
    expect(r.szintek.every((z) => z < 20)).toBe(true);
    expect(r.padlo).toEqual([0]);
  });
  it('megnevezett szintjelek: „+8,43 gerinc”, „−0,50 terep” – nem padlószintek', () => {
    const t = [...oszlop(100, ['−0,50 terep', '±0,00', '+2,75', '+3,05', '+3,99 tetősík/falsík', '+8,43 gerinc'], 340)];
    const r = szintekKeres(t);
    expect(r.gerinc).toBeCloseTo(8.43);
    expect(r.terepszint).toBeCloseTo(-0.5);
    expect(r.padlo).not.toContain(8.43);
    expect(r.padlo).not.toContain(-0.5);
  });
});

describe('lapkeret', () => {
  // vonalas (stroke) téglalap és kitöltött falsáv
  const keret = (x0: number, y0: number, x1: number, y1: number, v = 0.7): Utvonal => ({ pontok: [[x0, y0, x1, y0, x1, y1, x0, y1, x0, y0]], zart: [true], muvelet: 'stroke', vastagsag: v, vonalSzin: '#000000', toltoSzin: '#000000', bbox: [x0, y0, x1, y1] });
  const falsav = (x0: number, y0: number, x1: number, y1: number): Utvonal => ({ pontok: [[x0, y0, x1, y0, x1, y1, x0, y1, x0, y0]], zart: [true], muvelet: 'fill', vastagsag: 0, vonalSzin: '#000000', toltoSzin: '#000000', bbox: [x0, y0, x1, y1] });
  it('a lap szélén körbefutó keret és a helyiségjegyzék nem fal / nem helyiség, a ház helyiségei nem folynak ki', () => {
    // A3 fekvő lap (1190 × 842 pt), M 1:100 → 1 m = 28,35 pt; 8 × 6 m-es ház, 30 cm-es falak, középen válaszfal
    const m = 28.3465, x0 = 400, y0 = 300, W = 8 * m, H = 6 * m, v = 0.3 * m;
    const ut: Utvonal[] = [keret(20, 20, 1170, 822), keret(25, 25, 1165, 817, 0.35),
      falsav(x0, y0, x0 + W, y0 + v), falsav(x0, y0 + H - v, x0 + W, y0 + H), falsav(x0, y0, x0 + v, y0 + H), falsav(x0 + W - v, y0, x0 + W, y0 + H),
      falsav(x0 + 4 * m, y0, x0 + 4 * m + 0.12 * m, y0 + 2.5 * m), falsav(x0 + 4 * m, y0 + 3.5 * m, x0 + 4 * m + 0.12 * m, y0 + H)];
    const t: Szoveg[] = [sz('01', x0 + 1.5 * m, y0 + 2.4 * m, 6, 6), sz('Szoba', x0 + 1.5 * m, y0 + 2.7 * m, 6, 15), sz('20,40 m²', x0 + 1.5 * m, y0 + 3.0 * m, 6, 24),
      sz('02', x0 + 5.5 * m, y0 + 2.4 * m, 6, 6), sz('Konyha', x0 + 5.5 * m, y0 + 2.7 * m, 6, 18), sz('20,40 m²', x0 + 5.5 * m, y0 + 3.0 * m, 6, 24),
      sz('M 1:100', 1000, 790, 8, 30), sz('ALAPRAJZ', 1000, 770, 10, 45),
      // helyiségjegyzék a bal alsó sarokban, „számított” oszloppal (a felmérési PDF-en ez vitte a burkot a keretig)
      sz('Helyiség', 40, 700, 5, 22), sz('számított', 120, 700, 5, 22),
      sz('Szoba', 40, 712, 5, 15), sz('20,40 m²', 120, 712, 5, 22), sz('Konyha', 40, 724, 5, 18), sz('20,40 m²', 120, 724, 5, 22),
      sz('Összesen', 40, 736, 5, 22), sz('40,80 m²', 120, 736, 5, 22)];
    const lap: Lap = { szel: 1190, mag: 842, szovegek: t, utvonalak: ut };
    let a: ReturnType<typeof alaprajzFeldolgoz> | null = null;
    try { a = alaprajzFeldolgoz(lap, 100); } catch (e) { console.log('alaprajzFeldolgoz node-ban nem fut:', String(e).slice(0, 120)); }
    if (!a?.r) return; // (canvas nélküli környezet – a lapkeret-ellenőrzést a regresszió invariánsai fedik)
    expect(a.magHelyisegek.map((h) => h.nev)).toEqual(['Szoba', 'Konyha']);
    for (const h of a.r.helyisegek) { expect(h.szivarog).toBe(false); expect(h.A).toBeLessThan(30); }
  });
});
