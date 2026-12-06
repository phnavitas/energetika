import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { HotaroloKepesseg } from './Hotarolo';
import { BenapozasSzakasz } from './Benapozas';
import { nyilasSzintek, szintPadlok, uvegAlja, targyHatasok, szogMeretbol, OBJEKTUM_TIPUSOK, type NyilasBenapozas } from '../benapozas';
import { klima } from '@mag/index';
import { Mezo, Szam, Szoveg, Valaszto, sz, kov, MindJelolo, OsszesTorles } from '../ui';
import type { EpuletEredmeny } from '@mag/index';
import { ujId, nemHatarolo, fuggonyfalTipus, feluletNettoA, geometria, atlagBelmagassag, padloKerulet, padloPsi, chiErvenyes, azonosFeluletek, nyilasArnyekolo, benapozottE, feluletekOsszevon, falhosszHelyisegekbol, nyilasNapnyereseg, nyilasArnyek, CHI_VALASZTEK, HATAR_NEV, SZEREP_NEV, type Projekt, type HatarKod, type Felulet, atalakit, feluletHibak, type OsszevonasMod } from '../modell';
import { Fogantyu, huzasProps } from '../huzas';
import { ARNYEKOLOK } from '../katalogus';
import { ablakTipusE, arnyekoloAdat, ArnyekoloKioszto } from './Nyilaszarok';

type Modosit = (fn: (p: Projekt) => void) => void;

const HATAROK = (Object.keys(HATAR_NEV) as HatarKod[]).map((k) => ({ ertek: k, nev: HATAR_NEV[k] }));
const TAJOLASOK = klima.TAJOLASOK.map((t) => ({ ertek: t, nev: t }));
const HAJLAS = [{ ertek: '90', nev: 'Függőleges' }, { ertek: '60', nev: '60°' }, { ertek: '45', nev: '45°' }, { ertek: '30', nev: '30°' }, { ertek: '0', nev: 'Vízszintes' }];

/** A nyílászáró-táblázat rendezési oszlopai. */
type NyRendKulcs = 'tipus' | 'db' | 'tajolas' | 'doles' | 'fal' | 'helyiseg' | 'felulet' | 'arnyekolo' | 'farny' | 'napny';

