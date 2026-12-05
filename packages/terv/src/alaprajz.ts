/**
 * Alaprajz elemzése (1. kör): lépték, helyiségpecsétek és helyiségjegyzék, lakás/egység szerinti csoportosítás,
 * északjel felismerése. Csak a kinyert szövegekre és útvonalakra támaszkodik (rajzolóprogramtól független):
 * a helyiségpecsét általában kód / név / burkolat / „xx,xx m²” sorokból álló, egymás alatti szövegtömb.
 */
import { valosMeretarany } from './leptek';
import type { Lap, Szoveg, Utvonal } from './kinyeres';

export interface TervHelyiseg {
  kod?: string; nev: string; burkolat?: string; A: number;
  /** Hasznos alapterület, ha a pecsét a teljes (A) mellett külön is megadja („H: 4,06 m²” a „T: 6,48 m²” fölött –
   * tetőtérben a belmagasság szerinti hasznos rész): a fűtött alapterülethez ez számít, a geometriához A. */
  hasznosA?: number;
  /** A pecsét középpontja (pt, lapkoordináta). */
  x: number; y: number;
  /** A pecsét befoglaló téglalapja (pt). */
  bbox?: [number, number, number, number];
  /** Ha a pecsét mutatóvonallal (pont / nyíl végű vonal) jelöli a helyiséget: a mutatott pont. */
  mutato?: { x: number; y: number };
  /** Szaggatott (végjel nélküli) mutatóvonal végpontja – csak akkor használjuk, ha a pecsét helyén nincs helyiség. */
  mutatoTartalek?: { x: number; y: number };
  egyseg?: string;
  forras: 'pecset' | 'jegyzek';
  /** Kézzel, a rajzon kattintva felvett helyiség (pecsét nélküli zárt terület, pl. lépcső). */
  kezi?: boolean;
  /** Berajzolt gépkocsi pecsét nélküli, háromoldalt falazott terében felvett helyiség (garázs – a homlokzat szerint
   *  kapu nélkül kültéri beálló). */
  gepkocsi?: boolean;
  /** A helyiségjegyzékben szereplő terület (ha van és eltér, figyelmeztetünk). */
  jegyzekA?: number;
  /** Külső tér (terasz, erkély, kocsibeálló…) – alapból nem kerül a fűtött helyiségek közé. */
  kulter: boolean;
  /** Nyitott tér: a körvonala nagy részén nincs fal (udvar, rakodótér) – alapból kültér, a felhasználó átállíthatja. */
  nyitott?: boolean;
}

export interface Eszakjel {
  /** Az észak iránya a lap „felfelé” irányától, óramutató járásával egyezően, fokban (0…360). */
  szog: number;
  x: number; y: number; meret: number;
  forras: 'betu' | 'alak';
  /** Az alakból becsült irány előjele bizonytalan (180°-kal fordítható). */
  bizonytalan: boolean;
  /** Az alak ujjlenyomata – a felhasználói javítás megjegyzéséhez. */
  alairas?: string;
  bbox: [number, number, number, number];
}

export interface AlaprajzEredmeny {
  meretarany: number | null;
  /** 1 pt a lapon hány méter a valóságban. */
  mPerPt: number | null;
  helyisegek: TervHelyiseg[];
  egysegek: string[];
  /** Egységenként: épület (több épület egy lapon), megjelenő név (pl. „1. Lakás”), helyiségszám, alapterület. */
  egysegInfo: Record<string, { epulet?: string; nev?: string; db: number; A: number }>;
  eszak: Eszakjel | null;
  figyelmeztetesek: string[];
}

/** Ligatúrák és tipikus PDF-kódolási hibák javítása (pl. Archicad „tt” → „Ʃ”). */
export function szovegJavit(s: string): string {
  return s.replace(/Ʃ/g, 'tt').replace(/Ɵ/g, 'ti').replace(/Ơ/g, 'tf').replace(/ﬀ/g, 'ff').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/ﬃ/g, 'ffi').replace(/ﬄ/g, 'ffl').replace(/ﬅ|ﬆ/g, 'st').replace(/(\d)\s*[º˚]/g, '$1°').replace(/\s+/g, ' ').trim();
}

export const szamErtek = (s: string): number => Number(s.replace(/\s/g, '').replace(',', '.'));

