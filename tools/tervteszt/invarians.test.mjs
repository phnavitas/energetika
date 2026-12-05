// Az invariáns-ellenőrző és az aranyadat-kiértékelő egységtesztjei – szabályonként egy „jó” és egy „hibás” szintetikus eset.
// Futtatás: node --test tools/tervteszt/invarians.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkInvariants } from './invarians.mjs';
import { evaluateAgainstGolden, meresek } from './arany.mjs';

const negyzet = (x, y, w, h) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]];
const ter = (id, nev, x, y, w, h, extra = {}) => ({ id, szint: 'F', kod: id, nev, A: w * h, poligonok: negyzet(x, y, w, h), kategoria: 'futott', forras: { lap: 0 }, ...extra });
const fal = (id, a, b, extra = {}) => ({ id, szint: 'F', a, b, vastag: 0.3, h: 2.9, kulso: true, burok: true, ...extra });

/** Egy 10 × 8 m-es, három helyiséges földszintes ház – minden szabály szerint rendben. */
function alap() {
  const epulet = {
    szintek: [{ id: 'F', nev: 'Földszint', z0: 0, h: 3, belmag: 2.7 }],
    lapok: [{ lap: 0, szintek: ['F'], mPerPt: 0.0353, o: [0, 0] }],
    terek: [ter('01', 'Nappali', 0, 0, 6, 8), ter('02', 'Szoba', 6, 0, 4, 4), ter('03', 'Fürdő', 6, 4, 4, 4)],
    falak: [fal('F1', [0, 0], [10, 0]), fal('F2', [10, 0], [10, 8]), fal('F3', [10, 8], [0, 8]), fal('F4', [0, 8], [0, 0])],
    nyilasok: [{ id: 'N1', fal: 'F1', szint: 'F', t: 3, szel: 1.5, mag: 1.5, burok: true }, { id: 'N2', fal: 'F3', szint: 'F', t: 5, szel: 1, mag: 2.1, burok: true }],
    fodemek: [{ id: 'FPF', alatt: null, folott: 'F', poligonok: negyzet(-0.15, -0.15, 10.3, 8.3) }],
    tetok: [],
  };
  const projekt = {
    meta: { szintek: '1' },
    helyisegek: [{ nev: 'Nappali (01)', A: 48, h: 2.7, szint: 'Földszint', kategoria: 'kondicionalt' }, { nev: 'Szoba (02)', A: 16, h: 2.7, szint: 'Földszint', kategoria: 'kondicionalt' }, { nev: 'Fürdő (03)', A: 16, h: 2.7, szint: 'Földszint', kategoria: 'kondicionalt' }],
    feluletek: [
      { nev: 'Homlokzati fal – D', fajta: 'opak', hatar: 'kulso', tajolas: 'D', hajlasszog: 90, A: 26 }, { nev: 'Homlokzati fal – É', fajta: 'opak', hatar: 'kulso', tajolas: 'É', hajlasszog: 90, A: 26 },
      { nev: 'Homlokzati fal – K', fajta: 'opak', hatar: 'kulso', tajolas: 'K', hajlasszog: 90, A: 22 }, { nev: 'Homlokzati fal – Ny', fajta: 'opak', hatar: 'kulso', tajolas: 'Ny', hajlasszog: 90, A: 22 },
      { nev: 'Talajon fekvő padló', fajta: 'padlo', hatar: 'kulso', A: 80 }, { nev: 'Padlásfödém', fajta: 'opak', hatar: 'padlas', hajlasszog: 0, A: 80 },
      { nev: 'Ablak', fajta: 'nyilaszaro', hatar: 'kulso', tajolas: 'D', darab: 1 }, { nev: 'Ajtó', fajta: 'nyilaszaro', hatar: 'kulso', tajolas: 'É', darab: 1 },
    ],
  };
  const ellenor = {
    lapok: [{ i: 0, szerep: 'alaprajz', cim: 'Földszint', szel: 1190, mag: 842, ekezetCsonk: 0, mPerPt: 0.0353, helyisegek: [{ kod: '01', nev: 'Nappali', A: 48, Araszter: 47.6, szivarog: false }] }],
    metszet: { szintek: { padlo: [0], gerinc: 5.2, szintszam: 1 }, tetoter: null },
    zartsag: [],
  };
  return { projekt, epulet, ellenor };
}
const szabalyok = (r) => r.violations.map((v) => v.ruleId);
const klon = (x) => structuredClone(x);