export function HatarolasLepes({ p, modosit, eredmeny }: { p: Projekt; modosit: Modosit; eredmeny?: EpuletEredmeny | null }) {
  const g = geometria(p);
  const helyisegOpciok = p.helyisegek.map((h) => ({ ertek: h.id, nev: h.nev || 'névtelen' }));
  const fv = (id: string, fn: (f: Felulet) => void) => modosit((q) => { const f = q.feluletek.find((x) => x.id === id); if (f) fn(f); });
  const torol = (id: string) => modosit((q) => { q.feluletek = q.feluletek.filter((x) => x.id !== id && x.szuloId !== id).map((x) => x); });
  const opak = p.feluletek.filter((f) => f.fajta === 'opak');
  const nyMind = p.feluletek.filter((f) => f.fajta === 'nyilaszaro');
  // nyílászárók szűrése égtáj, szint, épület szerint (ellenőrzéshez)
  const [nySzuro, setNySzuro] = useState({ taj: '', szint: '', epulet: '' });
  const [ujNy, setUjNy] = useState<{ cs: string; id: string } | null>(null);
  // a csoport összes darabszámának átírása: a különbség az utolsó sor(ok)nál jelentkezik, soronként legalább 1 db
  const darabOsszes = (ids: string[], uj: number) => modosit((q) => {
    const sorok = ids.map((id) => q.feluletek.find((x) => x.id === id)).filter((x): x is Felulet => !!x);
    let kul = Math.max(uj, sorok.length) - sorok.reduce((a, x) => a + (x.darab ?? 1), 0);
    if (kul > 0) { const u = sorok[sorok.length - 1]!; u.darab = (u.darab ?? 1) + kul; return; }
    for (let i = sorok.length - 1; i >= 0 && kul < 0; i--) { const x = sorok[i]!; const le = Math.min((x.darab ?? 1) - 1, -kul); x.darab = (x.darab ?? 1) - le; kul += le; }
  });
  const nySzint = (f: Felulet) => (f.szintek?.length ? f.szintek : [p.helyisegek.find((h) => h.id === f.helyisegId)?.szint ?? '']);
  const nyEpulet = (f: Felulet) => { const h = p.helyisegek.find((x) => x.id === f.helyisegId); return (h?.egyseg && /^(\S{1,3}) épület/.exec(h.egyseg)?.[1]) ?? (h && /\(([A-ZÁÉ]{1,2})\.[^)]*\)/.exec(h.nev)?.[1]) ?? ''; };
  const ny = nyMind.filter((f) => (!nySzuro.taj || f.tajolas === nySzuro.taj) && (!nySzuro.szint || nySzint(f).includes(nySzuro.szint)) && (!nySzuro.epulet || nyEpulet(f) === nySzuro.epulet));
  const nyOpc = (l: string[]) => [...new Set(l.filter(Boolean))].sort();
  const szintRend = (x: string) => (/pince/i.test(x) ? -1 : /földszint/i.test(x) ? 0 : /(\d+)\./.test(x) ? Number(/(\d+)\./.exec(x)![1]) : /tetőtér/i.test(x) ? 50 : 99);
  // szintszűrésnél a több szintre együtt átvett sor darabszámának és felületének csak az adott szintre eső része számít
  const nyResz = (f: Felulet) => (nySzuro.szint ? 1 / Math.max(1, nySzint(f).length) : 1);
  // azonos típusú és elhelyezésű (tájolás, dőlés, fal, árnyékolás) nyílászárók egy sorban, darabszám-összeggel;
  // a kibontott sorokban helyiségenként
  const [nyNyitva, setNyNyitva] = useState<Set<string>>(new Set());
  const [arnyNyitva, setArnyNyitva] = useState<string | null>(null);
  const [nyJelzes, setNyJelzes] = useState<{ k: string; uzenet: string; hiba?: boolean } | null>(null);
  const nyKulcs = (f: Felulet) => { const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); return [n ? `${n.szelesseg}|${n.magassag}` : '', f.nyilaszaroId ?? '', f.tajolas ?? '', f.hajlasszog ?? 90, f.szuloId ?? '', f.arnyekolas ?? 1, JSON.stringify(f.arnyekvetok ?? {}), JSON.stringify(f.benapozas ?? {})].join('#'); };
  const nyCsoportok: { k: string; tagok: Felulet[] }[] = [];
  for (const f of ny) {
    const k = nyKulcs(f);
    const c = nyCsoportok.find((x) => x.k === k); if (c) c.tagok.push(f); else nyCsoportok.push({ k, tagok: [f] });
  }
  // rendezés: alapból tájolás szerint (É, ÉK, K, … – azon belül a nagyobb nyílászáró elöl), bármelyik oszlopfejlécre
  // kattintva az az oszlop szerint, újabb kattintásra fordítva (Balázs, 2026-12-06)
  const [nyRend, setNyRend] = useState<{ k: NyRendKulcs; irany: 1 | -1 }>({ k: 'tajolas', irany: 1 });
  const nyTerulet = (c: { tagok: Felulet[] }) => { const n = p.nyilaszarok.find((x) => x.id === c.tagok[0]!.nyilaszaroId); return n ? n.szelesseg * n.magassag : 0; };
  const nyRendErtek = (c: { tagok: Felulet[] }): number | string => {
    const f = c.tagok[0]!;
    switch (nyRend.k) {
      case 'tipus': return p.nyilaszarok.find((x) => x.id === f.nyilaszaroId)?.nev ?? '';
      case 'db': return c.tagok.reduce((s2, x) => s2 + (x.darab ?? 1) * nyResz(x), 0);
      case 'tajolas': { const i = klima.TAJOLASOK.indexOf(f.tajolas ?? ('' as never)); return i < 0 ? 99 : i; }
      case 'doles': return f.hajlasszog ?? 90;
      case 'fal': return opak.find((o) => o.id === f.szuloId)?.nev ?? '';
      case 'helyiseg': return p.helyisegek.find((h) => h.id === f.helyisegId)?.nev ?? '';
      case 'felulet': return c.tagok.reduce((s2, x) => s2 + feluletNettoA(p, x) * nyResz(x), 0);
      case 'arnyekolo': { const nt = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); const sajat = f.arnyekolo; return sajat === null ? '' : sajat ? (ARNYEKOLOK.find((a) => a.kod === sajat.kod)?.megnevezes ?? '') : (nt?.arnyekolo ? ARNYEKOLOK.find((a) => a.kod === nt.arnyekolo!.kod)?.megnevezes ?? '' : ''); }
      case 'farny': { const a = nyilasArnyek(f, p); return a ? [9, 10, 11, 0, 1, 2, 3].reduce((s2, m) => s2 + a.F[m]!, 0) / 7 : 1; }
      case 'napny': return c.tagok.reduce((s2, x) => s2 + (nyilasNapnyereseg(p, x)?.ideny ?? 0) * nyResz(x), 0);
    }
  };
  {
    const ert = new Map(nyCsoportok.map((c) => [c, nyRendErtek(c)]));
    nyCsoportok.sort((a, b) => {
      const va = ert.get(a)!, vb = ert.get(b)!;
      const d = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'hu', { numeric: true });
      return nyRend.irany * d || nyTerulet(b) - nyTerulet(a) || klima.TAJOLASOK.indexOf(a.tagok[0]!.tajolas ?? 'É') - klima.TAJOLASOK.indexOf(b.tagok[0]!.tajolas ?? 'É');
    });
  }
  const nyFej = (k: NyRendKulcs, tartalom: ComponentChildren, extra: { class?: string; title?: string } = {}) => (
    <th class={extra.class} title={extra.title} aria-sort={nyRend.k === k ? (nyRend.irany === 1 ? 'ascending' : 'descending') : 'none'}>
      <button class="fej-rendezo" onClick={() => setNyRend((r) => (r.k === k ? { k, irany: (-r.irany) as 1 | -1 } : { k, irany: 1 }))}>
        {tartalom}<span class="rend-jel" aria-hidden="true">{nyRend.k === k ? (nyRend.irany === 1 ? ' ▲' : ' ▼') : ''}</span>
      </button>
    </th>
  );
  const padlok = p.feluletek.filter((f) => f.fajta === 'padlo');
  /** Felület áthelyezése a lista egy másik eleme elé (húzás) vagy egy hellyel (gombbal) – a saját fajtáján belül. */
  const athelyez = (id: string, celId: string) => modosit((q) => {
    const i = q.feluletek.findIndex((x) => x.id === id), j = q.feluletek.findIndex((x) => x.id === celId);
    if (i < 0 || j < 0 || i === j) return;
    const [t] = q.feluletek.splice(i, 1);
    q.feluletek.splice(q.feluletek.findIndex((x) => x.id === celId) + (i < j ? 1 : 0), 0, t!);
  });
  const lep = (id: string, irany: -1 | 1) => {
    const f = p.feluletek.find((x) => x.id === id)!;
    const lista = p.feluletek.filter((x) => x.fajta === f.fajta);
    const cel = lista[lista.indexOf(f) + irany];
    if (cel) athelyez(id, cel.id);
  };
  const retegrendOpciok = (padlo: boolean) => p.retegrendek.filter((r) => !nemHatarolo(r.szerep) && (r.szerep === 'padlo') === padlo).map((r) => ({ ertek: r.id, nev: r.nev }));

  const fHibak = feluletHibak(atalakit(p).hibak);
  return (
    <>
      {fHibak.length > 0 && <div class="hiba-doboz" style="margin-bottom:12px"><strong>{fHibak.length} határoló felület hiányos</strong> – amíg nem javítod, az energetikai számítás nem fut le:
        <ul style="margin:6px 0 0 18px">{fHibak.slice(0, 12).map((x) => <li>{x}</li>)}{fHibak.length > 12 && <li>… és még {fHibak.length - 12}</li>}</ul></div>}
      <section class="szakasz">
        <h2>Falak, födémek, tetők</h2>
        <p class="halk">A felületet nettó (belső síkon mért) méretekkel, a nyílászárók kivágása nélkül add meg – közvetlenül, vagy határoló hossz × magasság alapján (alapérték az átlagos belmagasság; a hossz a helyiségeknél megadott külső falhosszakból is átvehető). A hozzá rendelt nyílászárókat a program levonja. A sorok a fogantyúval áthúzhatók. A csatlakozási hőhidakat a 6.1. táblázat χ tényezője veszi figyelembe.</p>
        {p.hohidMod === 'psi' && <div class="figyelmeztetes" style="margin-top:8px">Részletes hőhíd-módszer van beállítva (Hőhidak lépés): a felületek χ értéke most nem számít, helyette a csomópontok Ψ·l tagjai.</div>}
        {p.hohidMod === 'vegyes' && p.feluletek.some((f) => f.chiPsi) && <div class="figyelmeztetes" style="margin-top:8px">Vegyes hőhíd-módszer (Hőhidak lépés): a „Ψ·l” jelölésű felületeken a χ nem számít, a többin igen.</div>}
        <p class="levonas-jel"><strong>A méretnél a nettó méretekkel számolt falfelületet add meg, a nyílászárók kivágása nélkül.</strong> A falhoz rendelt nyílászárókat (a Nyílászárók táblázat „Falban” oszlopa) a program levonja: <span class="nowrap">falfelület − nyílászárók = opak felület</span>, a számításba ez kerül.</p>
        <div class="tabla-gorgeto">
          <table class="tabla">
            {/* (soronként egy vonalban: minden beviteli mező a saját oszlopában – a számított falfelület, a helyiségekből
                átvehető hossz és a talaj mélysége is külön oszlop / ugyanabban a sorban; Balázs, 2026-11-30) */}
            <thead><tr><th aria-label="Sorrend"></th><th class="t-nevret">Megnevezés <span class="halkabb">·</span> Rétegrend</th><th>Határoló tér</th><th title="Függőleges szerkezetnél az égtáj, amerre a felület néz; vízszintes / talajjal érintkező szerkezetnél üres">Tájolás</th><th title="Nettó (belső síkon mért) méretekkel, a nyílászárók kivágása nélkül: közvetlenül, vagy hossz × magasság">Méret (nettó méretekkel, nyílásokkal)</th>{opak.some((f) => f.meret) && <th class="szam" title="A helyiségeknél megadott külső falhosszak összege ennél a rétegrendnél – kattintásra átveszi">Helyiségekből</th>}<th class="szam" title="A falfelület a nyílászárókkal együtt">Falfelület, m²</th><th class="szam" title="A felülethez rendelt nyílászárók (a Nyílászárók táblázat „Falban” oszlopa) – a program levonja a falfelületből">− Nyílászárók, m²</th><th class="szam" title="A számításba kerülő felület: falfelület − nyílászárók">= Opak felület, m²</th><th>Hőhidasság</th></tr></thead>
            <tbody>
              {opak.map((f) => {
                const r = p.retegrendek.find((x) => x.id === f.retegrendId);
                const chiOpciok = CHI_VALASZTEK.filter((c) => !r || c.szerep === r.szerep || (r.szerep === 'teto' && c.szerep === 'teto'));
                const hH = falhosszHelyisegekbol(p, f.retegrendId);
                const chiNem = !!p.hohidMod && p.hohidMod !== 'chi' && chiErvenyes(p, f) === 0 && (f.chi ?? 0) > 0;
                const nyFal = p.feluletek.filter((x) => x.fajta === 'nyilaszaro' && x.szuloId === f.id);
                const nyDb = nyFal.reduce((a, x) => a + (x.darab ?? 1), 0), nyA = nyFal.reduce((a, x) => a + feluletNettoA(p, x), 0);
                const netto = feluletNettoA(p, f);
                return (
                  <tr {...huzasProps('opak', f.id, athelyez)}>
                    <td style="white-space:nowrap"><Fogantyu cimke={f.nev} fel={() => lep(f.id, -1)} le={() => lep(f.id, 1)} /><button class="sor-torol" title="Törlés" aria-label={`${f.nev} törlése`} onClick={() => torol(f.id)}>✕</button></td>
                    {/* a megnevezés és a rétegrend egy cellában: széles képernyőn egymás mellett, keskenyen egymás alatt – mindkettő olvasható */}
                    <td class="t-nevret"><div class="nevret">
                      <Szoveg ertek={f.nev} valt={(v) => fv(f.id, (x) => { x.nev = v; })} />
                      <Valaszto tobbsoros cimke="Rétegrend" ertek={f.retegrendId} ures="Válassz…" valt={(v) => fv(f.id, (x) => { x.retegrendId = v; })} opciok={retegrendOpciok(false)} />
                    </div></td>
                    <td class="t-hatar">
                      <div class="sorban">
                        <select aria-label="Határoló tér" title={f.talajFal ? 'Fűtött pince talajjal érintkező fala (4.27–4.28): az egyenértékű U a talaj hatásával, a padló mélysége szerint' : undefined} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; fv(f.id, (x) => {
                          if (v === 'talaj') { x.hatar = 'kulso'; x.talajFal = { z: x.meret?.magassag ?? 3 }; x.chi = 0; }
                          else { delete x.talajFal; x.hatar = v as HatarKod; }
                        }); }}>
                          {HATAROK.map((o) => <option value={o.ertek} selected={!f.talajFal && o.ertek === f.hatar}>{o.nev}</option>)}
                          <option value="talaj" selected={!!f.talajFal}>Talaj (fűtött pince fala)</option>
                        </select>
                        {f.talajFal && <span title="Mélység a terepszinttől"><Szam cimke="Mélység a terepszinttől" ertek={f.talajFal.z} egyseg="m" valt={(v) => fv(f.id, (x) => { x.talajFal = { z: Math.max(0.5, v) }; if (x.meret) { x.meret.magassag = Math.max(0.5, v); x.A = Math.round(x.meret.hossz * x.meret.magassag * 100) / 100; } })} /></span>}
                      </div>
                    </td>
                    <td class="t-taj"><Valaszto cimke="Tájolás" ertek={f.tajolas ?? undefined} ures="–" opciok={TAJOLASOK} valt={(v) => modosit((q) => {
                      const x = q.feluletek.find((y) => y.id === f.id)!; const regi = x.tajolas ?? null; const uj = (v || null) as typeof x.tajolas;
                      x.tajolas = uj;
                      // a névben lévő égtáj (pl. „Homlokzati fal – D”) és a falban lévő, vele egy irányba néző nyílászárók követik
                      if (regi && uj && x.nev.endsWith(` – ${regi}`)) x.nev = `${x.nev.slice(0, -regi.length)}${uj}`;
                      for (const n of q.feluletek) if (n.fajta === 'nyilaszaro' && n.szuloId === x.id && (n.tajolas ?? null) === regi) { n.tajolas = uj; delete n.tajolasTipp; }
                    })} /></td>
                    <td class="t-meret">
                      <div class="sorban">
                        <select class="t-mod" aria-label="Felület megadása" title="Felület közvetlenül, vagy határoló hossz × magasság" value={f.meret ? 'meret' : 'A'} onChange={(e) => fv(f.id, (x) => {
                          if ((e.target as HTMLSelectElement).value === 'meret') { const h = falhosszHelyisegekbol(p, x.retegrendId) || Math.round(((x.A ?? 0) / atlagBelmagassag(p)) * 100) / 100; x.meret = { hossz: h, magassag: atlagBelmagassag(p) }; x.A = Math.round(h * x.meret.magassag * 100) / 100; }
                          else delete x.meret;
                        })}>
                          <option value="A">Felület</option>
                          <option value="meret">h × m</option>
                        </select>
                        {f.meret ? <>
                          <Szam cimke="Határoló hossz" ertek={f.meret.hossz} egyseg="m" valt={(v) => fv(f.id, (x) => { x.meret!.hossz = v; x.A = Math.round(v * x.meret!.magassag * 100) / 100; })} />
                          <span class="halkabb">×</span>
                          <Szam cimke="Magasság (belmagasság)" ertek={f.meret.magassag} egyseg="m" valt={(v) => fv(f.id, (x) => { x.meret!.magassag = v; x.A = Math.round(x.meret!.hossz * v * 100) / 100; })} />
                        </> : <Szam cimke="Falfelület (nettó méretekkel, nyílásokkal)" ertek={f.A} egyseg="m²" valt={(v) => fv(f.id, (x) => { x.A = v; })} />}
                      </div>
                    </td>
                    {opak.some((q) => q.meret) && <td class="szam">{f.meret && hH > 0 && Math.abs(hH - f.meret.hossz) > 0.01
                      ? <button class="link-gomb" title="A hossz átvétele a helyiségeknél megadott külső falhosszakból" onClick={() => fv(f.id, (x) => { x.meret!.hossz = falhosszHelyisegekbol(p, x.retegrendId); x.A = Math.round(x.meret!.hossz * x.meret!.magassag * 100) / 100; })}>← {sz(hH, 2)} m</button>
                      : f.meret && hH > 0 ? <span class="halkabb" title="A hossz megegyezik a helyiségekből adódóval">✓</span> : ''}</td>}
                    <td class="szam">{sz(f.A, 2)}</td>
                    <td class="szam">{nyDb ? <span title={`${nyDb} db nyílászáró ebben a felületben – levonva`}>− {sz(nyA, 2)} <span class="halkabb">({nyDb} db)</span></span> : <span class="halkabb">–</span>}</td>
                    <td class={`szam${nyA > (f.A ?? 0) + 0.005 ? ' hiba-cella' : ''}`} title={nyA > (f.A ?? 0) + 0.005 ? `A felülethez rendelt nyílászárók (${sz(nyA, 2)} m²) nagyobbak a falfelületnél – a falfelület a nyílászárók kivágása nélkül értendő` : undefined}><strong>{sz(netto, 2)}</strong></td>
                    <td class="t-valaszto t-chi">
                      <div class="sorban">
                        <select aria-label="Hőhidasság" title={chiNem ? 'χ nem számít – Ψ·l a Hőhidak lépésből' : undefined} onChange={(e) => { const i = Number((e.target as HTMLSelectElement).value); fv(f.id, (x) => { x.chiKod = i; x.chi = CHI_VALASZTEK[i]!.ertek; }); }}>
                          <option value="" selected={f.chiKod === undefined && f.chi === undefined}>Válassz…</option>
                          {CHI_VALASZTEK.map((c, i) => ({ c, i })).filter(({ c }) => chiOpciok.includes(c)).map(({ c, i }) => (
                            <option value={String(i)} selected={f.chiKod !== undefined ? f.chiKod === i : f.chi === c.ertek && chiOpciok.findIndex((x) => x.ertek === c.ertek) === chiOpciok.indexOf(c)}>{c.nev} (χ = {kov(c.ertek)})</option>
                          ))}
                        </select>
                        {chiNem && <span class="halkabb" title="χ nem számít – Ψ·l a Hőhidak lépésből">Ψ·l</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            {opak.length > 1 && (() => { const br = opak.reduce((s2, f) => s2 + (f.A ?? 0), 0), ne = opak.reduce((s2, f) => s2 + feluletNettoA(p, f), 0);
              return <tfoot><tr><td /><td colSpan={opak.some((f) => f.meret) ? 5 : 4}>Összesen ({opak.length} felület)</td><td class="szam">{sz(br, 2)}</td><td class="szam">{br - ne > 0.005 ? `− ${sz(br - ne, 2)}` : '–'}</td><td class="szam"><strong>{sz(ne, 2)}</strong></td><td /></tr></tfoot>; })()}
          </table>
        </div>
        <button class="gomb" style="margin-top:12px" onClick={() => modosit((q) => {
          const rid = q.retegrendek.find((r) => r.szerep === 'fal')?.id;
          const h = falhosszHelyisegekbol(q, rid), m = atlagBelmagassag(q);
          q.feluletek.push({ id: ujId(), nev: 'Homlokzati fal', fajta: 'opak', retegrendId: rid, hatar: 'kulso', meret: { hossz: h, magassag: m }, A: Math.round(h * m * 100) / 100, chi: 0.2 });
        })}>Felület hozzáadása</button>
        <span style="margin-left:12px"><OsszesTorles db={opak.length + padlok.length} mit="határoló felületet (fal, födém, tető, talajon fekvő padló)" megjegyzes="A nyílászárók megmaradnak, fal nélkül." torol={() => modosit((q) => { const ids = new Set(q.feluletek.filter((f) => f.fajta !== 'nyilaszaro').map((f) => f.id)); q.feluletek = q.feluletek.filter((f) => f.fajta === 'nyilaszaro'); for (const f of q.feluletek) { if (f.szuloId && ids.has(f.szuloId)) delete f.szuloId; if (f.padlo?.falIds) { f.padlo.falIds = f.padlo.falIds.filter((x) => !ids.has(x)); if (!f.padlo.falIds.length) delete f.padlo.falIds; } } })} /></span>
      </section>

      <Osszesites p={p} modosit={modosit} />

      <section class="szakasz">
        <h2>Nyílászárók</h2>
        <p class="halk">A tájolás és a dőlés a havi sugárzási nyereséghez kell (2. függ. 1.6. táblázat). Ha a nyílászárót egy falhoz rendeled, a fal felületéből levonódik.</p>
        {nyMind.length > 5 && (
          <div class="gombsor" style="gap:12px;margin:8px 0;align-items:flex-end">
            <label class="mezo"><span>Égtáj</span><select value={nySzuro.taj} onChange={(e) => setNySzuro({ ...nySzuro, taj: (e.target as HTMLSelectElement).value })}><option value="">Mind</option>{klima.TAJOLASOK.filter((t) => nyMind.some((f) => f.tajolas === t)).map((t) => <option value={t}>{t}</option>)}</select></label>
            <label class="mezo"><span>Szint</span><select value={nySzuro.szint} onChange={(e) => setNySzuro({ ...nySzuro, szint: (e.target as HTMLSelectElement).value })}><option value="">Mind</option>{nyOpc(nyMind.flatMap(nySzint)).sort((a, b) => szintRend(a) - szintRend(b)).map((t) => <option value={t}>{t}</option>)}</select></label>
            <label class="mezo"><span>Épület</span><select value={nySzuro.epulet} onChange={(e) => setNySzuro({ ...nySzuro, epulet: (e.target as HTMLSelectElement).value })}><option value="">Mind</option>{nyOpc(nyMind.map(nyEpulet)).map((t) => <option value={t}>{t}</option>)}</select></label>
            <span class="halkabb">{ny.length} / {nyMind.length} sor · {sz(ny.reduce((s, f) => s + (f.darab ?? 1) * nyResz(f), 0), 0)} db · {sz(ny.reduce((s, f) => s + feluletNettoA(p, f) * nyResz(f), 0), 1)} m²{nySzuro.szint ? ' (a szintre eső rész)' : ''}</span>
          </div>
        )}
        <ArnyekoloKioszto p={p} modosit={modosit} />
        {nyJelzes && <div class={nyJelzes.hiba ? 'hiba-doboz' : 'figyelmeztetes'} style="margin:8px 0;display:flex;gap:12px;align-items:flex-start"><span style="flex:1">{nyJelzes.uzenet}</span><button class="link-gomb" onClick={() => setNyJelzes(null)}>Bezár</button></div>}
        <div class="tabla-gorgeto">
          <table class="tabla">
            <thead><tr><th aria-label="Kibontás és törlés"></th>{nyFej('tipus', 'Típus')}{nyFej('db', 'Db', { class: 'szam' })}{nyFej('tajolas', 'Tájolás')}{nyFej('doles', 'Dőlés')}{nyFej('fal', 'Falban')}{nyFej('helyiseg', 'Helyiség')}{nyFej('felulet', 'Felület', { class: 'szam' })}{nyFej('arnyekolo', 'Árnyékoló')}{nyFej('farny', <>F<sub>árny</sub></>, { class: 'szam', title: 'Külső akadályok miatti árnyékoltsági tényező (6.25: Fh · Fv · Ff), a fűtési hónapok átlaga – kattintásra az árnyékvetők szöge adható meg' })}{nyFej('napny', <>Napnyereség<br /><span class="halkabb">idény / év, kWh</span></>, { class: 'szam', title: 'Passzív szoláris nyereség Qsd = Au · 0,9 · gn · F · Gs' })}</tr></thead>
            <tbody>
              {nyCsoportok.map(({ k, tagok }) => {
                const f = tagok[0]!; const ids = new Set(tagok.map((x) => x.id));
                // a módosítás után a sor egy már meglévő, azonos típusú és elhelyezésű sorral összevonódhat: ezt jelezzük, és a közös sort kibontva kiemeljük
                const fvCs = (fn: (x: Felulet) => void) => {
                  const minta = structuredClone(f); fn(minta); const uk = nyKulcs(minta);
                  const masik = uk !== k ? nyCsoportok.find((c) => c.k === uk) : undefined;
                  modosit((q) => { for (const x of q.feluletek) if (ids.has(x.id)) fn(x); });
                  // a nyitott árnyékolás-panel a sorral együtt marad (a kulcs az árnyékolással változik)
                  if (arnyNyitva === k && uk !== k) setArnyNyitva(uk);
                  if (masik) {
                    const ossz = masik.tagok.reduce((a, x) => a + (x.darab ?? 1), 0) + tagok.reduce((a, x) => a + (x.darab ?? 1), 0);
                    setNyJelzes({ k: uk, uzenet: `A módosított sor (${db} db) összevonódott egy azonos típusú és elhelyezésű (tájolás, dőlés, fal, árnyékolás) meglévő sorral – most együtt ${ossz} db, ${masik.tagok.length + tagok.length} helyiségsorral. A kibontott sorokban külön-külön látszanak; ha nem ezt akartad, állítsd vissza az előző értéket.` });
                    setNyNyitva((x) => new Set(x).add(uk));
                  } else setNyJelzes(null);
                };
                const nt = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId);
                const ar = nt?.arnyekolo ? ARNYEKOLOK.find((a) => a.kod === nt.arnyekolo!.kod) : undefined;
                const napny = tagok.map((x) => { const n = nyilasNapnyereseg(p, x); return n ? { ideny: n.ideny * nyResz(x), ev: n.ev * nyResz(x) } : null; }).reduce<{ ideny: number; ev: number } | null>((a, x) => (x ? { ideny: (a?.ideny ?? 0) + x.ideny, ev: (a?.ev ?? 0) + x.ev } : a), null);
                const db = tagok.reduce((s2, x) => s2 + (x.darab ?? 1) * nyResz(x), 0);
                const nyitott = nyNyitva.has(k);
                const helyNev = (x: Felulet) => p.helyisegek.find((h) => h.id === x.helyisegId)?.nev;
                const helyek = [...new Set(tagok.map(helyNev).filter(Boolean))];
                return (<>
                  <tr style={nyJelzes?.k === k ? 'outline:2px solid var(--figyelem, #e0a100);outline-offset:-2px' : ''}>
                    <td style="white-space:nowrap">
                      <button class="sor-nyit" aria-expanded={nyitott} title={nyitott ? 'Helyiségek elrejtése' : 'Helyiségek megjelenítése'} onClick={() => setNyNyitva((x) => { const y = new Set(x); if (y.has(k)) y.delete(k); else y.add(k); return y; })}>{nyitott ? '▾' : '▸'}</button>
                      <button class="sor-torol" title={tagok.length > 1 ? `Törlés (mind a ${tagok.length} sor)` : 'Törlés'} aria-label="Törlés" onClick={() => modosit((q) => { q.feluletek = q.feluletek.filter((x) => !ids.has(x.id)); })}>✕</button>
                    </td>
                    <td class="t-valaszto"><NyTipusValaszto p={p} ertek={f.nyilaszaroId} valt={(v) => fvCs((x) => { x.nyilaszaroId = v; })} /></td>
                    <td style="min-width:58px">{tagok.length === 1 && !nySzuro.szint
                      ? <Szam cimke="Darab" ertek={f.darab ?? 1} lepes={1} min={1} valt={(v) => fv(f.id, (x) => { x.darab = Math.max(1, Math.round(v)); })} />
                      : tagok.every((x) => nyResz(x) === 1)
                      ? <span title={`Összes darab; változtatáskor a különbség az utolsó helyiségsor(ok)nál jelentkezik (soronként legalább 1 db) – helyiségenként a kibontott sorokban állítható`}><Szam cimke="Darab összesen" kilepeskor ertek={db} lepes={1} valt={(v) => {
                        const uj = Math.round(v);
                        if (uj < tagok.length) { setNyJelzes({ k, hiba: true, uzenet: `${uj} db nem állítható be: a sor ${tagok.length} helyiségsorból áll, mindegyikben legalább 1 db. Csökkentsd vagy töröld a helyiségsorokat a kibontott sorokban (▸).` }); setNyNyitva((x) => new Set(x).add(k)); return; }
                        setNyJelzes(null); darabOsszes([...ids], uj);
                      }} /></span>
                      : <span class="szam" style="display:block;text-align:right" title="A helyiségenkénti darabszám a kibontott sorokban módosítható">{sz(db, Number.isInteger(db) ? 0 : 1)}</span>}</td>
                    <td style="min-width:84px" class={tagok.some((x) => x.tajolasTipp) ? 'becsult' : undefined} title={tagok.some((x) => x.tajolasTipp) ? 'Becsült tájolás – tervből: a nyílás nem volt egyértelműen falhoz köthető; ellenőrizd (módosításkor a jelölés eltűnik).' : undefined}><Valaszto cimke="Tájolás" ertek={f.tajolas ?? undefined} valt={(v) => fvCs((x) => { x.tajolas = v; delete x.tajolasTipp; })} opciok={TAJOLASOK} /></td>
                    <td style="min-width:110px"><Valaszto cimke="Dőlés" ertek={String(f.hajlasszog ?? 90)} valt={(v) => fvCs((x) => { x.hajlasszog = Number(v) as Felulet['hajlasszog']; })} opciok={HAJLAS} /></td>
                    <td class="t-fal"><Valaszto cimke="Szülő fal" ertek={f.szuloId} ures="Nincs levonás" valt={(v) => fvCs((x) => { x.szuloId = v || undefined; })} opciok={opak.map((o) => ({ ertek: o.id, nev: o.nev }))} /></td>
                    <td class="halkabb t-egysor" title={helyek.join(', ')}>{helyek.length === 1 ? helyek[0] : helyek.length ? `${helyek.length} helyiség` : '–'}</td>
                    <td class="szam">{sz(tagok.reduce((s2, x) => s2 + feluletNettoA(p, x) * nyResz(x), 0), 2)} m²</td>
                    <td class="t-arny">{ablakTipusE(nt ?? ({} as never)) ? (() => {
                      // (az elhelyezés saját árnyékolója – „a típus szerint” a nyílászáró-típusét veszi)
                      const sajat = tagok.every((x) => x.arnyekolo === f.arnyekolo) ? f.arnyekolo : 'vegyes';
                      return <select aria-label="Árnyékoló" title={sajat === undefined ? `A típus szerint: ${ar?.megnevezes ?? 'nincs'}` : undefined} value={sajat === undefined ? '' : sajat === null ? '-' : sajat === 'vegyes' ? '~' : sajat.kod} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; if (v === '~') return; fvCs((x) => { if (v === '') delete x.arnyekolo; else x.arnyekolo = v === '-' ? null : arnyekoloAdat(v) ?? null; }); }}>
                        <option value="">{ar ? `${ar.megnevezes} (típus)` : 'nincs (típus)'}</option>
                        <option value="-">nincs</option>
                        {sajat === 'vegyes' && <option value="~">vegyes</option>}
                        {ARNYEKOLOK.map((a) => <option value={a.kod}>{a.megnevezes}</option>)}
                      </select>;
                    })() : <span class="halkabb">–</span>}</td>
                    <td style="width:64px;text-align:right">{(() => { const a = nyilasArnyek(f, p); const Ft = a ? [9, 10, 11, 0, 1, 2, 3].reduce((s2, m) => s2 + a.F[m]!, 0) / 7 : 1; return <button class="link-gomb" title="Árnyékvetők (környező tárgyak, horizont, erkély/előtető, oldalfal) megadása" onClick={() => setArnyNyitva(arnyNyitva === k ? null : k)}>{sz(Ft, 2)}{a ? ' ◔' : ''}</button>; })()}</td>
                    <td class="szam" style="white-space:nowrap">{napny ? <>{sz(napny.ideny, 0)} / {sz(napny.ev, 0)}</> : '–'}</td>
                  </tr>
                  {arnyNyitva === k && (() => {
                    const a = f.arnyekvetok ?? {};
                    const g = f.benapozas ?? {};
                    const all = (mez: 'horizont' | 'vizszintes' | 'fuggoleges', v: number) => fvCs((x) => { const u = { ...(x.arnyekvetok ?? {}) }; if (v > 0) u[mez] = Math.min(90, v); else delete u[mez]; if (Object.keys(u).length) x.arnyekvetok = u; else delete x.arnyekvetok; });
                    const geo = (fn: (b: NyilasBenapozas) => void) => fvCs((x) => { const b: NyilasBenapozas = JSON.parse(JSON.stringify(x.benapozas ?? {})); fn(b); for (const kk of ['eloteto', 'oldalfal'] as const) if (b[kk] && !(b[kk]!.kinyulas > 0)) delete b[kk]; if (Object.keys(b).length) x.benapozas = b; else delete x.benapozas; });
                    const t = nyilasArnyek(f, p);
                    const fut = [9, 10, 11, 0, 1, 2, 3], nyar = [4, 5, 6, 7, 8];
                    const atl = (l: number[] | undefined, h: number[]) => (l ? h.reduce((s2, m) => s2 + l[m]!, 0) / h.length : 1);
                    const fugg = (f.hajlasszog ?? 90) === 90;
                    const szintek = nyilasSzintek(p, f), padlok = szintPadlok(p);
                    const z0 = uvegAlja(p, f, szintek[0] ?? null, padlok);
                    const hatasok = szintek.map((szn) => ({ szn, z: uvegAlja(p, f, szn, padlok).z, h: targyHatasok(p, f, uvegAlja(p, f, szn, padlok).z) }));
                    const vanKornyezet = (p.benapozas?.objektumok.length ?? 0) > 0;
                    const pontos = p.benapozas?.modszer === 'pontos';
                    return (
                      <tr class="alsor"><td /><td colSpan={10}>
                        <div class="arny-racs">
                          <fieldset class="gep-csoport"><legend>Környező tárgyak (horizont)</legend>
                            {vanKornyezet
                              ? (hatasok.some((x) => x.h.length)
                                ? <ul class="arny-lista">{hatasok.map((x) => x.h.map((h) => <li>{h.obj.nev} <span class="halkabb">({OBJEKTUM_TIPUSOK[h.obj.tipus].nev.toLowerCase()}{h.takaras < 1 ? `, takarás ${sz(h.takaras * 100, 0)}%` : ''}){szintek.length > 1 ? ` · ${x.szn ?? 'földszint'}` : ''}</span> <strong>{sz(h.szog, 0)}°</strong></li>))}</ul>
                                : <p class="halkabb">A „{f.tajolas ?? '–'}” homlokzat előtt nincs az üvegalj fölé érő tárgy.</p>)
                              : <p class="halkabb">Környező tárgyak a lap alján, a „Benapozás” szakaszban adhatók meg.</p>}
                            <div class="gombsor" style="align-items:flex-end;gap:10px;flex-wrap:wrap">
                              <Mezo rovid cim="Üvegalj a terep felett" sugo={g.uvegAlja === undefined ? `becsült (${szintek[0] ?? 'földszint'}${(nt?.magassag ?? 0) >= 2 ? ', ajtó' : ', parapet 0,9 m'})` : 'kézi érték'}><Szam ertek={g.uvegAlja ?? Math.round(z0.z * 100) / 100} egyseg="m" valt={(v) => geo((b) => { b.uvegAlja = v; })} />{g.uvegAlja !== undefined && <button class="link-gomb" title="Vissza a szintből becsült értékre" onClick={() => geo((b) => { delete b.uvegAlja; })}>becsült</button>}</Mezo>
                              <Mezo rovid cim="További horizont (kézi)" sugo="Terep, távoli beépítés: az üvegalj síkjától mért szög (1.1. ábra)"><Szam ertek={a.horizont ?? 0} egyseg="°" valt={(v) => all('horizont', v)} /></Mezo>
                              {pontos && <Mezo rovid cim="Helye a homlokzaton" sugo="a homlokzat közepétől, vele szemben állva jobbra +"><Szam ertek={g.hely ?? 0} egyseg="m" valt={(v) => geo((b) => { if (v) b.hely = v; else delete b.hely; })} /></Mezo>}
                            </div>
                          </fieldset>
                          {fugg && <fieldset class="gep-csoport"><legend>Előtető, erkélylemez (vízszintes)</legend>
                            <div class="gombsor" style="align-items:flex-end;gap:10px;flex-wrap:wrap">
                              <Mezo rovid cim="Kinyúlás" sugo="az üvegezés síkjától"><Szam ertek={g.eloteto?.kinyulas ?? 0} egyseg="m" valt={(v) => geo((b) => { b.eloteto = { kinyulas: Math.max(0, v), tav: b.eloteto?.tav ?? 0.3 }; })} /></Mezo>
                              <Mezo rovid cim="Magasság" sugo="az üvegezés felső síkja fölött"><Szam ertek={g.eloteto?.tav ?? 0.3} egyseg="m" valt={(v) => geo((b) => { if (b.eloteto) b.eloteto.tav = Math.max(0, v); })} /></Mezo>
                              {pontos && g.eloteto && <Mezo rovid cim="Hossza" sugo="a homlokzat mentén (0 = végig)"><Szam ertek={g.eloteto.szelesseg ?? 0} egyseg="m" valt={(v) => geo((b) => { if (b.eloteto) { if (v > 0) b.eloteto.szelesseg = v; else delete b.eloteto.szelesseg; } })} /></Mezo>}
                              {g.eloteto ? <span class="arny-szog">= {sz(szogMeretbol(g.eloteto.kinyulas, g.eloteto.tav), 0)}°</span>
                                : <Mezo rovid cim="vagy szög" sugo="1.2. ábra"><Szam ertek={a.vizszintes ?? 0} egyseg="°" valt={(v) => all('vizszintes', v)} /></Mezo>}
                            </div>
                          </fieldset>}
                          {fugg && <fieldset class="gep-csoport"><legend>Oldalfal, kiugró épületrész (függőleges)</legend>
                            <div class="gombsor" style="align-items:flex-end;gap:10px;flex-wrap:wrap">
                              <Mezo rovid cim="Kinyúlás" sugo="az üvegezés síkjától"><Szam ertek={g.oldalfal?.kinyulas ?? 0} egyseg="m" valt={(v) => geo((b) => { b.oldalfal = { kinyulas: Math.max(0, v), tav: b.oldalfal?.tav ?? 0.3 }; })} /></Mezo>
                              <Mezo rovid cim="Távolság" sugo="az üvegezés oldalsó síkjától"><Szam ertek={g.oldalfal?.tav ?? 0.3} egyseg="m" valt={(v) => geo((b) => { if (b.oldalfal) b.oldalfal.tav = Math.max(0, v); })} /></Mezo>
                              {pontos && g.oldalfal && <Mezo rovid cim="Oldal" sugo="vele szemben állva"><Valaszto cimke="Oldal" ertek={g.oldalfal.oldal ?? 'mindket'} opciok={[{ ertek: 'mindket', nev: 'mindkét oldalon' }, { ertek: 'bal', nev: 'bal oldalon' }, { ertek: 'jobb', nev: 'jobb oldalon' }]} valt={(v) => geo((b) => { if (b.oldalfal) { if (v === 'mindket') delete b.oldalfal.oldal; else b.oldalfal.oldal = v; } })} /></Mezo>}
                              {g.oldalfal ? <span class="arny-szog">= {sz(szogMeretbol(g.oldalfal.kinyulas, g.oldalfal.tav), 0)}°</span>
                                : <Mezo rovid cim="vagy szög" sugo="1.3. ábra"><Szam ertek={a.fuggoleges ?? 0} egyseg="°" valt={(v) => all('fuggoleges', v)} /></Mezo>}
                            </div>
                          </fieldset>}
                          <fieldset class="gep-csoport"><legend>Eredmény</legend>
                            <Mezo rovid cim="További tényező" sugo="kézi szorzó (1 = nincs)"><Szam ertek={f.arnyekolas ?? 1} lepes={0.05} min={0} valt={(v) => fvCs((x) => { x.arnyekolas = Math.min(1, Math.max(0, v)); if (x.arnyekolas === 1) delete x.arnyekolas; })} /></Mezo>
                            <p class="halkabb" style="margin:6px 0 0">{pontos ? <>Pontos módszer (napmozgás, sugárkövetés).</> : <>F<sub>árny</sub> = F<sub>h</sub>·F<sub>v</sub>·F<sub>f</sub> havonta (6.25, 2. függ. 1.3).</>} Fűtési hónapok átlaga <strong>{sz(atl(t?.F, fut), 2)}</strong>, nyári (hűtési) <strong>{sz(atl(t?.FH, nyar), 2)}</strong>{szintek.length > 1 ? ` – ${szintek.length} szint átlaga` : ''}.</p>
                            <button class="gomb halk-gomb semleges" style="margin-top:6px" onClick={() => setArnyNyitva(null)}>Kész</button>
                          </fieldset>
                        </div>
                      </td></tr>
                    );
                  })()}
                  {nyitott && tagok.map((x) => (
                    <tr class="alsor">
                      <td style="text-align:right"><button class="sor-torol" title="Törlés" aria-label={`${x.nev} törlése`} onClick={() => torol(x.id)}>✕</button></td>
                      <td colSpan={1} class="halkabb" style="padding-left:18px">{x.nev}{x.szintek?.length ? ` · ${x.szintek.join(' + ')}${x.szintek.length > 1 ? ` (a darabszám ${x.szintek.length} szint együtt)` : ''}` : ''}</td>
                      <td style="min-width:58px"><Szam cimke="Darab" ertek={x.darab ?? 1} lepes={1} min={1} valt={(v) => fv(x.id, (y) => { y.darab = Math.max(1, Math.round(v)); })} /></td>
                      <td colSpan={3} />
                      <td style="min-width:110px"><Valaszto cimke="Helyiség" ertek={x.helyisegId} ures="–" valt={(v) => fv(x.id, (y) => { y.helyisegId = v || undefined; })} opciok={helyisegOpciok} /></td>
                      <td class="szam halkabb">{sz(feluletNettoA(p, x), 2)} m²</td>
                      <td colSpan={3} />
                    </tr>
                  ))}
                </>);
              })}
            </tbody>
            {ny.length > 0 && (() => { const o = ny.map((f) => nyilasNapnyereseg(p, f)).reduce<{ ideny: number; ev: number }>((a, x) => ({ ideny: a.ideny + (x?.ideny ?? 0), ev: a.ev + (x?.ev ?? 0) }), { ideny: 0, ev: 0 }); return (
              <tfoot>
                <tr style="font-weight:600"><td colSpan={2}>Összesen{ny.length < nyMind.length || nySzuro.szint ? ' (szűrt)' : ''}</td><td class="szam">{sz(ny.reduce((s, f) => s + (f.darab ?? 1) * nyResz(f), 0), 0)} db</td><td colSpan={4} /><td class="szam">{sz(ny.reduce((s, f) => s + feluletNettoA(p, f) * nyResz(f), 0), 2)} m²</td><td colSpan={3} /></tr>
                <tr><td colSpan={10}>Passzív szoláris nyereség összesen (Q<sub>sd</sub> = A<sub>ü</sub> · 0,9 · g · F · G<sub>s</sub>, árnyékolással, hasznosítási tényező nélkül)</td><td class="szam" style="white-space:nowrap">{sz(o.ideny, 0)} / {sz(o.ev, 0)} kWh</td></tr>
                {eredmeny && (() => {
                  // fűtési idény (havi mérleg, ahol QF,net > 0): hőveszteség, szoláris nyereség és annak hasznosított része
                  const h = eredmeny.zonak.flatMap((z) => z.havi).filter((x) => x.QFnet > 0);
                  const veszt = h.reduce((a, x) => a + x.Qveszt, 0), qsd = h.reduce((a, x) => a + x.Qsd, 0), hasz = h.reduce((a, x) => a + x.eta * x.Qsd, 0);
                  return veszt > 0 ? (
                    <tr><td colSpan={11} class="halkabb">Fűtési hónapokban ({h.length} hó, QF,net &gt; 0): hőveszteség (transzmisszió + szellőzés) <strong>{sz(veszt, 0)} kWh</strong> · szoláris nyereség (g-vel) <strong>{sz(qsd, 0)} kWh</strong> ({sz((qsd / veszt) * 100, 0)}%) · ebből hasznosítható (η·Q<sub>sd</sub>) <strong>{sz(hasz, 0)} kWh</strong> ({sz((hasz / veszt) * 100, 0)}%)</td></tr>
                  ) : null;
                })()}
              </tfoot>
            ); })()}
          </table>
        </div>
        {ujNy ? (
          <div class="gombsor" style="margin-top:12px;align-items:flex-end">
            <Mezo cim="Csoport"><Valaszto ertek={ujNy.cs} valt={(v) => setUjNy({ cs: v, id: nyTagok(p, v)[0]?.id ?? '' })} opciok={nyCsoportOpciok(p)} /></Mezo>
            <Mezo cim="Nyílászáró"><Valaszto ertek={ujNy.id} ures="Válassz…" valt={(v) => setUjNy({ ...ujNy, id: v })} opciok={nyTagok(p, ujNy.cs).map((n) => ({ ertek: n.id, nev: n.nev }))} /></Mezo>
            <button class="gomb fo" disabled={!ujNy.id} onClick={() => { const n = p.nyilaszarok.find((x) => x.id === ujNy.id); modosit((q) => { q.feluletek.push({ id: ujId(), nev: n?.nev ?? 'Ablak', fajta: 'nyilaszaro', nyilaszaroId: ujNy.id, hatar: 'kulso', darab: 1, tajolas: 'D', hajlasszog: 90 }); }); setUjNy(null); }}>Hozzáad</button>
            <button class="gomb halk-gomb semleges" onClick={() => setUjNy(null)}>Mégse</button>
          </div>
        ) : <button class="gomb" style="margin-top:12px" disabled={!p.nyilaszarok.length} onClick={() => { const c = nyCsoportOpciok(p)[0]!.ertek; setUjNy({ cs: c, id: nyTagok(p, c)[0]?.id ?? '' }); }}>Nyílászáró hozzáadása</button>}
        <button class="gomb" style="margin-top:12px;margin-left:8px" title="Schüco FW 50+ alapértékkel; a típus a Nyílászárók lépésben átírható" onClick={() => modosit((q) => {
          let t = q.nyilaszarok.find((x) => x.kovetelmenyKod === 'fuggonyfal');
          if (!t) { t = fuggonyfalTipus(ujId(), 4, atlagBelmagassag(q) || 2.7); q.nyilaszarok.push(t); }
          q.feluletek.push({ id: ujId(), nev: 'Függönyfal', fajta: 'nyilaszaro', nyilaszaroId: t.id, hatar: 'kulso', darab: 1, tajolas: 'D', hajlasszog: 90 });
        })}>Függönyfal hozzáadása</button>
        <span style="margin-left:12px"><OsszesTorles db={nyMind.length} mit="nyílászáró-sort" torol={() => modosit((q) => { q.feluletek = q.feluletek.filter((f) => f.fajta !== 'nyilaszaro'); })} /></span>
        {!p.nyilaszarok.length && <span class="halkabb" style="margin-left:8px">Előbb vegyél fel nyílászáró-típust.</span>}
      </section>

      <section class="szakasz">
        <h2>Talajjal érintkező padló</h2>
        <p class="halk">Egyenértékű U-érték az MSZ EN ISO 13370 egyszerűsítésével (4.20–4.33 képlet): kitett kerület, csatlakozó fal vastagsága, perem-hőszigetelés. A padló-fal csatlakozás Ψ értékét a 6.4. táblázat adja.</p>
        <div style="display:flex;flex-direction:column;gap:12px">
          {padlok.map((f) => (
            <div class="kartya">
              <div class="racs">
                <Mezo cim="Megnevezés"><Szoveg ertek={f.nev} valt={(v) => fv(f.id, (x) => { x.nev = v; })} /></Mezo>
                <Mezo cim="Rétegrend"><Valaszto ertek={f.retegrendId} ures="Válassz…" valt={(v) => fv(f.id, (x) => { x.retegrendId = v; })} opciok={retegrendOpciok(true)} /></Mezo>
                <Mezo cim="Alapterület"><Szam ertek={f.A} egyseg="m²" valt={(v) => fv(f.id, (x) => { x.A = v; })} /></Mezo>
                <Mezo cim="Kitett kerület" sugo={f.padlo?.falIds?.length ? `A kijelölt külső falak hossza (${f.padlo.falIds.length} fal)` : 'Külső tér és fűtetlen tér felé'}>
                  {f.padlo?.falIds?.length
                    ? <div class="egyseg"><span class="szam-kijelzo">{sz(padloKerulet(p, f), 2)} m</span><button class="gomb halk-gomb" onClick={() => fv(f.id, (x) => { x.padlo!.P = padloKerulet(p, x); delete x.padlo!.falIds; })}>kézi</button></div>
                    : <Szam ertek={f.padlo?.P} egyseg="m" valt={(v) => fv(f.id, (x) => { x.padlo!.P = v; })} />}
                </Mezo>
                <Mezo cim="Csatlakozó fal vastagsága"><Szam ertek={f.padlo?.dfCm} egyseg="cm" valt={(v) => fv(f.id, (x) => { x.padlo!.dfCm = v; })} /></Mezo>
                <Mezo cim="Padló mélysége a terep alatt" sugo="±0,5 m-en belül: 0"><Szam ertek={f.padlo?.z} egyseg="m" valt={(v) => fv(f.id, (x) => { x.padlo!.z = v; })} /></Mezo>
                <Mezo cim="Perem-hőszigetelés">
                  <Valaszto ertek={f.padlo?.perem?.irany ?? 'nincs'} valt={(v) => fv(f.id, (x) => { x.padlo!.perem = v === 'nincs' ? undefined : { irany: v as 'vizszintes', D: x.padlo!.perem?.D ?? 0.5, dCm: x.padlo!.perem?.dCm ?? 10, R: x.padlo!.perem?.R ?? 2.5 }; })} opciok={[{ ertek: 'nincs', nev: 'Nincs' }, { ertek: 'fuggoleges', nev: 'Függőleges sáv a lábazaton' }, { ertek: 'vizszintes', nev: 'Vízszintes sáv a fal mentén' }]} />
                </Mezo>
                {f.padlo?.perem && <>
                  <Mezo cim={f.padlo.perem.irany === 'fuggoleges' ? 'Sáv mélysége a terep alatt' : 'Sáv szélessége'}><Szam ertek={f.padlo.perem.D} egyseg="m" valt={(v) => fv(f.id, (x) => { x.padlo!.perem!.D = v; })} /></Mezo>
                  <Mezo cim="Perem-hőszigetelés vastagsága"><Szam ertek={f.padlo.perem.dCm} egyseg="cm" valt={(v) => fv(f.id, (x) => { x.padlo!.perem!.dCm = v; })} /></Mezo>
                  <Mezo cim="Hővezetési ellenállása"><Szam ertek={f.padlo.perem.R} egyseg="m²K/W" valt={(v) => fv(f.id, (x) => { x.padlo!.perem!.R = v; })} /></Mezo>
                </>}
                {(() => { const pp = padloPsi(p, f); return pp.hohid
                  ? <Mezo cim="Ψ padló–fal csatlakozás" sugo={`A(z) „${pp.hohid.nev}” lábazati hőhíd-számításból (Hőhidak lépés)`}><div class="egyseg"><strong>{kov(pp.psi)}</strong><em>W/mK</em></div></Mezo>
                  : <Mezo cim="Ψ padló–fal csatlakozás" sugo="6.4. táblázat a falazat λ, a lábazat és a padló szigetelése szerint, vagy lábazati hőhíd-számításból (Hőhidak lépés)"><Szam ertek={f.padlo?.psiPF} egyseg="W/mK" valt={(v) => fv(f.id, (x) => { x.padlo!.psiPF = v; })} /></Mezo>; })()}
              </div>
              {(() => {
                const falak = opak.filter((o) => o.meret && o.hatar === 'kulso' && p.retegrendek.find((r) => r.id === o.retegrendId)?.szerep === 'fal');
                if (!falak.length) return <p class="halkabb" style="margin-top:8px">A kerület a külső falak hosszából is számolható, ha a homlokzati falakat „Hossz × magasság” módban adod meg.</p>;
                const kij = f.padlo?.falIds ?? [];
                return (
                  <fieldset class="fal-valaszto">
                    <legend>Kerület a földszinti külső falak hosszából {falak.length > 1 && <MindJelolo db={falak.filter((o) => kij.includes(o.id)).length} ossz={falak.length} szoveg="mind / egyik sem" valt={(be) => fv(f.id, (x) => { if (be) x.padlo!.falIds = falak.map((o) => o.id); else delete x.padlo!.falIds; })} />}</legend>
                    {falak.map((o) => (
                      <label class="jelolo"><input type="checkbox" checked={kij.includes(o.id)} onChange={(e) => fv(f.id, (x) => {
                        const l = new Set(x.padlo!.falIds ?? []);
                        if ((e.target as HTMLInputElement).checked) l.add(o.id); else l.delete(o.id);
                        x.padlo!.falIds = [...l];
                        if (!l.size) delete x.padlo!.falIds;
                      })} /> {o.nev} – {sz(o.meret!.hossz, 2)} m</label>
                    ))}
                    {p.meta.szintek > 1 && <span class="halkabb">Több szintnél csak a földszinti falszakaszokat jelöld ki.</span>}
                  </fieldset>
                );
              })()}
              <div class="gombsor" style="margin-top:12px;justify-content:flex-end"><button class="gomb halk-gomb" onClick={() => torol(f.id)}>Padló törlése</button></div>
            </div>
          ))}
        </div>
        <button class="gomb" style="margin-top:12px" onClick={() => modosit((q) => {
          const fal = q.retegrendek.find((r) => r.szerep === 'fal');
          q.feluletek.push({ id: ujId(), nev: 'Talajon fekvő padló', fajta: 'padlo', retegrendId: q.retegrendek.find((r) => r.szerep === 'padlo')?.id, hatar: 'kulso', A: geometria(q).AN, padlo: { P: 0, dfCm: fal ? fal.retegek.reduce((s, x) => s + x.dCm, 0) : 40, z: 0, psiPF: 0.15 } });
        })}>Padló hozzáadása</button>
        {!p.retegrendek.some((r) => r.szerep === 'padlo') && <span class="halkabb" style="margin-left:8px">Ehhez „{SZEREP_NEV.padlo}” rétegrend kell.</span>}
      </section>

      <section class="szakasz">
        <div class="kartya" style="display:flex;gap:32px;flex-wrap:wrap">
          <div><p class="halkabb">Lehűlő felület</p><h2>{sz(g.Alehulo, 1)} m²</h2></div>
          <div><p class="halkabb">Fűtött térfogat</p><h2>{sz(g.V, 1)} m³</h2></div>
          <div><p class="halkabb">Felület/térfogat arány</p><h2>{g.V > 0 ? sz(g.Alehulo / g.V, 3) : '–'} m²/m³</h2></div>
        </div>
      </section>

      <BenapozasSzakasz p={p} modosit={modosit} />

      <HotaroloKepesseg p={p} modosit={modosit} AN={g.AN} />
    </>
  );
}