/** Terület m²-ben; ezres tagolással is („1 042,93 m²”). */
const TERULET = /^(\d{1,3}(?:[ \u00a0]\d{3})+,\d{1,2}|\d{1,4}[,.]\d{1,2})\s*m\s*(²|2)?$/;
const KOD = /^[A-ZÁÉ]{0,3}\.?\s?\d{0,3}[.\-/]?\s?\d{1,3}[a-z]?$/;
/** Többtagú, pontokkal tagolt helyiség-/lakáskód: „A.F.L.4.”, „A.1.K.”, „B.F.L.1.3”, „L01.02”. */
export const KOD_TAGOLT = /^[A-ZÁÉ0-9]{1,4}(?:\.[A-ZÁÉ0-9]{1,4}){1,5}\.?$/;
/** Helyiségkód-e a szöveg (egyszerű „1.02”, „L01” vagy tagolt „A.F.L.4.”). */
export const kodE = (t: string) => (KOD.test(t) && /\d/.test(t)) || tagoltKod(t);
/** Tagolt kód: legalább három tag, vagy van benne számjegy (az „AKM. WC” rövidítés + név nem kód). */
export const tagoltKod = (t: string) => { const k = t.replace(/\s/g, ''); const tg = k.split('.').filter(Boolean); return KOD_TAGOLT.test(k) && (/\d/.test(k) || tg.length >= 3 || tg.every((x) => x.length === 1)); };
/** Létszám / férőhely a pecsét névsorában („15 FŐ”, „8 személy”): a név része, nem helyiségkód. */
const LETSZAM = /^\d{1,4}\s*(?:fő|főre|személy|személyes|szem\.|férőhely|fh\.?|ágy|ágyas)$/iu;
/** Szerkezeti elem neve (nem helyiség): korlát, mellvéd, üvegezett / üveg felület, attika, párkány. */
const ELEM_NEV = /(?:^|[\s(/-])(?:üveg|fém|acél|falazott|tömör)?\s*(?:korlát|mellvéd|attika|párkány)(?=$|[\s,.;:()/-])|üvegezett\s+felület|üvegfelület/i;
const BURKOLAT = /hajópadló|hajopadlo|fa ?padló|svéd ?padló|szalagparketta|epoxi|kerámia|keramia|parketta|parketa|laminált|lam\.|térkő|terko|beton|csempe|járólap|greslap|gres|pvc|linóleum|szőnyeg|padlószőnyeg|műgyanta|kő\b|kőlap|fa\s?burkolat|deszka|vinyl|vinil|esztrich|kavics|aszfalt|gumi|burkolat|kulé/i;
/** Kert, parkoló (szabadtéri) – a mélygarázs / garázs parkolója fűtetlen helyiség, nem kültér. */
const KULTER2 = /(?:^|[\s(/-])(?:saját\s+|közös\s+|belső\s+)?kert(?:rész|terület)?(?=$|[\s,.;:()/-])|áttörés|beömlő\s+nyílás|légbeszívó|légakna|zöldfelület|zöld\s*felület|(?:^|[\s(/-])parkoló(?:hely|helyek|k)?(?=$|[\s,.;:()/-])|gépkocsi\s*beálló|gk\.?\s*beálló|fedett\s+(?:bejárat|bejáró|beálló|terasz|kiülő|tároló|lépcső|előtér|átjáró|járda|pihenő)|előtető|kiülő|szaletli|pergola|gépállás/i;
const kulterE = (nev: string) => KULTER.test(nev) || (KULTER2.test(nev) && !/garázs|garazs|teremgarázs/i.test(nev));
const KULTER = /terasz|erkély|erkely|loggia|kocsibeálló|kocsibeallo|járda|tornác|tornac|előkert|udvar|árkád|lépcsőfeljáró|kerti|bejáró|bejaro|kukatároló|kukataroló|hulladéktároló|szemetes|(?:^|[\s(/-])(?:nem\s+járható\s+)?(?:lapos|zöld|zold)?(?:tető|teto)(?!t?éri|teri)(?:tér|ter|kert|felület|felulet)?(?:\b|$|[\s,.)])/i;
/** Tető, lapostető, zöldtető, tetőtér (a „tetőtéri szoba” nem): nem helyiség, hanem külső / fűtetlen tér. */
export const kulterNev = (nev: string) => kulterE(nev);

const kozep = (t: Szoveg) => t.x + t.szel / 2;
const vizszintes = (t: Szoveg) => Math.abs(t.szog) < 2;

/**
 * A lap méretaránya (1:M). A rajzelemekkel (utvonalak) a VALÓS lépték: a lapra írt, ha a méretláncok nem cáfolják,
 * különben a méretláncokból kalibrált (kicsinyítve nyomtatott PDF) – lásd leptek.ts.
 */
export function meretaranyKeres(sz: Szoveg[], utvonalak?: Lap['utvonalak']): number | null {
  const irt = meretaranyIrt(sz);
  return utvonalak ? valosMeretarany(sz, utvonalak, irt) : irt;
}

/** A lapra írt méretarány: „M=1:100”, „M 1:50”, vagy önálló „1:100” felirat. */
export function meretaranyIrt(sz: Szoveg[]): number | null {
  // (több arány egy feliratban – „M = 1:1, 1:100” –: az 1:20-nál kisebb léptékű a rajzé; az 1:1 / 1:5 részlet)
  const rajzi = (s: string) => [...s.matchAll(/1\s*:\s*(\d{1,4})/g)].map((m) => Number(m[1])).filter((v) => v >= 20);
  for (const t of sz) { if (!/M\s*=?\s*1\s*:\s*\d/i.test(t.s)) continue; const v = rajzi(t.s); if (v.length) return v[0]!; }
  for (const t of sz) { const m = /^1\s*:\s*(\d{1,4})$/.exec(t.s.trim()); if (m && Number(m[1]) >= 20) return Number(m[1]); }
  return null;
}

/** Helyiségpecsétek: a területfelirat fölötti, azonos betűméretű, közel középre igazított sorok. */
export function pecsetek(sz: Szoveg[]): TervHelyiseg[] {
  const vsz = sz.filter(vizszintes);
  const ki: TervHelyiseg[] = [];
  const betu = new Map<number, number>(); // pecsétindex → a területsor betűmérete
  // a területfelirat előtagja: „H: 19,05 m²” (hasznos), „A=”, „T:”, „Ah:” – maga a szám a terület
  // (az egybetűs előtag nagybetűs: a kisbetűs „h = 1,00 m” korlát- / mellvédmagasság, nem terület)
  const ELOTAG = /^(?:H|A|T|[Aa]h|[Aa]hasz|[Hh]asznos|N[Tt]|N[Ee][Tt])\s*[:=]\s*/;
  // egy sor szétvágott feliratai („E01” · „Loggia”, „F11” · „Fedett terasz” – 2026-12-05, felmérési alaprajz): az azonos
  // sorban, azonos betűméretben, legfeljebb 1,2 betűnyi hézaggal egymás mellett álló feliratok egy sorként
  // Csak a betűs kód (balra) + név (jobbra) pár: a szintmagasság („+3,15”, „±0,00”), a puszta számkód („08”) és a
  // mellvédmagasság („pm 180”) nem kerül a névbe – azokat a pecsét többi szabálya kezeli.
  const BETUS_KOD = /^[A-ZÁÉ]{1,3}-?\d{1,3}[a-z]?$/u, NEV = /^\p{L}{2,}/u;
  const sorEgyesit = (t: Szoveg): Szoveg => {
    const ts = t.s.trim();
    const kodE2 = BETUS_KOD.test(ts), nevE = NEV.test(ts) && !/^pm\b/i.test(ts);
    if (!kodE2 && !nevE) return t;
    const tars = vsz.filter((u) => {
      if (u === t || Math.abs(u.y - t.y) > 0.3 * t.meret || Math.abs(u.meret - t.meret) > 0.15 * t.meret) return false;
      const us = u.s.trim();
      // a kód a név bal oldalán, legfeljebb 1,2 betűnyi hézaggal
      if (kodE2) return NEV.test(us) && !/^pm\b/i.test(us) && !TERULET.test(szovegJavit(us)) && u.x >= t.x + t.szel - 0.2 * t.meret && u.x <= t.x + t.szel + 1.2 * t.meret;
      return BETUS_KOD.test(us) && u.x + u.szel <= t.x + 0.2 * t.meret && u.x + u.szel >= t.x - 1.2 * t.meret;
    });
    if (tars.length !== 1) return t;
    const sor = [t, tars[0]!].sort((p, q) => p.x - q.x);
    const x = sor[0]!.x, jobb = Math.max(...sor.map((q) => q.x + q.szel));
    return { ...t, s: sor.map((q) => q.s.trim()).join(' '), x, szel: jobb - x };
  };
  for (const a of vsz) {
    // (a terület után zárójeles / gondolatjeles megjegyzés állhat: „4,52 m² (393×115)”, „6,18 m² (hird.: 5,5)”)
    const s0 = szovegJavit(a.s).replace(ELOTAG, '');
    const s = TERULET.test(s0) ? s0 : (() => { const q = s0.replace(/\s+[(–—-].*$/, ''); return TERULET.test(q) ? q : s0; })();
    const m = TERULET.exec(s);
    // a „m” nélküli szám csak akkor terület, ha közvetlenül utána felső indexű „2” vagy „m²” áll
    let ter: number | null = m ? szamErtek(m[1]!) : null;
    if (ter === null) {
      if (!/^(\d{1,3}(?:[ \u00a0]\d{3})+,\d{1,2}|\d{1,4}[,.]\d{1,2})$/.test(s)) continue;
      const kov = vsz.find((t) => t !== a && /^m\s*(²|2)?$/.test(szovegJavit(t.s)) && Math.abs(t.y - a.y) < a.meret * 0.5 && t.x > a.x && t.x - (a.x + a.szel) < a.meret);
      if (!kov) continue;
      ter = szamErtek(s);
    }
    // táblázat (helyiségjegyzék, kimutatás) oszlopa: a terület alatt / fölött 2,6 betűméreten belül legalább két másik,
    // egy oszlopba igazított terület – helyiségpecsétben legfeljebb kettő áll egymás alatt (hasznos / teljes); a fejléc
    // („számított”, „hirdetés”) így nem lesz helyiségnév (2026-12-05, felmérési alaprajz: „számított 7,99 m²” a lap aljáról)
    if (vsz.filter((t) => t !== a && TERULET.test(szovegJavit(t.s).replace(ELOTAG, '')) && Math.abs(kozep(t) - kozep(a)) < 1.5 * a.meret && Math.abs(t.y - a.y) < 2.6 * a.meret * 2 && Math.abs(t.meret - a.meret) < 0.25 * a.meret).length >= 2) continue;
    // két területsor („H: 4,06 m²” hasznos és alatta „T: 6,48 m²” teljes): a pecsét az alsóból indul, a teljes
    // (geometriai) alapterülettel – a hőburok felületeihez ez kell
    const teruletSor = (t: Szoveg) => { const q = szovegJavit(t.s); return ELOTAG.test(q) && /^\d{1,4}[,.]\d{1,2}\s*(m\s*(²|2)?)?$/.test(q.replace(ELOTAG, '')); };
    if (ELOTAG.test(szovegJavit(a.s)) && vsz.some((t) => t !== a && teruletSor(t) && t.y > a.y + a.meret * 0.4 && t.y < a.y + a.meret * 1.9 && Math.abs(kozep(t) - kozep(a)) < a.meret * 3)) continue;
    // előtag nélküli két területsor („12,82 m²” fölött „15,85 m²” – tetőtérben az 1,9 m feletti hasznos és a teljes
    // alapterület): a pecsét az alsó, nagyobb értékű sorból indul, a felső a hasznos terület
    const tisztaTer = (t: Szoveg) => { const q = szovegJavit(t.s); const mm = TERULET.exec(q); return !ELOTAG.test(q) && mm ? szamErtek(mm[1]!) : null; };
    const alsoTer = (t: Szoveg) => vsz.find((u) => u !== t && Math.abs(u.meret - t.meret) < t.meret * 0.2 && u.y > t.y + t.meret * 0.6 && u.y < t.y + t.meret * 1.9 && Math.abs(kozep(u) - kozep(t)) < t.meret * 3 && (tisztaTer(u) ?? 0) > (tisztaTer(t) ?? Infinity));
    if (tisztaTer(a) !== null && alsoTer(a)) continue;
    const sorok: Szoveg[] = [];
    let hasznos: number | undefined;
    let akt = a; const cx = kozep(a);
    let koz = 0; // sortávolság: az első lépés rögzíti, a többi ehhez igazodik
    for (let k = 0; k < 6; k++) {
      // a név / kód sora nagyobb betűs is lehet (pl. 8 pt-os „NAPPALI” a 6 pt-os burkolat és terület fölött); a sortáv
      // tágas is lehet (felmérési vázlat: 6 pt-os betű 14 pt-os sorokban – 2,3 betűméret), az első lépés után a sortávhoz igazodik
      // (a tágas sortáv csak akkor, ha a szokásos sortávon belül nincs jelölt – különben a közelebbi burkolatsor helyett
      // a távolabbi névsor lenne az első lépés, és a sortáv elállítódna: RSP „LAKATOSMŰHELY” · „ROZSDAMENTES”)
      const jeloltek = (szor: number, tagas: boolean) => vsz.filter((t) => t !== akt && !sorok.includes(t) && t.meret > a.meret * 0.75 && t.meret < a.meret * 1.5
        && (!tagas || (/^\p{L}{2,}/u.test(t.s.trim()) && !/^pm\b/i.test(t.s.trim())))
        && t.y < akt.y - a.meret * 0.6 && t.y > akt.y - Math.max(Math.max(a.meret, t.meret) * szor, koz * 1.25) && Math.abs(kozep(t) - cx) < Math.max(a.szel, t.szel) * 0.75 + Math.max(a.meret, t.meret)
        && (!koz || Math.abs(akt.y - t.y - koz) < koz * 0.25 + Math.max(0, t.meret - a.meret) * 1.2))
        .sort((p, q) => (Math.abs(kozep(p) - cx) + (akt.y - p.y)) - (Math.abs(kozep(q) - cx) + (akt.y - q.y)));
      let jelolt = jeloltek(1.9, false);
      if (!jelolt.length && k === 0) jelolt = jeloltek(2.7, true);
      const t = jelolt[0] ? sorEgyesit(jelolt[0]) : undefined;
      if (t && !koz) koz = akt.y - t.y;
      if (!t) break;
      const ts = szovegJavit(t.s);
      if (teruletSor(t) && ELOTAG.test(ts)) { hasznos = szamErtek(ts.replace(ELOTAG, '').replace(/\s*m.*$/, '')); akt = t; continue; } // a hasznos-terület sora a teljes fölött
      if (!sorok.length && hasznos === undefined && akt === a && tisztaTer(a) !== null && (tisztaTer(t) ?? Infinity) < ter! && alsoTer(t) === a) { hasznos = tisztaTer(t)!; akt = t; continue; }
      // másik pecsét / méretszám (a magyar méretszám tizedesvesszős; a pontos „1.01” helyiségkód lehet)
      if (TERULET.test(ts) || /^\d+,\d+$/.test(ts) || /^\d{4,}$/.test(ts)) break;
      // nyílásfelirat („90” fölött / alatt „210”, „pm 90”): nem a pecsét kódja
      if (/^\d{2,3}$/.test(ts) && vsz.some((u) => u !== t && /^(\d{2,3}|\d,\d{2}|p\.?m\.?\s*[+-]?\d.*)$/i.test(szovegJavit(u.s).trim()) && Math.abs(u.szog - t.szog) < 2 && Math.abs(u.x - t.x) < t.meret * 1.5 && Math.abs(u.y - t.y) > t.meret * 0.6 && Math.abs(u.y - t.y) < t.meret * 1.9)) break;
      sorok.unshift(t); akt = t;
      if (!LETSZAM.test(ts) && (kodE(ts) || kodE(ts.split(/\s+/)[0] ?? ''))) break;
    }
    if (!sorok.length) continue;
    // két soros kód: a lakásjel („L01”) a helyiségszám („05”) fölött – „L01-05” (a jegyzék „Lakás | Helyiségszám” oszlopaival egyező)
    { const k0 = sorok[0]!, ks = szovegJavit(k0.s).trim();
      if (/^\d{1,3}$/.test(ks)) {
        const egy = vsz.find((t) => t !== k0 && /^[A-ZÁÉ]{1,3}\d{1,3}$/.test(szovegJavit(t.s).trim()) && Math.abs(t.meret - k0.meret) < k0.meret * 0.2
          && t.y < k0.y - k0.meret * 0.6 && t.y > k0.y - k0.meret * 1.9 && Math.abs(kozep(t) - kozep(k0)) < k0.meret * 1.5);
        if (egy) sorok.unshift(egy);
      } }
    const szovegek = sorok.map((t) => szovegJavit(t.s));
    let kod: string | undefined; let burkolat: string | undefined; const nevResz: string[] = [];
    // („L01” + „05” → „L01-05”)
    if (szovegek.length >= 2 && /^[A-ZÁÉ]{1,3}\d{1,3}$/.test(szovegek[0]!.trim()) && /^\d{1,3}$/.test(szovegek[1]!.trim())) szovegek.splice(0, 2, `${szovegek[0]!.trim()}-${szovegek[1]!.trim()}`);
    for (const t0 of szovegek) {
      let t = t0;
      // kód és név egy sorban: „001 előtér”, „T002 tároló-gépészet”
      const kn = /^(\S+)\s+(\p{L}.*)$/u.exec(t);
      if (!kod && kn && kodE(kn[1]!) && !LETSZAM.test(t)) { kod = kn[1]!; t = kn[2]!; }
      // („A0 01”: emelet-/lakásjel és helyiségszám szóközzel – a jegyzék „A0 | 01” oszlopaival egyezően „A0-01”)
      if (!kod && kodE(t)) kod = /^[A-ZÁÉ]{1,3}\d{1,3}\s+\d{1,3}$/.test(t.trim()) ? t.trim().replace(/\s+/, '-') : t.replace(/\s/g, '');
      else if (!burkolat && BURKOLAT.test(t) && nevResz.length) burkolat = t;
      else nevResz.push(t);
    }
    if (!nevResz.length) continue;
    const nev = nevResz.join(' ').replace(/\s*\/\s*/g, ' / ');
    // betű nélküli „név” (lejtés „3%”, szám): burkolt külső felület területfelirata, nem helyiségpecsét
    if (!/\p{L}{2}/u.test(nev)) continue;
    const ys = [...sorok, a].map((t) => t.y);
    const bal = Math.min(...[...sorok, a].map((t) => t.x)), jobb = Math.max(...[...sorok, a].map((t) => t.x + t.szel));
    const bbox: [number, number, number, number] = [bal, Math.min(...ys) - a.meret, jobb, Math.max(...ys) + a.meret * 0.25];
    // szerkezeti elem felirata („üvegezett felület A = 0,58 m²”, „üvegkorlát”, „falazott mellvéd”): nem helyiség
    if (ELEM_NEV.test(nev)) continue;
    betu.set(ki.length, a.meret);
    ki.push({ kod, nev: nagybetuJavit(nev), burkolat, A: ter, ...(hasznos !== undefined && hasznos < ter ? { hasznosA: hasznos } : {}), x: cx, y: (Math.min(...ys) + Math.max(...ys)) / 2 - a.meret / 2, bbox, forras: 'pecset', kulter: kulterE(nev) || (!kod && !burkolat && BURKOLAT.test(nev) && nev.split(' ').length <= 2), egyseg: kod ? egysegKod(kod) : undefined });
  }
  // a helyiségpecsétek betűméreténél jóval kisebb (≤ 60 %) kód nélküli „pecsét”: nyílászáró / szerkezet melletti
  // megjegyzés (pl. tetőablak üvegfelülete), nem helyiség – legalább 4 kódos pecsét betűmérete adja a mértéket
  const kodosM = ki.map((h, i) => (h.kod ? betu.get(i)! : NaN)).filter((m) => !Number.isNaN(m)).sort((p, q) => p - q);
  const medM = kodosM.length >= 4 ? kodosM[Math.floor(kodosM.length / 2)]! : null;
  // azonos pecsét kétszeri felismerése ellen
  return ki.filter((h, i) => ki.findIndex((g) => Math.hypot(g.x - h.x, g.y - h.y) < 3 && g.A === h.A) === i && !(medM && !h.kod && betu.get(i)! < medM * 0.6));
}

/** „NAPPALI / ÉTKEZŐ” → „Nappali / étkező”. A vegyes írásmódot meghagyja. */
export function nagybetuJavit(s: string): string {
  if (s !== s.toUpperCase() || s.replace(/[^\p{L}]/gu, '').length <= 3) return s;
  const k = s.toLowerCase();
  return k.charAt(0).toUpperCase() + k.slice(1);
}

/** Az egység (lakás) kódja a helyiségkódból: „L01.02” → „L01”, „1.02” → „1”. */
export function egysegKod(kod: string): string | undefined {
  const k = kod.replace(/\s/g, '');
  // ponttal záruló tagolt kód: maga a lakás / egység kódja („A.F.L.4.” → „A.F.L.4”, „A.F.K.” → „A.F.K”)
  if (tagoltKod(k) && k.endsWith('.')) return k.slice(0, -1);
  const m = /^(.*?\d+)[.\-/]\s?\d{1,3}[a-z]?$/.exec(k);
  return m ? m[1]!.replace(/[.\-/]$/, '') : undefined;
}

/** Tagolt egységkód olvasható neve: „A.F.L.4” → „A épület · földszint · 4. lakás”, „A.1.K” → „A épület · 1. emelet · közös terek”. */
export function egysegNev(eg: string): string | undefined {
  const t = eg.split('.').filter(Boolean);
  if (t.length < 3) return undefined;
  const li = t.findIndex((x, i) => i > 0 && /^(L|LAK|LK)$/i.test(x));
  const ki = t.findIndex((x, i) => i > 0 && /^(K|KÖZ|KOZ)$/i.test(x));
  if (li < 0 && ki < 0) return undefined;
  const szintTag = t[(li >= 0 ? li : ki) - 1];
  const szint = !szintTag || szintTag === t[0] ? '' : /^F(SZ)?$/i.test(szintTag) ? 'földszint' : /^(P|PI)$/i.test(szintTag) ? 'pince' : /^(T|TT)$/i.test(szintTag) ? 'tetőtér' : /^\d+$/.test(szintTag) ? `${Number(szintTag)}. emelet` : szintTag;
  const resz = [`${t[0]} épület`, szint, li >= 0 ? `${t[li + 1] ?? ''}. lakás` : 'közös terek'].filter(Boolean);
  return resz.join(' · ');
}

/** Helyiségjegyzék (táblázat) sorai: azonos magasságú szövegek, a sor végén terület. */
export function jegyzekSorok(sz: Szoveg[]): TervHelyiseg[] {
  const vsz = sz.filter(vizszintes).map((t) => ({ ...t, s: szovegJavit(t.s) }));
  const sorok: (typeof vsz)[] = [];
  // (balról jobbra haladva: a sor utolsó eleme mindig a legjobboldalibb – a hajszálnyi y-eltérés nem keveri a sorrendet)
  for (const t of [...vsz].sort((p, q) => p.x - q.x || p.y - q.y)) {
    const s = sorok.find((r) => Math.abs(r[0]!.y - t.y) < t.meret * 0.35 && Math.abs(r[0]!.meret - t.meret) < 0.5 && Math.abs(r.at(-1)!.x + r.at(-1)!.szel - t.x) < 120);
    if (s) s.push(t); else sorok.push([t]);
  }
  const ki: TervHelyiseg[] = [];
  // egymás mellé tett táblázatok egy sorban: minden „szintnév + helyiségkód” párnál új sor kezdődik
  const SZINTSZO0 = /^(földszint|emelet|pince|tetőtér|alagsor|\d+\.\s*emelet)$/i, KOD0 = /^[A-ZÁÉ]{1,4}\d{1,3}$/;
  for (let k0 = 0; k0 < sorok.length; k0++) {
    const r = sorok[k0]!; r.sort((p, q) => p.x - q.x);
    const v = r.findIndex((t, k) => k > 0 && SZINTSZO0.test(t.s.trim()) && KOD0.test(r[k + 1]?.s.trim() ?? ''));
    if (v > 0) { sorok.push(r.slice(v)); r.splice(v); }
  }
  for (const r of sorok) {
    r.sort((p, q) => p.x - q.x);
    // műleírás-táblázat: a terület után még a burkolat oszlopa áll („01 ELŐTÉR 12,03 greslap”)
    let vegBurkolat: string | undefined;
    if (r.length >= 4 && BURKOLAT.test(r.at(-1)!.s) && /^\d{1,4}[,.]\d{1,2}$/.test(r.at(-2)!.s)) vegBurkolat = r.pop()!.s;
    // a táblázat mellett (jobbra) álló más szöveg – feliratmező, megjegyzés – a sorhoz tapadt: a sor az utolsó területszámmal ér véget
    { let ui = -1; r.forEach((t, k) => { if (/^\d{1,4}[,.]\d{1,2}$/.test(t.s)) ui = k; });
      if (ui >= 2 && ui < r.length - 1 && r.slice(ui + 1).every((t) => /\p{L}{2}/u.test(t.s) && !/^m\s*(²|2)?$/.test(t.s)) && r[ui + 1]!.x - (r[ui]!.x + r[ui]!.szel) > r[ui]!.meret) r.splice(ui + 1); }
    if (r.length < 3) continue;
    const utolso = r.at(-1)!.s;
    if (!/^\d{1,4}[,.]\d{1,2}$/.test(utolso)) {
      // terület nélküli helyiséglista („Földszint | F01 | előtér | kerámia”): szintnév, helyiségkód, név, burkolat – a terület
      // a rajzból adódik (A = 0)
      // (egymás mellé tett táblázatok egy sorban: minden „szintnév + kód” párnál új sor kezdődik)
      const SZINTSZO = /^(földszint|emelet|pince|tetőtér|alagsor|\d+\.\s*emelet)$/i, KOD = /^[A-ZÁÉ]{1,4}\d{1,3}$/;
      const darabok: (typeof r)[] = [];
      for (let k = 0; k < r.length; k++) { const t = r[k]!.s.trim(); if ((SZINTSZO.test(t) && KOD.test(r[k + 1]?.s.trim() ?? '')) || !darabok.length) darabok.push([]); darabok.at(-1)!.push(r[k]!); }
      for (const d of darabok) {
        const tk = d.map((t) => t.s.trim());
        const ki0 = SZINTSZO.test(tk[0]!) ? 1 : 0;
        if (tk.length - ki0 >= 3 && KOD.test(tk[ki0]!) && BURKOLAT.test(tk.at(-1)!)) {
          const nev = tk.slice(ki0 + 1, -1).join(' ');
          if (/\p{L}{2}/u.test(nev) && !/összesen|össz\.|sum/i.test(nev)) ki.push({ kod: tk[ki0]!, nev: nagybetuJavit(nev), burkolat: tk.at(-1)!, A: 0, x: kozep(d[ki0]!), y: d[ki0]!.y, forras: 'jegyzek', kulter: kulterE(nev), egyseg: egysegKod(tk[ki0]!) });
        }
      }
      continue;
    }
    // a kód az első egy-két elemből áll össze („L01.” + „01”)
    let kod = ''; let i = SZINTSZO0.test(r[0]!.s.trim()) && r.length >= 4 ? 1 : 0;
    // több épület azonos helyiségei egy sorban: „Cfsz01 Bfsz01 Afsz01 előszoba 3,89” – minden kód külön sor
    const ONALLO = /^[A-ZÁÉ][A-Za-zÁÉáé]{0,4}\d{1,3}$/;
    const kodok: string[] = [];
    while (i < r.length - 2 && ONALLO.test(r[i]!.s.trim()) && ONALLO.test(r[i + 1]!.s.trim())) { kodok.push(r[i]!.s.trim()); i++; }
    if (kodok.length) { kodok.push(r[i]!.s.trim()); i++; }
    else while (i < r.length - 1 && ((/^[A-ZÁÉ][A-Za-zÁÉáé]{0,4}\.?\d{0,3}[.\-/]?\s?\d{0,3}\.?$|^\d{1,3}[.\-/]?\s?\d{0,3}\.?$/.test(r[i]!.s) && /\d/.test(r[i]!.s)) || tagoltKod(r[i]!.s)) && kod.length < 16) {
      // külön oszlopban a lakásjel és a helyiségszám („L01 | 05”): „L01-05”
      const d = r[i]!.s.replace(/\s/g, ''); kod += /^[A-ZÁÉ]{1,3}\d{1,3}$/.test(kod) && /^\d{1,3}$/.test(d) ? `-${d}` : d; i++; }
    const kozepso = r.slice(i, -1).map((t) => t.s);
    if (kodok.length) {
      const nevK = kozepso.join(' ');
      if (!/\p{L}{2}/u.test(nevK) || /összesen|össz\.|sum/i.test(nevK)) continue;
      for (const k of kodok) ki.push({ kod: k, nev: nagybetuJavit(nevK), A: szamErtek(utolso), x: kozep(r[0]!), y: r[0]!.y, forras: 'jegyzek', kulter: kulterE(nevK), egyseg: egysegKod(k) });
      continue;
    }
    if (!kozepso.length || !kod) continue;
    // két területoszlop („Terület | Teljes terület” – a tetőtérben az 1,9 m feletti hasznos és a teljes): az utolsó a
    // teljes, az előtte álló kisebb a hasznos terület (nem a név része)
    let hasznos: number | undefined;
    if (kozepso.length >= 2 && /^\d{1,4}[,.]\d{1,2}$/.test(kozepso.at(-1)!)) { const v = szamErtek(kozepso.pop()!); if (v < szamErtek(utolso)) hasznos = v; }
    let burkolat: string | undefined = vegBurkolat; const nevResz: string[] = [];
    for (const t of kozepso) { if (!burkolat && nevResz.length && BURKOLAT.test(t)) burkolat = t; else nevResz.push(t); }
    if (!nevResz.length || /összesen|össz\.|sum/i.test(nevResz.join(' ')) || !/\p{L}{2}/u.test(nevResz.join(' '))) continue;
    const nev = nevResz.join(' ');
    ki.push({ kod, nev: nagybetuJavit(nev), burkolat, A: szamErtek(utolso), ...(hasznos !== undefined ? { hasznosA: hasznos } : {}), x: kozep(r[0]!), y: r[0]!.y, forras: 'jegyzek', kulter: kulterE(nev), egyseg: egysegKod(kod) });
  }
  if (!ki.length) for (const j of oszlopJegyzek(vsz)) { OSZLOPOS.add(j); ki.push(j); }
  return ki;
}

/**
 * Oszlopos (fektetett) helyiségjegyzék: helyiségenként egy oszlop, felülről lefelé a név, a helyiségszám, a burkolat
 * („P: Csempe”) és a terület („MT: 6,93 m²”) – a rajzon a helyiségben csak a szám áll (Pákozd). Legalább három, egy
 * sorban álló területcella kell; az oszlop a területcella bal széléhez (± 6 pt) igazított, fölötte 45 pt-en belüli
 * cellák.
 */
/** Az oszlopos jegyzékből olvasott sorok (a hozzá tartozó szabályok csak ilyenkor élnek). */
const OSZLOPOS = new WeakSet<TervHelyiseg>();
function oszlopJegyzek(vsz: (Szoveg & { s: string })[]): TervHelyiseg[] {
  // (a címke és az érték külön szöveg is lehet: „MT:” | „6,93 m”)
  vsz = vsz.map((t) => { if (!/^(?:MT|A|T|NT|P)\s*:$/i.test(t.s.trim())) return t;
    const k = vsz.find((u) => u !== t && Math.abs(u.y - t.y) < t.meret * 0.4 && u.x > t.x && u.x - (t.x + t.szel) < 3 * t.meret);
    return k ? { ...t, s: `${t.s.trim()} ${k.s.trim()}`, szel: k.x + k.szel - t.x } : t; });
  const TER = /^(?:(?:MT|A|T|NT|terület)\s*[:=]\s*)?(\d{1,4}[,.]\d{1,2})\s*(?:m\s*(?:²|2)?)?$/i;
  const ter = vsz.map((t) => ({ t, m: TER.exec(t.s.trim()) })).filter((x) => x.m && /[:=]|m/i.test(x.t.s));
  // egy sorban (± 0,4 betűméret) legalább 3 területcella
  const sorok: (typeof ter)[] = [];
  for (const x of ter) { const r = sorok.find((q) => Math.abs(q[0]!.t.y - x.t.y) < x.t.meret * 0.4); if (r) r.push(x); else sorok.push([x]); }
  const ki: TervHelyiseg[] = [];
  for (const sor of sorok) {
    if (sor.length < 3) continue;
    for (const { t, m } of sor) {
      const osz = vsz.filter((u) => u !== t && Math.abs(u.x - t.x) <= 6 && u.y < t.y - u.meret * 0.3 && u.y >= t.y - 45).sort((p, q) => q.y - p.y);
      const kodT = osz.find((u) => /^\d{1,3}[a-z]?$/i.test(u.s.trim()));
      if (!kodT) continue;
      const nevT = osz.find((u) => u.y < kodT.y - u.meret * 0.3 && /\p{L}{2}/u.test(u.s) && !/^[A-ZÁÉ]{1,3}\s*:/.test(u.s.trim()));
      if (!nevT) continue;
      // burkolat: a „P:” cella mellett (jobbra, ugyanabban a sorban) álló szöveg
      const pT = osz.find((u) => /^P\s*:/i.test(u.s.trim()));
      const bT = pT ? (pT.s.trim().replace(/^P\s*:\s*/i, '') || vsz.find((u) => Math.abs(u.y - pT.y) < pT.meret * 0.4 && u.x > pT.x && u.x - (pT.x + pT.szel) < 3 * pT.meret)?.s.trim()) : undefined;
      const nev = nevT.s.trim();
      ki.push({ kod: kodT.s.trim(), nev: nagybetuJavit(nev), ...(bT ? { burkolat: bT } : {}), A: szamErtek(m![1]!), x: kodT.x + kodT.szel / 2, y: kodT.y, forras: 'jegyzek', kulter: kulterE(nev) });
    }
  }
  return ki.length >= 3 ? ki : [];
}

/**
 * Mutatóvonalak: a pecsét mellől induló vékony vonal, amelynek túlsó végén kis kitöltött pont vagy nyílhegy van –
 * ilyenkor a helyiség a mutatott ponton van, nem a pecsét helyén.
 */
export function mutatokKeres(lap: Lap, hs: TervHelyiseg[]): void {
  // kis kitöltött kör (≥ 8 csúcs, közel négyzetes befoglalóval) vagy nyílhegy (3 csúcs)
  const pontok = lap.utvonalak.filter((u) => {
    if (u.muvelet === 'stroke') return false;
    const w = u.bbox[2] - u.bbox[0], h = u.bbox[3] - u.bbox[1], n = u.pontok[0]!.length / 2;
    return Math.max(w, h) <= 6 && Math.min(w, h) >= 1 && (n >= 8 ? Math.abs(w - h) < 0.25 * Math.max(w, h) : n <= 4);
  });
  // nagyobb kitöltött nyílhegy (háromszög, 6–14 pt): a mutatóvonal vége a háromszögön belül; a pont a csúcsa
  const nyilhegyek = lap.utvonalak.filter((u) => {
    if (u.muvelet === 'stroke' || u.pontok.length !== 1) return false;
    const w = u.bbox[2] - u.bbox[0], h = u.bbox[3] - u.bbox[1], n = u.pontok[0]!.length / 2;
    return n >= 3 && n <= 4 && Math.max(w, h) > 6 && Math.max(w, h) <= 14 && Math.min(w, h) >= 1.5;
  });
  const vonalak = lap.utvonalak.filter((u) => u.muvelet === 'stroke' && u.pontok.length === 1 && u.pontok[0]!.length <= 6 && u.vastagsag < 0.6);
  // (rácsindex a vonalvégekre és a jelpontokra – nagy lapon a helyiségenkénti teljes bejárás lassú; a sorrend az eredeti)
  const G = 40, kulcs = (x: number, y: number) => `${Math.floor(x / G)}|${Math.floor(y / G)}`;
  const vonalRacs = new Map<string, number[]>();
  vonalak.forEach((v, vi) => { const p = v.pontok[0]!; const n = p.length / 2;
    for (const [x, y] of [[p[0]!, p[1]!], [p[2 * n - 2]!, p[2 * n - 1]!]] as const) { const k = kulcs(x, y); const l = vonalRacs.get(k); if (!l) vonalRacs.set(k, [vi]); else if (l[l.length - 1] !== vi) l.push(vi); } });
  const pontRacs = new Map<string, number[]>();
  pontok.forEach((u, pi) => { const k = kulcs((u.bbox[0] + u.bbox[2]) / 2, (u.bbox[1] + u.bbox[3]) / 2); const l = pontRacs.get(k); if (l) l.push(pi); else pontRacs.set(k, [pi]); });
  const hegyRacs = new Map<string, number[]>();
  nyilhegyek.forEach((u, hi) => { const k = kulcs((u.bbox[0] + u.bbox[2]) / 2, (u.bbox[1] + u.bbox[3]) / 2); const l = hegyRacs.get(k); if (l) l.push(hi); else hegyRacs.set(k, [hi]); });
  // a vonalvég (mx, my) a nyílhegyen (befoglalója + 1,5 pt): a háromszög a vonaltól legtávolabbi csúcsa (a hegye), és
  // onnan 5 pt-tal tovább (a hegy gyakran a helyiség falvonalán áll)
  const hegyKeres = (ex: number, ey: number, mx: number, my: number): { x: number; y: number } | undefined => {
    for (let gx = Math.floor((mx - 10) / G); gx <= Math.floor((mx + 10) / G); gx++) for (let gy = Math.floor((my - 10) / G); gy <= Math.floor((my + 10) / G); gy++)
      for (const hi of hegyRacs.get(`${gx}|${gy}`) ?? []) {
        const u = nyilhegyek[hi]!; const b = u.bbox;
        if (mx < b[0] - 1.5 || mx > b[2] + 1.5 || my < b[1] - 1.5 || my > b[3] + 1.5) continue;
        const p = u.pontok[0]!; let csx = mx, csy = my, dmax = -1;
        for (let i = 0; i + 1 < p.length; i += 2) { const d = Math.hypot(p[i]! - ex, p[i + 1]! - ey); if (d > dmax) { dmax = d; csx = p[i]!; csy = p[i + 1]!; } }
        const L = Math.hypot(mx - ex, my - ey); if (L < 1e-6) continue;
        return { x: csx + (mx - ex) / L * 5, y: csy + (my - ey) / L * 5 };
      }
    return undefined;
  };
  const pontKeres = (mx: number, my: number) => {
    let leg = -1;
    for (let gx = Math.floor((mx - 3.5) / G); gx <= Math.floor((mx + 3.5) / G); gx++) for (let gy = Math.floor((my - 3.5) / G); gy <= Math.floor((my + 3.5) / G); gy++)
      for (const pi of pontRacs.get(`${gx}|${gy}`) ?? []) { if (leg >= 0 && pi >= leg) continue; const u = pontok[pi]!; const cx = (u.bbox[0] + u.bbox[2]) / 2, cy = (u.bbox[1] + u.bbox[3]) / 2; if (Math.hypot(cx - mx, cy - my) < 3.5) leg = pi; }
    return leg >= 0 ? pontok[leg] : undefined;
  };
  const rovid = lap.utvonalak.filter((u) => u.muvelet === 'stroke' && u.pontok.length === 1 && u.pontok[0]!.length === 4 && u.vastagsag < 0.3);
  const jeloltek = [true, false].map((fugg) => rovid.filter((u) => { const p = u.pontok[0]!; const L = Math.hypot(p[2]! - p[0]!, p[3]! - p[1]!); if (L < 1 || L > 6) return false; return fugg ? Math.abs(p[0]! - p[2]!) < 0.2 : Math.abs(p[1]! - p[3]!) < 0.2; }));
  for (const h of hs) {
    if (!h.bbox) continue;
    const [bx0, by0, bx1, by1] = h.bbox; const t = 4;
    // a pecsét keretének oldala: a feliratok befoglalójának szélén / azon kívül (≤ 15 pt-ra), a mutatóvonalra merőleges vonal, amely a
    // kezdőpontján átmegy és a felirat szélességének (magasságának) legalább 60 %-át fedi
    const keretOldalan = (x: number, y: number, mx: number, my: number) => {
      const fugg = Math.abs(mx - x) < Math.abs(my - y);
      if (fugg ? (my > y ? y < by1 - 4 || y > by1 + 15 : y > by0 + 4 || y < by0 - 15) : (mx > x ? x < bx1 - 4 || x > bx1 + 15 : x > bx0 + 4 || x < bx0 - 15)) return false;
      // (a keret szemközti oldala is megvan: párhuzamos, közel azonos kiterjedésű vonal a felirat túloldalán)
      const oldal = (b: number[]) => (fugg ? b[3] - b[1] < 0.3 && b[2] - b[0] >= 0.6 * (bx1 - bx0) : b[2] - b[0] < 0.3 && b[3] - b[1] >= 0.6 * (by1 - by0));
      const e = vonalak.find((v) => { const b = v.bbox; return !(b[0] > x + 1 || b[2] < x - 1 || b[1] > y + 1 || b[3] < y - 1) && oldal(b); });
      if (!e) return false;
      const [lo, hi] = fugg ? (my > y ? [by0 - 15, by0 + 4] : [by1 - 4, by1 + 15]) : (mx > x ? [bx0 - 15, bx0 + 4] : [bx1 - 4, bx1 + 15]);
      return vonalak.some((v) => { const b = v.bbox; if (v === e || !oldal(b)) return false; const c = fugg ? b[1] : b[0]; if (c < lo! || c > hi!) return false;
        const a0 = fugg ? 0 : 1; return Math.abs(b[a0]! - e.bbox[a0]!) <= 2 && Math.abs(b[a0 + 2]! - e.bbox[a0 + 2]!) <= 2; });
    };
    const benne = (x: number, y: number) => x > bx0 - t && x < bx1 + t && y > by0 - t && y < by1 + t;
    let legjobb: { x: number; y: number; d: number } | null = null;
    const jel = new Set<number>();
    for (let gx = Math.floor((bx0 - t) / G); gx <= Math.floor((bx1 + t) / G); gx++) for (let gy = Math.floor((by0 - t) / G); gy <= Math.floor((by1 + t) / G); gy++) for (const vi of vonalRacs.get(`${gx}|${gy}`) ?? []) jel.add(vi);
    for (const vi of [...jel].sort((a, b) => a - b)) {
      const v = vonalak[vi]!;
      const p = v.pontok[0]!; const n = p.length / 2;
      const vegek: [number, number][] = [[p[0]!, p[1]!], [p[2 * n - 2]!, p[2 * n - 1]!]];
      for (const [e, m] of [[0, 1], [1, 0]] as const) {
        const [ex, ey] = vegek[e]!, [mx, my] = vegek[m]!;
        if (!benne(ex, ey) || benne(mx, my)) continue;
        const hossz = Math.hypot(mx - ex, my - ey); if (hossz < 10) continue;
        // a méretvonalak, falvonalak tengelyirányúak – a mutatóvonal jellemzően ferde; tengelyirányú csak nyílhegyben végződve
        const sz = Math.abs(Math.atan2(my - ey, mx - ex) * 180 / Math.PI) % 90;
        const ferde = sz >= 8 && sz <= 82;
        const pont = ferde ? pontKeres(mx, my) : undefined;
        // (nagy nyílhegyben végződő – ferde vagy tengelyirányú – mutatóvonal csak a pecsét keretének oldaláról indulva)
        const hegy = pont || !keretOldalan(ex, ey, mx, my) ? undefined : hegyKeres(ex, ey, mx, my);
        if (!pont && !hegy) continue;
        if (!legjobb || hossz > legjobb.d) legjobb = pont ? { x: (pont.bbox[0] + pont.bbox[2]) / 2, y: (pont.bbox[1] + pont.bbox[3]) / 2, d: hossz } : { ...hegy!, d: hossz };
      }
    }
    if (legjobb) { h.mutato = { x: legjobb.x, y: legjobb.y }; continue; }
    // szaggatott (rövid, egy vonalba eső szakaszokból álló) mutatóvonal végjel nélkül: a pecsét keretének egyik
    // oldalától merőlegesen indul, legalább 3 szakasz; a lánc vége a mutatott pont (kicsit tovább, a helyiségbe)
    let lanc: { x: number; y: number; d: number } | null = null;
    for (const [ir, x0, y0] of [[0, (bx0 + bx1) / 2, by1], [1, (bx0 + bx1) / 2, by0], [2, bx0, (by0 + by1) / 2], [3, bx1, (by0 + by1) / 2]] as const) {
      const fugg = ir < 2; const elojel = ir === 0 || ir === 3 ? 1 : -1;
      // a kerethez legközelebbi indulás: a keret oldalán belül (a teljes szélességben), merőleges szakasz
      const jelolt = jeloltek[fugg ? 0 : 1]!;
      const kezd = jelolt.find((u) => { const p = u.pontok[0]!; const k = fugg ? Math.min(p[1]!, p[3]!) * elojel : Math.min(p[0]!, p[2]!) * elojel; const kr = (fugg ? y0 : x0) * elojel; const a = fugg ? p[0]! : p[1]!; const ok = fugg ? a > bx0 && a < bx1 : a > by0 && a < by1; return ok && Math.abs((fugg ? (elojel > 0 ? Math.min(p[1]!, p[3]!) : Math.max(p[1]!, p[3]!)) : (elojel > 0 ? Math.min(p[0]!, p[2]!) : Math.max(p[0]!, p[2]!))) - (fugg ? y0 : x0)) < 3 && k >= kr - 3; });
      if (!kezd) continue;
      const tengely = fugg ? kezd.pontok[0]![0]! : kezd.pontok[0]![1]!;
      const egyvonal = jelolt.filter((u) => Math.abs((fugg ? u.pontok[0]![0]! : u.pontok[0]![1]!) - tengely) < 0.3).map((u) => { const p = u.pontok[0]!; const a = fugg ? [p[1]!, p[3]!] : [p[0]!, p[2]!]; return elojel > 0 ? [Math.min(...a), Math.max(...a)] : [-Math.max(...a), -Math.min(...a)]; }).sort((a, b) => a[0]! - b[0]!);
      let veg = egyvonal.find((q) => Math.abs(q[0]! - (elojel > 0 ? (fugg ? y0 : x0) : -(fugg ? y0 : x0))) < 3)?.[1]; let db = 1;
      if (veg === undefined) continue;
      for (const q of egyvonal) if (q[0]! > veg - 0.1 && q[0]! - veg <= 2.5) { veg = q[1]!; db++; }
      if (db < 3) continue;
      const vegKoord = (elojel > 0 ? veg : -veg) + elojel * 3;
      const pt = fugg ? { x: tengely, y: vegKoord } : { x: vegKoord, y: tengely };
      const d = Math.abs(vegKoord - (fugg ? y0 : x0));
      if (!lanc || d > lanc.d) lanc = { ...pt, d };
    }
    // csak tartalék: a raszter ezt akkor használja, ha a pecsét helyén nem talál helyiséget (ld. alaprajzFeldolgoz)
    if (lanc && lanc.d >= 10 && lanc.d <= 90) h.mutatoTartalek = { x: lanc.x, y: lanc.y };
  }
}

// ——— Északjel ———

const terulet = (p: number[]) => { let a = 0; for (let i = 0; i + 3 < p.length; i += 2) a += p[i]! * p[i + 3]! - p[i + 2]! * p[i + 1]!; return a / 2; };

/** Kitöltött sokszögek tömegközéppontja és másodrendű nyomatékai. */
function nyomatekok(polik: number[][]) {
  let A = 0, Sx = 0, Sy = 0;
  const haromszogek: [number, number, number][] = []; // [cx, cy, terület] – legyezős felbontás
  for (const p of polik) {
    const n = p.length / 2; if (n < 3) continue;
    for (let i = 1; i + 1 < n; i++) {
      const ax = p[0]!, ay = p[1]!, bx = p[2 * i]!, by = p[2 * i + 1]!, cx = p[2 * i + 2]!, cy = p[2 * i + 3]!;
      const t = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
      haromszogek.push([(ax + bx + cx) / 3, (ay + by + cy) / 3, t]);
      A += t; Sx += t * (ax + bx + cx) / 3; Sy += t * (ay + by + cy) / 3;
    }
  }
  if (Math.abs(A) < 1e-9) return null;
  const gx = Sx / A, gy = Sy / A;
  let Ixx = 0, Iyy = 0, Ixy = 0;
  for (const [x, y, t] of haromszogek) { Ixx += t * (x - gx) ** 2; Iyy += t * (y - gy) ** 2; Ixy += t * (x - gx) * (y - gy); }
  return { A, gx, gy, Ixx: Ixx / A, Iyy: Iyy / A, Ixy: Ixy / A };
}

const szogNorm = (d: number) => ((d % 360) + 360) % 360;
/** Lapirány (dx, dy; y lefelé) → szög a „felfelé” iránytól óramutató szerint. */
export const lapSzog = (dx: number, dy: number) => szogNorm(Math.atan2(dx, -dy) * 180 / Math.PI);

export function eszakjelKeres(lap: Lap, kizar: [number, number, number, number][] = []): Eszakjel | null {
  const { szovegek, utvonalak } = lap;
  // 1) „É” / „N” / „ÉSZAK” betű egy kis zárt alakzat mellett
  const betuk = szovegek.filter((t) => /^(É|N|ÉSZAK|NORTH)$/i.test(t.s.trim()));
  const kicsik = utvonalak.filter((u) => { const w = u.bbox[2] - u.bbox[0], h = u.bbox[3] - u.bbox[1]; return Math.max(w, h) > 10 && Math.max(w, h) < 200; });
  // a betűhöz legközelebbi kompakt jelcsoport; ha van benne kitöltött (nyíl)alak, a nyíl tengelye adja az irányt:
  // a csúcs a betűhöz legközelebbi pont, a tengely a jel pontjainak súlypontjától a csúcsig
  type BetuJelolt = { e: Eszakjel; pont: number };
  const bJeloltek: BetuJelolt[] = [];
  for (const b of betuk) {
    const bx = b.x + b.szel / 2, by = b.y - b.meret / 2;
    const tav = (u: Utvonal) => Math.hypot(Math.max(u.bbox[0] - bx, 0, bx - u.bbox[2]), Math.max(u.bbox[1] - by, 0, by - u.bbox[3]));
    const jel = kicsik.filter((u) => { const r = Math.max(u.bbox[2] - u.bbox[0], u.bbox[3] - u.bbox[1]); return tav(u) < 3 * b.meret && r < 12 * b.meret + 20 && !(bx > u.bbox[0] && bx < u.bbox[2] && by > u.bbox[1] && by < u.bbox[3] && r > 120); });
    const tele = jel.filter((u) => u.muvelet !== 'stroke' && !/^#(f[0-9a-f]){3}$/i.test(u.toltoSzin));
    if (jel.length && tele.length) {
      const pts: [number, number][] = [];
      // a kitöltött alak(ok) befoglalójába (30%-kal tágítva) eső elemek – a nyíl másik (üres) fele igen, a sraffozás nem
      const t0 = Math.min(...tele.map((t) => t.bbox[0])), t1 = Math.min(...tele.map((t) => t.bbox[1])), t2 = Math.max(...tele.map((t) => t.bbox[2])), t3 = Math.max(...tele.map((t) => t.bbox[3]));
      const tg = 0.3 * Math.max(t2 - t0, t3 - t1);
      for (const u of jel) if (u.bbox[0] >= t0 - tg && u.bbox[2] <= t2 + tg && u.bbox[1] >= t1 - tg && u.bbox[3] <= t3 + tg)
        for (const p of u.pontok) for (let i = 0; i + 1 < p.length; i += 2) pts.push([p[i]!, p[i + 1]!]);
      const csucs = pts.reduce((a, q) => (Math.hypot(q[0] - bx, q[1] - by) < Math.hypot(a[0] - bx, a[1] - by) ? q : a));
      const gx = pts.reduce((s2, q) => s2 + q[0], 0) / pts.length, gy = pts.reduce((s2, q) => s2 + q[1], 0) / pts.length;
      if (Math.hypot(csucs[0] - gx, csucs[1] - gy) >= 1) {
        const bb: [number, number, number, number] = [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))];
        // hosszúkás (pálca alakú) jel: a tengely a pontok főiránya (a csúcspont – a pálca sarka – felé mutató irány a pálca
        // szélességének felével ferdítene), a betű felé
        let dx = csucs[0] - gx, dy = csucs[1] - gy;
        { let sxx = 0, syy = 0, sxy = 0; for (const q of pts) { sxx += (q[0] - gx) ** 2; syy += (q[1] - gy) ** 2; sxy += (q[0] - gx) * (q[1] - gy); }
          const tr = sxx + syy, dt = Math.sqrt(Math.max(0, (sxx - syy) ** 2 / 4 + sxy * sxy)), l1 = tr / 2 + dt, l2 = tr / 2 - dt;
          if (l1 > 16 * Math.max(l2, 1e-9)) { const fx = Math.abs(sxy) > 1e-9 ? l1 - syy : sxx >= syy ? 1 : 0, fy = Math.abs(sxy) > 1e-9 ? sxy : sxx >= syy ? 0 : 1;
            const n = Math.hypot(fx, fy), jel = fx * dx + fy * dy >= 0 ? 1 : -1; dx = jel * fx / n; dy = jel * fy / n; } }
        bJeloltek.push({ e: { szog: lapSzog(dx, dy), x: gx, y: gy, meret: Math.max(bb[2] - bb[0], bb[3] - bb[1]), forras: 'betu', bizonytalan: false, bbox: bb }, pont: 2 });
        continue;
      }
    }
    const kozel = kicsik.filter((u) => { const cx = (u.bbox[0] + u.bbox[2]) / 2, cy = (u.bbox[1] + u.bbox[3]) / 2; const r = Math.max(u.bbox[2] - u.bbox[0], u.bbox[3] - u.bbox[1]); return Math.hypot(cx - bx, cy - by) < r * 1.6 + b.meret && !(bx > u.bbox[0] && bx < u.bbox[2] && by > u.bbox[1] && by < u.bbox[3] && r > 120); });
    if (!kozel.length) continue;
    const bb: [number, number, number, number] = [Math.min(...kozel.map((u) => u.bbox[0])), Math.min(...kozel.map((u) => u.bbox[1])), Math.max(...kozel.map((u) => u.bbox[2])), Math.max(...kozel.map((u) => u.bbox[3]))];
    const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2;
    if (Math.hypot(bx - cx, by - cy) < 1) continue;
    bJeloltek.push({ e: { szog: lapSzog(bx - cx, by - cy), x: cx, y: cy, meret: Math.max(bb[2] - bb[0], bb[3] - bb[1]), forras: 'betu', bizonytalan: false, bbox: bb }, pont: 1 });
  }
  if (bJeloltek.length) return bJeloltek.reduce((a, c) => (c.pont > a.pont ? c : a)).e;
  // 1b) betű nélküli kör egyetlen sugárvonallal (a középpontból a körívig): a sugár iránya az észak
  {
    const korok: { cx: number; cy: number; r: number }[] = [];
    for (const u of utvonalak) {
      const w = u.bbox[2] - u.bbox[0], h = u.bbox[3] - u.bbox[1];
      if (w < 20 || w > 200 || Math.abs(w - h) > 0.06 * w) continue;
      const cx = (u.bbox[0] + u.bbox[2]) / 2, cy = (u.bbox[1] + u.bbox[3]) / 2, r = (w + h) / 4;
      if (kizar.some((k) => cx > k[0] && cx < k[2] && cy > k[1] && cy < k[3])) continue;
      const pts: number[] = []; for (const p of u.pontok) pts.push(...p);
      if (pts.length < 8) continue; // a kör 4 Bézier-ívből: csak a végpontok (a tengelyek végén) maradnak meg
      let jo = true; for (let i = 0; i + 1 < pts.length; i += 2) if (Math.abs(Math.hypot(pts[i]! - cx, pts[i + 1]! - cy) - r) > 0.06 * r) { jo = false; break; }
      if (!jo) continue;
      // betű / szám a körben (metszetjel, tengelyjel, szintjel) – nem északjel
      if (szovegek.some((t) => Math.hypot(t.x + t.szel / 2 - cx, t.y - t.meret / 2 - cy) < r)) continue;
      korok.push({ cx, cy, r });
    }
    const talalt: Eszakjel[] = [];
    for (const k of korok) {
      const sugarak: [number, number][] = [];
      let egyeb = 0;
      for (const u of utvonalak) {
        if (u.bbox[2] < k.cx - k.r * 1.1 || u.bbox[0] > k.cx + k.r * 1.1 || u.bbox[3] < k.cy - k.r * 1.1 || u.bbox[1] > k.cy + k.r * 1.1) continue;
        for (const p of u.pontok) for (let i = 0; i + 3 < p.length; i += 2) {
          const ax = p[i]!, ay = p[i + 1]!, bx = p[i + 2]!, by = p[i + 3]!;
          const da = Math.hypot(ax - k.cx, ay - k.cy), db = Math.hypot(bx - k.cx, by - k.cy);
          if (Math.abs(da - k.r) < 0.06 * k.r && Math.abs(db - k.r) < 0.06 * k.r) continue; // a kör íve
          if (da < 0.08 * k.r && db > 0.85 * k.r && db < 1.15 * k.r) sugarak.push([bx - k.cx, by - k.cy]);
          else if (db < 0.08 * k.r && da > 0.85 * k.r && da < 1.15 * k.r) sugarak.push([ax - k.cx, ay - k.cy]);
          else if (Math.min(da, db) < k.r) egyeb++;
        }
      }
      if (sugarak.length !== 1 || egyeb > 2) continue;
      const [dx, dy] = sugarak[0]!;
      talalt.push({ szog: lapSzog(dx, dy), x: k.cx, y: k.cy, meret: 2 * k.r, forras: 'alak', bizonytalan: false, bbox: [k.cx - k.r, k.cy - k.r, k.cx + k.r, k.cy + k.r] });
    }
    if (talalt.length === 1 || (talalt.length > 1 && talalt.every((t) => Math.abs(szogNorm(t.szog - talalt[0]!.szog + 180) - 180) < 2))) return talalt[0]!;
  }
  // 2) önálló, kompakt kitöltött alakzat (nyíl / egyedi jel)
  const betuJel = szovegek.filter((t) => /^[A-Z]$/.test(t.s.trim()) && t.meret > 8);
  const nemFeher = (u: Utvonal) => u.muvelet !== 'stroke' && !/^#(f[0-9a-f]){3}$/i.test(u.toltoSzin);
  type Jelolt = { u: Utvonal; pont: number };
  const jeloltek: Jelolt[] = [];
  for (const u of utvonalak) {
    if (!nemFeher(u)) continue;
    const w = u.bbox[2] - u.bbox[0], h = u.bbox[3] - u.bbox[1], r = Math.max(w, h);
    if (r < 20 || r > 200 || Math.min(w, h) < r * 0.3) continue;
    const cx = (u.bbox[0] + u.bbox[2]) / 2, cy = (u.bbox[1] + u.bbox[3]) / 2;
    if (kizar.some((k) => cx > k[0] && cx < k[2] && cy > k[1] && cy < k[3])) continue;
    // metszetjel / tengelyjel: mellette egy nagy betű (A, B, 1…) – nem északjel
    if (betuJel.some((t) => Math.hypot(t.x + t.szel / 2 - cx, t.y - t.meret / 2 - cy) < r * 1.2 + 10)) continue;
    // elszigeteltség: a befoglaló téglalapba lógó egyéb (nem óriás) útvonalak száma
    let zavar = 0;
    // (az alakzat saját körvonala – külön vonalként is megrajzolva – nem zavaró elem)
    const csucsok: [number, number][] = []; for (const p of u.pontok) for (let i = 0; i + 1 < p.length; i += 2) csucsok.push([p[i]!, p[i + 1]!]);
    const sajatKontur = (v: Utvonal) => v.muvelet === 'stroke' && v.pontok.every((p) => { for (let i = 0; i + 1 < p.length; i += 2) if (!csucsok.some((c) => Math.abs(c[0] - p[i]!) < 0.6 && Math.abs(c[1] - p[i + 1]!) < 0.6)) return false; return true; });
    for (const v of utvonalak) {
      if (v === u || sajatKontur(v)) continue;
      const vr = Math.max(v.bbox[2] - v.bbox[0], v.bbox[3] - v.bbox[1]);
      if (vr > r * 4) continue;
      if (v.bbox[2] > u.bbox[0] && v.bbox[0] < u.bbox[2] && v.bbox[3] > u.bbox[1] && v.bbox[1] < u.bbox[3]) zavar++;
    }
    const kitoltes = Math.abs(u.pontok.reduce((s, p) => s + terulet(p), 0)) / (w * h);
    if (zavar > 12 || kitoltes > 0.85) continue; // a tömör téglalap pl. tömör fal / jelmagyarázat
    const sotet = /^#([0-4][0-9a-f]){3}$/i.test(u.toltoSzin) ? 2 : 0;
    jeloltek.push({ u, pont: sotet + (12 - zavar) / 4 + (u.pontok[0]!.length / 2 > 6 ? 1 : 0) });
  }
  // ismétlődő egyszerű alakzat (azonos oldalhosszú háromszög, sokszög – akár elforgatva): metszetjel, szintjel,
  // lejtésjel – az északjel a lapon egyedi
  const oldalak = (u: Utvonal) => { const p = u.pontok[0]!; const n = p.length / 2; if (u.pontok.length !== 1 || n > 9) return ''; const l: number[] = []; for (let i = 0; i + 3 < p.length; i += 2) { const d = Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!); if (d > 0.3) l.push(Math.round(d)); } return l.sort((x, y) => x - y).join(','); };
  const sorszam = new Map<string, number>();
  for (const q of jeloltek) { const k = oldalak(q.u); if (k) sorszam.set(k, (sorszam.get(k) ?? 0) + 1); }
  for (let i = jeloltek.length - 1; i >= 0; i--) { const k = oldalak(jeloltek[i]!.u); if (k && sorszam.get(k)! >= 2) jeloltek.splice(i, 1); }
  jeloltek.sort((a, b) => b.pont - a.pont);
  const j = jeloltek[0];
  if (!j) return null;
  const m = nyomatekok(j.u.pontok);
  if (!m) return null;
  // főtengely (tengelyszimmetrikus nyílnál a szimmetriatengely)
  const fi = 0.5 * Math.atan2(2 * m.Ixy, m.Ixx - m.Iyy);
  const ex = Math.cos(fi), ey = Math.sin(fi);
  // irány: a „csúcs” felé – a csúcs a súlyponttól legtávolabbi pont a tengely mentén (ferdeség előjele)
  let maxP = -Infinity, minP = Infinity;
  for (const p of j.u.pontok) for (let i = 0; i < p.length; i += 2) { const t = (p[i]! - m.gx) * ex + (p[i + 1]! - m.gy) * ey; maxP = Math.max(maxP, t); minP = Math.min(minP, t); }
  const elojel = maxP >= -minP ? 1 : -1;
  const bb = j.u.bbox;
  const alairas = `${j.u.pontok.length}:${j.u.pontok.map((p) => p.length / 2).join(',')}:${Math.round(Math.abs(maxP + minP) / (maxP - minP) * 20)}`;
  return { szog: lapSzog(ex * elojel, ey * elojel), x: m.gx, y: m.gy, meret: Math.max(bb[2] - bb[0], bb[3] - bb[1]), forras: 'alak', bizonytalan: true, alairas, bbox: [...bb] as [number, number, number, number] };
}

/** Lapirány (a „felfelé” iránytól óramutató szerint, fok) → égtáj, adott északjel-szög mellett. */
export function egtaj(lapIrany: number, eszakSzog: number): 'É' | 'ÉK' | 'K' | 'DK' | 'D' | 'DNy' | 'Ny' | 'ÉNy' {
  // a lapon tengelyirányú fal (± 2°): a körvonal pontatlansága ne vigye át a szomszédos égtájba, ha az északjel
  // éppen egy égtájhatárra esik (pl. 113° → minden homlokzat 22,5°-os határ közelében)
  const t = Math.round(lapIrany / 90) * 90; if (Math.abs(lapIrany - t) <= 2) lapIrany = t;
  const az = szogNorm(lapIrany - eszakSzog);
  // két égtáj határán (± 3°): a fő égtáj (É, K, D, Ny) – a terv homlokzatelnevezése is ezt követi, a mért északjel-szög
  // pontatlansága ne döntse el
  const k = Math.round(az / 45), hatar = Math.abs(az - (Math.floor(az / 45) * 45 + 22.5)) < 3;
  return (['É', 'ÉK', 'K', 'DK', 'D', 'DNy', 'Ny', 'ÉNy'] as const)[(hatar ? 2 * Math.round(az / 90) : k) % 8]!;
}
export const azimut = (lapIrany: number, eszakSzog: number) => szogNorm(lapIrany - eszakSzog);

/** A teljes 1. kör: lépték, helyiségek (pecsét + jegyzék egyeztetése), egységek, északjel. */
export function alaprajzElemez(lap: Lap): AlaprajzEredmeny {
  const figy: string[] = [];
  const Mirt = meretaranyIrt(lap.szovegek), M = meretaranyKeres(lap.szovegek, lap.utvonalak);
  if (!M) figy.push('A méretarányt nem találtam a lapon (pl. „M=1:100”) – add meg kézzel.');
  else if (!Mirt) figy.push(`A lépték a méretláncokból kalibrálva: M = 1:${M}. Ellenőrizd egy ismert méreten.`);
  else if (M !== Mirt) figy.push(`A rajz kicsinyítve / nagyítva került a lapra: a lapra írt 1:${Mirt} helyett a méretláncok szerinti valós lépték 1:${M} – ezzel számolok.`);
  const pec = pecsetek(lap.szovegek);
  mutatokKeres(lap, pec);
  const jegy = jegyzekSorok(lap.szovegek);
  // a jegyzék táblázatában (a sorai befoglalójában) álló „pecsét” a táblázat cellája (név + terület egymás alatt), nem a
  // rajz pecsétje – ha a területe egy jegyzéksoré (Pákozd: az oszlopos jegyzék első oszlopa)
  const oszlopos = jegy.length >= 3 && jegy.every((j) => OSZLOPOS.has(j));
  if (oszlopos) {
    const jx0 = Math.min(...jegy.map((j) => j.x)) - 40, jx1 = Math.max(...jegy.map((j) => j.x)) + 40, jy0 = Math.min(...jegy.map((j) => j.y)) - 25, jy1 = Math.max(...jegy.map((j) => j.y)) + 25;
    for (let k = pec.length - 1; k >= 0; k--) { const h = pec[k]!; if (h.x >= jx0 && h.x <= jx1 && h.y >= jy0 && h.y <= jy1 && jegy.some((j) => Math.abs(j.A - h.A) < 0.011)) pec.splice(k, 1); }
  }
  const helyisegek: TervHelyiseg[] = [...pec];
  // a jegyzék sorát a pecséthez kötjük: azonos kód (írásmódtól függetlenül), vagy azonos terület és hasonló név
  const kodN = (k?: string) => (k ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(\D)0+(\d)/g, '$1$2');
  const nevN = (n: string) => n.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  const kodSzam = new Map<string, number>();
  for (const h of pec) if (h.kod) kodSzam.set(kodN(h.kod), (kodSzam.get(kodN(h.kod)) ?? 0) + 1);
  const parja = (j: TervHelyiseg) => pec.find((h) => j.kod && h.kod && kodN(h.kod) === kodN(j.kod) && (kodSzam.get(kodN(h.kod)) === 1 || (!h.jegyzekA && Math.abs(h.A - j.A) < 0.011)))
    ?? pec.find((h) => !h.jegyzekA && Math.abs(h.A - j.A) < 0.011 && (nevN(h.nev).includes(nevN(j.nev)) || nevN(j.nev).includes(nevN(h.nev))) && (!h.egyseg || !j.egyseg || kodN(h.egyseg) === kodN(j.egyseg)));
  let csakJegyzek = 0;
  // a jegyzék (táblázat) kódcellája: mellette (≤ 3 betűméret) másik jegyzékbeli kód áll – a rajzon a pecsétkód magában van
  const jKodok = new Set(jegy.map((j) => kodN(j.kod)).filter((k) => k));
  const kodSzovegek = lap.szovegek.filter((t) => jKodok.has(kodN(szovegJavit(t.s).trim())));
  // (a táblázat cellái azonos betűméretűek – a rajzon a pecsétszám mellett álló lépcsőfok-számozás nem táblázat)
  // (… és a jegyzék sorainak befoglalójában – a rajzon egymás alá írt helyiségszámok – „1”, „2”, „3” – nem táblázat; Pákozd)
  const jbb = oszlopos ? [Math.min(...jegy.map((j) => j.x)) - 60, Math.min(...jegy.map((j) => j.y)) - 30, Math.max(...jegy.map((j) => j.x)) + 200, Math.max(...jegy.map((j) => j.y)) + 30] : null;
  const tablaban = (t: { x: number; y: number; meret: number }) => (!jbb || (t.x >= jbb[0]! && t.x <= jbb[2]! && t.y >= jbb[1]! && t.y <= jbb[3]!)) && kodSzovegek.some((u) => u !== t && (!oszlopos || Math.abs(u.meret - t.meret) < 0.3 * t.meret) && Math.hypot(u.x - t.x, u.y - t.y) < 3 * t.meret);
  for (const j of jegy) {
    const p = parja(j);
    if (p) { p.jegyzekA = j.A; if (Math.abs(p.A - j.A) > 0.011) figy.push(`${p.kod ?? p.nev}: a pecsét ${p.A.toFixed(2)} m², a jegyzék ${j.A.toFixed(2)} m² – ellenőrizd.`); if (!p.burkolat && j.burkolat) p.burkolat = j.burkolat; continue; }
    if (helyisegek.some((h) => h.forras === 'jegyzek' && kodN(h.kod) === kodN(j.kod) && Math.abs(h.A - j.A) < 0.011)) continue;
    // terület nélküli pecsét: a rajzon csak a helyiségkód áll („Afsz03”) – a helye onnan, a neve és területe a jegyzékből
    let kodFel = j.kod ? lap.szovegek.filter((t) => kodN(szovegJavit(t.s).trim()) === kodN(j.kod) && Math.abs(t.y - j.y) > t.meret * 1.5 && !tablaban(t)) : [];
    // (csupa számjegyű kód – „1”…„9” –: a lépcső fokszámozása, a vonalléptéké is ilyen; a helyiségszám a vízszintes,
    // legnagyobb betűs közülük – Pákozd)
    if (oszlopos && kodFel.length > 1 && /^\d{1,3}$/.test(j.kod ?? '')) { kodFel = kodFel.filter((t) => /^\d{1,3}$/.test(szovegJavit(t.s).trim())); const v = kodFel.filter((t) => Math.abs(t.szog) < 2); const mx = Math.max(...v.map((t) => t.meret)); const n = v.filter((t) => t.meret >= 0.9 * mx);
      if (n.length === 1 && n[0]!.meret >= 1.5 * Math.max(0, ...kodFel.filter((t) => t !== n[0]).map((t) => t.meret))) kodFel = n; }
    if (kodFel.length === 1 && helyisegek.some((h) => h.forras === 'pecset' && kodN(h.kod) === kodN(j.kod))) continue;
    if (kodFel.length === 1) {
      const t = kodFel[0]!;
      helyisegek.push({ ...j, x: t.x + t.szel / 2, y: t.y, forras: 'pecset', jegyzekA: j.A, kulter: j.kulter, egyseg: j.egyseg ?? (j.kod ? egysegKod(j.kod) : undefined) });
      continue;
    }
    helyisegek.push(j); if (pec.length) csakJegyzek++;
  }
  if (csakJegyzek) figy.push(`${csakJegyzek} helyiség csak a jegyzékben szerepel (pecsétje nem található) – alapból nem kerül át, ellenőrizd.`);
  if (!pec.length && jegy.length && !helyisegek.some((h) => h.forras === 'pecset')) figy.push('Helyiségpecsétet nem találtam, a helyiségjegyzékből olvastam be (a helyiségek helye a rajzon nem ismert).');
  if (!helyisegek.length) figy.push('Helyiséget nem találtam: a pecsétekben „xx,xx m²” formájú területnek kell szerepelnie.');
  helyisegek.sort((a, b) => (a.kod ?? '').localeCompare(b.kod ?? '', 'hu', { numeric: true }));
  // kód nélküli pecsét: a legközelebbi „N. lakás” / „Lakás N” felirat szerinti egység
  const lakasCimkek = lap.szovegek.map((t) => ({ t, m: /^(?:(\d+)\.?\s*(?:lakás|lakóegység|egység|ház|épület)|(?:lakás|lakóegység|egység|ház|épület)\s*(\d+|[A-Z]))$/i.exec(szovegJavit(t.s)) }))
    .filter((x) => x.m).map((x) => ({ nev: szovegJavit(x.t.s), x: x.t.x + x.t.szel / 2, y: x.t.y - x.t.meret / 2, szam: (x.m![1] ?? x.m![2])! }));
  if (lakasCimkek.length > 1) for (const h of helyisegek) {
    if (h.egyseg || h.forras !== 'pecset') continue;
    const k = [...lakasCimkek].sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0]!;
    h.egyseg = k.nev;
  }
  // elírt egységkód a tervben (pl. az A.25 lakás fürdője „A.19.05”): egyetlen helyiséges egység, amelynek helyisége
  // egy másik lakás helyiségei között van, és ott épp ez a sorszám hiányzik → a szomszéd lakáshoz soroljuk
  const mPt = M ? (25.4 / 72) / 1000 * M : null;
  if (mPt) {
    const alszam = (h: TervHelyiseg) => h.kod && h.egyseg ? h.kod.replace(/\s/g, '').slice(h.egyseg.length).replace(/^[.\-/]/, '') : undefined;
    const pecE = helyisegek.filter((h) => h.forras === 'pecset' && h.egyseg);
    for (const eg of new Set(pecE.map((h) => h.egyseg!))) {
      const sajat = pecE.filter((h) => h.egyseg === eg);
      if (sajat.length !== 1) continue;
      const h = sajat[0]!, sz = alszam(h);
      if (!sz) continue;
      const tav = (a: TervHelyiseg) => Math.hypot(a.x - h.x, a.y - h.y) * mPt;
      const kozeli = pecE.filter((x) => x.egyseg !== eg).sort((a, b) => tav(a) - tav(b));
      const cel = kozeli[0];
      if (!cel || tav(cel) > 6) continue;
      const celHs = pecE.filter((x) => x.egyseg === cel.egyseg);
      if (celHs.length < 3 || celHs.some((x) => alszam(x) === sz)) continue;
      // a közeli helyiségek többsége is ehhez az egységhez tartozik
      if (kozeli.slice(0, 3).filter((x) => x.egyseg === cel.egyseg).length < 2) continue;
      figy.push(`${h.kod} (${h.nev}): a kód szerint külön egység (${eg}), de a(z) ${cel.egyseg} lakás helyiségei között van, ahonnan épp a(z) ${sz}. sorszám hiányzik – valószínűleg elírás a tervben, a(z) ${cel.egyseg} lakáshoz soroltam.`);
      h.egyseg = cel.egyseg;
    }
  }
  // lakásonkénti jegyzék („HELYISÉGLISTA – A LAKÁS”, „B lakás”) és szintenkénti kódcsoport („A0-01” földszint, „A1-01”
  // tetőtér): a lakás = a fejléc betűjével kezdődő csoportok együtt (legalább két ilyen fejléc kell, nagybetűs lakásjellel)
  const lakasBetuk = new Set(lap.szovegek.flatMap((t) => [...szovegJavit(t.s).matchAll(/(?:^|[\s\-–,:])([A-ZÁÉ])\s+(?:LAKÁS|[Ll]akás)(?=$|[\s\-–,.:])/gu)].map((m) => m[1]!)));
  const lakasNev: Record<string, string> = {};
  if (lakasBetuk.size >= 2) {
    const tobbszintu = [...lakasBetuk].filter((L) => new Set(helyisegek.map((h) => h.egyseg).filter((e) => e && new RegExp(`^${L}\\d{1,2}$`).test(e))).size >= 1);
    if (tobbszintu.length >= 2) for (const h of helyisegek) {
      const L = h.egyseg && /^([A-ZÁÉ])\d{1,2}$/.exec(h.egyseg)?.[1];
      if (L && lakasBetuk.has(L)) { h.egyseg = L; lakasNev[L] = `${L} lakás`; }
    }
  }
  // a jegyzék más szintű sorai: a lapon kódos pecsétek vannak (≥ 4), és a sor kódcsoportja („A0”) egyiküké sem („A1”) –
  // a sor egy másik alaprajzlap helyisége, itt nem jelenik meg
  { const csop = (k?: string) => (k ? egysegKod(k) : undefined);
    const lapCsop = new Set(helyisegek.filter((h) => h.forras === 'pecset' && h.kod).map((h) => csop(h.kod)).filter(Boolean));
    if (lapCsop.size && helyisegek.filter((h) => h.forras === 'pecset' && h.kod).length >= 4) {
      const ki = helyisegek.filter((h) => h.forras === 'jegyzek' && csop(h.kod) && !lapCsop.has(csop(h.kod)));
      if (ki.length) {
        for (const h of ki) helyisegek.splice(helyisegek.indexOf(h), 1);
        const fi = figy.findIndex((x) => /helyiség csak a jegyzékben szerepel/.test(x)); const marad = csakJegyzek - ki.length;
        if (fi >= 0) { if (marad > 0) figy[fi] = `${marad} helyiség csak a jegyzékben szerepel (pecsétje nem található) – alapból nem kerül át, ellenőrizd.`; else figy.splice(fi, 1); }
      }
    } }
  // sorrend: lakásonként (egységenként), azon belül kód szerint; az egység nélküliek a végén
  { const rang = (h: TervHelyiseg) => (h.egyseg ? 0 : 1);
    helyisegek.sort((a, b) => rang(a) - rang(b) || (a.egyseg ?? '').localeCompare(b.egyseg ?? '', 'hu', { numeric: true }) || (a.kod ?? '').localeCompare(b.kod ?? '', 'hu', { numeric: true })); }
  const egysegek = [...new Set(helyisegek.map((h) => h.egyseg).filter((e): e is string => !!e))].sort((a, b) => a.localeCompare(b, 'hu', { numeric: true }));
  const egysegInfo: AlaprajzEredmeny['egysegInfo'] = {};
  for (const eg of egysegek) {
    const hs = helyisegek.filter((h) => h.egyseg === eg && !h.kulter && h.forras === 'pecset');
    const hsAll = hs.length ? hs : helyisegek.filter((h) => h.egyseg === eg && !h.kulter);
    // épület: többszintű kód első tagja (pl. „A.1.02” → A, „B-L01.03” → B)
    const tagok = eg.split(/[.\-/]/).filter(Boolean);
    const epulet = tagok.length >= 2 ? tagok[0] : undefined;
    // név: a kód számával egyező „N. lakás” felirat, vagy a helyiségek súlypontjához legközelebbi
    const szam = /(\d+)\D*$/.exec(eg)?.[1];
    const cx = hsAll.reduce((s2, h) => s2 + h.x, 0) / Math.max(1, hsAll.length), cy = hsAll.reduce((s2, h) => s2 + h.y, 0) / Math.max(1, hsAll.length);
    const nev = lakasCimkek.find((c) => szam && Number(c.szam) === Number(szam))?.nev
      ?? [...lakasCimkek].sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0]?.nev;
    const tagoltNev = egysegNev(eg);
    egysegInfo[eg] = { epulet, nev: lakasNev[eg] ?? tagoltNev ?? (nev && nev !== eg ? nev : undefined), db: hsAll.length, A: Math.round(hsAll.reduce((s2, h) => s2 + h.A, 0) * 100) / 100 };
  }
  // az északjelet a feliratmezőn és a jelmagyarázaton kívül keressük: a helyiségjegyzék sorai és a nagy szövegtömbök körül nem
  const eszak = eszakjelKeres(lap);
  if (!eszak) figy.push('Északjelet nem találtam – add meg kézzel az észak irányát.');
  else if (eszak.bizonytalan) figy.push('Az északjel irányát az alakjából becsültem: ellenőrizd az előnézeten, szükség esetén fordítsd meg.');
  return { meretarany: M, mPerPt: M ? (25.4 / 72) / 1000 * M : null, helyisegek, egysegek, egysegInfo, eszak, figyelmeztetesek: figy };
}