test('alapeset: nincs jelzés', () => {
  const r = checkInvariants(alap());
  assert.deepEqual(r.violations, []);
  assert.equal(r.hardFails, 0);
});
test('adat nélkül: a szabály kihagyva, nem csendben', () => {
  const b = alap(); delete b.ellenor;
  const r = checkInvariants(b);
  assert.ok(r.skipped.includes('GEO_FRAME_AS_ROOM') && r.skipped.includes('TXT_STAMP_VS_RASTER'));
});
test('GEO_FRAME_AS_ROOM: a lapot kitöltő tér', () => {
  const b = alap(); b.epulet.terek.push(ter('X', 'Számított', -1, -1, 40, 28));
  assert.ok(szabalyok(checkInvariants(b)).includes('GEO_FRAME_AS_ROOM'));
});
test('GEO_ROOM_LEAK: a lap széléig kifolyt helyiség', () => {
  const b = alap(); b.ellenor.lapok[0].helyisegek[0].szivarog = true;
  assert.ok(szabalyok(checkInvariants(b)).includes('GEO_ROOM_LEAK'));
});
test('GEO_TABLE_AS_ROOMS: helyiségtáblázat sorai', () => {
  const b = alap();
  for (let i = 0; i < 5; i++) b.epulet.terek.push(ter(`T${i}`, `Sor ${i}`, 20, i * 0.5, 4, 0.5, { kategoria: 'futetlen' }));
  assert.ok(szabalyok(checkInvariants(b)).includes('GEO_TABLE_AS_ROOMS'));
  // három sor még nem táblázat
  const c = alap(); for (let i = 0; i < 3; i++) c.epulet.terek.push(ter(`T${i}`, `Sor ${i}`, 20, i * 0.5, 4, 0.5, { kategoria: 'futetlen' }));
  assert.ok(!szabalyok(checkInvariants(c)).includes('GEO_TABLE_AS_ROOMS'));
});
test('GEO_ROOM_VS_ENVELOPE_AREA: több helyiség, mint alapterület / túl kevés', () => {
  const b = alap(); b.epulet.terek.push(ter('04', 'Átfedő', 0, 0, 6, 8));
  assert.ok(checkInvariants(b).violations.some((v) => v.ruleId === 'GEO_ROOM_VS_ENVELOPE_AREA' && v.severity === 'HARD_FAIL'));
  const c = alap(); c.epulet.terek = c.epulet.terek.slice(0, 1);
  assert.ok(checkInvariants(c).violations.some((v) => v.ruleId === 'GEO_ROOM_VS_ENVELOPE_AREA' && v.severity === 'WARNING'));
});
test('GEO_ENVELOPE_GAP: fal nélküli burokszakasz', () => {
  const b = alap(); b.ellenor.zartsag = [{ fajta: 'fal', szint: 'F', meret: 15 }];
  assert.ok(checkInvariants(b).violations.some((v) => v.ruleId === 'GEO_ENVELOPE_GAP' && v.severity === 'HARD_FAIL'));
  const c = alap(); c.ellenor.zartsag = [{ fajta: 'fal', szint: 'F', meret: 0.5 }];
  assert.ok(!szabalyok(checkInvariants(c)).includes('GEO_ENVELOPE_GAP'));
});
test('GEO_OPENING_WIDER_THAN_WALL', () => {
  const b = alap(); b.epulet.falak.push(fal('F5', [3, 3], [4, 3], { kulso: false, burok: false })); b.epulet.nyilasok.push({ id: 'N3', fal: 'F5', szint: 'F', t: 0.5, szel: 2, mag: 2.1 });
  assert.ok(szabalyok(checkInvariants(b)).includes('GEO_OPENING_WIDER_THAN_WALL'));
});
test('TXT_SPLIT_WORD: egyesítetlen ékezetes csonk', () => {
  const b = alap(); b.ellenor.lapok[0].ekezetCsonk = 2;
  assert.ok(szabalyok(checkInvariants(b)).includes('TXT_SPLIT_WORD'));
});
test('TXT_STAMP_VS_RASTER: kifolyt (HARD) és eltérő (WARNING) helyiség; tetőtérben a kisebb raszter rendben', () => {
  const b = alap(); b.ellenor.lapok[0].helyisegek[0].Araszter = 240;
  assert.ok(checkInvariants(b).violations.some((v) => v.ruleId === 'TXT_STAMP_VS_RASTER' && v.severity === 'HARD_FAIL'));
  const c = alap(); c.ellenor.lapok[0].helyisegek[0].Araszter = 30;
  assert.ok(checkInvariants(c).violations.some((v) => v.ruleId === 'TXT_STAMP_VS_RASTER' && v.severity === 'WARNING'));
  const d = alap(); d.ellenor.lapok[0].cim = 'Tetőtér'; d.ellenor.lapok[0].helyisegek[0].Araszter = 30;
  assert.ok(!szabalyok(checkInvariants(d)).includes('TXT_STAMP_VS_RASTER'));
});
test('LVL_RANGE: mBf-szint és szintköz', () => {
  const b = alap(); b.epulet.szintek.push({ id: '1', nev: '1. emelet', z0: 198.7, h: 3 });
  assert.ok(szabalyok(checkInvariants(b)).includes('LVL_RANGE'));
  const c = alap(); c.epulet.szintek.push({ id: '1', nev: '1. emelet', z0: 3, h: 3 });
  assert.ok(!szabalyok(checkInvariants(c)).includes('LVL_RANGE'));
});
test('LVL_SECTION_RIDGE: abszolút magasság gerincnek olvasva', () => {
  const b = alap(); b.ellenor.metszet.szintek.gerinc = 198.716;
  assert.ok(szabalyok(checkInvariants(b)).includes('LVL_SECTION_RIDGE'));
});
test('LVL_COUNT_MISMATCH: adatlap / metszet / modell', () => {
  const b = alap(); b.projekt.meta.szintek = '2';
  assert.ok(szabalyok(checkInvariants(b)).includes('LVL_COUNT_MISMATCH'));
});
test('LVL_ATTIC_AS_FULL_FLOOR: a metszet tetőtere a modellben emelet', () => {
  const b = alap(); b.epulet.szintek.push({ id: '1', nev: '1. emelet', z0: 3, h: 3 });
  b.ellenor.metszet = { szintek: { padlo: [0, 3], gerinc: 8, szintszam: 2 }, tetoter: { hajlas: 40, terdfal: 0.9, padlo: 3 } };
  assert.ok(szabalyok(checkInvariants(b)).includes('LVL_ATTIC_AS_FULL_FLOOR'));
  const c = klon(b); c.epulet.szintek[1] = { id: 'T', nev: 'Tetőtér', z0: 3, h: 3 }; c.epulet.tetok = [{ szint: 'T' }];
  assert.ok(!szabalyok(checkInvariants(c)).includes('LVL_ATTIC_AS_FULL_FLOOR'));
});
test('ENE_AV_RATIO: valószínűtlen arány', () => {
  const b = alap(); b.projekt.feluletek.push({ nev: 'x', fajta: 'opak', hatar: 'kulso', hajlasszog: 0, A: 2000 });
  assert.ok(checkInvariants(b).violations.some((v) => v.ruleId === 'ENE_AV_RATIO' && v.severity === 'HARD_FAIL'));
});
test('ENE_FACADE_VS_WALLS: túlbecsült homlokzat (bruttó)', () => {
  const b = alap(); b.projekt.feluletek[0].A = 120;
  assert.ok(szabalyok(checkInvariants(b)).includes('ENE_FACADE_VS_WALLS'));
});
test('ENE_GLAZING_RATIO: üvegezés nélkül', () => {
  const b = alap(); b.epulet.nyilasok = [];
  assert.ok(szabalyok(checkInvariants(b)).includes('ENE_GLAZING_RATIO'));
});

