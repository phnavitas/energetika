/**
 * Szerkezetkönyvtár a Rétegrendek lépésben: meglévő épület tipikus szerkezetei (TABULA HU, panelházak – 9/2023 ÉKM 2. függ.
 * 4.6. táblázat) és az iroda mentett szerkezetei egy listában, épülettípus és szerkezet szerint szűrve.
 * (Balázs, 2026-12-01: „Az Épület fülön a meglevő épület: tipikus szerkezetek menjen a rétegrendek fülre. Ott a rétegek
 * tömörebben, rendezettebben jelenjenek meg … Szűrni lehessen épülettípus, valamint épületszerkezet (fal, lapostető,
 * padlásfödém, stb.) szerint is a listát, ill. belejönnek az iroda mentett szerkezetei.”)
 */
import { useState } from 'preact/hooks';
import { panel, tipologia as TP } from '@mag/index';
import { Szam, sz } from '../ui';
import { ujId, SZEREP_NEV, type Projekt, type Szerep } from '../modell';
import { tipologiaRetegrend, SZIG_VALASZTEK, type SzigBeallitas } from '../tipologiaRetegek';
import { anyag } from '../katalogus';
import { useTavoli } from '../fiok';

type Modosit = (fn: (p: Projekt) => void) => void;

/** Szerkezet-szűrő: a TABULA, a panel és az irodai szerkezetek közös csoportjai. */
type SzKat = 'fal' | 'padlas' | 'teto_magas' | 'teto_lapos' | 'padlo' | 'pincefodem' | 'belso' | 'belso_tomeg' | 'nyilaszaro';
const SZKAT_NEV: Record<SzKat, string> = {
  fal: 'Homlokzati fal', padlas: 'Padlásfödém', teto_magas: 'Magastető, tetőtér', teto_lapos: 'Lapostető', padlo: 'Talajon fekvő padló',
  pincefodem: 'Pince feletti födém', belso: 'Fűtetlen tér felé', belso_tomeg: 'Belső fal, közbenső födém (tömeg)', nyilaszaro: 'Ablak, ajtó',
};
const TIP_KAT: Record<TP.TipologiaSzerep, SzKat> = {
  fal: 'fal', padlasfodem: 'padlas', 'magastető': 'teto_magas', 'lapostető': 'teto_lapos', padlo_talajon: 'padlo', pince_feletti_fodem: 'pincefodem', ablak: 'nyilaszaro', ajto: 'nyilaszaro',
};
const SZEREP_KAT: Record<Szerep, SzKat[]> = { fal: ['fal'], padlas: ['padlas'], teto: ['teto_magas', 'teto_lapos'], pincefodem: ['pincefodem'], padlo: ['padlo'], belso: ['belso'], belso_fal: ['belso_tomeg'], kozbenso_fodem: ['belso_tomeg'] };
const TIP_FELIRAT: Record<TP.TipologiaSzerep, string> = { fal: 'Homlokzati fal', padlasfodem: 'Padlásfödém', 'magastető': 'Magastető, tetőtér', 'lapostető': 'Lapostető', padlo_talajon: 'Talajon fekvő padló', pince_feletti_fodem: 'Pince feletti födém', ablak: 'Ablak', ajto: 'Bejárati ajtó' };

const EPULETTIPUSOK = [
  { ertek: 'csaladi_haz', nev: 'Családi ház (TABULA HU)' },
  { ertek: 'paraszthaz', nev: 'Hagyományos parasztház, vályog (TABULA HU)' },
  { ertek: 'tarsashaz', nev: 'Társasház, hagyományos technológia (TABULA HU)' },
  { ertek: 'polgari', nev: 'Polgári bérház, 1945 előtt (TABULA HU)' },
  { ertek: 'nagy_tarsashaz', nev: 'Nagy társasház, nem panel (TABULA HU, 2006 után)' },
  { ertek: 'panel', nev: 'Panelház (9/2023 ÉKM 2. függ. 4.6. táblázat)' },
] as const;

