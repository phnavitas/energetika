/**
 * Aranyadat (golden) kiértékelés: a Tervből-felismerés eredménye egy tervenkénti, részlegesen is kitölthető referencia
 * ellen. Csak a jelen lévő és `verified: true` blokkokat ellenőrzi.
 *
 * Az aranyadat a minták mellett él (pl. /root/wwteszt/golden/<terv>.json), NEM a repóban: csak származtatott számok
 * (szintek, területek, darabszámok), ügyfélnév és cím nélkül. Séma:
 * {
 *   "planId": "Oroszlany", "updatedAt": "…", "notes": "…",
 *   "smoke": { "verified": true, "forras": "jegyzek|winwatt|pecset|kezi",
 *     "levels": ["F", "T"], "heatedAreaM2": { "value": 234.8, "tolerancePct": 3 }, "roomCount": { "value": 28, "toleranceAbs": 0 },
 *     "openingsByOrientation": { "É": { "count": 4, "toleranceAbs": 1 } } },
 *   "blocks": {
 *     "levels":   { "verified": false, "data": [{ "id": "F", "z0": 0, "h": 2.9 }] },
 *     "rooms":    { "verified": false, "forras": "…", "data": [{ "code": "A0-05", "name": "Nappali", "areaM2": 20.91, "level": "F", "heated": true }] },
 *     "openings": { "verified": false, "data": [{ "orientation": "D", "count": 5 }] },
 *     "surfaces": { "verified": false, "data": [{ "type": "external_wall", "orientation": "D", "netAreaM2": 42.3, "tolerancePct": 4 }] }
 *   },
 *   "jovahagyasok": [{ "blokk": "rooms", "datum": "…", "commit": "…", "forras": "…" }]
 * }
 * Szint: 1 = csak a smoke igazolt; 2 = legalább egy blokk igazolt; 3 = a smoke és mind a négy blokk igazolt.
 */

const SZINT_KOD = { 'Földszint': 'F', 'Pince': 'P', 'Tetőtér': 'T', 'Alagsor': 'P' };
/** A projekt-helyiség szintjének kódja (a modell szintkódjaival egyező: F, 1, 2…, T, P). */
export function szintKod(nev) {
  if (!nev) return '?';
  if (SZINT_KOD[nev]) return SZINT_KOD[nev];
  const m = /^(\d+)\.\s*emelet/i.exec(nev); if (m) return m[1];
  if (/tetőtér/i.test(nev)) return 'T'; if (/pince|alagsor/i.test(nev)) return 'P'; if (/földszint/i.test(nev)) return 'F';
  return nev;
}
/** A helyiségnév és a kód szétválasztása: „Nappali (A0-05)” → { name: 'Nappali', code: 'A0-05' }. */
export function nevKod(nev) {
  const m = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(nev ?? '');
  return m ? { name: m[1].trim(), code: m[2].trim() } : { name: (nev ?? '').trim(), code: null };
}
const norm = (s) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** A felületek csoportja (az aranyadat `type` mezője). */
export function feluletTipus(f) {
  if (f.fajta === 'nyilaszaro') return 'window';
  if (f.fajta === 'padlo') return 'floor';
  if (f.hatar === 'kulso' && f.fajta === 'opak' && f.hajlasszog === 90 && !f.talajFal) return 'external_wall';
  if (f.talajFal) return 'ground_wall';
  if (f.fajta === 'opak' && (f.hatar === 'kulso' || f.hatar === 'padlas') && (f.hajlasszog ?? 0) < 90) return 'roof';
  if (f.fajta === 'opak' && f.hatar === 'padlas') return 'roof';
  return 'other';
}

