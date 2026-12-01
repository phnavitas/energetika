/**
 * A Határolás lépésben: benapozásvizsgálat – a környező épületek, terep, növényzet és egyéb tárgyak homlokzatonként, a szintek
 * magassága, és az eredmény (árnyékoltsági tényező, a szoláris nyereség csökkenése) homlokzatonként, vázlatos metszettel.
 * A nyílászárónkénti előtető / oldalfal a nyílászáró sorának árnyékolás-oszlopában (◔) adható meg.
 */
import { klima } from '@mag/index';
import type { Tajolas } from '@mag/tablak/klima';
import { Mezo, Szam, Szoveg, Valaszto, sz } from '../ui';
import { ujId, nyilasArnyek, nyilasNapnyereseg, nyilaszaroAdatok, type Felulet, type Projekt } from '../modell';
import { OBJEKTUM_TIPUSOK, nyilasSzintek, szintPadlok, targyHatasok, uvegAlja, type BenapozasModszer, type KornyezetiObjektum, type ObjektumTipus } from '../benapozas';

type Modosit = (fn: (p: Projekt) => void) => void;
const TIPUS_OPC = (Object.keys(OBJEKTUM_TIPUSOK) as ObjektumTipus[]).map((t) => ({ ertek: t, nev: OBJEKTUM_TIPUSOK[t].nev }));
const FUT = [0, 1, 2, 3, 9, 10, 11], NYAR = [4, 5, 6, 7, 8];
const HO = ['jan', 'feb', 'márc', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szept', 'okt', 'nov', 'dec'];

export function BenapozasSzakasz({ p, modosit }: { p: Projekt; modosit: Modosit }) {
  const obj = p.benapozas?.objektumok ?? [];
  const padlok = szintPadlok(p);
  const ablakok = p.feluletek.filter((f) => f.fajta === 'nyilaszaro' && f.hatar === 'kulso');
  const tajolasok = klima.TAJOLASOK.filter((t) => ablakok.some((f) => f.tajolas === t));
  const mo = (id: string, fn: (o: KornyezetiObjektum) => void) => modosit((q) => { const o = q.benapozas?.objektumok.find((x) => x.id === id); if (o) fn(o); });
  const ujTargy = () => modosit((q) => {
    q.benapozas ??= { objektumok: [] };
    q.benapozas.objektumok.push({ id: ujId(), nev: `Szemközti épület ${q.benapozas.objektumok.length + 1}`, tipus: 'epulet', tajolasok: tajolasok.includes('D') ? ['D'] : tajolasok.slice(0, 1), tavolsag: 10, magassag: 8 });
  });
  const szintSor = [...padlok.entries()].sort((a, b) => a[1].z - b[1].z);
  // árnyékolás nélküli összehasonlításhoz: a környező tárgyak, a kézi szögek és az előtetők nélkül
  const pNelkul: Projekt = { ...p, benapozas: undefined };
  const csupasz = (f: Felulet): Felulet => ({ ...f, arnyekvetok: undefined, benapozas: undefined, arnyekolas: undefined });
  const pontos = p.benapozas?.modszer === 'pontos';
  const modszer = (m: BenapozasModszer) => modosit((q) => { q.benapozas ??= { objektumok: [] }; if (m === 'pontos') q.benapozas.modszer = m; else delete q.benapozas.modszer; });

  return (
    <section class="szakasz">
      <h2>Benapozás – környező árnyékvetők</h2>
      <p class="halk">A szemközti és szomszédos épületek, a terep, a fák és egyéb tárgyak árnyékoló hatása a nyílászárók szoláris nyereségére (9/2023 ÉKM 1. függ. 6.25: F<sub>árny</sub> = F<sub>h</sub>·F<sub>v</sub>·F<sub>f</sub>, a 2. függ. 1.3. pont táblázataival). A horizontszög nyílászárónként: arctg((a tárgy magassága − az üvegalj magassága) / a távolság). A növényzet a lombozat havi áteresztésével számít (lombhullató fa télen jobban átengedi a napot); a nem teljes szélességű tárgy (egy fa, keskeny épület) a nyílászáró előtti látómezőnek csak egy részét takarja. Az előtető, az erkélylemez és az oldalfal nyílászárónként, a nyílászárók táblázatának árnyékolás-oszlopában (◔) adható meg.</p>
      <div class="gombsor" style="justify-content:flex-start;align-items:center;gap:10px;margin:6px 0 10px">
        <span>Módszer:</span>
        <div class="kapcsolo-par" role="group" aria-label="Benapozás módszere">
          <button class={`gomb kis-gomb${!pontos ? ' aktiv-gomb' : ' halk-gomb semleges'}`} aria-pressed={!pontos} onClick={() => modszer('egyszerusitett')}>Egyszerűsített (6.25 táblázatai)</button>
          <button class={`gomb kis-gomb${pontos ? ' aktiv-gomb' : ' halk-gomb semleges'}`} aria-pressed={pontos} onClick={() => modszer('pontos')}>Pontos (napmozgás)</button>
        </div>
        <span class="halkabb" style="flex:1;min-width:260px">{pontos
          ? `A nap havi pályája (${sz(p.meta.koordinata?.lat ?? 47.5, 1)}° É${p.meta.koordinata ? '' : ', alapérték – a helyszín koordinátája az Épület lépésben'}), az üvegfelület 9 pontjából sugárkövetés a tárgyakig; a direkt és a szórt sugárzás külön (a havi jellemző szórt hányaddal), a talajról visszavert árnyékolatlan. A 6.2.5 pontos módszere (MSZ EN ISO 52016-1 szerinti többdimenziós vizsgálat). A tárgyak és a nyílászárók oldalirányú helye is számít; a 6.25 táblázatainál jellemzően erősebb árnyékolást ad.`
          : 'A 2. függ. 1.3. táblázatai a horizont-, előtető- és oldalfalszögből; a tárgyak oldalirányú helyét nem veszi figyelembe.'}</span>
      </div>

      <div class="tabla-gorgeto">
        <table class="tabla benapozas-tabla">
          <thead><tr><th>Megnevezés</th><th>Típus</th><th>Melyik homlokzat előtt</th><th class="szam">Távolság, m</th><th class="szam">Magasság, m</th><th class="szam">Szélesség, m</th>{pontos && <><th class="szam" title="A tárgy közepe a homlokzat közepéhez képest – a homlokzattal szemben állva jobbra +">Eltolás, m</th><th class="szam" title="Épület, egyéb: mélység a homlokzatra merőlegesen · fa: a lombkorona alja a terep felett">Mélység / korona alja, m</th></>}<th /></tr></thead>
          <tbody>
            {obj.map((o) => (
              <tr>
                <td style="min-width:140px"><Szoveg ertek={o.nev} valt={(v) => mo(o.id, (x) => { x.nev = v; })} /></td>
                <td style="min-width:150px"><Valaszto cimke="Típus" ertek={o.tipus} opciok={TIPUS_OPC} valt={(v) => mo(o.id, (x) => { x.tipus = v; })} /></td>
                <td><span class="taj-valaszto" role="group" aria-label="Homlokzatok">{klima.TAJOLASOK.map((t) => {
                  const be = o.tajolasok.includes(t);
                  return <button class={`taj-gomb${be ? ' be' : ''}${tajolasok.includes(t) ? '' : ' nincs'}`} aria-pressed={be} title={tajolasok.includes(t) ? `${t} homlokzat` : `${t} – ilyen tájolású nyílászáró nincs`} onClick={() => mo(o.id, (x) => { x.tajolasok = be ? x.tajolasok.filter((y) => y !== t) : [...x.tajolasok, t]; })}>{t}</button>;
                })}</span></td>
                <td class="szam" style="width:96px"><Szam cimke="Távolság a homlokzattól" ertek={o.tavolsag} egyseg="m" valt={(v) => mo(o.id, (x) => { x.tavolsag = Math.max(0.1, v); })} /></td>
                <td class="szam" style="width:96px"><Szam cimke="Magasság a terep felett" ertek={o.magassag} egyseg="m" valt={(v) => mo(o.id, (x) => { x.magassag = Math.max(0, v); })} /></td>
                <td class="szam" style="width:110px" title="0 = a homlokzat teljes szélességében (pl. összefüggő szemközti beépítés)"><Szam cimke="Szélesség" ertek={o.szelesseg ?? 0} egyseg="m" valt={(v) => mo(o.id, (x) => { if (v > 0) x.szelesseg = v; else delete x.szelesseg; })} />{!o.szelesseg && <span class="halkabb" style="font-size:12px"> teljes</span>}</td>
                {pontos && <>
                  <td class="szam" style="width:96px"><Szam cimke="Oldalirányú eltolás" ertek={o.eltolas ?? 0} egyseg="m" valt={(v) => mo(o.id, (x) => { if (v) x.eltolas = v; else delete x.eltolas; })} /></td>
                  <td class="szam" style="width:110px">{o.tipus === 'lombhullato' || o.tipus === 'orokzold'
                    ? <Szam cimke="Lombkorona alja" ertek={Math.round((o.koronaAlja ?? o.magassag * 0.35) * 100) / 100} egyseg="m" valt={(v) => mo(o.id, (x) => { x.koronaAlja = Math.max(0, v); })} />
                    : o.tipus === 'terep' ? <span class="halkabb">–</span>
                    : <Szam cimke="Mélység" ertek={o.melyseg ?? (o.tipus === 'epulet' ? 10 : 0.3)} egyseg="m" valt={(v) => mo(o.id, (x) => { x.melyseg = Math.max(0.05, v); })} />}</td>
                </>}
                <td><button class="gomb kis-gomb halk-gomb semleges" aria-label="Törlés" onClick={() => modosit((q) => { q.benapozas!.objektumok = q.benapozas!.objektumok.filter((x) => x.id !== o.id); })}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div class="gombsor" style="margin:8px 0;justify-content:flex-start">
        <button class="gomb" onClick={ujTargy} disabled={!tajolasok.length} title={tajolasok.length ? undefined : 'Előbb vegyél fel tájolt külső nyílászárót'}>Árnyékvető tárgy hozzáadása</button>
      </div>

      {obj.length > 0 && <>
        <details class="osszecsukhato" style="margin:6px 0 10px">
          <summary>Szintek magassága (a nyílászárók üvegaljához): {szintSor.length ? szintSor.map(([n, v]) => `${n} ${sz(v.z, 2)} m`).join(' · ') : `földszint ${sz(p.benapozas?.fszPadlo ?? 0.3, 2)} m`}</summary>
          <div class="gombsor" style="align-items:flex-end;gap:12px;flex-wrap:wrap;margin-top:6px">
            <Mezo rovid cim="Földszinti padló a terep felett" sugo="a többi szint ebből és a belmagasságokból (+0,35 m födém)"><Szam ertek={p.benapozas?.fszPadlo ?? 0.3} egyseg="m" valt={(v) => modosit((q) => { q.benapozas!.fszPadlo = v; })} /></Mezo>
            {szintSor.map(([n, v]) => (
              <Mezo rovid cim={n} sugo={v.becsult ? 'becsült' : 'kézi'}><Szam ertek={Math.round(v.z * 100) / 100} egyseg="m" valt={(x) => modosit((q) => { (q.benapozas!.szintPadlo ??= {})[n] = x; })} />{!v.becsult && <button class="link-gomb" onClick={() => modosit((q) => { delete q.benapozas!.szintPadlo?.[n]; })}>becsült</button>}</Mezo>
            ))}
          </div>
        </details>

        <h3>Eredmény homlokzatonként</h3>
        <div class="benapozas-homlokzatok">
          {tajolasok.map((t) => {
            const fk = ablakok.filter((f) => f.tajolas === t);
            let Au = 0, Ff = 0, Fn = 0, q = 0, q0 = 0;
            for (const f of fk) {
              const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); if (!n) continue;
              const a = nyilaszaroAdatok(n).Au * (f.darab ?? 1), A = nyilasArnyek(f, p);
              Au += a; Ff += a * (A ? FUT.reduce((s, m) => s + A.F[m]!, 0) / FUT.length : 1); Fn += a * (A ? NYAR.reduce((s, m) => s + A.FH[m]!, 0) / NYAR.length : 1);
              q += nyilasNapnyereseg(p, f)?.ideny ?? 0; q0 += nyilasNapnyereseg(pNelkul, csupasz(f))?.ideny ?? 0;
            }
            const ottObj = obj.filter((o) => o.tajolasok.includes(t));
            return (
              <div class="kartya benapozas-kartya">
                <h4>{t} homlokzat <span class="halkabb">· {fk.reduce((s, f) => s + (f.darab ?? 1), 0)} db nyílászáró, Au = {sz(Au, 1)} m²</span></h4>
                {ottObj.length ? <HomlokzatMetszet p={p} t={t} ablakok={fk} obj={ottObj} /> : <p class="halkabb">E homlokzat előtt nincs megadott árnyékvető tárgy.</p>}
                {pontos && ottObj.length > 0 && <Felulnezet p={p} ablakok={fk} obj={ottObj} />}
                {(() => {
                  // havi F (Au-val súlyozva) – a hónapok szerinti eloszlás ellenőrzéséhez
                  const havi = Array.from({ length: 12 }, (_, m) => { let s2 = 0, a2 = 0; for (const f of fk) { const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); if (!n) continue; const au = nyilaszaroAdatok(n).Au * (f.darab ?? 1); s2 += au * (nyilasArnyek(f, p)?.F[m] ?? 1); a2 += au; } return a2 ? s2 / a2 : 1; });
                  return havi.some((x) => x < 0.995) ? <table class="havi-f"><tbody><tr>{HO.map((h) => <th>{h}</th>)}</tr><tr>{havi.map((x, m) => <td class={FUT.includes(m) ? 'fut' : ''}>{sz(x, 2)}</td>)}</tr></tbody></table> : null;
                })()}
                <p>F<sub>árny</sub> fűtési idényben <strong>{sz(Au ? Ff / Au : 1, 2)}</strong>, nyáron <strong>{sz(Au ? Fn / Au : 1, 2)}</strong> · a fűtési idény napnyeresége {sz(q, 0)} kWh{q0 > q + 0.5 ? <span class="halkabb"> (árnyékolás nélkül {sz(q0, 0)} kWh, −{sz((1 - q / q0) * 100, 0)}%)</span> : ''}</p>
              </div>
            );
          })}
        </div>
      </>}
    </section>
  );
}

/** Vázlatos metszet a homlokzatra merőlegesen: a homlokzat, a nyílászárók üvegalja szintenként, a tárgyak és a takarási szögek. */
function HomlokzatMetszet({ p, t, ablakok, obj }: { p: Projekt; t: Tajolas; ablakok: Felulet[]; obj: KornyezetiObjektum[] }) {
  const padlok = szintPadlok(p);
  const zk = new Map<number, string>();
  for (const f of ablakok) for (const szn of nyilasSzintek(p, f)) { const z = Math.round(uvegAlja(p, f, szn, padlok).z * 100) / 100; zk.set(z, szn ?? 'földszint'); }
  const zs = [...zk.keys()].sort((a, b) => a - b);
  const W = 520, H = 170, bal = 46, lent = 22, fent = 12;
  const dMax = Math.max(12, ...obj.map((o) => o.tavolsag + Math.min(8, (o.szelesseg ?? 8) / 2) + 2));
  const hMax = Math.max(6, ...obj.map((o) => o.magassag), ...zs.map((z) => z + 2)) * 1.1;
  const k = Math.min((W - bal - 10) / dMax, (H - lent - fent) / hMax);
  const X = (d: number) => bal + d * k, Y = (h: number) => H - lent - h * k;
  const epTeteje = Math.max(...zs, 0) + 2.2;
  const zMin = zs[0] ?? 1;
  return (
    <svg class="benapozas-metszet" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${t} homlokzat – árnyékvetők metszetben`}>
      <line x1={10} x2={W - 4} y1={Y(0)} y2={Y(0)} stroke="var(--tus-3)" stroke-width="1" />
      <rect x={bal - 26} y={Y(epTeteje)} width={26} height={epTeteje * k} fill="var(--papir)" stroke="var(--tus-2)" stroke-width="1" />
      {zs.map((z) => <g><line x1={bal} x2={bal} y1={Y(z)} y2={Y(z + 1.4)} stroke="var(--hideg)" stroke-width="3" /><text x={bal - 30} y={Y(z) + 3} font-size="9" text-anchor="end" fill="var(--tus-3)">{sz(z, 1)}</text></g>)}
      {obj.map((o) => {
        const x = X(o.tavolsag), h = o.magassag;
        const fa = o.tipus === 'lombhullato' || o.tipus === 'orokzold';
        const szog = targyHatasok({ ...p, benapozas: { ...p.benapozas!, objektumok: [o] } }, { ...ablakok[0]!, tajolas: t }, zMin)[0]?.szog;
        return (
          <g>
            {fa ? <>
              <line x1={x} x2={x} y1={Y(0)} y2={Y(h * 0.35)} stroke="#7a5a3a" stroke-width="2" />
              <ellipse cx={x} cy={Y(h * 0.68)} rx={Math.max(6, ((o.szelesseg ?? 6) / 2) * k)} ry={h * 0.33 * k} fill={o.tipus === 'orokzold' ? '#5f8f5a' : '#9cc58a'} fill-opacity="0.55" stroke="#4d7a46" stroke-width="0.8" />
            </> : o.tipus === 'terep'
              ? <polygon points={`${X(Math.max(0, o.tavolsag - h))},${Y(0)} ${x},${Y(h)} ${X(o.tavolsag + 4)},${Y(h)} ${X(o.tavolsag + 4)},${Y(0)}`} fill="#d8cfb8" stroke="#a5987a" stroke-width="0.8" />
              : <rect x={x} y={Y(h)} width={(o.tipus === 'epulet' ? 6 : 0.4) * k} height={h * k} fill={o.tipus === 'epulet' ? '#d9dee0' : '#bfc6c8'} stroke="var(--tus-2)" stroke-width="0.8" />}
            {szog !== undefined && <>
              <line x1={X(0)} y1={Y(zMin)} x2={x} y2={Y(h)} stroke="var(--hiba)" stroke-width="0.8" stroke-dasharray="3 2" />
              <text x={x + 3} y={Y(h) - 3} font-size="10" fill="var(--hiba)">{sz(szog, 0)}°</text>
            </>}
            <text x={x} y={H - 6} font-size="9" text-anchor="middle" fill="var(--tus-3)">{sz(o.tavolsag, 1)} m</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Felülnézet (pontos módszer): a homlokzat vonala, a nyílászárók helye rajta, a tárgyak alaprajzi helye. */
function Felulnezet({ p, ablakok, obj }: { p: Projekt; ablakok: Felulet[]; obj: KornyezetiObjektum[] }) {
  const W = 520, H = 150;
  const xs = [...ablakok.map((f) => f.benapozas?.hely ?? 0), ...obj.flatMap((o) => (o.szelesseg ? [(o.eltolas ?? 0) - o.szelesseg / 2, (o.eltolas ?? 0) + o.szelesseg / 2] : [o.eltolas ?? 0]))];
  const xMax = Math.max(8, ...xs.map((x) => Math.abs(x))) * 1.15;
  const yMax = Math.max(8, ...obj.map((o) => o.tavolsag + (o.tipus === 'lombhullato' || o.tipus === 'orokzold' ? (o.szelesseg ?? 3) / 2 : Math.min(12, o.melyseg ?? (o.tipus === 'epulet' ? 10 : 0.3))))) * 1.08;
  const k = Math.min((W - 20) / (2 * xMax), (H - 22) / yMax);
  const X = (x: number) => W / 2 + x * k, Y = (y: number) => H - 14 - y * k;
  return (
    <svg class="benapozas-metszet" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Felülnézet: a nyílászárók és a tárgyak helye">
      <rect x={0} y={Y(0)} width={W} height={10} fill="var(--papir)" stroke="var(--tus-2)" stroke-width="1" />
      <text x={4} y={10} font-size="9" fill="var(--tus-3)">felülnézet – lent a homlokzat, kifelé felfelé</text>
      {ablakok.map((f) => { const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); const w = (n?.szelesseg ?? 1.2) * k; const x = X(f.benapozas?.hely ?? 0); return <rect x={x - w / 2} y={Y(0) - 2} width={w} height={4} fill="var(--hideg)" />; })}
      {obj.map((o) => {
        const e = o.eltolas ?? 0;
        if (o.tipus === 'lombhullato' || o.tipus === 'orokzold') {
          return o.szelesseg ? <circle cx={X(e)} cy={Y(o.tavolsag)} r={(o.szelesseg / 2) * k} fill={o.tipus === 'orokzold' ? '#5f8f5a' : '#9cc58a'} fill-opacity="0.55" stroke="#4d7a46" stroke-width="0.8" />
            : <rect x={0} y={Y(o.tavolsag + 1.5)} width={W} height={3 * k} fill="#9cc58a" fill-opacity="0.45" />;
        }
        const w = o.szelesseg ? o.szelesseg * k : W, d = Math.min(12, o.melyseg ?? (o.tipus === 'epulet' ? 10 : o.tipus === 'terep' ? 12 : 0.3)) * k;
        return <g><rect x={o.szelesseg ? X(e) - w / 2 : 0} y={Y(o.tavolsag) - d} width={w} height={Math.max(1.5, d)} fill={o.tipus === 'terep' ? '#d8cfb8' : '#d9dee0'} stroke="var(--tus-2)" stroke-width="0.8" /><text x={o.szelesseg ? X(e) : W / 2} y={Y(o.tavolsag) - d / 2 + 3} font-size="9" text-anchor="middle" fill="var(--tus-2)">{o.nev}</text></g>;
      })}
    </svg>
  );
}
