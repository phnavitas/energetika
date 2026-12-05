// A terv-meres.mjs kimeneteinek ellenőrzése: invariánsok (invarians.mjs) és – ha van – aranyadat (arany.mjs).
// Használat: node tools/tervteszt/ellenoriz.mjs <kimenet-mappa> [--arany <golden-mappa>] [--elozo <metrics_summary.json>]
// Kimenet: tervenként <ki>_invarians.json, a mappában metrics_summary.json, a konzolon összesítő táblázat.
// Kilépési kód: 1, ha az előző összesítéshez képest nőtt a HARD_FAIL-es tervek vagy az aranyadat-hibák száma (élesítési kapu).
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { checkInvariants } from './invarians.mjs';
import { evaluateAgainstGolden } from './arany.mjs';

const args = process.argv.slice(2);
const dir = args[0];
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const aranyDir = opt('--arany'), elozoF = opt('--elozo');
if (!dir) { console.error('Használat: node ellenoriz.mjs <kimenet-mappa> [--arany <mappa>] [--elozo <metrics_summary.json>]'); process.exit(2); }
const olv = (f) => { try { const x = JSON.parse(fs.readFileSync(f, 'utf8')); return x ?? null; } catch { return null; } };

const tervek = fs.readdirSync(dir).filter((f) => f.endsWith('_epulet.json')).map((f) => f.slice(0, -'_epulet.json'.length)).sort();
const sorok = [];
for (const n of tervek) {
  const projekt = olv(path.join(dir, `${n}.json`)), epulet = olv(path.join(dir, `${n}_epulet.json`)), ellenor = olv(path.join(dir, `${n}_ellenor.json`));
  const inv = checkInvariants({ projekt, epulet, ellenor });
  const arany = aranyDir ? evaluateAgainstGolden({ projekt, epulet, ellenor }, olv(path.join(aranyDir, `${n}.json`))) : { status: 'NO_GOLDEN', tier: 0, failures: [], metrics: {} };
  fs.writeFileSync(path.join(dir, `${n}_invarians.json`), JSON.stringify({ invariants: inv, golden: arany }, null, 2));
  sorok.push({ n, inv, arany });
}

let commit = ''; try { commit = execSync('git rev-parse --short HEAD', { cwd: path.dirname(new URL(import.meta.url).pathname) }).toString().trim(); } catch { /* */ }
const gyak = new Map();
for (const s of sorok) for (const r of new Set(s.inv.violations.map((x) => x.ruleId))) gyak.set(r, (gyak.get(r) ?? 0) + 1);
const lef = sorok.filter((s) => s.arany.status !== 'NO_GOLDEN');
const atl = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);
const osszes = {
  commit, datum: new Date().toISOString(), tervek: sorok.length,
  passRate: sorok.length ? Math.round((sorok.filter((s) => !s.inv.hardFails).length / sorok.length) * 1000) / 1000 : null,
  hardFailTervek: sorok.filter((s) => s.inv.hardFails).map((s) => s.n),
  atlagWarning: atl(sorok.map((s) => s.inv.warnings)),
  leggyakoribb: [...gyak].sort((a, b) => b[1] - a[1]).slice(0, 5),
  goldenCoverage: { tier1: lef.filter((s) => s.arany.tier >= 1).length, tier2: lef.filter((s) => s.arany.tier >= 2).length, tier3: lef.filter((s) => s.arany.tier >= 3).length },
  goldenPassRate: lef.length ? Math.round((lef.filter((s) => s.arany.status === 'PASS').length / lef.length) * 1000) / 1000 : null,
  goldenFail: lef.filter((s) => s.arany.status === 'FAIL').map((s) => s.n),
  avgHeatedAreaErrorPct: atl(lef.map((s) => s.arany.metrics.heatedAreaErrorPct).filter((x) => x != null)),
  avgFacadeAreaErrorPct: atl(lef.map((s) => s.arany.metrics.facadeAreaErrorPct).filter((x) => x != null)),
  avgRoomF1: atl(lef.map((s) => s.arany.metrics.roomF1).filter((x) => x != null)),
  terv: Object.fromEntries(sorok.map((s) => [s.n, { hard: s.inv.hardFails, warn: s.inv.warnings, szabalyok: [...new Set(s.inv.violations.map((x) => x.ruleId))], arany: s.arany.status, tier: s.arany.tier }])),
};
fs.writeFileSync(path.join(dir, 'metrics_summary.json'), JSON.stringify(osszes, null, 2));

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(`${pad('terv', 28)} ${pad('HARD', 5)} ${pad('WARN', 5)} ${pad('arany', 16)} fő szabályok`);
for (const s of sorok) {
  const ar = s.arany.status === 'NO_GOLDEN' ? '–' : `T${s.arany.tier} ${s.arany.status}${s.arany.status === 'FAIL' ? ` (${[...new Set(s.arany.failures.map((f) => f.blokk))].join(',')})` : ''}`;
  console.log(`${pad(s.n, 28)} ${pad(s.inv.hardFails, 5)} ${pad(s.inv.warnings, 5)} ${pad(ar, 16)} ${[...new Set(s.inv.violations.map((x) => x.ruleId))].join(' ')}`);
  for (const x of s.inv.violations.filter((q) => q.severity === 'HARD_FAIL')) console.log(`    ✗ ${x.ruleId} ${x.entityId ?? ''}: ${x.message}`);
  for (const f of s.arany.failures) console.log(`    ☆ ${f.blokk}/${f.mezo}: elvárt ${f.elvart}, mért ${f.mert}${f.elteres != null ? ` (${f.elteres})` : ''}`);
}
console.log(`\nHARD_FAIL nélküli tervek: ${Math.round((osszes.passRate ?? 0) * 100)} % · átl. figyelmeztetés ${osszes.atlagWarning} · aranyadat T1/T2/T3: ${osszes.goldenCoverage.tier1}/${osszes.goldenCoverage.tier2}/${osszes.goldenCoverage.tier3}, PASS ${osszes.goldenPassRate == null ? '–' : `${Math.round(osszes.goldenPassRate * 100)} %`}`);

// élesítési kapu: az előzőhöz képest új HARD_FAIL-es vagy új arany-FAIL-es terv
if (elozoF) {
  const e = olv(elozoF);
  if (e) {
    const ujHard = osszes.hardFailTervek.filter((n) => !e.hardFailTervek?.includes(n) && e.terv?.[n]);
    const ujArany = osszes.goldenFail.filter((n) => !e.goldenFail?.includes(n));
    if (ujHard.length || ujArany.length) { console.log(`\nROMLÁS – új HARD_FAIL: ${ujHard.join(', ') || '–'} · új arany-FAIL: ${ujArany.join(', ') || '–'}`); process.exit(1); }
    console.log('\nNincs új HARD_FAIL és arany-FAIL az előző összesítéshez képest.');
  }
}