/** Összesítés szerkezetenként (rétegrend × határ × tájolás): falfelület, levont nyílászárók, opak felület; azonos felületek összevonása. */
function Osszesites({ p, modosit }: { p: Projekt; modosit: Modosit }) {
  const opak = p.feluletek.filter((f) => f.fajta === 'opak');
  if (!opak.length) return null;
  // kapcsoló: az összesítés és az összevonás tájolásonként, vagy összesen (tájolástól függetlenül)
  const [mod, setMod] = useState<OsszevonasMod>('tajolas');
  const csop = new Map<string, { rr: string; hatar: HatarKod; taj: string; tajok: Set<string>; db: number; brutto: number; levon: number; netto: number }>();
  for (const f of opak) {
    const k = `${f.retegrendId}|${f.hatar}|${mod === 'osszesen' ? '*' : f.tajolas ?? '-'}`;
    const rr = p.retegrendek.find((r) => r.id === f.retegrendId)?.nev ?? '–';
    const c = csop.get(k) ?? { rr, hatar: f.hatar, taj: f.tajolas ?? '–', tajok: new Set<string>(), db: 0, brutto: 0, levon: 0, netto: 0 };
    if (f.tajolas) c.tajok.add(f.tajolas);
    const netto = feluletNettoA(p, f);
    c.db++; c.brutto += f.A ?? 0; c.netto += netto; c.levon += (f.A ?? 0) - netto;
    csop.set(k, c);
  }
  const sorok = [...csop.values()];
  const azonos = azonosFeluletek(p, mod);
  const tajSzoveg = (x: { taj: string; tajok: Set<string> }) => (mod === 'tajolas' ? x.taj : x.tajok.size ? [...x.tajok].sort((a, b) => klima.TAJOLASOK.indexOf(a as never) - klima.TAJOLASOK.indexOf(b as never)).join(', ') : '–');
  const kotetlen = p.feluletek.filter((f) => f.fajta === 'nyilaszaro' && !f.szuloId);
  const ossz = sorok.reduce((a, x) => ({ brutto: a.brutto + x.brutto, levon: a.levon + x.levon, netto: a.netto + x.netto }), { brutto: 0, levon: 0, netto: 0 });
  return (
    <section class="szakasz">
      <h2>Összesítés szerkezetenként</h2>
      <div class="gombsor" style="gap:12px;align-items:center;margin-bottom:8px">
        <Valaszto cimke="Összesítés és összevonás" ertek={mod} valt={(v) => setMod(v)} opciok={[{ ertek: 'tajolas', nev: 'Tájolás szerint' }, { ertek: 'osszesen', nev: 'Összesen (tájolástól függetlenül)' }]} />
      </div>
      <p class="halk">Az azonos rétegrendű, határú{mod === 'tajolas' ? ' és tájolású' : ''} felületek összesítve; az opak felület a falhoz rendelt nyílászárók levonásával adódik.</p>
      <div class="tabla-gorgeto"><table class="tabla">
        <thead><tr><th>Rétegrend</th><th>Határoló tér</th><th>Tájolás</th><th class="szam">Felületek</th><th class="szam">Falfelület</th><th class="szam">Nyílászárók</th><th class="szam">Opak felület</th></tr></thead>
        <tbody>{sorok.map((x) => (
          <tr><td>{x.rr}</td><td>{HATAR_NEV[x.hatar]}</td><td>{tajSzoveg(x)}</td><td class="szam">{x.db} db</td><td class="szam">{sz(x.brutto, 2)} m²</td><td class="szam">{x.levon > 0 ? `− ${sz(x.levon, 2)} m²` : '–'}</td><td class="szam">{sz(x.netto, 2)} m²</td></tr>
        ))}</tbody>
        <tfoot><tr><td colSpan={4}>Összesen</td><td class="szam">{sz(ossz.brutto, 2)} m²</td><td class="szam">− {sz(ossz.levon, 2)} m²</td><td class="szam">{sz(ossz.netto, 2)} m²</td></tr></tfoot>
      </table></div>
      {azonos.length > 0 && (
        <div class="gombsor" style="margin-top:10px">
          <button class="gomb" onClick={() => modosit((q) => { feluletekOsszevon(q, undefined, mod); })}>Azonos felületek összevonása {mod === 'osszesen' ? 'összesen' : 'tájolás szerint'} ({azonos.reduce((a, c) => a + c.length - 1, 0)} felület)</button>
          <span class="halkabb">Azonos szerkezet, határ{mod === 'tajolas' ? ', tájolás' : ''} és hőhidasság; a hosszak (vagy felületek), padlónál a terület és a kerület, nyílászárónál a darabszám összegződik.{mod === 'osszesen' ? ' Összesen: a különböző tájolású falak egy sorba kerülnek, tájolás nélkül – a referenciaépület üvegezési arányát ekkor a teljes homlokzatra számolja. A nyílászárók tájolásonként maradnak (a napnyereség miatt).' : ''}</span>
        </div>
      )}
      {kotetlen.length > 0 && <div class="figyelmeztetes" style="margin-top:10px">{kotetlen.length} nyílászáró-felület nincs falhoz rendelve, így egyik falból sem vonódik le: {kotetlen.map((f) => f.nev).join(', ')}. A „Falban” oszlopban rendeld a megfelelő falhoz.</div>}
    </section>
  );
}

