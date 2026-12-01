/**
 * A Határolás lépés alján: az épület hőtároló képessége a szerkezetek tömegéből (MSZ EN ISO 13786 egyszerűsített módszere),
 * a belső (nem határoló) szerkezetekkel; javasolt kategória a 9/2023 ÉKM 1. függ. 6.5. táblázata szerint.
 */
import { Szam, sz } from '../ui';
import { ujId, retegrendAutoNev, SZEREP_ALAP, SZEREP_NEV, nemHatarolo, type Projekt, type Retegrend } from '../modell';
import { epuletHotarolo, belsoBecsles, hotaroloKategoria, HOTAROLO_KAT, type HotaroloKat } from '../tomeg';

type Modosit = (fn: (p: Projekt) => void) => void;

/** Alapértelmezett belső szerkezetek (a gomb hozza létre, ha még nincs ilyen rétegrend) – utána szabadon módosíthatók. */
function alapBelso(szerep: 'belso_fal' | 'kozbenso_fodem'): Retegrend {
  const r: Retegrend = szerep === 'kozbenso_fodem'
    ? { id: ujId(), nev: '', nevKezi: false, szerep, ...SZEREP_ALAP[szerep], retegek: [
        { id: ujId(), anyagId: 'keramia', dCm: 1 }, { id: ujId(), anyagId: 'esztrich_cement', dCm: 5 }, { id: ujId(), anyagId: 'rw_steprock_nd', dCm: 3 },
        { id: ujId(), anyagId: 'vasbeton_2500', dCm: 18 }, { id: ujId(), anyagId: 'vakolat_mc', dCm: 1.5 }] }
    : { id: ujId(), nev: '', nevKezi: false, szerep, ...SZEREP_ALAP[szerep], retegek: [
        { id: ujId(), anyagId: 'vakolat_mc', dCm: 1.5 }, { id: ujId(), anyagId: 'tomor_tegla_falazat', dCm: 12 }, { id: ujId(), anyagId: 'vakolat_mc', dCm: 1.5 }] };
  r.nev = retegrendAutoNev(r);
  return r;
}

