/**
 * Egyoldalas felújítási összefoglaló (A4, PDF): a jelenlegi állapot, a csomagok összehasonlítása két ábrával
 * (energetikai jellemző és osztály; halmozott diszkontált pénzáram), az intézkedések egyenkénti értékei a
 * csomagtagsággal, és a feltételek – egy lapra sűrítve (Balázs, 2026-12-06: „Külön lapon lehessen nyomtatni a
 * felújítást, grafikonokkal, minden adattal, egy oldalra sűrítve”).
 */
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { logoSvg } from './arculat';
import type { Projekt } from './modell';
import { mennyiseg, penzaram, csomagIntezkedesei, intezkedesNev, type Allapot, type Ertekeles, type FelujitasBeallitas, type FelujitasCsomag } from './felujitas';
import { epSavSvg, penzaramSvg, osztalySzin, CSOMAG_SZIN } from './felujitasAbrak';
import { MAG_VERZIO } from './tarolo-tipusok';

const SZIN = { tus: '#1D2B33', halk: '#4B5A61', halkabb: '#75848A', vonal: '#C9D1CF', vonal2: '#E1E6E4', jo: '#2F8F5B', rossz: '#C2362F' };
const f = (x: number | null | undefined, t = 0) => (x === null || x === undefined || !Number.isFinite(x) ? '–' : x.toLocaleString('hu-HU', { minimumFractionDigits: t, maximumFractionDigits: t }));
const Ft = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '–' : `${f(x)} Ft`);
const mFt = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? '–' : `${f(x / 1e6, 2)} M Ft`);
const BETU = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function tabla(fej: (string | TableCell)[], sorok: (string | TableCell)[][], szel: (string | number)[], jobbra: number[] = []): Content {
  const fc = fej.map((t, i) => (typeof t === 'string' ? { text: t, bold: true, color: SZIN.halk, fontSize: 6.8, alignment: jobbra.includes(i) ? 'right' : 'left' } : t) as TableCell);
  const body = sorok.map((s) => s.map((c, i) => (typeof c === 'string' ? ({ text: c, alignment: jobbra.includes(i) ? 'right' : 'left' } as TableCell) : c)));
  return {
    table: { headerRows: 1, widths: szel, body: [fc, ...body] },
    layout: { hLineWidth: (i: number) => (i === 1 ? 0.7 : 0.35), vLineWidth: () => 0, hLineColor: (i: number) => (i === 1 ? SZIN.vonal : SZIN.vonal2), paddingTop: () => 1.3, paddingBottom: () => 1.3, paddingLeft: () => 3, paddingRight: () => 3 },
    fontSize: 7, margin: [0, 0, 0, 6],
  };
}
const fejezet = (t: string): Content => ({ text: t, bold: true, fontSize: 8.8, color: SZIN.tus, margin: [0, 4, 0, 3] });
const megfelel = (ok: boolean): TableCell => ({ text: ok ? 'igen' : 'nem', color: ok ? SZIN.jo : SZIN.rossz, bold: true, alignment: 'right' });

export interface CsomagSor { cs: FelujitasCsomag; r: Ertekeles }