/** Egy listasor: bármelyik forrásból. */
interface Sor {
  kulcs: string; forras: string; kat: SzKat; szerkezet: string; nev: string; megj?: string; figy?: boolean;
  retegek: { nev: string; dCm: number | null }[]; U: number | null; Ukiegeszito?: string;
  /** hőszigetelés-választó (TABULA) */ szig?: { d0: number; alap?: string };
  felvesz: (szig?: SzigBeallitas) => void;
}

/** A szerkezet új hőszigetelő rétegének forrás szerinti vastagsága (ha van). */
function szigForras(sz0: TP.TipologiaSzerkezet): number | null {
  const r = sz0.retegek.find((x) => /kőzetgyapot|ásványgyapot|polisztirol|hőszigetelés|pir/i.test(x.nev) && x.dCm);
  return r?.dCm ?? null;
}

/** Tipológiai szerkezet felvétele: opak szerkezet valódi rétegekkel, nyílászáró kézi Uw-vel. Az új rétegrend azonosítója. */
function tipologiaFelvetel(q: Projekt, t: TP.TipologiaTipus, valtozat: string, sz0: TP.TipologiaSzerkezet, szig?: SzigBeallitas): string | null {
  const cimke = `${t.kod.replace('HU.N.', '')}, ${TP.VALTOZAT_NEV[valtozat as keyof typeof TP.VALTOZAT_NEV]}`;
  if (sz0.szerep === 'ablak' || sz0.szerep === 'ajto') {
    const ablak = sz0.szerep === 'ablak';
    q.nyilaszarok.push({
      id: ujId(), nev: `${ablak ? 'Ablak' : 'Bejárati ajtó'} – ${sz0.leiras} (${cimke})`, kovetelmenyKod: ablak ? 'ablak_fa_pvc' : 'ajto',
      szelesseg: ablak ? 1.2 : 1.0, magassag: ablak ? 1.5 : 2.1, uwKezi: sz0.U, keretarany: ablak ? (t.korszak[1] !== null && t.korszak[1] < 1990 ? 0.25 : 0.3) : undefined,
      gn: ablak ? sz0.g ?? (sz0.U >= 2.5 ? 0.75 : sz0.U >= 1.3 ? 0.6 : 0.5) : 0,
    } as Projekt['nyilaszarok'][number]);
    return null;
  }
  const r = tipologiaRetegrend(t, sz0, cimke, szig).r;
  q.retegrendek.push(r);
  return r.id;
}