/** Nyílászáró-csoportok a választóhoz („Csoport nélkül” a végén, ha van ilyen típus). */
function nyCsoportOpciok(p: Projekt): { ertek: string; nev: string }[] {
  const cs = (p.nyilaszaroCsoportok ?? []).filter((c) => p.nyilaszarok.some((n) => n.csoportId === c.id)).map((c) => ({ ertek: c.id, nev: c.nev }));
  return nyTagok(p, '').length || !cs.length ? [...cs, { ertek: '', nev: 'Csoport nélkül' }] : cs;
}
function nyTagok(p: Projekt, cs: string) {
  const ids = new Set((p.nyilaszaroCsoportok ?? []).map((c) => c.id));
  return p.nyilaszarok.filter((n) => (cs ? n.csoportId === cs : !n.csoportId || !ids.has(n.csoportId)));
}

/** Típusválasztó csoportonként tagolva. */
function NyTipusValaszto({ p, ertek, valt }: { p: Projekt; ertek: string | undefined; valt: (v: string) => void }) {
  const cs = nyCsoportOpciok(p);
  return (
    <select aria-label="Típus" onChange={(e) => valt((e.target as HTMLSelectElement).value)}>
      <option value="" selected={!ertek}>Válassz…</option>
      {cs.map((c) => (
        <optgroup label={c.nev}>
          {nyTagok(p, c.ertek).map((n) => <option value={n.id} selected={n.id === ertek}>{n.nev}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