/** A lap címéből a szintek: „Pince alaprajz” → [P], „1. és 2. emeleti alaprajz” → [1, 2], „Földszint” → [F]. */
export const SZINT_NEV: Record<string, string> = { P: 'Pince', F: 'Földszint', T: 'Tetőtér' };
export const szintNev = (k: string) => SZINT_NEV[k] ?? `${k}. emelet`;
const SORSZAM: Record<string, number> = { első: 1, második: 2, harmadik: 3, negyedik: 4, ötödik: 5, hatodik: 6, hetedik: 7, nyolcadik: 8, kilencedik: 9, tizedik: 10 };
const ROMAI: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
/**
 * A helyiségpecsétek belmagassága („bm: 2,90 m”, „b.m.: 2,75”, „belmag.: 2,6 m”) az alaprajzlapokon: a leggyakoribb érték,
 * ha legalább 3 pecsétben szerepel, és a pecsétek legalább felében ez áll (metszet nélküli tervhez).
 */
export function pecsetBelmagassag(lapok: readonly { lap: { szovegek: readonly { s: string }[] } }[]): number | undefined {
  const db = new Map<number, number>(); let n = 0;
  for (const l of lapok) for (const t of l.lap.szovegek) {
    const m = /^(?:bm|b\.\s?m\.|belm(?:ag(?:asság)?)?\.?)\s*[:=]?\s*(\d[,.]\d{1,2})\s*m?$/i.exec(szovegJavit(t.s).trim());
    if (!m) continue; const v = Number(m[1]!.replace(',', '.')); if (!(v >= 2 && v <= 6)) continue;
    db.set(v, (db.get(v) ?? 0) + 1); n++;
  }
  const leg = [...db.entries()].sort((a, b) => b[1] - a[1])[0];
  return leg && leg[1] >= 3 && leg[1] >= n / 2 ? leg[0] : undefined;
}