export function TipikusSzerkezetek({ p, modosit, konyvtarbol, megnyit }: { p: Projekt; modosit: Modosit; konyvtarbol: (id: string) => void; megnyit: (id: string) => void }) {
  const m = p.meta;
  const tv = useTavoli();
  const [tipus, setTipus] = useState<string>(m.kategoria === 'csaladi_haz' ? 'csaladi_haz' : 'tarsashaz');
  const [kod, setKod] = useState<string>('');
  const [valtozat, setValtozat] = useState<string>('eredeti');
  const [kat, setKat] = useState<SzKat | ''>('');
  const [kieg, setKieg] = useState<number>(0);
  const [szigek, setSzigek] = useState<Record<string, SzigBeallitas>>({});
  const [felveve, setFelveve] = useState<string[]>([]);
  const ev = m.epitesiEv;

  const sorok: Sor[] = [];
  let tipusValaszto: preact.JSX.Element | null = null;
  let leiras = '';
  if (tipus === 'panel') {
    for (const pt of panel.PANEL_TIPUSOK.filter((t) => ev >= t.gyartasKezdete - 1 && ev <= (t.gyartasVege ?? 1995) + 1)) {
      const U = pt.U[panel.KIEGESZITO_HOSZIGETELES_CM.indexOf(kieg as 0)]!;
      sorok.push({
        kulcs: `panel|${pt.id}|${kieg}`, forras: 'Panel (4.6. tábl.)', kat: 'fal', szerkezet: 'Homlokzati fal',
        nev: `${pt.uzem}, ${pt.gyartasKezdete}–${pt.gyartasVege ?? ''}`, megj: `${pt.hoszigeteles}, ${pt.vastagsag.hoszigeteles} mm${kieg ? `; +${kieg} cm utólagos hőszigetelés` : ''} – az elemen belüli hőhidakkal`,
        retegek: [{ nev: 'Vasbeton szendvicspanel', dCm: parseFloat(pt.vastagsag.teljes) / 10 }, ...(kieg ? [{ nev: 'Utólagos hőszigetelés', dCm: kieg }] : [])], U,
        felvesz: () => {
          const id = ujId();
          modosit((q) => {
            q.meta.epulettipus = pt.id;
            q.retegrendek.push({
              id, nev: `Panel – ${pt.uzem} ${pt.gyartasKezdete}–${pt.gyartasVege ?? ''}${kieg ? `, +${kieg} cm utólagos hőszigetelés` : ''}`,
              szerep: 'fal', kovetelmenyKod: 'homlokzati_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso',
              retegek: [{ id: ujId(), nev: `Vasbeton szendvicspanel – 2. függ. 4.6. táblázat, U = ${U} W/m²K`, dCm: parseFloat(pt.vastagsag.teljes) / 10 + kieg, R: 1 / U - 0.13 - 0.04 }],
            });
          });
          megnyit(id);
        },
      });
    }
    leiras = 'Panelházak: a rendelet 2. függelékének 4.6. táblázata (U az elemen belüli hőhidakkal, a csatlakozási hőhidak nélkül).';
  } else if (tipus !== 'iroda') {
    const tipusok = TP.tipusokCsoportban(tipus as TP.TipologiaCsoport, ev);
    const t = (tipusok.find((x) => x.tipus.kod === kod) ?? tipusok[0])?.tipus;
    if (t) {
      const valtozatok = ['eredeti', ...t.valtozatok.map((v) => v.szint)];
      const v = valtozatok.includes(valtozat) ? valtozat : 'eredeti';
      const szerk = v === 'eredeti' ? t.szerkezetek : t.valtozatok.find((x) => x.szint === v)!.szerkezetek;
      const cimke = `${t.kod.replace('HU.N.', '')}, ${TP.VALTOZAT_NEV[v as keyof typeof TP.VALTOZAT_NEV]}`;
      const illik = tipusok.find((x) => x.tipus.kod === t.kod)?.illik;
      leiras = t.leiras;
      tipusValaszto = <>
        <label class="mezo"><span>Típus <span class="halkabb">{illik ? `(illik az építés évéhez: ${ev})` : `(nem illik az építés évéhez: ${ev})`}</span></span>
          <select value={t.kod} onChange={(e) => setKod((e.target as HTMLSelectElement).value)}>
            {tipusok.map(({ tipus: x, illik: i }) => <option value={x.kod}>{i ? '★ ' : ''}{x.nev} ({x.korszak[0] ?? '…'}–{x.korszak[1] ?? 'napjainkig'})</option>)}
          </select></label>
        <label class="mezo"><span>Állapot</span>
          <select value={v} onChange={(e) => setValtozat((e.target as HTMLSelectElement).value)}>
            {valtozatok.map((x) => <option value={x}>{TP.VALTOZAT_NEV[x as keyof typeof TP.VALTOZAT_NEV]}</option>)}
          </select></label>
      </>;
      for (const x of szerk) {
        const k = `${t.kod}|${v}|${x.szerep}|${x.leiras}`;
        const nyil = x.szerep === 'ablak' || x.szerep === 'ajto';
        const d0 = nyil ? null : szigForras(x);
        let Ur: number | null = null, figy = false, alap: string | undefined;
        if (!nyil) {
          try { const e = tipologiaRetegrend(t, x, cimke, szigek[k]); Ur = e.Uszamolt; figy = Math.abs(e.Uszamolt - x.U) / x.U > 0.2; alap = e.r.retegek.find((r) => SZIG_VALASZTEK.includes(r.anyagId ?? ''))?.anyagId; } catch { /* */ }
        }
        sorok.push({
          kulcs: k, forras: x.forras.replace('tabula_hu_2014', 'TABULA HU').replace('tabula_calc_db', 'TABULA adatb.'), kat: TIP_KAT[x.szerep], szerkezet: TIP_FELIRAT[x.szerep],
          nev: x.leiras, megj: x.megjegyzes, retegek: x.retegek, U: x.U, figy,
          Ukiegeszito: nyil ? (x.g !== undefined ? `g ${sz(x.g, 2)}` : undefined) : Ur !== null ? `rétegekből ${sz(Ur, 2)}` : undefined,
          szig: d0 !== null ? { d0, alap } : undefined,
          felvesz: (sb) => { let id: string | null = null; modosit((q) => { id = tipologiaFelvetel(q, t, v, x, sb); }); if (id) megnyit(id); },
        });
      }
    }
  }
  // az iroda mentett szerkezetei: a saját nézetükben mind, a TABULA / panel lista végén a szerkezet-szűrőnek megfelelők
  if (tv) for (const k of tv.konyvtar.retegrendek) {
    const kats = SZEREP_KAT[k.szerep];
    if (tipus !== 'iroda' && !(kat && kats.includes(kat))) continue;
    sorok.push({
      kulcs: `iroda|${k.id}`, forras: 'Irodai könyvtár', kat: kat && kats.includes(kat) ? kat : kats[0]!, szerkezet: SZEREP_NEV[k.szerep], nev: k.nev, megj: k.forras || undefined,
      retegek: k.adat.retegek.map((r) => ({ nev: r.nev ?? anyag(r.anyagId)?.nev ?? k.anyagok.find((a) => a.id === r.anyagId)?.nev ?? '–', dCm: r.dCm })), U: k.U,
      felvesz: () => konyvtarbol(k.id),
    });
  }
  const lathato = sorok.filter((s) => !kat || s.kat === kat);
  const vanSzig = lathato.some((s) => s.szig);

  return (
    <div class="tipikus">
      <div class="sor-mezok tipikus-szuro">
        <label class="mezo"><span>Épülettípus, forrás</span>
          <select value={tipus} onChange={(e) => { setTipus((e.target as HTMLSelectElement).value); setKod(''); }}>
            {EPULETTIPUSOK.map((c) => <option value={c.ertek}>{c.nev}</option>)}
            {tv && <option value="iroda">Az iroda mentett szerkezetei ({tv.konyvtar.retegrendek.length})</option>}
          </select></label>
        {tipusValaszto}
        {tipus === 'panel' && <label class="mezo"><span>Utólagos hőszigetelés</span>
          <select value={String(kieg)} onChange={(e) => setKieg(Number((e.target as HTMLSelectElement).value))}>
            {panel.KIEGESZITO_HOSZIGETELES_CM.map((c) => <option value={String(c)}>{c === 0 ? 'Nincs' : `${c} cm`}</option>)}
          </select></label>}
        <label class="mezo"><span>Szerkezet</span>
          <select value={kat} onChange={(e) => setKat((e.target as HTMLSelectElement).value as SzKat | '')}>
            <option value="">Mind</option>
            {(Object.keys(SZKAT_NEV) as SzKat[]).map((x) => <option value={x}>{SZKAT_NEV[x]}</option>)}
          </select></label>
      </div>
      {leiras && <p class="halkabb tipikus-leiras">{leiras}</p>}
      {tv && tipus !== 'iroda' && tv.konyvtar.retegrendek.length > 0 && !kat && <p class="halkabb tipikus-leiras">Szerkezetre szűrve az iroda mentett szerkezetei is a listába kerülnek.</p>}
      {!lathato.length ? <p class="halk">{tipus === 'panel' ? `Az építés évéhez (${ev}) nincs illő panel típus.` : tipus === 'iroda' ? 'Az irodai könyvtárban nincs ilyen szerkezet.' : 'Nincs ilyen szerkezet.'}</p> : (
        <div class="tabla-gorgeto">
          <table class="tabla tipikus-tabla">
            <thead><tr><th>Szerkezet</th><th>Leírás</th><th>Rétegek <span class="halkabb">(belülről kifelé)</span></th>{vanSzig && <th>Hőszigetelés</th>}<th class="szam">U, W/m²K</th><th>Forrás</th><th></th></tr></thead>
            <tbody>
              {lathato.map((s) => {
                const b = szigek[s.kulcs] ?? {};
                const fel = felveve.includes(s.kulcs);
                return (
                  <tr>
                    <td class="nowrap">{s.szerkezet}</td>
                    <td class="tipikus-nev">{s.nev}{s.megj && <div class="halkabb">{s.megj}</div>}</td>
                    <td>{s.retegek.length > 0 ? (
                      <ol class="retegek-mini">{s.retegek.map((r) => <li><span>{r.nev}</span><span>{r.dCm ? `${sz(r.dCm, r.dCm < 1 ? 1 : r.dCm % 1 ? 1 : 0)} cm` : ''}</span></li>)}</ol>
                    ) : <span class="halkabb">–</span>}</td>
                    {vanSzig && <td>{s.szig ? (
                      <div class="tipikus-szig">
                        <select aria-label="Hőszigetelés anyaga" value={b.anyagId ?? s.szig.alap ?? ''} disabled={fel} onChange={(e) => setSzigek((o) => ({ ...o, [s.kulcs]: { ...b, anyagId: (e.target as HTMLSelectElement).value } }))}>
                          {SZIG_VALASZTEK.map((id) => <option value={id}>{anyag(id)?.nev ?? id}</option>)}
                        </select>
                        <Szam cimke="Hőszigetelés vastagsága" ertek={b.dCm ?? s.szig.d0} egyseg="cm" valt={(n) => setSzigek((o) => ({ ...o, [s.kulcs]: { ...b, dCm: n > 0 ? n : undefined } }))} />
                      </div>
                    ) : <span class="halkabb">–</span>}</td>}
                    <td class="szam"><strong>{s.U !== null ? sz(s.U, 2) : '–'}</strong>{s.Ukiegeszito && <div class="halkabb" style={s.figy ? 'color:var(--figyel)' : ''} title={s.figy ? 'Jelentős eltérés a forrás U-értékétől: a rétegek vagy a λ ellenőrizendő' : undefined}>{s.Ukiegeszito}</div>}</td>
                    <td class="halkabb">{s.forras}</td>
                    <td><button class="gomb kis-gomb" disabled={fel} onClick={() => { s.felvesz(szigek[s.kulcs]); setFelveve((f) => [...f, s.kulcs]); }}>{fel ? 'Felvéve' : 'Felvétel'}</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {tipus !== 'iroda' && tipus !== 'panel' && lathato.length > 1 && (
        <div class="gombsor" style="margin-top:8px">
          <button class="gomb" onClick={() => { const ujak = lathato.filter((s) => !felveve.includes(s.kulcs) && s.forras !== 'Irodai könyvtár'); for (const s of ujak) s.felvesz(szigek[s.kulcs]); setFelveve((f) => [...f, ...ujak.map((s) => s.kulcs)]); }}>A listázottak felvétele</button>
          <span class="halkabb">Az opak szerkezetek valódi rétegekkel kerülnek a rétegrendek közé (anyag, vastagság és λ a katalógusból), a nyílászárók kézi Uw-vel a Nyílászárók közé.</span>
        </div>
      )}
    </div>
  );
}