export async function felujitasPdf(p: Projekt, b: FelujitasBeallitas, alap: Allapot, egyenkent: Ertekeles[], csomagok: CsomagSor[]): Promise<Uint8Array> {
  const pdfMake = (await import('pdfmake/build/pdfmake')).default;
  const vfs = (await import('pdfmake/build/vfs_fonts')).default as unknown as Record<string, string>;
  pdfMake.vfs = vfs;
  const m = p.meta;
  const e0 = alap.e!, k0 = alap.koltseg!;
  const AN = e0.indikatorok.AN;
  const cimSzoveg = [m.irsz, m.telepules, m.kozterulet ? [m.kozterulet, m.kozteruletJelleg, m.hazszam].filter(Boolean).join(' ') : ''].filter(Boolean).join(', ');
  const jo = csomagok.filter((c) => c.r.allapot.e && c.r.allapot.koltseg);
  const nev = (i: number, cs: FelujitasCsomag) => `${BETU[i]} – ${cs.nev}`;

  // 1. fej
  const tartalom: Content[] = [
    { columns: [
      { width: '*', stack: [
        { text: 'Felújítási javaslat', fontSize: 15, bold: true, color: SZIN.tus },
        { text: [m.nev || 'Projekt', cimSzoveg ? ` · ${cimSzoveg}` : ''].join(''), fontSize: 8.5, color: SZIN.halk, margin: [0, 1, 0, 0] },
      ] },
      { width: 96, svg: logoSvg(), margin: [0, 2, 0, 0] },
    ] } as Content,
    { canvas: [{ type: 'line', x1: 0, y1: 3, x2: 539, y2: 3, lineWidth: 0.8, lineColor: SZIN.tus }], margin: [0, 0, 0, 5] },
  ];

  // 2. jelenlegi állapot – egy sorban
  const kpi = (cim: string, ertek: string, al?: string): Content => ({ stack: [{ text: cim, fontSize: 6.8, color: SZIN.halk }, { text: ertek, fontSize: 10.5, bold: true }, ...(al ? [{ text: al, fontSize: 6.8, color: SZIN.halk }] : [])] });
  tartalom.push(fejezet('Jelenlegi állapot'));
  tartalom.push({ columns: [
    kpi('Összesített energetikai jellemző', `${f(e0.indikatorok.fajlagos.EnrenFajl, 1)} kWh/m²a`, `${e0.besorolas.energetikai} osztály`),
    kpi('Nettó fűtési energiaigény', `${f(e0.qFnet, 1)} kWh/m²a`),
    kpi('Éves energiaköltség (becslés)', Ft(k0.osszes), `${f(k0.osszes / AN)} Ft/m² · ${k0.tetelek.map((t) => t.nev.replace(/ \(.*\)$/, '')).join(', ')}`),
    kpi('CO₂-kibocsátás', `${f(e0.indikatorok.osszes.CO2)} kg/év`),
    kpi('Fűtött alapterület', `${f(AN, 1)} m²`),
  ], columnGap: 10, margin: [0, 0, 0, 4] } as Content);

  // 3. ábrák
  if (jo.length) {
    const epSorok = [{ nev: 'Jelenlegi', ep: e0.indikatorok.fajlagos.EnrenFajl, osztaly: e0.besorolas.energetikai },
      ...jo.map(({ cs, r }) => ({ nev: `${BETU[csomagok.findIndex((c) => c.cs === cs)]} – ${cs.nev}`, ep: r.allapot.e!.indikatorok.fajlagos.EnrenFajl, osztaly: r.allapot.e!.besorolas.energetikai }))];
    const sorozatok = jo.map(({ cs, r }) => { const i = csomagok.findIndex((c) => c.cs === cs); return { nev: nev(i, cs), szin: CSOMAG_SZIN[i % CSOMAG_SZIN.length]!, ertekek: penzaram(r.Ibrutto, r.megtakaritas, b.penzugy) }; });
    tartalom.push(fejezet('Csomagok – energetikai jellemző és megtérülés'));
    tartalom.push({ columns: [
      { width: 262, stack: [{ svg: epSavSvg(epSorok, 262, Math.max(19, Math.min(30, 130 / epSorok.length))) }] },
      { width: '*', stack: [
        { svg: penzaramSvg(sorozatok, 268, 150) },
        { text: sorozatok.flatMap((s) => [{ text: '■ ', color: s.szin }, { text: `${s.nev}   ` }]), fontSize: 6.8, color: SZIN.halk, margin: [0, 1, 0, 0] },
      ] },
    ], columnGap: 9, margin: [0, 0, 0, 4] } as Content);

    // 4. csomagok összehasonlítása
    const oszl = csomagok.map(({ cs }, i) => ({ text: nev(i, cs), bold: true, color: CSOMAG_SZIN[i % CSOMAG_SZIN.length], fontSize: 6.8, alignment: 'right' } as TableCell));
    const sor = (cim: string, fn: (r: Ertekeles) => string | TableCell): (string | TableCell)[] => [{ text: cim, color: SZIN.halk }, ...csomagok.map(({ r }) => (r.allapot.e ? fn(r) : '–'))];
    const e = (r: Ertekeles) => r.allapot.e!;
    tartalom.push(fejezet('Csomagok összehasonlítása'));
    tartalom.push(tabla([{ text: '', fontSize: 6.8 }, ...oszl], [
      [{ text: 'Intézkedések', color: SZIN.halk }, ...csomagok.map(({ cs }) => ({ text: csomagIntezkedesei(b, cs).map(intezkedesNev).join('; ') || '–', fontSize: 6.3, alignment: 'right' } as TableCell))],
      sor('Beruházás (bruttó)', (r) => `${mFt(r.Ibrutto)} · ${f(r.Ibrutto / AN)} Ft/m²`),
      sor('Energetikai jellemző, kWh/m²a', (r) => ({ text: [{ text: `${f(e(r).indikatorok.fajlagos.EnrenFajl, 1)}  ` }, { text: e(r).besorolas.energetikai, bold: true, color: osztalySzin(e(r).besorolas.energetikai) }], alignment: 'right' })),
      sor('Csökkenés', (r) => `−${f((1 - e(r).indikatorok.fajlagos.EnrenFajl / e0.indikatorok.fajlagos.EnrenFajl) * 100)} %`),
      sor('Nettó fűtési igény, kWh/m²a', (r) => f(e(r).qFnet, 1)),
      sor('Éves energiaköltség / megtakarítás', (r) => `${Ft(r.allapot.koltseg?.osszes)} / ${Ft(r.megtakaritas)}/év`),
      sor('Megtérülés (diszkontált / egyszerű)', (r) => `${r.megterules === null ? 'nem térül meg' : `${f(r.megterules, 1)} év`} / ${r.egyszeru ? `${f(r.egyszeru, 1)} év` : '–'}`),
      sor(`Nettó jelenérték (${b.penzugy.idoszak} év)`, (r) => ({ text: mFt(r.npv), alignment: 'right', color: r.npv < 0 ? SZIN.rossz : SZIN.tus, bold: true })),
      sor('CO₂-csökkenés, kg/év', (r) => f(e0.indikatorok.osszes.CO2 - e(r).indikatorok.osszes.CO2)),
      sor('q fajlagos hőveszteség megfelel', (r) => megfelel(e(r).kovetelmeny.qmMegfelel)),
      sor('Jelentős felújítás szintje', (r) => megfelel(e(r).kovetelmeny.jelentosFelujitas.teljesul)),
      sor('Közel nulla energiaigény', (r) => megfelel(e(r).kovetelmeny.kozelNulla.teljesul)),
    ], [128, ...csomagok.map(() => '*')], csomagok.map((_, i) => i + 1)));
  }

  // 5. intézkedések egyenként
  tartalom.push(fejezet('Intézkedések egyenként (önmagukban értékelve)'));
  tartalom.push(tabla(
    ['Intézkedés', 'Mennyiség', 'Beruházás (bruttó)', 'Megtakarítás/év', 'Ep után', 'Megtérülés', 'Nettó jelenérték', ...csomagok.map((_, i) => ({ text: BETU[i]!, bold: true, color: CSOMAG_SZIN[i % CSOMAG_SZIN.length], fontSize: 6.8, alignment: 'center' } as TableCell))],
    b.intezkedesek.map((x, i) => {
      const r = egyenkent[i], q = mennyiseg(p, x);
      return [
        intezkedesNev(x), `${f(q.ertek, q.egyseg === 'db' ? 0 : 1)} ${q.egyseg}`, Ft(r?.Ibrutto), Ft(r?.megtakaritas),
        r?.allapot.e ? { text: [{ text: `${f(r.allapot.e.indikatorok.fajlagos.EnrenFajl, 1)} ` }, { text: r.allapot.e.besorolas.energetikai, bold: true, color: osztalySzin(r.allapot.e.besorolas.energetikai) }], alignment: 'right' } as TableCell : '–',
        r ? (r.megterules === null ? 'nem térül meg' : `${f(r.megterules, 1)} év`) : '–',
        { text: Ft(r?.npv), alignment: 'right', color: r && r.npv < 0 ? SZIN.rossz : SZIN.tus } as TableCell,
        ...csomagok.map(({ cs }) => ({ text: cs.intezkedesIds.includes(x.id) ? '●' : '', alignment: 'center', color: SZIN.tus } as TableCell)),
      ];
    }),
    ['*', 46, 62, 58, 44, 46, 62, ...csomagok.map(() => 12)], [1, 2, 3, 4, 5, 6],
  ));

  // 6. feltételek
  const a = b.arak, pz = b.penzugy;
  tartalom.push({ text: [
    { text: 'Feltételek. ', bold: true },
    `Kalkulációs kamatláb ${f(pz.kamat, 1)} %/év, energiaár-emelkedés ${f(pz.energiaArNovekedes, 1)} %/év, vizsgált időszak ${pz.idoszak} év, ÁFA ${f(pz.afa)} %. `,
    `Energiaárak (bruttó): földgáz ${f(a.gazSav, 2)} Ft/kWh a ${f(a.gazSavHatar)} kWh/év sávig, felette ${f(a.gazFelett, 2)}; villamos ${f(a.villSav, 1)} / ${f(a.villFelett, 1)} Ft/kWh${a.hTarifa ? `, H-tarifa ${f(a.villH, 1)}` : ''}; napelemes többlet ${f(a.pvExport, 1)} Ft/kWh. `,
    'Az energiaköltség a 9/2023. (V. 25.) ÉKM rendelet szerinti, szabványos használattal számolt végenergiából adódik, nem a tényleges számlákból. Az intézkedések hatása csomagban nem egyenlő az egyenkénti hatások összegével; minden érték a teljes számítással (nem becsléssel) adódik. Az egységárak nettók, a megtérülés a bruttó beruházással számol.',
  ], fontSize: 6.5, color: SZIN.halk, margin: [0, 2, 0, 0] });

  const dd: TDocumentDefinitions = {
    pageSize: 'A4', pageMargins: [28, 26, 28, 30],
    info: { title: `Felújítási javaslat – ${m.nev}`, creator: `Navitherm ${MAG_VERZIO}`, subject: 'Felújítási javaslat' },
    footer: () => ({ columns: [{ text: `Navitherm ${MAG_VERZIO} – felújítási javaslat · ${new Date().toLocaleDateString('hu-HU')}`, color: SZIN.halkabb }, { text: p.tanusito?.nev ? `Készítette: ${p.tanusito.nev}` : '', alignment: 'right', color: SZIN.halkabb }], fontSize: 6.3, margin: [28, 12, 28, 0] }),
    content: tartalom,
    defaultStyle: { font: 'Roboto', fontSize: 7, color: SZIN.tus, lineHeight: 1.08 },
  };
  return new Promise((ok, hiba) => {
    try { pdfMake.createPdf(dd).getBuffer((buf: Uint8Array) => ok(new Uint8Array(buf))); } catch (err) { hiba(err); }
  });
}