export function HotaroloKepesseg({ p, modosit, AN }: { p: Projekt; modosit: Modosit; AN: number }) {
  const h = epuletHotarolo(p, AN);
  const kat = h.fajl !== null ? hotaroloKategoria(h.fajl) : null;
  const belsoRr = p.retegrendek.filter((r) => nemHatarolo(r.szerep));
  const beallitott = p.zona.cmEffFajl ? `${sz(p.zona.cmEffFajl, 0)} kJ/m²K (számított)` : `${HOTAROLO_KAT[p.zona.hotarolo].megnevezes}, ${HOTAROLO_KAT[p.zona.hotarolo].ertek} kJ/m²K`;

  function hozzaad() {
    const b = belsoBecsles(p);
    modosit((q) => {
      const kell = (szerep: 'belso_fal' | 'kozbenso_fodem') => { let r = q.retegrendek.find((x) => x.szerep === szerep); if (!r) { r = alapBelso(szerep); q.retegrendek.push(r); } return r; };
      q.belsoSzerkezetek ??= [];
      const rf = kell('kozbenso_fodem'), rw = kell('belso_fal');
      const ment = (r: Retegrend, A: number, becsles: string) => {
        const meglevo = q.belsoSzerkezetek!.find((x) => x.retegrendId === r.id && x.becsles);
        if (meglevo) { meglevo.A = A; meglevo.becsles = becsles; } else if (A > 0) q.belsoSzerkezetek!.push({ id: ujId(), retegrendId: r.id, A, becsles });
      };
      ment(rf, Math.round(b.fodemA * 10) / 10, b.fodemMagyar);
      ment(rw, Math.round(b.falA * 10) / 10, b.falMagyar);
    });
  }

  return (
    <section class="szakasz">
      <h2>Az épület hőtároló képessége (tömeg szerint)</h2>
      <p class="halk">A szerkezetek hatásos hőtároló képessége az MSZ EN ISO 13786 egyszerűsített módszerével (κ = Σ ρ·c·d a belső felülettől az első hőszigetelő rétegig, legfeljebb 10 cm-ig és a szerkezet feléig; a belső szerkezetnél mindkét oldalról), Cm,eff = Σ κ·A. A belső falak és a közbenső födémek a hőveszteségbe nem számítanak, csak ide (rétegrendjük a Rétegrendek lépésben: „{SZEREP_NEV.belso_fal}”, „{SZEREP_NEV.kozbenso_fodem}”).</p>
      <div class="gombsor" style="margin:8px 0">
        <button class="gomb" onClick={hozzaad} title="Hiányzó rétegrendnél alapértelmezett szerkezettel (vasbeton födém úsztatott padlóval, 12 cm tégla válaszfal) – utána módosítható">Közbenső födémek és belső falak hozzáadása (becsült felülettel)</button>
        {belsoRr.length > 0 && <button class="gomb halk-gomb" onClick={() => modosit((q) => { (q.belsoSzerkezetek ??= []).push({ id: ujId(), retegrendId: belsoRr[0]!.id, A: 0 }); })}>Belső szerkezet hozzáadása</button>}
      </div>
      <div class="tabla-gorgeto">
        <table class="tabla">
          <thead><tr><th>Szerkezet</th><th class="szam">Felület, m²</th><th class="szam">Tömeg, kg/m²</th><th class="szam">κ, kJ/m²K</th><th class="szam">κ·A, kJ/K</th><th></th></tr></thead>
          <tbody>
            {h.sorok.filter((x) => !x.belso).map((x) => (
              <tr><td>{x.nev} <span class="halkabb">· határoló, belülről</span></td><td class="szam">{sz(x.A, 1)}</td><td class="szam">{sz(x.tomeg, 0)}{x.becsult && <span class="halkabb" title="Testsűrűség az anyagcsoport jellemző értékéből (becslés)"> ~</span>}</td><td class="szam">{sz(x.kappa, 1)}</td><td class="szam">{sz(x.kappa * x.A, 0)}</td><td /></tr>
            ))}
            {(p.belsoSzerkezetek ?? []).map((b) => {
              const s = h.sorok.find((x) => x.belso && x.retegrendId === b.retegrendId);
              const r = p.retegrendek.find((x) => x.id === b.retegrendId);
              const mb = (fn: (x: NonNullable<Projekt['belsoSzerkezetek']>[number]) => void) => modosit((q) => { const x = q.belsoSzerkezetek?.find((y) => y.id === b.id); if (x) fn(x); });
              return (
                <tr>
                  <td><select aria-label="Belső szerkezet rétegrendje" value={b.retegrendId} onChange={(e) => mb((x) => { x.retegrendId = (e.target as HTMLSelectElement).value; })}>
                    {belsoRr.map((x) => <option value={x.id}>{x.nev}</option>)}
                    {!r && <option value={b.retegrendId}>(törölt rétegrend)</option>}
                  </select> <span class="halkabb">· belső, két oldalról</span>{b.becsles && <div class="halkabb">becsült felület: {b.becsles}</div>}</td>
                  <td class="szam" style="width:110px"><Szam cimke="Felület" ertek={b.A} valt={(v) => mb((x) => { x.A = Math.max(0, v); delete x.becsles; })} /></td>
                  <td class="szam">{s ? sz(s.tomeg, 0) : '–'}{s?.becsult && <span class="halkabb" title="Testsűrűség az anyagcsoport jellemző értékéből (becslés)"> ~</span>}</td>
                  <td class="szam">{s ? sz(s.kappa, 1) : '–'}</td>
                  <td class="szam">{s ? sz(s.kappa * b.A, 0) : '–'}</td>
                  <td><button class="gomb kis-gomb halk-gomb semleges" aria-label="Törlés" onClick={() => modosit((q) => { q.belsoSzerkezetek = (q.belsoSzerkezetek ?? []).filter((x) => x.id !== b.id); })}>×</button></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><td colSpan={4}>Cm,eff = Σ κ·A {AN > 0 && <span class="halkabb">· AN = {sz(AN, 1)} m²</span>}</td><td class="szam"><strong>{sz(h.Cm, 0)} kJ/K</strong></td><td /></tr></tfoot>
        </table>
      </div>
      <div class="kartya hotarolo-eredmeny">
        <div><p class="halkabb">Cm,eff / AN</p><h2>{h.fajl !== null ? `${sz(h.fajl, 0)} kJ/m²K` : '–'}</h2>{h.tomegFajl !== null && <p class="halkabb">a szerkezetek tömege {sz(h.tomegFajl, 0)} kg/m² (AN-re)</p>}</div>
        <div><p class="halkabb">Javaslat (6.5. táblázat, legközelebbi)</p><h2>{kat ? HOTAROLO_KAT[kat].megnevezes : '–'}</h2>{kat && <p class="halkabb">{HOTAROLO_KAT[kat].ertek} kJ/m²K</p>}</div>
        <div><p class="halkabb">A számításban most</p><h3>{beallitott}</h3>
          <div class="gombsor" style="margin-top:6px">
            {kat && <button class="gomb kis-gomb" disabled={!p.zona.cmEffFajl && p.zona.hotarolo === kat} onClick={() => modosit((q) => { q.zona.hotarolo = kat as HotaroloKat; q.zona.cmEffFajl = undefined; })}>Kategória: {HOTAROLO_KAT[kat].megnevezes.toLowerCase()}</button>}
            {h.fajl !== null && <button class="gomb kis-gomb halk-gomb" onClick={() => modosit((q) => { q.zona.cmEffFajl = Math.round(h.fajl!); if (kat) q.zona.hotarolo = kat; })}>Számított érték ({sz(h.fajl, 0)})</button>}
          </div></div>
      </div>
      <p class="halkabb">6.5. táblázat: könnyű (95) – könnyűszerkezetes, nehéz belső szerkezetek nélkül; közepesen nehéz (190) – vegyes, ill. álmennyezet / álpadló, többnyire könnyű válaszfalak; nehéz (280) – főleg nehéz külső és belső szerkezetek (vasbeton födém, átlagos testsűrűség ≥ 600 kg/m³), álmennyezet, belső hőszigetelés nélkül, belmagasság &lt; 4,5 m; nagyon nehéz (560) – mint a nehéz, ≥ 1600 kg/m³. A „~” jelű tömeg az anyagcsoport jellemző testsűrűségéből (MSZ EN ISO 10456) becsült.</p>
    </section>
  );
}
