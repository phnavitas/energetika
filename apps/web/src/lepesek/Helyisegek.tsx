import { epuletfizika } from '@mag/index';
import { Mezo, Szam, Szoveg, Valaszto, sz } from '../ui';
import { ujId, type Projekt, type HelyisegKategoria } from '../modell';

type Modosit = (fn: (p: Projekt) => void) => void;

const KATEGORIAK: { ertek: HelyisegKategoria; nev: string }[] = [
  { ertek: 'kondicionalt', nev: 'Fűtött (lakószoba, fürdő, WC, közlekedő, előtér)' },
  { ertek: 'erosen_kapcsolt', nev: 'Lakótéren belüli fűtetlen (kamra, tároló, gardrób)' },
  { ertek: 'gyengen_kapcsolt', nev: 'Fűtetlen tér (garázs, padlás, pince, külső tároló)' },
];

import { kategoriaJavaslat } from '../terv/kategoria';
export { kategoriaJavaslat };

export function HelyisegekLepes({ p, modosit }: { p: Projekt; modosit: Modosit }) {
  const futott = p.helyisegek.filter((h) => h.kategoria !== 'gyengen_kapcsolt');
  const AN = futott.reduce((s, h) => s + h.A, 0);
  const V = futott.reduce((s, h) => s + h.A * h.h, 0);
  const uj = () => modosit((q) => { const u = q.helyisegek.at(-1); q.helyisegek.push({ id: ujId(), nev: '', kategoria: 'kondicionalt', A: 0, h: u?.h ?? 2.7, ...(u?.szint ? { szint: u.szint } : {}) }); });
  // szintenként állítható belmagasság (Balázs, 2026-11-30: „helyiségek magassága szintenként is állítható legyen”)
  const szintNevek = [...new Set([...p.helyisegek.map((h) => h.szint).filter((x): x is string => !!x), 'Pince', 'Földszint', '1. emelet', '2. emelet', 'Tetőtér'])];
  /** A szint (vagy az összes helyiség) belmagassága: közös érték, ha mindegyiké azonos, különben undefined („vegyes”). */
  const kozosH = (l: { h: Projekt['helyisegek'][number] }[]) => (l.length && l.every(({ h }) => Math.abs(h.h - l[0]!.h.h) < 1e-9) ? l[0]!.h.h : undefined);
  const szintFej = (cim: string, alcim: string, lista: { h: Projekt['helyisegek'][number]; i: number }[], An: number) => {
    const kh = kozosH(lista);
    const Vsz = lista.filter(({ h }) => h.kategoria !== 'gyengen_kapcsolt').reduce((s0, { h }) => s0 + h.A * h.h, 0);
    return (
      <tr class="csoport-fej">
        <td colSpan={3}><strong>{cim}</strong> <span class="halkabb">{alcim}</span></td>
        <td class="szam"><strong>{sz(An, 2)} m²</strong></td>
        <td title={`${cim}: a belmagasság az összes helyiségre (${lista.length} db)`}>
          <Szam cimke={`${cim} belmagassága`} ertek={kh} egyseg="m" min={0.5} kilepeskor valt={(v) => modosit((q) => { for (const { i } of lista) q.helyisegek[i]!.h = v; })} />
          {kh === undefined && <span class="halkabb szint-vegyes">vegyes – írd be, és mind ez lesz</span>}
        </td>
        <td class="szam"><strong>{sz(Vsz, 1)} m³</strong></td>
        <td></td>
      </tr>
    );
  };

  return (
    <>
      <section class="szakasz">
        <h2>Helyiségek</h2>
        <p class="halk">A hasznos alapterület és a fűtött térfogat a helyiségekből adódik. Az 5.1. táblázat szerint a lakótéren belüli fűtetlen helyiségek (kamra, tároló) beleszámítanak, a fűtetlen terek (garázs, padlás, pince) nem: ezek a határolásnál fűtetlen térként (b tényezővel) jelennek meg. A besorolást a program a névből javasolja.</p>
        <div class="tabla-gorgeto">
          <table class="tabla">
            <thead><tr><th>Helyiség</th><th title="A szint (pl. Földszint, 1. emelet): a helyiségek szintenként csoportosulnak, a szint sorában a belmagasság egyszerre állítható">Szint</th><th>Besorolás</th><th class="szam">Alapterület</th><th class="szam">Belmagasság</th><th class="szam">Térfogat</th><th></th></tr></thead>
            <tbody>
              {(() => {
                // tervből átvett helyiségek: szintenként, azon belül lakásonként csoportosítva, részösszegekkel
                const csoportos = p.helyisegek.some((h) => h.szint || h.egyseg);
                const sor = (h: Projekt['helyisegek'][number], i: number) => (
                <tr>
                  <td style="min-width:180px;width:30%"><Szoveg ertek={h.nev} hely="pl. Nappali" valt={(v) => modosit((q) => { const x = q.helyisegek[i]!; const regi = kategoriaJavaslat(x.nev); x.nev = v; const uj = kategoriaJavaslat(v); if (uj && (!x.nev || regi === x.kategoria || !regi)) x.kategoria = uj; })} /></td>
                  <td class="t-szint"><input type="text" list="helyiseg-szintek" aria-label="Szint" value={h.szint ?? ''} placeholder="–" onChange={(e) => { const v = (e.target as HTMLInputElement).value.trim(); modosit((q) => { const x = q.helyisegek[i]!; if (v) x.szint = v; else delete x.szint; }); }} /></td>
                  <td class="t-valaszto t-szeles"><Valaszto cimke="Besorolás" ertek={h.kategoria} valt={(v) => modosit((q) => { q.helyisegek[i]!.kategoria = v; })} opciok={KATEGORIAK} /></td>
                  <td style="width:130px"><Szam cimke="Alapterület" ertek={h.A} egyseg="m²" valt={(v) => modosit((q) => { q.helyisegek[i]!.A = v; })} /></td>
                  <td style="width:120px"><Szam cimke="Belmagasság" ertek={h.h} egyseg="m" valt={(v) => modosit((q) => { q.helyisegek[i]!.h = v; })} /></td>
                  <td class="szam">{sz(h.A * h.h, 1)} m³</td>
                  <td><button class="gomb halk-gomb" aria-label={`${h.nev || 'Helyiség'} törlése`} onClick={() => modosit((q) => { q.helyisegek.splice(i, 1); })}>Törlés</button></td>
                </tr>
                );
                const An = (l: { h: Projekt['helyisegek'][number] }[]) => l.filter(({ h }) => h.kategoria !== 'gyengen_kapcsolt').reduce((s0, { h }) => s0 + h.A, 0);
                if (!csoportos) {
                  const mind = p.helyisegek.map((h, i) => ({ h, i }));
                  return [...(mind.length > 1 ? [szintFej('Minden helyiség', 'szint megadásával szintenként csoportosul', mind, An(mind))] : []), ...p.helyisegek.map(sor)];
                }
                const szintek = [...new Set(p.helyisegek.map((h) => h.szint ?? 'Szint nélkül'))];
                return szintek.flatMap((szn) => {
                  const lista = p.helyisegek.map((h, i) => ({ h, i })).filter(({ h }) => (h.szint ?? 'Szint nélkül') === szn);
                  const egysegek = [...new Set(lista.map(({ h }) => h.egyseg ?? '–'))];
                  return [
                    szintFej(szn, `${egysegek.filter((e) => e !== '–').length ? `${egysegek.filter((e) => e !== '–').length} egység · ` : ''}${lista.length} helyiség`, lista, An(lista)),
                    ...egysegek.flatMap((eg) => {
                      const el = lista.filter(({ h }) => (h.egyseg ?? '–') === eg);
                      return [
                        ...(egysegek.length > 1 || eg !== '–' ? [<tr class="csoport-al"><td colSpan={3}>{eg === '–' ? 'Egyéb' : eg}</td><td class="szam">{sz(An(el), 2)} m²</td><td colSpan={3}></td></tr>] : []),
                        ...el.map(({ h, i }) => sor(h, i)),
                      ];
                    }),
                  ];
                });
              })()}
            </tbody>
            <tfoot><tr><td colSpan={3}>Hasznos alapterület és fűtött térfogat ({p.helyisegek.length} helyiség)</td><td class="szam">{sz(AN, 2)} m²</td><td></td><td class="szam">{sz(V, 1)} m³</td><td></td></tr></tfoot>
          </table>
          <datalist id="helyiseg-szintek">{szintNevek.map((n) => <option value={n} />)}</datalist>
        </div>
        <div class="gombsor" style="margin-top:12px">
          <button class="gomb" onClick={uj}>Helyiség hozzáadása</button>
          {!p.helyisegek.length && <span class="halkabb">Később a PDF tervekből is beolvashatók lesznek.</span>}
        </div>
      </section>

      <section class="szakasz">
        <h2>Légzárás és hőtárolás</h2>
        <p class="halk">A tömítetlenségből adódó légcsere (2. függ. 2.4.) és a hőtároló képesség (6.5. táblázat) a havi mérleg bemenete.</p>
        <div class="racs">
          <Mezo cim="Nyílászárók légzárása">
            <Valaszto ertek={p.zona.legzaras} valt={(v) => modosit((q) => { q.zona.legzaras = v; })} opciok={[
              { ertek: 'gyenge', nev: 'Gyenge – vetemedett, tömítetlen' },
              { ertek: 'kozepes', nev: 'Közepes – jól illeszkedő, tömítés nélkül' },
              { ertek: 'jo', nev: 'Jó – körbefutó gyári tömítés' },
              { ertek: 'kivalo', nev: 'Kiváló – légtömörség-méréssel igazolt' },
            ]} />
          </Mezo>
          <Mezo cim="Nyitható nyílások">
            <Valaszto ertek={p.zona.elhelyezes} valt={(v) => modosit((q) => { q.zona.elhelyezes = v; })} opciok={[{ ertek: 'egy_homlokzat', nev: 'Egy homlokzaton' }, { ertek: 'tobb_homlokzat', nev: 'Több homlokzaton vagy szellőzőkürtő' }]} />
          </Mezo>
          <Mezo cim="Szélnek kitett helyzet">
            <Valaszto ertek={p.zona.szelnekKitett ? 'igen' : 'nem'} valt={(v) => modosit((q) => { q.zona.szelnekKitett = v === 'igen'; })} opciok={[{ ertek: 'nem', nev: 'Szélvédett' }, { ertek: 'igen', nev: 'Szélnek kitett, kiemelkedő épület' }]} />
          </Mezo>
          <Mezo cim="Hőtároló képesség" sugo={p.zona.cmEffFajl ? `Részletes számításból: ${p.zona.cmEffFajl} kJ/m²K` : undefined}>
            <Valaszto ertek={p.zona.hotarolo} valt={(v) => modosit((q) => { q.zona.hotarolo = v; q.zona.cmEffFajl = undefined; })} opciok={Object.entries(epuletfizika.HOTAROLO_KEPESSEG).map(([k, v]) => ({ ertek: k as keyof typeof epuletfizika.HOTAROLO_KEPESSEG, nev: `${v.megnevezes} (${v.ertek} kJ/m²K)` }))} />
          </Mezo>
          <Mezo cim="Fűtés programozása" sugo="Lakóépületnél σF = 0,95, ha programozható és az időállandó 24 óránál kisebb.">
            <Valaszto ertek={p.zona.futesProgramozhato ? 'igen' : 'nem'} valt={(v) => modosit((q) => { q.zona.futesProgramozhato = v === 'igen'; })} opciok={[{ ertek: 'nem', nev: 'Nincs automatikával programozva' }, { ertek: 'igen', nev: 'Automatikával programozható' }]} />
          </Mezo>
        </div>
      </section>
    </>
  );
}