export function szintekCimbol(cim: string): string[] {
  // betűvel / római számmal írt sorszám („Első emeleti”, „II. emelet”) → „1.”
  // (a rajzszám-szerű kód – „E01”, „F00”, „EB-02”, „A_01” – nem szintszám)
  const c = cim.toLowerCase().replace(/\bm\s*=?\s*1\s*:\s*\d+/g, ' ').replace(/(?<![\p{L}\d])[a-z]{1,3}[-_]?\d{1,3}(?![\p{L}\d.])/gu, ' ')
    .replace(/(első|második|harmadik|negyedik|ötödik|hatodik|hetedik|nyolcadik|kilencedik|tizedik)(?=[\s,–-]|$)/g, (m) => `${SORSZAM[m]}.`)
    .replace(/(?<![a-záéíóöőúüű])(i{1,3}|iv|v|vi{1,3}|ix|x)\s*\.(?=\s*(?:[-–,]|és|emelet))/g, (_m, r: string) => `${ROMAI[r]}.`);
  if (/pince|alagsor|mélygarázs/.test(c)) return ['P'];
  if (/földszint|fszt|földsz/.test(c)) return ['F'];
  if (/tetőtér|tetoter|tetőszint|tetoszint|padlástér|padlaster|tetőemelet/.test(c)) return ['T'];
  const tart = /(\d+)\s*\.?\s*[-–]\s*(\d+)\s*\.?\s*emelet/.exec(c);
  if (tart) { const a = Number(tart[1]), b = Number(tart[2]); return Array.from({ length: Math.max(0, b - a) + 1 }, (_, i) => String(a + i)); }
  const tobb = [...c.matchAll(/(\d+)\s*\.(?=[^\d]*(?:és|,|emelet))/g)].map((m) => m[1]!);
  if (tobb.length && /emelet/.test(c)) return [...new Set(tobb)];
  // sorszám nélküli „emelet” (egyetlen emelet: földszint + emelet)
  if (/emelet/.test(c) && !/\d/.test(c)) return ['1'];
  return [];
}