/** A felismerés mért értékei – a kiértékelés és az aranyadat előkitöltése ugyanezt használja. */
export function meresek({ projekt, epulet }) {
  const hs = projekt?.helyisegek ?? [];
  const futott = hs.filter((h) => h.kategoria === 'kondicionalt');
  const rooms = hs.map((h) => ({ ...nevKod(h.nev), areaM2: h.A, level: szintKod(h.szint), heated: h.kategoria === 'kondicionalt' }));
  const nyTaj = {};
  for (const f of projekt?.feluletek ?? []) if (f.fajta === 'nyilaszaro' && f.hatar === 'kulso') nyTaj[f.tajolas ?? '–'] = (nyTaj[f.tajolas ?? '–'] ?? 0) + (f.darab ?? 1);
  const felulet = {};
  for (const f of projekt?.feluletek ?? []) {
    const t = feluletTipus(f); if (t === 'other' || t === 'window') continue;
    const k = `${t}|${t === 'external_wall' ? (f.tajolas ?? '–') : '–'}`;
    felulet[k] = (felulet[k] ?? 0) + (f.A ?? 0);
  }
  return {
    levels: (epulet?.szintek ?? []).map((s) => s.id),
    levelData: (epulet?.szintek ?? []).map((s) => ({ id: s.id, z0: s.z0, h: s.h })),
    heatedAreaM2: futott.reduce((q, h) => q + (h.A ?? 0), 0),
    roomCount: hs.length,
    rooms, openingsByOrientation: nyTaj, surfaces: felulet,
  };
}

const relPct = (mert, elvart) => (elvart ? (Math.abs(mert - elvart) / Math.abs(elvart)) * 100 : (mert ? 100 : 0));
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * @returns {{ status: 'PASS'|'FAIL'|'NO_GOLDEN', tier: 0|1|2|3, failures: {blokk:string, mezo:string, elvart:any, mert:any, elteres?:string}[],
 *   metrics: { heatedAreaErrorPct?: number, facadeAreaErrorPct?: number, roomF1?: number, roomAreaMaePct?: number, levelMatch?: boolean } }}
 */