// --- aranyadat ---
const golden = (m) => ({ planId: 'x', smoke: { verified: true, levels: m.levels, heatedAreaM2: { value: 80, tolerancePct: 3 }, roomCount: { value: 3, toleranceAbs: 0 }, openingsByOrientation: { D: { count: 1, toleranceAbs: 0 } } }, blocks: {} });
test('arany: nincs aranyadat', () => { assert.equal(evaluateAgainstGolden(alap(), null).status, 'NO_GOLDEN'); });
test('arany: smoke PASS és FAIL', () => {
  const b = alap(), m = meresek(b);
  const g = golden(m);
  assert.deepEqual([evaluateAgainstGolden(b, g).status, evaluateAgainstGolden(b, g).tier], ['PASS', 1]);
  g.smoke.heatedAreaM2.value = 100;
  const r = evaluateAgainstGolden(b, g);
  assert.equal(r.status, 'FAIL'); assert.equal(r.failures[0].mezo, 'heatedAreaM2');
});
test('arany: helyiségblokk – F1 és területi MAE', () => {
  const b = alap(), g = golden(meresek(b));
  g.blocks.rooms = { verified: true, data: [{ code: '01', name: 'Nappali', areaM2: 48, level: 'F', heated: true }, { code: '02', name: 'Szoba', areaM2: 16, level: 'F', heated: true }, { code: '03', name: 'Fürdő', areaM2: 16, level: 'F', heated: true }] };
  let r = evaluateAgainstGolden(b, g); assert.equal(r.status, 'PASS'); assert.equal(r.metrics.roomF1, 1); assert.equal(r.tier, 2);
  g.blocks.rooms.data.push({ code: '04', name: 'Kamra', areaM2: 2, level: 'F', heated: true });
  r = evaluateAgainstGolden(b, g); assert.equal(r.status, 'FAIL'); assert.ok(r.metrics.roomF1 < 0.95);
});
test('arany: felületblokk – tájolásonkénti homlokzat', () => {
  const b = alap(), g = golden(meresek(b));
  g.blocks.surfaces = { verified: true, data: [{ type: 'external_wall', orientation: 'D', netAreaM2: 26, tolerancePct: 4 }] };
  assert.equal(evaluateAgainstGolden(b, g).status, 'PASS');
  g.blocks.surfaces.data[0].netAreaM2 = 20;
  assert.equal(evaluateAgainstGolden(b, g).status, 'FAIL');
});