/**
 * Szint a lap szintjeleiből (a címben szint nélküli lapnál – „UTCASZINTI ALAPRAJZ”, „VEZÉRSZINTI ALAPRAJZ”): a fűtött
 * helyiségpecsétekhez legközelebbi relatív szintjelek („+3,08”, „-0,02”) mediánja. ±0,6 m-en belül földszint, 2,2 m
 * felett emelet (≈ 3 m-enként), −1,5 m alatt pince; abszolút (Balti) magasságnál, jel vagy pecsét nélkül üres.
 */
export function szintJelekbol(sz: Szoveg[], hs: TervHelyiseg[]): string[] {
  const jelek = sz.filter((t) => Math.abs(t.szog) < 2).flatMap((t) => { const m = /^([±+\-−–])\s?(\d{1,2}[,.]\d{2})$/.exec(szovegJavit(t.s).trim()); return m ? [{ x: t.x + t.szel / 2, y: t.y, v: (/[-−–]/.test(m[1]!) ? -1 : 1) * szamErtek(m[2]!) }] : []; });
  const pec = hs.filter((h) => h.forras === 'pecset' && !h.kulter);
  if (!jelek.length || !pec.length) return [];
  const ert = pec.map((h) => jelek.reduce((a, b) => (Math.hypot(b.x - h.x, b.y - h.y) < Math.hypot(a.x - h.x, a.y - h.y) ? b : a)).v).sort((a, b) => a - b);
  const v = ert[ert.length >> 1]!;
  if (Math.abs(v) <= 0.6) return ['F'];
  if (v <= -1.5) return ['P'];
  if (v >= 2.2 && v < 15) return [String(Math.max(1, Math.round(v / 3)))];
  return [];
}