export function evaluateAgainstGolden(eredmeny, golden) {
  if (!golden) return { status: 'NO_GOLDEN', tier: 0, failures: [], metrics: {} };
  const m = meresek(eredmeny);
  const failures = [], metrics = {};
  const hiba = (blokk, mezo, elvart, mert, elteres) => failures.push({ blokk, mezo, elvart, mert, ...(elteres != null ? { elteres } : {}) });
  const sm = golden.smoke?.verified ? golden.smoke : null;
  const B = golden.blocks ?? {};
  const igaz = (k) => !!B[k]?.verified;

  if (sm) {
    if (sm.levels) {
      metrics.levelMatch = JSON.stringify(sm.levels) === JSON.stringify(m.levels);
      if (!metrics.levelMatch) hiba('smoke', 'levels', sm.levels.join(','), m.levels.join(','));
    }
    if (sm.heatedAreaM2) {
      const e = relPct(m.heatedAreaM2, sm.heatedAreaM2.value); metrics.heatedAreaErrorPct = r2(e);
      if (e > (sm.heatedAreaM2.tolerancePct ?? 3)) hiba('smoke', 'heatedAreaM2', sm.heatedAreaM2.value, r2(m.heatedAreaM2), `${r2(e)} %`);
    }
    if (sm.roomCount && Math.abs(m.roomCount - sm.roomCount.value) > (sm.roomCount.toleranceAbs ?? 0)) hiba('smoke', 'roomCount', sm.roomCount.value, m.roomCount);
    for (const [t, x] of Object.entries(sm.openingsByOrientation ?? {})) {
      const db = m.openingsByOrientation[t] ?? 0;
      if (Math.abs(db - x.count) > (x.toleranceAbs ?? 1)) hiba('smoke', `openings ${t}`, x.count, db);
    }
  }
  if (igaz('levels')) for (const g of B.levels.data) {
    const s = m.levelData.find((q) => q.id === g.id);
    if (!s) { hiba('levels', g.id, 'megvan', 'hiányzik'); continue; }
    if (g.z0 != null && Math.abs(s.z0 - g.z0) > 0.1) hiba('levels', `${g.id}.z0`, g.z0, s.z0);
    if (g.h != null && Math.abs(s.h - g.h) > 0.1) hiba('levels', `${g.id}.h`, g.h, s.h);
  }
  if (igaz('rooms')) {
    // párosítás: kód + szint, ennek híján normalizált név + szint + legközelebbi terület
    const szabad = [...m.rooms];
    const par = [];
    for (const g of B.rooms.data) {
      let i = g.code ? szabad.findIndex((r) => r.code && norm(r.code) === norm(g.code) && r.level === g.level) : -1;
      if (i < 0) {
        const jel = szabad.map((r, j) => ({ r, j })).filter(({ r }) => norm(r.name) === norm(g.name) && r.level === g.level)
          .sort((a, b) => Math.abs(a.r.areaM2 - g.areaM2) - Math.abs(b.r.areaM2 - g.areaM2));
        i = jel[0]?.j ?? -1;
      }
      if (i >= 0) { par.push([g, szabad[i]]); szabad.splice(i, 1); } else hiba('rooms', `${g.level} ${g.code ?? ''} ${g.name}`.trim(), 'megvan', 'hiányzik');
    }
    for (const r of szabad) hiba('rooms', `${r.level} ${r.code ?? ''} ${r.name}`.trim(), 'nincs', 'fölös');
    const P = m.rooms.length ? par.length / m.rooms.length : 0, R = B.rooms.data.length ? par.length / B.rooms.data.length : 0;
    metrics.roomF1 = P + R ? r2((2 * P * R) / (P + R)) : 0;
    const mae = par.length ? par.reduce((q, [g, r]) => q + relPct(r.areaM2, g.areaM2), 0) / par.length : 0;
    metrics.roomAreaMaePct = r2(mae);
    for (const [g, r] of par) if (g.heated !== undefined && g.heated !== r.heated) hiba('rooms', `${g.level} ${g.code ?? ''} ${g.name} fűtött`.trim(), g.heated, r.heated);
    if (metrics.roomF1 < 0.95) hiba('rooms', 'F1', '≥ 0,95', metrics.roomF1);
    if (mae > 3) hiba('rooms', 'terület MAE', '≤ 3 %', `${r2(mae)} %`);
  }
  if (igaz('openings')) for (const g of B.openings.data) {
    const db = m.openingsByOrientation[g.orientation] ?? 0;
    if (Math.abs(db - g.count) > (g.toleranceAbs ?? 0)) hiba('openings', g.orientation, g.count, db);
  }
  if (igaz('surfaces')) {
    let gOssz = 0, mOssz = 0;
    for (const g of B.surfaces.data) {
      // (orientation „*”: a típus összes tájolása együtt – pl. a WinWatt-projektből, ahol a tájolás nem mindig olvasható ki)
      const k = `${g.type}|${g.type === 'external_wall' ? (g.orientation ?? '–') : '–'}`;
      const mert = g.orientation === '*' ? Object.entries(m.surfaces).filter(([q]) => q.startsWith(`${g.type}|`)).reduce((q, [, a]) => q + a, 0) : (m.surfaces[k] ?? 0);
      const e = relPct(mert, g.netAreaM2);
      if (g.type === 'external_wall') { gOssz += g.netAreaM2; mOssz += mert; }
      if (e > (g.tolerancePct ?? 5)) hiba('surfaces', k, g.netAreaM2, r2(mert), `${r2(e)} %`);
    }
    if (gOssz) { const e = relPct(mOssz, gOssz); metrics.facadeAreaErrorPct = r2(e); if (e > 3) hiba('surfaces', 'homlokzat összesen', r2(gOssz), r2(mOssz), `${r2(e)} %`); }
  }
  const blokkDb = ['levels', 'rooms', 'openings', 'surfaces'].filter(igaz).length;
  const tier = sm && blokkDb === 4 ? 3 : blokkDb ? 2 : sm ? 1 : 0;
  if (!tier) return { status: 'NO_GOLDEN', tier: 0, failures: [], metrics: {} };
  return { status: failures.length ? 'FAIL' : 'PASS', tier, failures, metrics };
}
