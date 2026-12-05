/**
 * Invariáns-ellenőrzés a Tervből-felismerés eredményén – referencia („arany”) adat nélkül is megfogható hibák.
 *
 * Bemenet: a terv-meres.mjs kimenetei – projekt (<ki>.json), épületmodell (<ki>_epulet.json) és az ellenőrző nyers adatai
 * (<ki>_ellenor.json: lapméret, pecsétek a raszteres területtel, metszet, zártság). Mellékhatás-mentes, csak számol.
 *
 * Szabályonként: ruleId, severity (HARD_FAIL | WARNING), scope, entityId, message (mért és elvárt értékkel), metrics.
 * Ha egy szabályhoz nincs adat, a `skipped` listába kerül – nem marad ki csendben.
 *
 * A küszöbök a 2026-12-05-i próbán (40 minta) igazítva: a 8 %-os pecsét–poligon eltérés önmagában zaj (kis helyiségek),
 * a nyílás–fal illesztés a falszakasz-határon természetes, a teljes térfogat a nettó alapterületből alulbecsült.
 */

const terulet = (pol) => Math.abs(pol.reduce((s, p, i) => { const q = pol[(i + 1) % pol.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const bbox = (polok) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const pol of polok) for (const [x, y] of pol) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
};
const hossz = (f) => Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
const k1 = (v) => Math.round(v * 10) / 10, k2 = (v) => Math.round(v * 100) / 100;

/** Az összes szabály azonosítója (a riport „nem futott” oszlopához). */
export const SZABALYOK = [
  'GEO_FRAME_AS_ROOM', 'GEO_ROOM_LEAK', 'GEO_TABLE_AS_ROOMS', 'GEO_ROOM_VS_ENVELOPE_AREA', 'GEO_ENVELOPE_GAP', 'GEO_OPENING_WIDER_THAN_WALL',
  'TXT_SPLIT_WORD', 'TXT_STAMP_VS_RASTER',
  'LVL_RANGE', 'LVL_SECTION_RIDGE', 'LVL_COUNT_MISMATCH', 'LVL_ATTIC_AS_FULL_FLOOR',
  'ENE_AV_RATIO', 'ENE_FACADE_VS_WALLS', 'ENE_GLAZING_RATIO',
];

/**
 * @param {{ projekt: any, epulet: any, ellenor?: any }} be
 * @returns {{ hardFails: number, warnings: number, skipped: string[], violations: any[] }}
 */
export function checkInvariants({ projekt, epulet, ellenor }) {
  const v = [];
  const skipped = new Set();
  const hiba = (ruleId, severity, scope, entityId, message, metrics = {}) => v.push({ ruleId, severity, scope, entityId, message, metrics });
  if (!epulet || !Array.isArray(epulet.szintek)) {
    return { hardFails: 1, warnings: 0, skipped: SZABALYOK, violations: [{ ruleId: 'NO_MODEL', severity: 'HARD_FAIL', scope: 'project', entityId: null, message: 'Nincs épületmodell (a felismerés nem futott le).', metrics: {} }] };
  }
  const szintek = epulet.szintek;
  const szint = new Map(szintek.map((s) => [s.id, s]));
  const terek = epulet.terek ?? [];
  const futott = terek.filter((t) => t.kategoria === 'futott');
  const lapInfo = new Map((ellenor?.lapok ?? []).map((l) => [l.i, l]));
  const modellLap = new Map((epulet.lapok ?? []).map((l) => [l.lap, l]));

  // --- A. geometria ---------------------------------------------------------------------------------------------
  // lapkeret helyiségként: a tér befoglalója a lap mindkét méretének ≥ 70 %-a
  if (!ellenor) skipped.add('GEO_FRAME_AS_ROOM');
  else for (const t of terek) {
    const li = lapInfo.get(t.forras?.lap), ml = modellLap.get(t.forras?.lap);
    const mPt = ml?.mPerPt ?? li?.mPerPt;
    if (!li || !mPt) continue;
    const b = bbox(t.poligonok), W = li.szel * mPt, H = li.mag * mPt;
    if (b.w >= 0.7 * W && b.h >= 0.7 * H) hiba('GEO_FRAME_AS_ROOM', 'HARD_FAIL', 'room', `${t.szint} ${t.kod ?? ''} ${t.nev}`.trim(), `A tér befoglalója ${k1(b.w)}×${k1(b.h)} m, a lap ${k1(W)}×${k1(H)} m – a lapkeret helyiségnek olvasva.`, { w: b.w, h: b.h, W, H });
  }
  // (lapméret nélkül is: egy helyiség nagyobb, mint a szint összes többi helyisége együtt – legalább 3 helyiségnél)
  for (const s of szintek) {
    const ts = futott.filter((t) => t.szint === s.id);
    if (ts.length < 3) continue;
    const max = ts.reduce((m, t) => (t.A > m.A ? t : m));
    const tobbi = ts.reduce((q, t) => q + t.A, 0) - max.A;
    // (csarnok, tornaterem: egyetlen nagy tér + kis kiszolgálók – ilyenkor a pecsét szerinti terület hiteles, ha egyezik a raszterrel)
    if (max.A > tobbi && max.A > 150 && !/csarnok|terem|műhely|raktár|üzem|tároló|hall/i.test(max.nev)) hiba('GEO_FRAME_AS_ROOM', 'WARNING', 'level', s.nev, `„${max.nev}” (${k1(max.A)} m²) nagyobb, mint a szint többi ${ts.length - 1} helyisége együtt (${k1(tobbi)} m²).`, { max: max.A, tobbi });
  }
  // kifolyt helyiség: a raszteres elárasztás a lap széléig ért (a keret / lapszél mentén nincs fal)
  if (!ellenor) skipped.add('GEO_ROOM_LEAK');
  else for (const l of ellenor.lapok) for (const h of l.helyisegek ?? []) if (h.szivarog) hiba('GEO_ROOM_LEAK', 'HARD_FAIL', 'room', `${l.cim} ${h.kod ?? ''} ${h.nev}`, `A(z) „${h.nev}” helyiség a lap széléig kifolyt (nincs zárt körvonala).`, { lap: l.i });
  // helyiségtáblázat helyiségként: ≥ 4 vékony (≤ 1,2 m magas, ≥ 3× olyan hosszú), egy oszlopba igazított téglalap egy lapon
  {
    const csop = new Map();
    for (const t of terek) {
      const b = bbox(t.poligonok); const rov = Math.min(b.w, b.h), hos = Math.max(b.w, b.h);
      const A = t.poligonok.reduce((q, p) => q + terulet(p), 0);
      if (!(rov <= 1.2 && hos >= 3 * rov && A >= 0.92 * b.w * b.h)) continue;
      const k = `${t.szint}|${t.forras?.lap}|${Math.round(b.x0 * 5)}|${Math.round(b.x1 * 5)}`;
      csop.set(k, [...(csop.get(k) ?? []), t]);
    }
    for (const [k, ts] of csop) if (ts.length >= 4) hiba('GEO_TABLE_AS_ROOMS', 'HARD_FAIL', 'page', k, `${ts.length} egy oszlopba igazított, vékony téglalap „helyiség” (${ts.slice(0, 3).map((t) => t.nev).join(', ')}…) – helyiségtáblázat helyiségnek olvasva.`, { db: ts.length });
  }
  // helyiségek összterülete / a szint födémkörvonala (bruttó alapterület)
  for (const s of szintek) {
    const rooms = futott.filter((t) => t.szint === s.id).reduce((q, t) => q + t.A, 0);
    const pad = (epulet.fodemek ?? []).filter((f) => f.folott === s.id).reduce((q, f) => q + f.poligonok.reduce((r, p) => r + terulet(p), 0), 0);
    const futetlenA = terek.filter((t) => t.szint === s.id && t.kategoria !== 'futott').reduce((q, t) => q + t.A, 0);
    if (!(pad > 0 && rooms > 0)) continue;
    const r = rooms / pad, rOssz = (rooms + futetlenA) / pad;
    if (r > 1.05) hiba('GEO_ROOM_VS_ENVELOPE_AREA', 'HARD_FAIL', 'level', s.nev, `A fűtött helyiségek ${k1(rooms)} m²-e több, mint a szint bruttó alapterülete (${k1(pad)} m², ${k2(r)}) – átfedő vagy kívül eső helyiség.`, { rooms, pad, r });
    // (a fűtetlen terekkel együtt nézve: a födém az épület teljes alapját fedi, a fűtetlen csarnokrész nem hiba)
    else if (rOssz < 0.65) hiba('GEO_ROOM_VS_ENVELOPE_AREA', 'WARNING', 'level', s.nev, `A helyiségek (fűtetlennel együtt ${k1(rooms + futetlenA)} m²) a szint bruttó alapterületének (${k1(pad)} m²) csak ${Math.round(rOssz * 100)} %-a – hiányzó helyiség vagy túl nagy körvonal (szokásos: 80–90 %).`, { rooms, futetlenA, pad, r: rOssz });
  }
  // a hőburok fal nélküli szakaszai (a 3D-modell zártsági ellenőrzése) a külső falhosszhoz képest
  if (!ellenor) skipped.add('GEO_ENVELOPE_GAP');
  else for (const s of szintek) {
    const res = (ellenor.zartsag ?? []).filter((h) => h.fajta === 'fal' && h.szint === s.id).reduce((q, h) => q + h.meret, 0);
    const kulso = (epulet.falak ?? []).filter((f) => f.szint === s.id && f.burok).reduce((q, f) => q + hossz(f), 0);
    if (!kulso || res <= 0) continue;
    const r = res / (kulso + res);
    if (r > 0.25) hiba('GEO_ENVELOPE_GAP', 'HARD_FAIL', 'level', s.nev, `A hőburok ${k1(res)} m-en fal nélkül fut (a körvonal ${Math.round(r * 100)} %-a).`, { res, kulso, r });
    else if (r > 0.05) hiba('GEO_ENVELOPE_GAP', 'WARNING', 'level', s.nev, `A hőburok ${k1(res)} m-en fal nélkül fut (a körvonal ${Math.round(r * 100)} %-a).`, { res, kulso, r });
  }
  // a falszakasznál jóval szélesebb nyílás (a szakaszhatáron átnyúló nyílás – 0,3 m-ig – természetes)
  {
    const fal = new Map((epulet.falak ?? []).map((f) => [f.id, f]));
    const rossz = (epulet.nyilasok ?? []).filter((n) => { const f = fal.get(n.fal); return !f || n.szel > hossz(f) + 0.3; });
    if (rossz.length) hiba('GEO_OPENING_WIDER_THAN_WALL', 'WARNING', 'project', null, `${rossz.length} nyílás szélesebb a falszakaszánál (${rossz.slice(0, 4).map((n) => `${n.id} ${k2(n.szel)} m`).join(', ')}).`, { db: rossz.length });
  }

  // --- B. szöveg és szintek ---------------------------------------------------------------------------------------
  if (!ellenor) { skipped.add('TXT_SPLIT_WORD'); skipped.add('TXT_STAMP_VS_RASTER'); }
  else {
    const cs = ellenor.lapok.filter((l) => l.ekezetCsonk > 0);
    if (cs.length) hiba('TXT_SPLIT_WORD', 'WARNING', 'page', cs.map((l) => l.cim).join(', '), `Egyesítetlen ékezetes szócsonk ${cs.reduce((q, l) => q + l.ekezetCsonk, 0)} helyen (betűkészlet-váltásnál szétvágott szó).`, { db: cs.map((l) => [l.i, l.ekezetCsonk]) });
    for (const l of ellenor.lapok) {
      const tt = /tetőtér|tetoter|padlás/i.test(l.cim ?? '');
      for (const h of l.helyisegek ?? []) {
        const A0 = h.hasznosA ?? h.A, Ar = h.Araszter;
        if (!(A0 > 0) || !(Ar > 0)) continue;
        const d = Ar - A0, r = Math.abs(d) / A0;
        // (tetőtérben a pecsét teljes területe a térdfalon túli részt is tartalmazza – a raszter kisebb lehet)
        if (tt && d < 0) continue;
        if (Ar > 3 * A0 && d > 5) hiba('TXT_STAMP_VS_RASTER', 'HARD_FAIL', 'room', `${l.cim} ${h.kod ?? ''} ${h.nev}`, `A(z) „${h.nev}” rajzolt területe ${k1(Ar)} m², a pecsét ${k1(A0)} m² – a helyiség kifolyt (keret, táblázat, hiányzó fal).`, { A: A0, Araszter: Ar });
        else if (r > 0.25 && Math.abs(d) > 2) hiba('TXT_STAMP_VS_RASTER', 'WARNING', 'room', `${l.cim} ${h.kod ?? ''} ${h.nev}`, `A(z) „${h.nev}” rajzolt területe ${k1(Ar)} m², a pecsét ${k1(A0)} m² (${Math.round(r * 100)} %).`, { A: A0, Araszter: Ar });
      }
    }
  }
  {
    const zs = szintek.map((s) => s.z0).sort((a, b) => a - b);
    for (const z of zs) if (z > 30 || z < -15) hiba('LVL_RANGE', 'HARD_FAIL', 'level', String(z), `Szintmagasság ${z} m – abszolút (mBf) magasság relatív szintjelnek olvasva?`, { z });
    for (let i = 1; i < zs.length; i++) { const d = zs[i] - zs[i - 1]; if (d > 10 || d < 1.8) hiba('LVL_RANGE', 'HARD_FAIL', 'level', `${zs[i - 1]}→${zs[i]}`, `Két szint közti magasság ${k2(d)} m (elvárt 1,8–10 m).`, { d }); }
  }
  if (!ellenor?.metszet) skipped.add('LVL_SECTION_RIDGE');
  else {
    const m = ellenor.metszet.szintek, padlo = m?.padlo ?? [];
    if (m?.gerinc != null) {
      const maxP = Math.max(0, ...padlo);
      // (0 / negatív: nincs gerincjel – lapostető; csak a látható, de lehetetlen érték hiba)
      if (m.gerinc > 25 || (m.gerinc > 0 && m.gerinc <= maxP)) hiba('LVL_SECTION_RIDGE', 'HARD_FAIL', 'project', String(m.gerinc), `A metszet gerincmagassága ${m.gerinc} m (a legfelső padló ${maxP} m) – nem lehet gerinc (abszolút magasság, felirat?).`, { gerinc: m.gerinc, maxP });
    }
    for (const p of padlo) if (p > 30 || p < -15) hiba('LVL_SECTION_RIDGE', 'HARD_FAIL', 'project', String(p), `A metszeten ${p} m-es padlószint – abszolút magasság?`, { p });
  }
  // szintszám: a projekt adatlapja, a metszet és a modell
  {
    const modellDb = szintek.filter((s) => s.id !== 'P').length;
    const metaDb = Number(projekt?.meta?.szintek);
    if (Number.isFinite(metaDb) && metaDb > 0 && metaDb !== modellDb) hiba('LVL_COUNT_MISMATCH', 'WARNING', 'project', null, `Az adatlap ${metaDb} szintet ír, a modellben ${modellDb} föld feletti szint van.`, { metaDb, modellDb });
    const mDb = ellenor?.metszet?.szintek?.szintszam;
    if (mDb && mDb !== modellDb) hiba('LVL_COUNT_MISMATCH', 'WARNING', 'project', null, `A metszet ${mDb} szintet mutat, a modellben ${modellDb} föld feletti szint van.`, { mDb, modellDb });
  }
  // tetőtér / emelet: a metszet szerint a legfelső szint tetőtér (alacsony térdfal), de a modellben teljes emelet – és fordítva
  {
    const felso = [...szintek].sort((a, b) => b.z0 - a.z0)[0];
    const tt = ellenor?.metszet?.tetoter;
    if (!ellenor?.metszet) skipped.add('LVL_ATTIC_AS_FULL_FLOOR');
    else if (felso && tt && tt.terdfal != null && tt.terdfal <= 2 && felso.id !== 'T' && szintek.length >= 2 && Math.abs((tt.padlo ?? -99) - felso.z0) < 0.4)
      hiba('LVL_ATTIC_AS_FULL_FLOOR', 'WARNING', 'level', felso.nev, `A metszet szerint a legfelső szint tetőtér (${k2(tt.terdfal)} m-es térdfal, ${tt.hajlas}°), a modellben „${felso.nev}”.`, { terdfal: tt.terdfal });
    if (felso?.id === 'T' && !(epulet.tetok ?? []).length && !(epulet.magasteto && Object.keys(epulet.magasteto).length))
      hiba('LVL_ATTIC_AS_FULL_FLOOR', 'WARNING', 'level', felso.nev, 'A legfelső szint tetőtér, de a modellben nincs ferde tető.', {});
  }

  // --- C. energetikai józan ész ------------------------------------------------------------------------------------
  const fel = projekt?.feluletek ?? [];
  const nyA = (epulet.nyilasok ?? []).filter((n) => n.burok).reduce((q, n) => q + n.szel * n.mag, 0);
  const homl = fel.filter((f) => f.hatar === 'kulso' && f.fajta === 'opak' && f.hajlasszog === 90 && !f.talajFal).reduce((q, f) => q + (f.A ?? 0), 0);
  if (!projekt) { skipped.add('ENE_AV_RATIO'); skipped.add('ENE_FACADE_VS_WALLS'); skipped.add('ENE_GLAZING_RATIO'); }
  else {
    // A/V: a lehűlő felület a felületlistából, a térfogat a fűtött helyiségekből bruttósítva (szintmagasság × 1,1)
    // (a falhoz kötött nyílászáró a bruttó falfelületben benne van)
    const A = fel.filter((f) => f.fajta !== 'nyilaszaro').reduce((q, f) => q + (f.A ?? 0), 0);
    const V = futott.reduce((q, t) => q + t.A * (szint.get(t.szint)?.h ?? 3) * 1.1, 0);
    if (V > 0) {
      const av = A / V;
      if (av < 0.15 || av > 2.0) hiba('ENE_AV_RATIO', 'HARD_FAIL', 'project', null, `A/V = ${k2(av)} (A ${Math.round(A)} m², V ≈ ${Math.round(V)} m³) – fizikailag valószínűtlen.`, { A, V, av });
      else if (av < 0.25 || av > 1.5) hiba('ENE_AV_RATIO', 'WARNING', 'project', null, `A/V = ${k2(av)} (A ${Math.round(A)} m², V ≈ ${Math.round(V)} m³) – szokatlan.`, { A, V, av });
    }
    // homlokzat: a felületlista függőleges külső falai (bruttó: a falhoz kötött nyílászárót a számítás vonja le – modell.ts
    // Felulet.A) vs. a modell burokfalai × szintmagasság
    const ref = (epulet.falak ?? []).filter((f) => f.burok && szint.has(f.szint) && f.szint !== 'P').reduce((q, f) => q + hossz(f) * szint.get(f.szint).h, 0);
    if (ref > 0 && homl > 0) {
      const r = homl / ref;
      if (r > 1.15) hiba('ENE_FACADE_VS_WALLS', 'WARNING', 'project', null, `A homlokzati felület (bruttó ${Math.round(homl)} m²) ${Math.round(r * 100)} %-a a burokfalak hossz × szintmagasság értékének (${Math.round(ref)} m²) – túlbecslés, vagy a szintmagasság alacsony (csarnok?).`, { homl, nyA, ref, r });
      // (tetőtérnél a térdfal és az oromfal jóval a teljes szintmagasság alatt: ott az alsó határ lazább)
      else if (r < (szint.has('T') ? 0.45 : 0.6)) hiba('ENE_FACADE_VS_WALLS', 'WARNING', 'project', null, `A homlokzati felület (bruttó ${Math.round(homl)} m²) csak ${Math.round(r * 100)} %-a a burokfalak hossz × szintmagasság értékének (${Math.round(ref)} m²).`, { homl, nyA, ref, r });
    }
    if (homl > 0) {
      const g = nyA / homl;
      if (g === 0 || g > 0.55) hiba('ENE_GLAZING_RATIO', 'WARNING', 'project', null, `Üvegezési arány ${Math.round(g * 100)} % (nyílás ${Math.round(nyA)} m², bruttó homlokzat ${Math.round(homl)} m²).`, { g });
    }
  }

  return { hardFails: v.filter((x) => x.severity === 'HARD_FAIL').length, warnings: v.filter((x) => x.severity === 'WARNING').length, skipped: [...skipped], violations: v };
}