/** A helyiségjegyzéket vezető tervben a jegyzékből hiányzó, kód nélküli (nem külső téri) pecsétek indexei. */
export function jegyzekenKivul(hl: TervHelyiseg[]): number[] {
  const pec = hl.filter((h) => h.forras === 'pecset' && !h.kulter);
  const paros = pec.filter((h) => h.jegyzekA !== undefined).length;
  if (pec.length < 4 || paros < 0.7 * pec.length) return [];
  return hl.map((h, i) => (h.forras === 'pecset' && !h.kulter && !h.kod && h.jegyzekA === undefined ? i : -1)).filter((i) => i >= 0);
}

/**
 * A helyiségjegyzék csoportfejlécei („01 emelet, 1.1 lakás”, „01 emelet, Közös használatú”): a fejléc alatti, tőle
 * jobbra / alatta kezdődő sorok (név … terület) a következő fejlécig tartoznak hozzá. Kód nélküli jegyzéknél ebből
 * derül ki, melyik pecsét melyik lakásé / a közös tereké.
 */
export function jegyzekCsoportok(sz: Szoveg[]): { nev: string; sorok: { nev: string; A: number }[] }[] {
  const vsz = sz.filter(vizszintes).map((t) => ({ ...t, s: szovegJavit(t.s).trim() }));
  const FEJ = /(?:^|[\s,])(\d+(?:\.\d+)*\.?\s*(?:lakás|lakas|üzlet|uzlet|iroda|egység|egyseg|rendelő|rendelo)|(?:lakás|lakas|üzlet|iroda|egység)\s*\d+(?:\.\d+)*|közös(?:\s+(?:használatú|hasznalatu|terek|helyiségek|tér))?|kozos(?:\s+\S+)?)\s*$/i;
  // (a pecsétek, mutatók „1.1 lakás” felirata kisebb betűs, és nincs alatta jegyzéksor – az ilyen „fejléc” sor nélkül kiesik)
  const fejek = vsz.filter((t) => t.s.length <= 60 && FEJ.test(t.s)).sort((a, b) => a.y - b.y);
  const ter = (s: string) => (/^\d{1,4},\d{1,2}$/.test(s) ? Number(s.replace(',', '.')) : null);
  const ki: { nev: string; sorok: { nev: string; A: number }[] }[] = [];
  for (let i = 0; i < fejek.length; i++) {
    const f = fejek[i]!; const kov = fejek.slice(i + 1).find((g) => Math.abs(g.x - f.x) < f.meret * 3);
    const yMax = kov ? kov.y : f.y + f.meret * 40;
    // a csoport sorai: a fejléc alatt, egy oszlopban a fejléccel vagy tőle jobbra, sorvégi területtel
    const tartomany = vsz.filter((t) => t.y > f.y + f.meret * 0.5 && t.y < yMax - f.meret * 0.3 && t.x >= f.x - f.meret && t.x < f.x + 400);
    const sorok: { nev: string; A: number }[] = [];
    const klaszter: (typeof tartomany)[] = [];
    for (const t of [...tartomany].sort((a, b) => a.y - b.y)) { const k = klaszter.at(-1); if (k && t.y - k[0]!.y < f.meret * 0.35) k.push(t); else klaszter.push([t]); }
    for (const k of klaszter) {
      const sor = k.sort((a, b) => a.x - b.x);
      // (a sor végén más oszlop – megjegyzés, pecsét – is állhat: a terület a sor első területszáma)
      const ai = sor.findIndex((t) => ter(t.s) !== null); if (ai < 1) continue;
      const A = ter(sor[ai]!.s)!;
      const nev = sor.slice(0, ai).map((t) => t.s).filter((s) => !BURKOLAT.test(s)).join(' ').trim();
      if (!/\p{L}{2}/u.test(nev) || /összesen|össz\.|sum/i.test(nev)) continue;
      sorok.push({ nev, A });
    }
    if (sorok.length) ki.push({ nev: f.s.replace(/^\d+\.?\s*(emelet|em\.|földszint|fsz\.?|pince|tetőtér|alagsor)\s*,\s*/i, '').trim(), sorok });
  }
  return ki;
}
