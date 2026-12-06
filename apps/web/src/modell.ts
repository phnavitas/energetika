/**
 * A felület projektmodellje és átalakítása a számítómag bemenetére.
 * A felhasználó helyiségeket, rétegrendeket, nyílászáró-típusokat és határoló felületeket visz fel;
 * ebből áll elő a zóna (AN, V) és a határoló elemek listája.
 */
import type { TervFajl } from './tervTar';
import { csarnokNev, type CsarnokParam } from './csarnok';
import { benapozasArnyek, kornyezetArnyek, vanBenapozas, type BenapozasBeallitas, type NyilasBenapozas } from './benapozas';
import {
  retegrendU, talajonFekvoPadlo, futottPinceFal, osztottAblak, kapcsoltLegretegR, kethejuNyilaszaroU, nyilaszaroU, nyilaszaroArnyekoloval, nyilaszaroSablon,
  epuletfizika, kovetelmeny, klima, hoszukseglet, GEPESZETI_SZETTEK, FUTES_SZETTEK, HMV_SZETTEK, SZELLOZES_SZETTEK, HUTES_SZETTEK, szabalyozasiTenyezo, pvgis, profilok, arnyekolas,
  type EpuletBemenet, type HataroloElem, type Reteg, type Hatar, type FutesiHotermelo, type HmvHotermelo,
  type FutesSablon, type HmvSablon, type HutesSablon, type SzellozesRendszer,
} from '@mag/index';
import type { BTenyezoKod, HoaramIrany, Legzaras, NyilasElhelyezes } from '@mag/tablak/epuletfizika';
import type { Tajolas, Hajlasszog } from '@mag/tablak/klima';
import { anyag, beepitett, UVEGEZESEK, KERETEK, type Anyag } from './katalogus';
import type { FelujitasBeallitas } from './felujitas';
import type { AlternativBeallitas } from './alternativ';

export type HelyisegKategoria = 'kondicionalt' | 'erosen_kapcsolt' | 'gyengen_kapcsolt';
export interface Helyiseg { id: string; nev: string; kategoria: HelyisegKategoria; A: number; h: number; hsz?: HelyisegHsz;
  /** Csoportosításhoz (tervből): a szint („Földszint”, „1. emelet”) és a lakás / egység („A épület · 4. lakás”). */
  szint?: string; egyseg?: string; }

/** Helyiségenkénti hőszükséglet adatai (MSZ EN 12831); üres mező = alapérték. */
export interface HelyisegHsz {
  theta?: number;
  nmin?: number;
  nyilasok?: hoszukseglet.NyilasSzam;
  kulsoFalak: { id: string; retegrendId: string; hossz: number }[];
  padlas: boolean;
  padlo: boolean;
  /** A padló nem talajon fekvő, hanem ez a felület (pl. fűtetlen garázs / pince feletti födém). */
  padloFeluletId?: string;
  /** Részleges tető / alsó födém: a helyiségnek csak ekkora része (m²) határos vele (szintek egymásra vetítéséből). */
  padlasA?: number; padlasFeluletId?: string; padloA?: number;
  szomszedok: { id: string; helyisegId: string; A: number; U: number }[];
}
export interface HoszuksegletBeallitas {
  thetaE: number; n50: number; vedettseg: hoszukseglet.Vedettseg; Gw: number;
  /** Felfűtési többlet: 'nincs' (folyamatos fűtés), 'fajlagos' (fRH W/m²), 'arany' (ΦT+ΦV %-ában). */
  rhMod?: 'nincs' | 'fajlagos' | 'arany';
  fRH: number; rhArany?: number;
  /** A passzív szoláris nyereség levonása a hőszükségletből (januári átlagteljesítmény) – az MSZ EN 12831 nem számol vele. */
  napLevon?: boolean;
  /** Belső méretezési hőmérséklet helyiségcsoportonként (°C) – a helyiségnél kézzel megadott érték felülírja. */
  csoportTheta?: Partial<Record<string, number>>;
}
export const HSZ_ALAP: HoszuksegletBeallitas = { thetaE: -15, n50: 3, vedettseg: 'mersekelt', Gw: 1, fRH: 0 };

export type { Szerep, RetegUI, RetegBorda } from '@terv/tipusok';
import type { Szerep, RetegUI, RetegBorda } from '@terv/tipusok';
export interface Retegrend {
  id: string; nev: string; szerep: Szerep; kovetelmenyKod: string;
  hoaramIrany: HoaramIrany; kulsoOldal: 'kulso' | 'futetlen' | 'belso';
  retegek: RetegUI[];
  kezidU?: number; rseFelulbiralas?: number;
  /** A nevet a felhasználó írta: a program nem nevezi át a rétegek alapján. */
  nevKezi?: boolean;
  /** Tervből (PDF-metszetből) átvett rétegrend: felülíró beolvasáskor törlődik, ha nem módosították. */
  tervbol?: boolean;
  /** Paraméteres csarnokszerkezet (szendvicspanel, falkazetta, trapézlemez tető – `csarnok.ts`): a rétegek és a ΔU ebből
   *  állnak elő; a paraméter módosításakor újraépülnek. */
  csarnok?: CsarnokParam;
}

export interface NyilaszaroTipus {
  id: string; nev: string; kovetelmenyKod: 'ablak_fa_pvc' | 'ablak_fem' | 'tetosik_ablak' | 'ajto' | 'kapu' | 'fuggonyfal' | 'kulonleges_uvegezes';
  szelesseg: number; magassag: number;
  /** Komponensekből (4.16; kapcsolt szárnyaknál 4.17) vagy kézi Uw. */
  komponens?: NyilaszaroKomponens;
  /** A kiinduló kortipikus sablon kódja (tájékoztató). */
  sablonKod?: string;
  uwKezi?: number;
  /** Az Uw kézi felülírása (Balázs, 2026-11-30: „kézzel átírható legyen minden ablak, ha akarja a user” – pl. a kis ablak
   *  a 4.16 képlettel a nagy keretarány miatt rosszabb, mint a gyártói teljesítménynyilatkozat). A komponensekből számolt
   *  érték helyett ez számít; a jegyzőkönyv jelöli. */
  uwJavitott?: number;
  /** Üvegtégla (különleges üvegezés): egy- vagy kétrétegű. */
  uvegtegla?: 1 | 2;
  gn: number;
  keretarany?: number;
  /** Társított árnyékoló (fűtési U-hoz ΔR, hűtéshez gárny). */
  arnyekolo?: { kod: string; dR: number; garnyH: number };
  /** Nyílászáró-csoport: a csoport közös (keret-, üveg-, árnyékoló-) jellemzői egyszerre állíthatók. */
  csoportId?: string;
  /** Bejárati ajtó oldal- és/vagy felülvilágítóval (Balázs, 2026-12-06: „bejárati ajtónál lehessen tömör, vagy oldal és
   *  felülvilágítóval”). A szélesség × magasság a teljes szerkezet tokkülmérete; az ajtólap a világítók nélküli rész, U-ja
   *  az ajtótípusé (uwKezi). Az üvegezett mezők U-ja Uw, g-je a típus gn-je; a teljes U területarányos (2. függ. 4.16
   *  elve szerint, a mezők határán a tok közös). */
  vilagito?: AjtoVilagito;
}

export interface AjtoVilagito {
  /** Oldalvilágítók száma (0, 1 vagy 2) és egyenkénti szélessége, m. */
  oldal: 0 | 1 | 2; oldalSzel: number;
  /** Felülvilágító (a teljes szélességben) és magassága, m. */
  felul: boolean; felulMag: number;
  /** Az üvegezett mezők hőátbocsátási tényezője (teljesítménynyilatkozat), W/m²K. */
  Uw: number;
}

/** A világítós bejárati ajtó részei: ajtólap és üvegezett mezők mérete, területe. */
export function ajtoReszek(n: NyilaszaroTipus) {
  const v = n.vilagito!;
  const lapSzel = n.szelesseg - v.oldal * v.oldalSzel, lapMag = n.magassag - (v.felul ? v.felulMag : 0);
  const A = n.szelesseg * n.magassag, Alap = Math.max(0, lapSzel) * Math.max(0, lapMag);
  return { lapSzel, lapMag, A, Alap, Avil: A - Alap };
}

export interface NyilaszaroCsoport { id: string; nev: string }

export interface NyilaszaroKomponens {
  keretMm: number; Ug: number; Uk: number; psi: number;
  /** A 4.1./4.2. táblázat sorai (ha onnan választott). */
  uvegKod?: string; keretKod?: string;
  tavtarto?: 'fem' | 'fejlett' | 'nincs';
  /** Ψ kézzel megadva (különben a 4.3. táblázatból a keret, az üveg és a távtartó szerint). */
  psiKezi?: boolean;
  /** Tokosztó / szárnytalálkozás szélessége [mm]; osztás oszlop × sor üvegmezőre. */
  osztoMm?: number; oszlop?: number; sor?: number;
  /** Üvegosztó léc mezőnként (4.4. táblázat). */
  lec?: { fuggoleges: number; vizszintes: number; psi: number };
  /** Kapcsolt szárnyú (kéthéjú) ablak: légrés [mm] (4.17). */
  kapcsoltResMm?: number;
}

export type HatarKod = 'kulso' | BTenyezoKod;
export interface Felulet {
  id: string; nev: string; helyisegId?: string;
  fajta: 'opak' | 'nyilaszaro' | 'padlo';
  retegrendId?: string; nyilaszaroId?: string;
  hatar: HatarKod;
  /** Opak: felület (nettó, ha nincs szülőhöz kötött nyílászáró) · padló: alapterület. */
  A?: number;
  darab?: number;
  /** Fűtött pince talajjal érintkező fala (4.27–4.28, 6.6): z = a padló mélysége a terepszinttől [m]; A = kerület × z. */
  talajFal?: { z: number };
  /** Tervből: a darabszám mely szintekre oszlik (azonos szintek együtt beolvasva) – csoportosításhoz, szűréshez. */
  szintek?: string[];
  tajolas?: Tajolas | null;
  /** Tervből: a tájolás becsült (a nyílás nem köthető egyértelműen falhoz) – ellenőrizendő. */
  tajolasTipp?: boolean;
  hajlasszog?: 0 | Hajlasszog;
  /** Opak felület méretből: határoló hossz × magasság, nettó (belső síkon mért) méretekkel (a nyílászárók kivágása nélküli A ebből adódik). */
  meret?: { hossz: number; magassag: number };
  /** A nyílászáró ebből a falból vonódik le. */
  szuloId?: string;
  /** Nyílászáró: további (kézi) árnyékolási tényező, pl. növényzet – az árnyékvetők tényezőjével szorzódik (1 = nincs). */
  arnyekolas?: number;
  /** Nyílászáró: külső árnyékvetők szöge (2. függ. 1.3. pont, 6.25): horizont, vízszintes (erkély, előtető), függőleges. */
  arnyekvetok?: arnyekolas.Arnyekvetok;
  /** Nyílászáró, benapozásvizsgálat: az üvegalj magassága, előtető / oldalfal méretei (`benapozas.ts`). */
  benapozas?: NyilasBenapozas;
  /** Nyílászáró: az elhelyezés saját társított árnyékolója (pl. csak a benapozott ablakokon redőny) – null: nincs;
   *  hiányzik: a nyílászáró-típusé (nyilasArnyekolo). */
  arnyekolo?: { kod: string; dR: number; garnyH: number } | null;
  chi?: number;
  /** Vegyes hőhíd-módban: e felület csatlakozási hőhídjait a Ψ·l tagok veszik figyelembe, a χ nem számít. */
  chiPsi?: boolean;
  /** A CHI_VALASZTEK sorindexe (az azonos χ értékű sorok megkülönböztetésére). */
  chiKod?: number;
  padlo?: {
    P: number; dfCm: number; z: number;
    /** Ha megadott: a kerület ezeknek a (földszinti) külső falfelületeknek a hosszából adódik. */
    falIds?: string[];
    perem?: { irany: 'vizszintes' | 'fuggoleges'; D: number; dCm: number; R: number };
    psiPF: number;
  };
}

// ---------------------------------------------------------------------------------------------
// Gépészet: a szett csak kiindulópont, minden elem külön szerkeszthető.

/** Fűtési alrendszer; bivalens rendszernél több is lehet, a lefedések összege 1. */
export interface FutesAlrendszerUI extends FutesSablon {
  id: string; nev: string; szettKod?: string;
  /** Kiszolgált alapterület [m²]: ha megadott, a lefedés = terület / AN, és a táblázatok ezzel a rendszer-alapterülettel számolnak. */
  terulet?: number;
}
export interface HmvUI extends HmvSablon { szettKod?: string; }
export interface SzellozesUI {
  /** Hővisszanyerő hatásfoka (0..1). */
  etaR: number;
  /** Üzemidő-arány (0..1). */
  uzemArany: number;
  ventilator: SzellozesRendszer['ventilator'];
  segedKWh?: number;
  szettKod?: string;
}
export interface NapelemUI {
  id: string; nev: string; kWp: number;
  /** 13.1. táblázat oszlopa (egyszerűsített módszer). */
  tajolas: 'K_Ny' | 'DK_DNy' | 'D'; hajlasszog: number;
  /** 'tabla': 13.2.1 egyszerűsített (≤ 20 kWp); 'pvgis': 13.2.2 részletes, PVGIS lekérdezéssel. */
  modszer?: 'tabla' | 'pvgis';
  /** PVGIS: azimut [°] (0 = dél, −90 = kelet, +90 = nyugat), rendszerveszteség [%], elhelyezés. */
  azimut?: number; veszteseg?: number; elhelyezes?: 'building' | 'free';
  /** A legutóbbi PVGIS lekérdezés teljes, igazolásként tárolt eredménye. */
  pvgis?: pvgis.PvgisEredmeny;
}
export interface HutesUI extends HutesSablon { id: string; nev: string; szettKod?: string; /** Hűtött alapterület (m²); megadva a lefedés = terület / AN. */ terulet?: number }
export interface Gepeszet {
  futes: FutesAlrendszerUI[]; hmv: HmvUI; szellozes: SzellozesUI | null; napelem: NapelemUI[]; hutes?: HutesUI[];
  /** Távhőszolgáltató által közzétett súlyozó tényezők (9/2023 ÉKM 8. § (1)); hiányában a 7. melléklet alapértéke. */
  tavho?: TavhoSulyozo;
  /** Villamos fogyasztók tájékoztató összesítése (a lakóépületi számítás része nem: világítás, háztartási gépek stb.). */
  villamos?: VillamosUI;
}

export interface TavhoSulyozo {
  szolgaltato: string; rendszer?: string; fnren: number; fren: number; fCO2: number; adatEv?: number; forras?: string; frissitve?: string;
  /** e-építés távhő-nyilvántartás: a szolgáltató és az adatszolgáltatási PDF azonosítója (az újabb adatszolgáltatás jelzéséhez). */
  eepites?: { szolgaltatoId: number; dokId: number; dokEv: number };
}

export interface VillamosFogyaszto { id: string; nev: string; kategoria: string; teljesitmenyW: number; oraNap: number; napEv: number; darab: number }
export interface VillamosUI {
  /** Világítás: rendelet szerinti egyszerűsített számítás vagy tételes. */
  vilagitasBeall?: {
    fenyforras?: string; lampatest?: string; ffe?: string; MV?: number; tNappal?: number; tEjjel?: number; standby?: boolean;
    /** Egyéb rendeltetés (12.4–12.6. táblázat): szabályozás, üzemóra-típus, kihasználtság, vészvilágítás. */
    szabalyozas?: profilok.FszabKod; vilTipus?: profilok.VilagitasTipus; kihaszn?: profilok.KihasznTipus; vesz?: boolean;
  };
  fogyasztok: VillamosFogyaszto[];
}

export interface Projekt {
  verzio: 2;
  meta: {
    nev: string; megrendelo: string;
    /** Felelős / vezető tervező (a tervlap rajzpecsétjéből) és névjegyzéki száma. */
    tervezo?: string; tervezoNy?: string;
    irsz: string; telepules: string; kozterulet: string; kozteruletJelleg: string; hazszam: string;
    hrsz: string; epitesiEv: number;
    /** A nyílászárók cseréjének éve (a kortipikus ablakajánláshoz); üres: az építés éve. */
    nyilaszaroCsereEv?: number;
    /** Az épület földrajzi helye (PVGIS-hez); forrás: címkereső vagy kézi. */
    koordinata?: { lat: number; lon: number; forras?: string };
    kategoria: 'csaladi_haz' | 'egyeb_lakoepulet';
    kovetelmenySzint: 'kozel_nulla' | 'jelentos_felujitas' | 'meglevo'; epulettipus?: string; szintek: number;
    /** Rendeltetés: lakó és szállás jellegű (alapérték) vagy egyéb – utóbbinál a használati profil (2. függ. 2.1.). */
    rendeltetes?: 'lako' | 'egyeb';
    profil?: string;
    /** Egyéb rendeltetés HMV-igénye (2. függ. 2.2.): sor és a vonatkoztatási egységek száma (fő, ágy, dolgozó…). */
    hmvTipus?: profilok.HmvTipus;
    hmvEgyseg?: number;
    /** Referencia hűtőgép típusa és teljesítménye (5. melléklet SEER-táblázat). */
    refHutes?: { tipus: 'leg' | 'viz'; kW: number };
  };
  zona: { legzaras: Legzaras; elhelyezes: NyilasElhelyezes; szelnekKitett: boolean; hotarolo: keyof typeof epuletfizika.HOTAROLO_KEPESSEG; cmEffFajl?: number; futesProgramozhato: boolean;
    /** Nyári éjszakai szellőztetés (2. függ. 2.3. táblázat) – a hűtési igényhez (6.11). */
    ejjeliSzellozes?: keyof typeof epuletfizika.EJSZAKAI_SZELLOZES };
  helyisegek: Helyiseg[];
  retegrendek: Retegrend[];
  nyilaszarok: NyilaszaroTipus[];
  feluletek: Felulet[];
  gepeszet: Gepeszet;
  tanusito: Tanusito;
  /** Helyiségenkénti hőszükséglet beállításai. */
  hoszukseglet?: HoszuksegletBeallitas;
  /** Csatolt fotók (tömörített JPEG dataURL); az e-tanúsítás XML Photos blokkjába és a jegyzőkönyvbe kerülnek. */
  fotok?: Foto[];
  /** A projektben használt nem beépített (irodai) anyagok pillanatképe: a projekt így önmagában is számolható. */
  anyagok?: Anyag[];
  /** Felújítás-elemző beállításai (árak, intézkedések). */
  felujitas?: FelujitasBeallitas;
  /** Alternatív rendszerek vizsgálata (9/2023 ÉKM 5. §, 4. melléklet). */
  alternativ?: AlternativBeallitas;
  /** Hőhidak: 'chi' egyszerűsített (6.1. táblázat, felületenkénti χ), 'psi' részletes (vonalmenti Ψ · l a hőhíd-számításból),
   *  'vegyes': a kijelölt felületeken Ψ · l, a többin χ. */
  hohidMod?: 'chi' | 'psi' | 'vegyes';
  hohidak?: HohidUI[];
  nyilaszaroCsoportok?: NyilaszaroCsoport[];
  /** A projekt állandó azonosítója (a csatolt tervlapok és a 3D-modell helyi tárolásához; az első csatoláskor jön létre). */
  azonosito?: string;
  /** A projekthez csatolt tervlapok (PDF) – a fájlok a helyi / irodai tárolóban (`tervTar.ts`), itt csak a hivatkozásuk. */
  tervFajlok?: TervFajl[];
  /** Az átvett tervlapok (fájlnév#oldal) – a tervlapok újbóli megnyitásakor „átvéve” jelöléssel. */
  tervAtvett?: string[];
  /** A tervekből épített 3D-modell mentésének ideje (a modell a tárolóban). */
  modell3d?: { datum: string; felho?: boolean };
  /** Belső (nem határoló) szerkezetek – csak az épület hőtároló képességéhez (tömegéhez): rétegrend és felület. */
  /** Benapozásvizsgálat: környező épületek, terep, növényzet, egyéb tárgyak (`benapozas.ts`). */
  benapozas?: BenapozasBeallitas;
  belsoSzerkezetek?: { id: string; retegrendId: string; A: number; /** a felület becslésének módja (ha becsült) */ becsles?: string }[];
}

/** Egy kétdimenziós hőhíd-számítás (MSZ EN ISO 10211) a katalógus-csomópontból. */
export interface HohidUI {
  id: string; nev: string; sablon: string;
  param: Record<string, number>;
  thetaI: number; thetaE: number;
  /** A hőhíd hossza a projektben (m) és a használt méretrendszer (a felületek belső vagy külső méretből számítottak). */
  hossz: number; meretrendszer: 'belso' | 'kulso';
  /** Bekerül-e a számításba (részletes módban). */
  szamit: boolean;
  /** A határoló tér (b tényezőhöz). */
  hatar?: HatarKod;
  /** Lábazati csomópont: a Ψ ennek a talajon fekvő padlónak a padló–fal csatlakozási Ψ-jét adja (vonalmenti tagként nem kerül be külön). */
  padloId?: string;
  eredmeny?: { L2D: number; psiE: number; psiI: number; thetaSiMin: number; fRsi: number; karimak: { nev: string; U: number; lKulso: number; lBelso: number }[] };
}

export type FotoKategoria = 'CoverPhoto' | 'Facade' | 'CharacteristicOpeningStructure' | 'HeatGeneratorAndHeatStorageSituation' | 'CharacteristicHeatExchanger' | 'RenewableSystem';
export const FOTO_KATEGORIAK: { ertek: FotoKategoria; nev: string }[] = [
  { ertek: 'CoverPhoto', nev: 'Címlapfotó (az épület)' },
  { ertek: 'Facade', nev: 'Homlokzat' },
  { ertek: 'CharacteristicOpeningStructure', nev: 'Jellemző ablak' },
  { ertek: 'HeatGeneratorAndHeatStorageSituation', nev: 'Hőtermelő, hőtároló (beépítési helyzetben)' },
  { ertek: 'CharacteristicHeatExchanger', nev: 'Jellemző hőleadó és szabályozása' },
  // az e-tanúsítás XML-ben nincs külön kategóriája – a hőtermelő kategóriával kerül át
  { ertek: 'RenewableSystem', nev: 'Megújuló energiás rendszer (napelem, napkollektor, hőszivattyú)' },
];
export interface Foto { id: string; kategoria: FotoKategoria; megjegyzes?: string; dataUrl: string; szel: number; mag: number }

/** A tanúsító adatai (XML CertifierDetails) és a névjegyzéki ellenőrzés nyoma. */
export interface Tanusito {
  nev: string;
  /** Névjegyzéki szám a jogosultság kódjával, pl. „TÉ 11-0296”. */
  jogosultsag: string;
  email: string; telefon: string;
  kamara?: 'MEK' | 'MMK';
  cim?: { iranyitoszam: string; telepules: string; kozterulet: string; kozteruletJelleg: string; hazszam: string };
  /** Kézi ellenőrzés a kamarai névjegyzékben: dátum, talált állapot, jogosultság lejárata, forrás. */
  ellenorzes?: { datum: string; aktiv: boolean; lejarat?: string; forras: string };
}

export const ujId = () => Math.random().toString(36).slice(2, 10);

/** A projekt anyag-pillanatképének frissítése: a használt nem beépített anyagok aktuális adata, a nem használtak nélkül. */
export function anyagPillanatkep(p: Projekt) {
  const ids = new Set(p.retegrendek.flatMap((r) => r.retegek.map((x) => x.anyagId)).filter((id): id is string => !!id && !beepitett(id)));
  const uj: Anyag[] = [];
  for (const id of ids) {
    const a = anyag(id) ?? p.anyagok?.find((x) => x.id === id);
    if (a) uj.push({ ...a });
  }
  if (uj.length) p.anyagok = uj; else delete p.anyagok;
}

// ---------------------------------------------------------------------------------------------
// Rétegrend → mag

/** Szerkezet automatikus neve a rétegek anyagából: teherhordó réteg + hőszigetelés, pl. „Homlokzati fal – vázkerámia 38 cm + 15 cm EPS”. */
export function retegrendAutoNev(r: Retegrend): string {
  if (r.csarnok) return csarnokNev(r.csarnok, (id) => anyag(id)?.nev);
  const sor = r.retegek.map((x) => ({ x, a: anyag(x.anyagId) }));
  const nevOf = (e: (typeof sor)[number]) => (e.a?.nev ?? e.x.nev ?? 'réteg')
    .split(' – ')[0]!.split(',')[0]!.replace(/\s*\(.*?\)\s*/g, ' ')
    .replace(/(^|\s)(falazat|homlokzati|hőszigetelő|hőszigetelés|lemez|lap|tekercs|lépésálló\/terhelhető)(?=\s|$)/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  const szig = sor.filter((e) => e.a?.sraffozas.startsWith('hoszigeteles'));
  const fo = sor.filter((e) => ['falazat', 'beton', 'fa'].includes(e.a?.sraffozas ?? '') || (!e.a && e.x.R === undefined && !e.x.legreteg && e.x.dCm >= 10))
    .sort((a, b) => b.x.dCm - a.x.dCm)[0];
  const reszek: string[] = [];
  if (fo) reszek.push(`${nevOf(fo).replace(/\s*\d+([,.]\d+)?\s*cm/, '')} ${String(Math.round(fo.x.dCm * 10) / 10).replace('.', ',')} cm`);
  if (szig.length) {
    const d = szig.reduce((s, e) => s + e.x.dCm, 0);
    const vastag = [...szig].sort((a, b) => b.x.dCm - a.x.dCm)[0]!;
    reszek.push(`${String(Math.round(d * 10) / 10).replace('.', ',')} cm ${nevOf(vastag)}`);
  }
  return `${SZEREP_NEV[r.szerep]}${reszek.length ? ` – ${reszek.join(' + ')}` : ''}`;
}

/** A borda (szarufa, fogópár…) λ-ja. */
export function bordaLambda(b: RetegBorda): number | undefined { return b.lambda ?? anyag(b.anyagId ?? 'puhafa')?.lambda; }

export function magRetegek(r: Retegrend): Reteg[] {
  return r.retegek.map((x0): Reteg => {
    const alap0 = magReteg(x0);
    const b = x0.borda;
    // termék-R-es (ellenállással megadott) hőszigetelésnél is: egyenértékű λ = d / R
    const alap = alap0.tipus === 'ellenallas' && b && alap0.d > 0 ? { tipus: 'homogen' as const, nev: alap0.nev, d: alap0.d, lambda: alap0.d / alap0.R } : alap0;
    if (!b || alap.tipus !== 'homogen' || !(b.szelCm > 0) || !(b.tavCm > 0)) return alap0;
    const lb = bordaLambda(b); if (!lb) throw new Error(`Hiányzó hővezetési adat: borda a „${alap.nev}” rétegben`);
    const arany = Math.min(1, b.szelCm / b.tavCm);
    const d = alap.d, db = Math.min(d, (b.magCm ?? x0.dCm) / 100);
    // részleges magasságú borda: a borda-szeletben a borda és a maradék hőszigetelés sorosan (egyenértékű λ)
    const lSzelet = d / (db / lb + (d - db) / alap.lambda);
    return { tipus: 'inhomogen', nev: alap.nev, d, szeletek: [{ nev: alap.nev, lambda: alap.lambda, arany: 1 - arany }, { nev: b.nev ?? anyag(b.anyagId ?? 'puhafa')?.nev ?? 'borda', lambda: lSzelet, arany }] };
  });
}

function magReteg(x: RetegUI): Reteg {
  {
    const a = anyag(x.anyagId);
    const nev = x.nev ?? a?.nev ?? 'réteg';
    const d = x.dCm / 100;
    if (x.legreteg) return { tipus: 'legreteg', nev, d, szellozes: x.legreteg };
    if (x.R !== undefined) return { tipus: 'ellenallas', nev, d, R: x.R };
    if (x.lambda !== undefined) return { tipus: 'homogen', nev, d, lambda: x.lambda };
    if (a?.R && Math.abs(a.R.d - d) < 1e-6) return { tipus: 'ellenallas', nev, d, R: a.R.R };
    if (a?.R) return { tipus: 'homogen', nev, d, lambda: a.R.d / a.R.R };
    if (a?.lambda) return { tipus: 'homogen', nev, d, lambda: a.lambda };
    throw new Error(`Hiányzó hővezetési adat: ${nev}`);
  }
}

export function retegrendSzamitas(r: Retegrend) {
  return retegrendU({
    retegek: magRetegek(r), hoaramIrany: r.hoaramIrany, kulsoOldal: r.kulsoOldal,
    Rse: r.rseFelulbiralas, korrekcio: r.kezidU ? { kezi: r.kezidU } : undefined,
  });
}

/** Állandósult hőmérséklet-lefutás a rétegeken át (ábrához). */
export function homersekletLefutas(r: Retegrend, thetaI: number, thetaE: number) {
  const e = retegrendSzamitas(r);
  const q = (thetaI - thetaE) / e.Rtot;
  const pontok: { x: number; theta: number }[] = [];
  let x = 0;
  let theta = thetaI - q * e.Rsi;
  pontok.push({ x, theta });
  e.retegR.forEach((R, i) => {
    x += r.retegek[i]!.dCm;
    theta -= q * R;
    pontok.push({ x, theta });
  });
  return { pontok, thetaSi: thetaI - q * e.Rsi, thetaSe: thetaE + q * e.Rse, q, eredmeny: e };
}

export function retegrendVastagsag(r: Retegrend) {
  return r.retegek.reduce((s, x) => s + x.dCm, 0);
}

// ---------------------------------------------------------------------------------------------
// Nyílászáró → mag

/** 4.3. táblázat: Ψ keret–üveg a keret anyaga, az üvegezés bevonata és a távtartó szerint. */
export function psiTablabol(k: Pick<NyilaszaroKomponens, 'uvegKod' | 'keretKod' | 'tavtarto' | 'Ug' | 'Uk'>): number | null {
  if (k.tavtarto === 'nincs') return 0;
  if (!k.tavtarto) return null;
  // egyedi (termékadat szerinti) üvegezésnél / keretnél a bevonat és a keretanyag az U-értékből becsülve
  const uveg = UVEGEZESEK.find((x) => x.kod === k.uvegKod);
  const keret = KERETEK.find((x) => x.kod === k.keretKod);
  if (uveg?.kod === 'egyreteg' || (!uveg && (k.Ug ?? 0) >= 4)) return 0;
  const lowe = uveg ? !!uveg.lowe : (k.Ug ?? 3) < 2.0;
  const anyag = keret ? keret.anyag : 'pvc';
  const sor = anyag === 'fem' ? (keret?.kod === 'fem_0' ? epuletfizika.PSI_KERET_UVEG.fem_nelkul : epuletfizika.PSI_KERET_UVEG.fem_termikus) : epuletfizika.PSI_KERET_UVEG.fa_pvc;
  return sor[lowe ? 'lowe' : 'bevonat_nelkul'][k.tavtarto];
}

export function nyilaszaroGeometria(n: NyilaszaroTipus) {
  const k = n.komponens!;
  return osztottAblak({
    szelesseg: n.szelesseg, magassag: n.magassag, keretSzelesseg: k.keretMm / 1000, osztoSzelesseg: (k.osztoMm ?? 2 * k.keretMm) / 1000,
    oszlop: k.oszlop ?? 1, sor: k.sor ?? 1, Uü: k.Ug, Uk: k.Uk, psiKü: k.psi, lec: k.lec,
  });
}

/**
 * Üvegtégla nyílászáró-típus (különleges üvegezés, 9/2023. ÉKM r. 1. melléklet 9. sor: U ≤ 1,2). Egyrétegű: 3,0 W/m²K
 * (19×19×8 cm-es normál üvegtégla, gyártói adat – Seves Basic 1919/8, EN 673); kétrétegű: 1,5 W/m²K (két egyrétegű sor
 * zárt légréteggel – MSZ EN ISO 6946: R = 0,17 + 2 · 0,163 + 0,18 m²K/W). A g érték becslés (0,6 / 0,5). Átírható.
 */
export function uvegteglaTipus(id: string, szel: number, mag: number, retegek: 1 | 2): NyilaszaroTipus {
  return { id, nev: `Üvegtégla, ${retegek === 1 ? 'egyrétegű' : 'kétrétegű'} ${String(Math.round(szel * 100))}×${String(Math.round(mag * 100))}`, kovetelmenyKod: 'kulonleges_uvegezes',
    szelesseg: szel, magassag: mag, uwKezi: retegek === 1 ? 3.0 : 1.5, keretarany: 0.1, gn: retegek === 1 ? 0.6 : 0.5, uvegtegla: retegek };
}

export function nyilaszaroAdatok(n: NyilaszaroTipus) {
  const A = n.szelesseg * n.magassag;
  let U: number, Au: number, Uegy: number | null = null, Rl: number | null = null;
  if (n.komponens) {
    const g = nyilaszaroGeometria(n);
    Uegy = nyilaszaroU(g);
    U = Uegy;
    if (n.komponens.kapcsoltResMm) { Rl = kapcsoltLegretegR(n.komponens.kapcsoltResMm); U = kethejuNyilaszaroU(Uegy, Uegy, Rl); }
    Au = g.Aü;
  } else {
    U = n.uwKezi ?? 1.4;
    Au = A * (1 - (n.keretarany ?? (A < 0.5 ? epuletfizika.KERETARANY.kismeretu_05m2_alatt : epuletfizika.KERETARANY.altalanos)));
  }
  if (n.kovetelmenyKod === 'ajto' && n.vilagito && !n.komponens) {
    // ajtólap (az ajtótípus U-ja) + üvegezett világítók (Uw); a világítók keretaránya az általános 30 %
    const r = ajtoReszek(n);
    U = (r.Alap * (n.uwKezi ?? 1.4) + r.Avil * n.vilagito.Uw) / r.A;
    Au = r.Avil * (1 - epuletfizika.KERETARANY.altalanos);
  }
  if (n.kovetelmenyKod === 'ajto' || n.kovetelmenyKod === 'kapu') Au = n.gn > 0 ? Au : 0;
  const javitott = n.uwJavitott !== undefined;
  if (javitott) U = n.uwJavitott!;
  const UFutes = n.arnyekolo ? nyilaszaroArnyekoloval(U, n.arnyekolo.dR) : U;
  return { A, U, Au, UFutes, Uegy, Rl, javitott };
}

/** Nyílászáró-típus kortipikus sablonból (a méret megmarad). */
/**
 * Függönyfal (oszlop-fióka rendszerű üvegfal) alapértéke: Schüco FW 50+ – 50 mm-es profilok, Uf 1,5 W/m²K (gyártói adat,
 * standard hőszigetelésű változat; az .SI változat Uf-je 0,70-ig), háromrétegű üvegezés Ug 0,6, meleg peremű távtartó;
 * osztás kb. 1,3 m-es oszlop- és 1,5 m-es fiókatávolsággal. Minden érték a Nyílászárók lépésben átírható.
 */
export function fuggonyfalTipus(id: string, szel: number, mag: number): NyilaszaroTipus {
  const komp: NyilaszaroKomponens = {
    keretMm: 50, osztoMm: 50, oszlop: Math.max(1, Math.round(szel / 1.3)), sor: Math.max(1, Math.round(mag / 1.5)),
    Ug: 0.6, Uk: 1.5, keretKod: 'fem_eros', tavtarto: 'fejlett', psi: 0,
  };
  komp.psi = psiTablabol(komp) ?? 0.08;
  return { id, nev: `Függönyfal – Schüco FW 50+ ${Math.round(szel * 100)}×${Math.round(mag * 100)}`, kovetelmenyKod: 'fuggonyfal', szelesseg: szel, magassag: mag, komponens: komp, gn: 0.5, sablonKod: 'schuco_fw50' };
}

export function sablonbolNyilaszaro(s: nyilaszaroSablon.NyilaszaroSablon, alap: Pick<NyilaszaroTipus, 'id' | 'szelesseg' | 'magassag' | 'kovetelmenyKod' | 'arnyekolo'>): NyilaszaroTipus {
  const uveg = epuletfizika.UVEGEZES_TAJEKOZTATO.find((x) => x.kod === s.uveg)!;
  const keret = epuletfizika.KERET_TAJEKOZTATO.find((x) => x.kod === s.keret)!;
  const komp: NyilaszaroKomponens = {
    keretMm: s.keretMm, osztoMm: s.osztoMm, oszlop: s.oszlop, sor: s.sor, Ug: uveg.Ug, Uk: keret.Uk, uvegKod: uveg.kod, keretKod: keret.kod, tavtarto: s.tavtarto, psi: 0,
    ...(s.kapcsoltResMm ? { kapcsoltResMm: s.kapcsoltResMm } : {}),
  };
  komp.psi = psiTablabol(komp) ?? 0;
  // kapcsolt egyrétegű szárnyak: két üvegréteg – g a 4.1. táblázat bevonat nélküli kétrétegű sora szerint
  const gn = s.kapcsoltResMm ? epuletfizika.UVEGEZES_TAJEKOZTATO.find((x) => x.kod === 'ketreteg_bevonat_nelkul')!.gn : uveg.gn;
  return {
    id: alap.id, nev: s.nev, kovetelmenyKod: alap.kovetelmenyKod === 'ajto' || alap.kovetelmenyKod === 'kapu' ? 'ablak_fa_pvc' : (s.anyag === 'fem' ? 'ablak_fem' : alap.kovetelmenyKod === 'tetosik_ablak' ? 'tetosik_ablak' : 'ablak_fa_pvc'),
    szelesseg: alap.szelesseg, magassag: alap.magassag, komponens: komp, gn, arnyekolo: alap.arnyekolo, sablonKod: s.kod,
  };
}

// ---------------------------------------------------------------------------------------------
// Projekt → EpuletBemenet

function hatar(k: HatarKod): Hatar {
  return k === 'kulso' ? { tipus: 'kulso' } : { tipus: 'futetlen', b: k };
}

export interface Geometria { AN: number; V: number; Alehulo: number; }

export function geometria(p: Projekt): Geometria {
  const futott = p.helyisegek.filter((h) => h.kategoria !== 'gyengen_kapcsolt');
  const AN = futott.reduce((s, h) => s + h.A, 0);
  const V = futott.reduce((s, h) => s + h.A * h.h, 0);
  let Alehulo = 0;
  for (const f of p.feluletek) Alehulo += feluletNettoA(p, f);
  return { AN, V, Alehulo };
}

/** Átlagos belmagasság a fűtött helyiségekből (alapterülettel súlyozva). */
export function atlagBelmagassag(p: Projekt): number {
  const f = p.helyisegek.filter((h) => h.kategoria !== 'gyengen_kapcsolt' && h.A > 0);
  const A = f.reduce((s, h) => s + h.A, 0);
  return A > 0 ? Math.round((f.reduce((s, h) => s + h.A * h.h, 0) / A) * 100) / 100 : 2.7;
}

/** Egy rétegrendhez a helyiségeknél (hőszükséglet) megadott külső falhosszak összege. */
export function falhosszHelyisegekbol(p: Projekt, retegrendId: string | undefined): number {
  return Math.round(p.helyisegek.reduce((s, h) => s + (h.hsz?.kulsoFalak ?? []).filter((k) => !retegrendId || k.retegrendId === retegrendId).reduce((a, k) => a + k.hossz, 0), 0) * 100) / 100;
}

/** Talajon fekvő padló kitett kerülete: a kijelölt külső falak hosszának összege, vagy a megadott érték. */
export function padloKerulet(p: Projekt, f: Felulet): number {
  const ids = f.padlo?.falIds;
  if (!ids?.length) return f.padlo?.P ?? 0;
  return Math.round(p.feluletek.filter((x) => ids.includes(x.id)).reduce((s, x) => s + (x.meret?.hossz ?? 0), 0) * 100) / 100;
}

export function feluletNettoA(p: Projekt, f: Felulet): number {
  if (f.fajta === 'nyilaszaro') {
    const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId);
    return n ? n.szelesseg * n.magassag * (f.darab ?? 1) : 0;
  }
  const levonas = p.feluletek.filter((x) => x.fajta === 'nyilaszaro' && x.szuloId === f.id).reduce((s, x) => s + feluletNettoA(p, x), 0);
  return Math.max((f.A ?? 0) - levonas, 0);
}

export interface Atalakitas { bemenet: EpuletBemenet | null; hibak: string[]; geometria: Geometria; }

/** A fűtési idény hónapjai (január–április, október–december) – a napnyereség tájékoztató összesítéséhez. */
export const FUTESI_HONAPOK = [0, 1, 2, 3, 9, 10, 11];

/**
 * Nyílászáró-felület passzív szoláris nyeresége (6.29: Qsd = Au · 0,9 · gn · F · Gs), kWh – a fűtési idényre és egész évre.
 * Gs a 2. függ. 1.6. táblázat havi sugárzási hozama a tájolás és dőlés szerint; F a felülethez megadott árnyékolási tényező.
 */
/** A nyílászáró havi árnyékoltsági tényezői (fűtés F, hűtés FH): árnyékvetők (6.25) × kézi tényező; null, ha nincs árnyékolás. */
export function nyilasArnyek(f: Felulet, p?: Projekt): { F: number[]; FH: number[] } | null {
  const a = f.arnyekvetok, k = f.arnyekolas !== undefined && f.arnyekolas < 1 ? Math.max(0, f.arnyekolas) : 1;
  const van = a && ((a.horizont ?? 0) > 0 || (a.vizszintes ?? 0) > 0 || (a.fuggoleges ?? 0) > 0);
  const benap = vanBenapozas(p, f);
  if (!van && !benap && k === 1) return null;
  const t = benap ? benapozasArnyek(p, f) : van ? arnyekolas.arnyekoltsag(a!, f.tajolas ?? null, f.hajlasszog ?? 90) : { F: Array(12).fill(1), FH: Array(12).fill(1) };
  return { F: t.F.map((x) => x * k), FH: t.FH.map((x) => x * k) };
}

export function nyilasNapnyereseg(p: Projekt, f: Felulet): { ideny: number; ev: number } | null {
  if (f.fajta !== 'nyilaszaro' || f.hatar !== 'kulso') return null;
  const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); if (!n) return null;
  const d = nyilaszaroAdatok(n); const Au = d.Au * (f.darab ?? 1);
  const Fh = nyilasArnyek(f, p)?.F;
  let ideny = 0, ev = 0;
  for (let m = 0; m < 12; m++) {
    const q = Au * epuletfizika.F_UVEGEZES_BEESESI * n.gn * (Fh?.[m] ?? 1) * klima.sugarzasiHozam(f.tajolas ?? null, f.hajlasszog ?? 90, m);
    ev += q; if (FUTESI_HONAPOK.includes(m)) ideny += q;
  }
  return { ideny, ev };
}

/** A nyílászáró januári átlagos szoláris teljesítménye [W] (Qsd,jan / 744 h) – a hőszükséglet opcionális csökkentéséhez. */
export function nyilasNapTeljesitmenyJan(p: Projekt, f: Felulet): number {
  if (f.fajta !== 'nyilaszaro' || f.hatar !== 'kulso') return 0;
  const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); if (!n) return 0;
  const Au = nyilaszaroAdatok(n).Au * (f.darab ?? 1);
  return (Au * epuletfizika.F_UVEGEZES_BEESESI * n.gn * (nyilasArnyek(f, p)?.F[0] ?? 1) * klima.sugarzasiHozam(f.tajolas ?? null, f.hajlasszog ?? 90, 0) * 1000) / klima.HONAP_ORAK[0]!;
}

/** A nyílászáró-elhelyezés tényleges társított árnyékolója: a saját, ennek híján a típusé. */
export function nyilasArnyekolo(p: Projekt, f: Felulet): { kod: string; dR: number; garnyH: number } | undefined {
  if (f.arnyekolo !== undefined) return f.arnyekolo ?? undefined;
  return p.nyilaszarok.find((x) => x.id === f.nyilaszaroId)?.arnyekolo;
}

/** Benapozott elhelyezés (a redőny-kiosztáshoz): D, DK, DNy, K, Ny tájolás, vagy 45°-nál laposabb (tetősík) nyílászáró. */
export const BENAPOZOTT_TAJOLAS = new Set(['D', 'DK', 'DNy', 'K', 'Ny']);
export function benapozottE(f: Felulet): boolean { return (f.hajlasszog ?? 90) <= 45 || BENAPOZOTT_TAJOLAS.has(f.tajolas ?? ''); }

export function atalakit(p: Projekt): Atalakitas {
  const hibak: string[] = [];
  const g = geometria(p);
  if (g.AN <= 0) hibak.push('Adj meg legalább egy fűtött helyiséget.');
  if (!p.feluletek.length) hibak.push('Vegyél fel határoló felületeket.');

  const elemek: HataroloElem[] = [];
  for (const f of p.feluletek) {
    try {
      if (f.fajta === 'nyilaszaro') {
        const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId);
        if (!n) { hibak.push(`„${f.nev}”: nincs nyílászáró-típus kiválasztva.`); continue; }
        const d = nyilaszaroAdatok(n);
        const db = f.darab ?? 1;
        // (az elhelyezés saját árnyékolója felülírja a típusét – fűtési U 4.18 és nyári árnyékolás)
        const ar = nyilasArnyekolo(p, f);
        const UFutes = f.arnyekolo !== undefined ? (ar ? nyilaszaroArnyekoloval(d.U, ar.dR) : d.U) : d.UFutes;
        elemek.push({
          tipus: 'nyilaszaro', nev: f.nev, szerkezet: n.nev, darab: db, A: d.A * db, U: d.U, UFutes, hatar: hatar(f.hatar),
          tajolas: f.tajolas ?? null, hajlasszog: f.hajlasszog ?? 90, Au: d.Au * db, gn: n.gn,
          garnyH: ar?.garnyH, kovetelmenyKod: n.kovetelmenyKod,
          ...(() => {
            const a = nyilasArnyek(f, p); if (!a) return {};
            // a referenciaépülethez csak a környezet árnyékol (előtető, oldalfal nélkül) – ha ez eltér
            const r = (f.arnyekvetok?.vizszintes || f.arnyekvetok?.fuggoleges || f.benapozas?.eloteto || f.benapozas?.oldalfal) ? kornyezetArnyek(p, f) : null;
            return { Farny: a.F, FarnyH: a.FH, ...(r ? { FarnyRef: r } : {}) };
          })(),
        });
      } else if (f.fajta === 'padlo') {
        const r = p.retegrendek.find((x) => x.id === f.retegrendId);
        if (!r || !f.padlo) { hibak.push(`„${f.nev}”: hiányzó padló rétegrend vagy kerület.`); continue; }
        const UTp = padloUT(r, f, p);
        elemek.push({ tipus: 'talaj', nev: f.nev, szerkezet: r.nev, A: f.A ?? 0, UT: UTp, P: padloKerulet(p, f), psiPF: padloPsi(p, f).psi, kovetelmenyKod: r.kovetelmenyKod });
      } else {
        const r = p.retegrendek.find((x) => x.id === f.retegrendId);
        if (!r) { hibak.push(`„${f.nev}”: nincs rétegrend kiválasztva.`); continue; }
        const e = retegrendSzamitas(r);
        if (f.talajFal) {
          // fűtött pince fala: egyenértékű U a talaj hatásával (4.27–4.28), a padló dp-jével; a HtrT része (6.6)
          elemek.push({ tipus: 'talaj', nev: f.nev, szerkezet: r.nev, A: feluletNettoA(p, f), UT: pinceFalUT(p, f, r), P: 0, psiPF: 0, kovetelmenyKod: r.kovetelmenyKod, UElemi: e.U });
          continue;
        }
        elemek.push({ tipus: 'opak', nev: f.nev, szerkezet: r.nev, A: feluletNettoA(p, f), U: e.U, chi: chiErvenyes(p, f), hatar: hatar(f.hatar), kovetelmenyKod: r.kovetelmenyKod, tajolas: f.tajolas ?? null });
      }
    } catch (err) {
      hibak.push(`„${f.nev}”: ${(err as Error).message}`);
    }
  }
  // részletes hőhíd-számítás: a χ helyett vonalmenti Ψ · l (MSZ EN ISO 10211)
  for (const h of p.hohidak ?? []) {
    if (h.padloId && h.szamit && !h.eredmeny) hibak.push(`„${h.nev}”: a lábazati hőhíd még nincs kiszámítva.`);
  }
  if (p.hohidMod === 'psi' || p.hohidMod === 'vegyes') {
    for (const h of p.hohidak ?? []) {
      if (!h.szamit || h.padloId) continue;
      if (!h.eredmeny) { hibak.push(`„${h.nev}”: a hőhíd még nincs kiszámítva.`); continue; }
      elemek.push({ tipus: 'vonal', nev: h.nev, l: h.hossz, psi: h.meretrendszer === 'kulso' ? h.eredmeny.psiE : h.eredmeny.psiI, hatar: hatar(h.hatar ?? 'kulso') });
    }
  }

  const gp = p.gepeszet;
  if (!gp.futes.length) hibak.push('Vegyél fel legalább egy fűtési rendszert.');
  const lefedesOssz = gp.futes.reduce((x, f) => x + (gp.futes.length > 1 && f.terulet && g.AN > 0 ? f.terulet / g.AN : f.lefedes ?? 1), 0);
  if (gp.futes.length && Math.abs(lefedesOssz - 1) > 0.005) hibak.push(`A fűtési rendszerek lefedési arányainak összege ${(lefedesOssz * 100).toFixed(0)}%; 100% kell.`);
  for (const n of gp.napelem) {
    if (n.modszer !== 'pvgis') continue;
    const be = napelemPvgisBemenet(p, n);
    if (!be) hibak.push(`„${n.nev}”: a PVGIS-számításhoz add meg az épület koordinátáit (Gépészet → Napelem).`);
    else if (!pvgis.pvgisErvenyes(n.pvgis, be)) hibak.push(`„${n.nev}”: a PVGIS-adat hiányzik vagy a bemenetek megváltoztak – kérd le újra.`);
  }
  if (hibak.length) return { bemenet: null, hibak, geometria: g };

  const futes = gp.futes.map(({ id: _id, szettKod: _sz, terulet, szabalyozas, ...a }) => ({
    ...structuredClone(a), Arszr: terulet && terulet > 0 ? terulet : g.AN, zona: 'F1', lefedes: gp.futes.length > 1 ? (terulet && g.AN > 0 ? terulet / g.AN : a.lefedes ?? 1) : 1,
    epszilonSzab: szabalyozasErtek(szabalyozas),
  }));
  const { szettKod: _h, ...hmvAlap } = gp.hmv;
  const egyeb = p.meta.rendeltetes === 'egyeb';
  const pr = egyeb ? profilok.profil(p.meta.profil) ?? profilok.PROFILOK[1]! : null;
  let qHMV: number = epuletfizika.HMV_LAKO[p.meta.kategoria];
  if (pr) {
    const t = profilok.HMV_EGYEB[p.meta.hmvTipus ?? pr.hmv];
    if (!(p.meta.hmvEgyseg && p.meta.hmvEgyseg > 0)) hibak.push(`Egyéb rendeltetés: a HMV-igényhez add meg a(z) ${t.egyseg} számát (Épület lépés, 2. függ. 2.2.).`);
    qHMV = g.AN > 0 ? (t.kWh * (p.meta.hmvEgyseg ?? 0) * pr.napEv) / g.AN : 0;
  }
  const hmv = { ...structuredClone(hmvAlap), nev: 'HMV', Arszr: g.AN, AN: g.AN, qHMV };
  const haviOra = pr ? profilok.haviHasznalatiOrak(pr) : null;
  const evesOra = haviOra ? haviOra.reduce((a, x) => a + x, 0) : 8760;
  const VLT = pr ? pr.VLTfajl * g.AN : epuletfizika.PROFIL_LAKO.nSzuks * g.V;
  const szellozes = gp.szellozes ? [{ nev: 'Gépi szellőzés', V: VLT, uzemora: pr ? evesOra : 8760 * gp.szellozes.uzemArany, ventilator: gp.szellozes.ventilator, segedKWh: gp.szellozes.segedKWh }] : [];
  // beépített világítás (egyéb rendeltetés: 12.1, egyszerűsített módszer)
  const vb = gp.villamos?.vilagitasBeall ?? {};
  const vilagitas = pr ? [{
    nev: 'Beépített világítás', A: g.AN, MV: pr.MV,
    FH: profilok.FENYHASZNOSITAS[(vb.fenyforras ?? 'led') as keyof typeof profilok.FENYHASZNOSITAS] ?? 120,
    etaVil: profilok.LAMPATEST_ETA[(vb.lampatest ?? 'led') as keyof typeof profilok.LAMPATEST_ETA] ?? 0.5,
    Ffe: profilok.FFE[(vb.ffe ?? 'nem') as keyof typeof profilok.FFE] ?? 1,
    Fkihaszn: profilok.FKIHASZN[vb.kihaszn ?? pr.kihaszn].F, szabalyozas: vb.szabalyozas ?? 'kezi' as profilok.FszabKod,
    tnappal: profilok.UZEMORA[vb.vilTipus ?? pr.vilTipus].tnappal, tejjel: profilok.UZEMORA[vb.vilTipus ?? pr.vilTipus].tejjel,
    Fnappal: profilok.fnappal(uvegezesiAranyP(p)), vesz: !!vb.vesz, standby: !!vb.standby,
  }] : [];

  const nf = epuletfizika.nfilt({ legzaras: p.zona.legzaras, elhelyezes: p.zona.elhelyezes, szelnekKitett: p.zona.szelnekKitett, szintek: p.meta.szintek <= 2 ? '1-2' : p.meta.szintek <= 6 ? '3-6' : '7-' });
  const bemenet: EpuletBemenet = {
    nev: p.meta.nev, rendeltetes: egyeb ? 'egyeb' : 'lakoepulet', AN: g.AN, V: g.V, Alehulo: g.Alehulo,
    kovetelmenySzint: p.meta.kovetelmenySzint,
    zonak: [{
      nev: 'F1', AN: g.AN, V: g.V, thetaF: pr?.thetaF ?? 20, thetaH: pr?.thetaH ?? 26,
      nSzuks: pr ? (g.V > 0 ? VLT / g.V : 0) : epuletfizika.PROFIL_LAKO.nSzuks, nfilt: nf, qb: pr?.qb ?? epuletfizika.PROFIL_LAKO.qb,
      ...(pr && haviOra ? { rendeltetes: 'egyeb' as const, termSzellozesHavi: haviOra.map((h, i) => h / klima.HONAP_ORAK[i]!) } : {}),
      CmEffFajl: p.zona.cmEffFajl ?? epuletfizika.HOTAROLO_KEPESSEG[p.zona.hotarolo].ertek,
      futesProgramozhato: p.zona.futesProgramozhato, elemek,
      ...(p.zona.ejjeliSzellozes ? { nEjjel: epuletfizika.EJSZAKAI_SZELLOZES[p.zona.ejjeliSzellozes] } : {}),
      gepiSzellozes: gp.szellozes ? { etaR: gp.szellozes.etaR, uzemArany: gp.szellozes.uzemArany, ...(pr ? { hasznalatiIdoben: true } : {}) } : undefined,
    }],
    futes, hmv: [hmv], szellozes,
    ...(pr ? {
      vilagitas,
      referencia: {
        nfilt: epuletfizika.nfilt({ legzaras: 'jo', elhelyezes: p.zona.elhelyezes }),
        ...(p.meta.refHutes ? { hutesSEER: profilok.referenciaSEER(p.meta.refHutes.tipus, p.meta.refHutes.kW) } : {}),
      },
    } : {}),
    hutes: (gp.hutes ?? []).map(({ id: _i, szettKod: _s, terulet, ...h }) => ({ ...structuredClone(h), zona: 'F1', ...(terulet && terulet > 0 && g.AN > 0 ? { lefedes: Math.min(1, terulet / g.AN) } : {}) })),
    napelem: gp.napelem.map((n) => {
      const alap = { nev: n.nev, kWp: n.kWp, tajolas: n.tajolas, hajlasszog: n.hajlasszog };
      if (n.modszer !== 'pvgis') return alap;
      const pv = n.pvgis!;
      return { ...alap, reszletes: { Wev: pv.ossz.E_y, forras: `PVGIS 5.3, ${pv.meteo.sugarzasDb ?? 'n. a.'} ${pv.meteo.evTol ?? ''}–${pv.meteo.evIg ?? ''}, lekérve ${pv.lekerve.slice(0, 10)}` } };
    }),
    ...(gp.tavho ? { sulyozo: { tavho: { megnevezes: `Távhő – ${gp.tavho.szolgaltato}${gp.tavho.rendszer ? `, ${gp.tavho.rendszer}` : ''}`, fnren: gp.tavho.fnren, fren: gp.tavho.fren, ftot: gp.tavho.fnren + gp.tavho.fren, fCO2: gp.tavho.fCO2 } } } : {}),
  };
  return { bemenet, hibak, geometria: g };
}

/** Homlokzati üvegezési arány: függőleges külső nyílászárók / homlokzati falak bruttó felülete (12.7. táblázat). */
export function uvegezesiAranyP(p: Projekt): number | null {
  const falak = p.feluletek.filter((f) => f.fajta === 'opak' && f.hatar === 'kulso' && (f.hajlasszog ?? 90) === 90 && p.retegrendek.find((r) => r.id === f.retegrendId)?.szerep === 'fal');
  const Afal = falak.reduce((a, f) => a + (f.A ?? 0), 0);
  if (Afal <= 0) return null;
  const Any = p.feluletek.filter((f) => f.fajta === 'nyilaszaro' && f.hatar === 'kulso' && (f.hajlasszog ?? 90) === 90).reduce((a, f) => { const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId); return a + (n ? n.szelesseg * n.magassag * (f.darab ?? 1) : 0); }, 0);
  return Any / Afal;
}

/** Az összevonható (azonos) felületek kulcsa; null: nem vonható össze. */
/** Az összevonás módja: azonos tájolásúak (alap), vagy az opak felületek tájolástól függetlenül (Balázs, 2026-12-06:
 *  „összevonni az ugyanolyan felületeket összesen, és tájolás szerint is, kapcsolóval”). A nyílászárók mindig
 *  tájolásonként maradnak (a napnyereség tájolásfüggő); a padlónak nincs tájolása. */
export type OsszevonasMod = 'tajolas' | 'osszesen';

export function feluletKulcs(f: Felulet, mod: OsszevonasMod = 'tajolas'): string | null {
  if (f.fajta === 'opak') return ['o', f.retegrendId, f.hatar, mod === 'osszesen' ? '*' : f.tajolas ?? '-', f.hajlasszog ?? '-', f.chiKod ?? f.chi ?? '-', f.chiPsi ? 1 : 0].join('|');
  if (f.fajta === 'padlo') return f.padlo ? ['p', f.retegrendId, f.hatar, f.padlo.dfCm, f.padlo.z, f.padlo.psiPF, JSON.stringify(f.padlo.perem ?? null)].join('|') : null;
  return ['n', f.nyilaszaroId, f.hatar, f.tajolas ?? '-', f.hajlasszog ?? '-', f.szuloId ?? '-', f.helyisegId ?? '-', f.arnyekolas ?? '-', JSON.stringify(f.arnyekvetok ?? null), JSON.stringify(f.benapozas ?? null)].join('|');
}

/** Az azonos (azonos szerkezetű, határú, tájolású) felületek csoportjai. */
export function azonosFeluletek(p: Projekt, mod: OsszevonasMod = 'tajolas'): Felulet[][] {
  const m = new Map<string, Felulet[]>();
  for (const f of p.feluletek) { const k = feluletKulcs(f, mod); if (k) m.set(k, [...(m.get(k) ?? []), f]); }
  return [...m.values()].filter((x) => x.length > 1);
}

/**
 * Az azonos felületek összevonása: opak felületnél azonos magasságnál a határoló hosszak, különben a felületek összegződnek;
 * padlónál a terület és a kerület; nyílászárónál a darabszám. A levont nyílászárók és a padló falhivatkozásai az
 * összevont felületre mutatnak. Visszaadja az összevont felületek számát.
 */
export function feluletekOsszevon(p: Projekt, csak?: (f: Felulet) => boolean, mod: OsszevonasMod = 'tajolas'): number {
  let db = 0;
  // előbb az opak felületek (a nyílászárók szülő-hivatkozása miatt), aztán a többi
  for (const fajta of ['opak', 'padlo', 'nyilaszaro'] as const) {
    for (const cs of azonosFeluletek(p, fajta === 'opak' ? mod : 'tajolas').filter((c) => c[0]!.fajta === fajta)) {
      const tagok = csak ? cs.filter(csak) : cs; if (tagok.length < 2) continue;
      const [fo, ...tobbi] = tagok as [Felulet, ...Felulet[]];
      // különböző tájolású felületek összesen: a tájolás és a névből az égtáj kimarad (a referenciaépület üvegezési
      // arányát ekkor a teljes homlokzatra számolja – epulet.ts)
      if (fajta === 'opak' && tagok.some((x) => (x.tajolas ?? null) !== (fo.tajolas ?? null))) {
        fo.tajolas = null; delete fo.tajolasTipp;
        fo.nev = fo.nev.replace(/\s*[–-]\s*(É|ÉK|K|DK|D|DNy|Ny|ÉNy)$/u, '');
      }
      for (const x of tobbi) {
        if (fajta === 'opak') {
          if (fo.meret && x.meret && Math.abs(fo.meret.magassag - x.meret.magassag) < 1e-6) {
            fo.meret.hossz = Math.round((fo.meret.hossz + x.meret.hossz) * 1000) / 1000;
            fo.A = Math.round(fo.meret.hossz * fo.meret.magassag * 100) / 100;
          } else {
            fo.A = Math.round(((fo.A ?? 0) + (x.A ?? 0)) * 100) / 100; delete fo.meret;
          }
        } else if (fajta === 'padlo') {
          fo.A = Math.round(((fo.A ?? 0) + (x.A ?? 0)) * 100) / 100;
          fo.padlo!.P = Math.round((padloKerulet(p, fo) + padloKerulet(p, x)) * 100) / 100;
          delete fo.padlo!.falIds;
        } else {
          fo.darab = (fo.darab ?? 1) + (x.darab ?? 1);
        }
        for (const y of p.feluletek) {
          if (y.szuloId === x.id) y.szuloId = fo.id;
          if (y.padlo?.falIds?.includes(x.id)) y.padlo.falIds = [...new Set(y.padlo.falIds.map((i) => (i === x.id ? fo.id : i)))];
        }
        for (const h of p.hohidak ?? []) if (h.padloId === x.id) h.padloId = fo.id;
        p.feluletek = p.feluletek.filter((y) => y.id !== x.id);
        db++;
      }
    }
  }
  return db;
}

/** A felület érvényes χ-tényezője a hőhíd-mód szerint. */
export function chiErvenyes(p: Projekt, f: Felulet): number {
  if (p.hohidMod === 'psi') return 0;
  if (p.hohidMod === 'vegyes' && f.chiPsi) return 0;
  return f.chi ?? 0;
}
/** A padló–fal csatlakozás Ψ-je: kézi érték, vagy a hozzárendelt lábazati hőhíd-számításból. */
export function padloPsi(p: Projekt, f: Felulet): { psi: number; hohid?: HohidUI } {
  const h = (p.hohidak ?? []).find((x) => x.padloId === f.id && x.szamit && x.eredmeny);
  if (h) return { psi: h.meretrendszer === 'kulso' ? h.eredmeny!.psiE : h.eredmeny!.psiI, hohid: h };
  return { psi: f.padlo?.psiPF ?? 0 };
}

/** Talajon fekvő padló egyenértékű hőátbocsátási tényezője (MSZ EN ISO 13370, 4.20–4.33). */
/** Fűtött pince talajjal érintkező falának egyenértékű U-értéke (4.27–4.28); a dp a projekt terepszint alatti padlójából. */
export function pinceFalUT(p: Projekt, f: Felulet, r: Retegrend): number {
  const Rpf = retegrendSzamitas(r).retegR.reduce((s, x) => s + x, 0);
  const pf = p.feluletek.find((x) => x.fajta === 'padlo' && (x.padlo?.z ?? 0) > 0.5);
  const pr = pf && p.retegrendek.find((x) => x.id === pf.retegrendId);
  let dp: number;
  if (pf && pr) {
    const Rp = retegrendSzamitas(pr).retegR.reduce((s, x) => s + x, 0);
    dp = talajonFekvoPadlo({ A: pf.A ?? 0, P: Math.max(0.1, padloKerulet(p, pf)), df: pf.padlo!.dfCm / 100, Rp, z: pf.padlo!.z }).dp;
  } else {
    const d = retegrendSzamitas(r).retegR.length ? r.retegek.reduce((s, l) => s + l.dCm, 0) / 100 : 0.3;
    dp = d + epuletfizika.TALAJ[2].lambda * (epuletfizika.RSI.lefele + epuletfizika.RSE);
  }
  return futottPinceFal({ z: Math.max(0.5, f.talajFal?.z ?? 0), Rpf, dp });
}

export function padloUT(r: Retegrend, f: Felulet, p?: Projekt): number {
  const e = retegrendSzamitas(r);
  const Rp = e.retegR.reduce((s, x) => s + x, 0);
  return talajonFekvoPadlo({
    A: f.A ?? 0, P: p ? padloKerulet(p, f) : f.padlo!.P, df: f.padlo!.dfCm / 100, Rp, z: f.padlo!.z,
    peremSzigetelesek: f.padlo!.perem ? [{ irany: f.padlo!.perem.irany, D: f.padlo!.perem.D, dpsz: f.padlo!.perem.dCm / 100, Rpsz: f.padlo!.perem.R }] : [],
  }).UTp;
}

// ---------------------------------------------------------------------------------------------
// Helyiségenkénti hőszükséglet

/** Helyiségnév alapján javasolt belső hőmérséklet és minimális légcsere (tervezői alapérték, módosítható). */
/** Helyiségcsoportok a hőszükséglethez: alapértelmezett belső hőmérséklet (a projektben csoportonként átírható). */
export const HSZ_CSOPORTOK = [
  { kod: 'lakoszoba', nev: 'Lakószoba (nappali, szoba, étkező)', theta: 20 },
  { kod: 'furdo', nev: 'Fürdő, zuhanyzó', theta: 24 },
  { kod: 'konyha_wc', nev: 'Konyha, WC, mosókonyha', theta: 20 },
  { kod: 'eloter', nev: 'Előtér, közlekedő, folyosó', theta: 18 },
  { kod: 'lepcsohaz', nev: 'Lépcsőház', theta: 18 },
  { kod: 'tarolo', nev: 'Tároló, kamra, gardrób', theta: 18 },
  { kod: 'egyeb', nev: 'Egyéb helyiség', theta: 20 },
] as const;
export type HszCsoport = (typeof HSZ_CSOPORTOK)[number]['kod'];
export function hszCsoport(nev: string): HszCsoport {
  const n = nev.toLowerCase();
  if (/fürdő|furdo|zuhany/.test(n)) return 'furdo';
  if (/nappali|szoba|háló|halo|étkező|etkezo|dolgozó/.test(n)) return 'lakoszoba';
  if (/konyha|wc|mosdó|mosókonyha/.test(n)) return 'konyha_wc';
  if (/lépcső|lepcso/.test(n)) return 'lepcsohaz';
  if (/kamra|tároló|taroló|tarolo|gardrób|gardrob|\btár\.?/.test(n)) return 'tarolo';
  if (/közlekedő|kozlekedo|közl\.?|előtér|eloter|folyosó|folyoso|szélfogó/.test(n)) return 'eloter';
  return 'egyeb';
}
export function hszAlapertek(nev: string, csoportTheta?: Partial<Record<string, number>>): { theta: number; nmin: number; tipus: string } {
  const cs = hszCsoport(nev);
  const def = HSZ_CSOPORTOK.find((x) => x.kod === cs)!;
  const nmin = cs === 'furdo' || cs === 'konyha_wc' ? hoszukseglet.NMIN.konyha_furdo.ertek : hoszukseglet.NMIN.lakohelyiseg.ertek;
  return { theta: csoportTheta?.[cs] ?? def.theta, nmin, tipus: def.nev };
}

export const hszUres = (): HelyisegHsz => ({ kulsoFalak: [], padlas: false, padlo: false, szomszedok: [] });

export interface HszOsszevetes { falHelyisegek: number; falHatarolas: number; padlasHelyisegek: number; padlasHatarolas: number; padloHelyisegek: number; padloHatarolas: number; }

export function hoszuksegletBemenet(p: Projekt): { bemenet: hoszukseglet.HszBemenet; hibak: string[]; osszevetes: HszOsszevetes; ablakA: Record<string, number> } {
  const hibak: string[] = [];
  const be = { ...HSZ_ALAP, ...p.hoszukseglet };
  const opak = (szerep: Szerep) => p.feluletek.find((f) => f.fajta === 'opak' && p.retegrendek.find((r) => r.id === f.retegrendId)?.szerep === szerep);
  const Uopak = (rId: string | undefined, chi = 0) => {
    const r = p.retegrendek.find((x) => x.id === rId);
    if (!r) return null;
    try { return retegrendSzamitas(r).U * (1 + chi); } catch { return null; }
  };
  const padlasF = opak('padlas') ?? opak('teto');
  const padloF = p.feluletek.find((f) => f.fajta === 'padlo');
  let padloU: number | null = null;
  if (padloF) { const r = p.retegrendek.find((x) => x.id === padloF.retegrendId); if (r && padloF.padlo) { try { padloU = padloUT(r, padloF, p); } catch { /* hiányos */ } } }

  const osszevetes: HszOsszevetes = {
    falHelyisegek: 0, padlasHelyisegek: 0, padloHelyisegek: 0,
    falHatarolas: p.feluletek.filter((f) => f.fajta === 'opak' && f.hatar === 'kulso' && p.retegrendek.find((r) => r.id === f.retegrendId)?.szerep === 'fal').reduce((s, f) => s + feluletNettoA(p, f), 0),
    padlasHatarolas: p.feluletek.filter((f) => f.fajta === 'opak' && ['padlas', 'teto'].includes(p.retegrendek.find((r) => r.id === f.retegrendId)?.szerep ?? '')).reduce((s, f) => s + feluletNettoA(p, f), 0),
    // talajon fekvő padló + alsó zárófödém (fűtetlen pince / garázs, ill. külső levegő feletti födém)
    padloHatarolas: p.feluletek.filter((f) => f.fajta === 'padlo' || (f.fajta === 'opak' && p.retegrendek.find((r) => r.id === f.retegrendId)?.szerep === 'pincefodem')).reduce((s, f) => s + feluletNettoA(p, f), 0),
  };
  const ablakA: Record<string, number> = {};

  const futott = p.helyisegek.filter((h) => h.kategoria !== 'gyengen_kapcsolt');
  const helyisegek = futott.map((h): hoszukseglet.HelyisegHszBemenet => {
    const hz = h.hsz ?? hszUres();
    const alap = hszAlapertek(h.nev, be.csoportTheta);
    const theta = hz.theta ?? alap.theta;
    const elemek: hoszukseglet.HszElem[] = [];
    // nyílászárók a helyiségben
    let nyilasDb = 0, nyilasA = 0;
    for (const f of p.feluletek.filter((x) => x.fajta === 'nyilaszaro' && x.helyisegId === h.id)) {
      const n = p.nyilaszarok.find((x) => x.id === f.nyilaszaroId);
      if (!n) continue;
      const d = nyilaszaroAdatok(n);
      const db = f.darab ?? 1;
      const A = d.A * db;
      if (f.hatar === 'kulso') { elemek.push({ tipus: 'kulso', nev: f.nev, A, U: d.U }); nyilasDb += db; nyilasA += A; }
      else elemek.push({ tipus: 'futetlen', nev: f.nev, A, U: d.U, bu: epuletfizika.B_TENYEZO[f.hatar].tel });
    }
    ablakA[h.id] = nyilasA;
    // külső falak: hossz × belmagasság − nyílászárók
    const falBrutto = hz.kulsoFalak.reduce((s, x) => s + x.hossz * h.h, 0);
    let levonando = nyilasA;
    for (const fal of hz.kulsoFalak) {
      const ff = p.feluletek.find((f) => f.retegrendId === fal.retegrendId); const chi = ff ? chiErvenyes(p, ff) : 0;
      const U = Uopak(fal.retegrendId, chi);
      if (U === null) { hibak.push(`${h.nev}: a külső fal rétegrendje hiányos.`); continue; }
      const brutto = fal.hossz * h.h;
      const le = falBrutto > 0 ? Math.min(levonando, nyilasA * (brutto / falBrutto)) : 0;
      levonando -= le;
      elemek.push({ tipus: 'kulso', nev: 'Külső fal', A: Math.max(brutto - le, 0), U });
      osszevetes.falHelyisegek += Math.max(brutto - le, 0);
    }
    if (nyilasA > 0 && falBrutto < nyilasA) hibak.push(`${h.nev}: a nyílászárók felülete (${nyilasA.toFixed(1)} m²) nagyobb a megadott külső falnál – add meg a külső fal hosszát.`);
    if (hz.padlas) {
      const pf = (hz.padlasFeluletId && p.feluletek.find((f) => f.id === hz.padlasFeluletId)) || padlasF;
      const Ap = hz.padlasA ?? h.A;
      const U = pf ? Uopak(pf.retegrendId, chiErvenyes(p, pf)) : null;
      if (U === null || !pf) hibak.push(`${h.nev}: nincs padlásfödém vagy tető a határolásban.`);
      else if (pf.hatar === 'kulso') elemek.push({ tipus: 'kulso', nev: 'Tető', A: Ap, U });
      else elemek.push({ tipus: 'futetlen', nev: 'Padlásfödém', A: Ap, U, bu: epuletfizika.B_TENYEZO[pf.hatar].tel });
      osszevetes.padlasHelyisegek += Ap;
    }
    const padloFod = hz.padlo && hz.padloFeluletId ? p.feluletek.find((f) => f.id === hz.padloFeluletId && f.fajta === 'opak') : undefined;
    if (padloFod) {
      const U = Uopak(padloFod.retegrendId, chiErvenyes(p, padloFod));
      const Ap = hz.padloA ?? h.A;
      if (U === null) hibak.push(`${h.nev}: a padló alatti födém rétegrendje hiányos.`);
      else if (padloFod.hatar === 'kulso') elemek.push({ tipus: 'kulso', nev: padloFod.nev, A: Ap, U });
      else elemek.push({ tipus: 'futetlen', nev: padloFod.nev, A: Ap, U, bu: epuletfizika.B_TENYEZO[padloFod.hatar].tel });
      osszevetes.padloHelyisegek += Ap;
    } else if (hz.padlo) {
      if (padloU === null) hibak.push(`${h.nev}: nincs talajon fekvő padló a határolásban.`);
      else elemek.push({ tipus: 'talaj', nev: 'Talajon fekvő padló', A: h.A, Uequiv: padloU });
      osszevetes.padloHelyisegek += h.A;
    }
    for (const sz of hz.szomszedok) {
      const m = p.helyisegek.find((x) => x.id === sz.helyisegId);
      if (!m) continue;
      const tm = m.kategoria === 'gyengen_kapcsolt' ? null : (m.hsz?.theta ?? hszAlapertek(m.nev, be.csoportTheta).theta);
      if (tm === null) elemek.push({ tipus: 'futetlen', nev: m.nev, A: sz.A, U: sz.U, bu: epuletfizika.B_TENYEZO.futetlen_helyiseg.tel });
      else elemek.push({ tipus: 'szomszed', nev: m.nev, A: sz.A, U: sz.U, thetaSzomszed: tm });
    }
    return {
      id: h.id, nev: h.nev, A: h.A, V: h.A * h.h, thetaInt: theta, nmin: hz.nmin ?? alap.nmin,
      nyilasok: hz.nyilasok ?? (nyilasDb >= 2 ? 'tobb' : nyilasDb === 1 ? 'egy' : 'nincs'),
      elemek, fRH: be.rhMod === 'fajlagos' || (!be.rhMod && be.fRH) ? be.fRH : 0,
    };
  });
  const gsz = p.gepeszet.szellozes;
  return {
    bemenet: {
      thetaE: be.thetaE, thetaME: klima.KULSO_HOMERSEKLET_EVES, n50: be.n50, vedettseg: be.vedettseg, Gw: be.Gw,
      hovisszanyeres: gsz ? { etaR: gsz.etaR } : null, rhArany: be.rhMod === 'arany' ? (be.rhArany ?? 0.1) : 0, helyisegek,
    },
    hibak, osszevetes, ablakA,
  };
}

export function szabalyozasErtek(s: FutesSablon['szabalyozas']): number {
  return 'valasztas' in s ? szabalyozasiTenyezo(s.valasztas).epszilon : s.kozvetlen;
}

/** Fűtési szett (részszett vagy régi kombinált szett kódja alapján). */
export function futesSzettbol(kod: string): FutesAlrendszerUI {
  const k = GEPESZETI_SZETTEK.find((x) => x.kod === kod)?.futesKod ?? kod;
  const sz = FUTES_SZETTEK.find((x) => x.kod === k) ?? FUTES_SZETTEK[0]!;
  return { ...structuredClone(sz.adat), id: ujId(), nev: sz.nev, szettKod: sz.kod };
}
export function hmvSzettbol(kod: string): HmvUI {
  const k = GEPESZETI_SZETTEK.find((x) => x.kod === kod)?.hmvKod ?? kod;
  const sz = HMV_SZETTEK.find((x) => x.kod === k) ?? HMV_SZETTEK[0]!;
  return { ...structuredClone(sz.adat), szettKod: sz.kod };
}
export function szellozesSzettbol(kod: string): SzellozesUI {
  const sz = SZELLOZES_SZETTEK.find((x) => x.kod === kod)!;
  return { ...structuredClone(sz.adat), szettKod: kod };
}
export function hutesSzettbol(kod: string): HutesUI {
  const sz = HUTES_SZETTEK.find((x) => x.kod === kod)!;
  return { ...structuredClone(sz.adat), id: ujId(), nev: sz.nev, szettKod: kod };
}
/** A szett aktuális neve kód alapján (régi kombinált kódokat is felold). */
export function szettNev(lista: readonly { kod: string; nev: string }[], kod: string | undefined, regi?: 'futesKod' | 'hmvKod'): string | null {
  if (!kod) return null;
  const k = regi ? GEPESZETI_SZETTEK.find((x) => x.kod === kod)?.[regi] ?? kod : kod;
  return lista.find((x) => x.kod === k)?.nev ?? null;
}

/** A napelem PVGIS-bemenete a projekt adataiból (null, ha nincs koordináta). */
export function napelemPvgisBemenet(p: Projekt, n: NapelemUI): pvgis.PvgisBemenet | null {
  const k = p.meta.koordinata;
  if (!k) return null;
  return { lat: k.lat, lon: k.lon, kWp: n.kWp, veszteseg: n.veszteseg ?? 14, hajlasszog: n.hajlasszog, azimut: n.azimut ?? 0, elhelyezes: n.elhelyezes ?? 'building' };
}

export function erpFutes(h: FutesiHotermelo, eta: number): FutesiHotermelo {
  if (h.tipus === 'kazan_tabla') return { tipus: 'kazan_erp', energiahordozo: h.energiahordozo, etaS: eta };
  if (h.tipus === 'hoszivattyu_tabla') return { tipus: 'hoszivattyu_erp', etaS: eta };
  return h;
}
export function erpHmv(h: HmvHotermelo, eta: number): HmvHotermelo {
  if (h.tipus === 'kazan_tabla') return { tipus: 'erp', energiahordozo: h.energiahordozo, etaWH: eta };
  if (h.tipus === 'elektromos_tabla') return { tipus: 'erp_elektromos', etaWH: eta, hoszivattyu: h.kod.startsWith('hsz') };
  return h;
}

/** Régebbi projektfájlok átalakítása az aktuális modellre (1. verzió: egy fűtési és egy HMV szett + ErP hatásfok). */
export function projektMigral(nyers: unknown): Projekt {
  const p = structuredClone(nyers) as Projekt & { gepeszet: Gepeszet & { futesSzett?: string; hmvSzett?: string; futesErpEta?: number | null; hmvErpEta?: number | null } };
  if ((p.verzio as number) === 1 || p.gepeszet?.futesSzett) {
    const r = p.gepeszet;
    const f = futesSzettbol(r.futesSzett && GEPESZETI_SZETTEK.some((x) => x.kod === r.futesSzett) ? r.futesSzett : GEPESZETI_SZETTEK[0]!.kod);
    if (r.futesErpEta) f.hotermelo = erpFutes(f.hotermelo, r.futesErpEta);
    const h = hmvSzettbol(r.hmvSzett && GEPESZETI_SZETTEK.some((x) => x.kod === r.hmvSzett) ? r.hmvSzett : GEPESZETI_SZETTEK[0]!.kod);
    if (r.hmvErpEta) h.hotermelo = erpHmv(h.hotermelo, r.hmvErpEta);
    p.gepeszet = { futes: [f], hmv: h, szellozes: null, napelem: [] };
    p.verzio = 2;
  }
  p.gepeszet.napelem ??= [];
  p.gepeszet.szellozes ??= null;
  p.gepeszet.hutes ??= [];
  // Korábbi rétegrendek neve kézi névnek számít (nem nevezzük át).
  for (const r of p.retegrendek ?? []) r.nevKezi ??= true;
  return p;
}

export const SZEREP_ALAP: Record<Szerep, Pick<Retegrend, 'kovetelmenyKod' | 'hoaramIrany' | 'kulsoOldal'>> = {
  fal: { kovetelmenyKod: 'homlokzati_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'kulso' },
  padlas: { kovetelmenyKod: 'padlasfodem', hoaramIrany: 'felfele', kulsoOldal: 'futetlen' },
  teto: { kovetelmenyKod: 'futott_tetoter', hoaramIrany: 'felfele', kulsoOldal: 'kulso' },
  pincefodem: { kovetelmenyKod: 'also_zarofodem', hoaramIrany: 'lefele', kulsoOldal: 'futetlen' },
  padlo: { kovetelmenyKod: 'talajon_fekvo_padlo', hoaramIrany: 'lefele', kulsoOldal: 'kulso' },
  belso: { kovetelmenyKod: 'futott_futetlen_fal', hoaramIrany: 'vizszintes', kulsoOldal: 'futetlen' },
  // nem határoló szerkezetek: csak a hőtároló képességhez (tömeghez), követelmény nélkül
  belso_fal: { kovetelmenyKod: '', hoaramIrany: 'vizszintes', kulsoOldal: 'belso' },
  kozbenso_fodem: { kovetelmenyKod: '', hoaramIrany: 'lefele', kulsoOldal: 'belso' },
};

export const SZEREP_NEV: Record<Szerep, string> = {
  fal: 'Homlokzati fal', padlas: 'Padlásfödém', teto: 'Tető / tetőtér', pincefodem: 'Pincefödém', padlo: 'Talajon fekvő padló', belso: 'Fűtetlen tér felé eső fal',
  belso_fal: 'Belső fal, válaszfal (csak tömeg)', kozbenso_fodem: 'Közbenső födém (csak tömeg)',
};
/** Nem határoló (belső) szerkezet: a hőveszteségbe nem számít, csak az épület hőtároló képességébe. */
export const nemHatarolo = (sz0: Szerep) => sz0 === 'belso_fal' || sz0 === 'kozbenso_fodem';

/** 6.1. táblázat – választható χ értékek. */
export const CHI_VALASZTEK = [
  { ertek: 0.15, nev: 'Külső fal, külső oldali szigetelés – gyengén hőhidas', szerep: 'fal' },
  { ertek: 0.2, nev: 'Külső fal, külső oldali szigetelés – közepesen hőhidas', szerep: 'fal' },
  { ertek: 0.3, nev: 'Külső fal, külső oldali szigetelés – erősen hőhidas', szerep: 'fal' },
  { ertek: 0.25, nev: 'Egyéb külső fal – gyengén hőhidas', szerep: 'fal' },
  { ertek: 0.3, nev: 'Egyéb külső fal – közepesen hőhidas', szerep: 'fal' },
  { ertek: 0.4, nev: 'Egyéb külső fal – erősen hőhidas', szerep: 'fal' },
  { ertek: 0.1, nev: 'Padlásfödém', szerep: 'padlas' },
  { ertek: 0.1, nev: 'Lapostető / beépített tetőtér – gyengén hőhidas', szerep: 'teto' },
  { ertek: 0.15, nev: 'Lapostető / beépített tetőtér – közepesen hőhidas', szerep: 'teto' },
  { ertek: 0.2, nev: 'Lapostető / beépített tetőtér – erősen hőhidas', szerep: 'teto' },
  { ertek: 0.2, nev: 'Pincefödém, szerkezeten belüli szigetelés', szerep: 'pincefodem' },
  { ertek: 0.1, nev: 'Pincefödém, alsó oldali szigetelés', szerep: 'pincefodem' },
  { ertek: 0.05, nev: 'Fűtött és fűtetlen terek közötti fal', szerep: 'belso' },
] as const;

export const HATAR_NEV: Record<HatarKod, string> = {
  kulso: 'Külső levegő',
  ...Object.fromEntries(Object.entries(epuletfizika.B_TENYEZO).map(([k, v]) => [k, v.megnevezes])) as Record<BTenyezoKod, string>,
};

export function kovetelmenyNev(kod: string) {
  return kovetelmeny.U_KOVETELMENYEK.find((k) => k.kod === kod);
}

/** Lépésenkénti hiányok – hogy ne csak az Eredmény lépésben derüljön ki, mi hiányzik. */
export function retegrendHibak(p: Projekt): { id: string; nev: string; hiba: string }[] {
  const ki: { id: string; nev: string; hiba: string }[] = [];
  for (const r of p.retegrendek) {
    if (nemHatarolo(r.szerep)) continue; // (a belső szerkezet a hőveszteségbe nem számít)
    if (!r.retegek.length) { ki.push({ id: r.id, nev: r.nev, hiba: 'Nincs egy rétege sem.' }); continue; }
    try { const e = retegrendSzamitas(r); if (!Number.isFinite(e.U) || e.U <= 0) ki.push({ id: r.id, nev: r.nev, hiba: 'A hőátbocsátási tényező nem számítható.' }); }
    catch (err) { ki.push({ id: r.id, nev: r.nev, hiba: (err as Error).message }); }
  }
  return ki;
}
export function nyilaszaroHibak(p: Projekt): { id: string; nev: string; hiba: string }[] {
  const ki: { id: string; nev: string; hiba: string }[] = [];
  for (const n of p.nyilaszarok) {
    if (!(n.szelesseg > 0) || !(n.magassag > 0)) { ki.push({ id: n.id, nev: n.nev, hiba: 'Hiányzó szélesség vagy magasság.' }); continue; }
    if (n.vilagito && n.kovetelmenyKod === 'ajto') {
      const r = ajtoReszek(n);
      if (r.lapSzel < 0.6 || r.lapMag < 1.8) { ki.push({ id: n.id, nev: n.nev, hiba: `A világítók után ${Math.round(r.lapSzel * 100)} × ${Math.round(r.lapMag * 100)} cm marad az ajtólapnak – növeld a tokméretet vagy csökkentsd a világítókat.` }); continue; }
    }
    try { const d = nyilaszaroAdatok(n); if (!Number.isFinite(d.U) || d.U <= 0) ki.push({ id: n.id, nev: n.nev, hiba: 'Az U érték nem számítható – ellenőrizd az üvegezés és a keret adatait.' }); }
    catch (err) { ki.push({ id: n.id, nev: n.nev, hiba: (err as Error).message }); }
  }
  return ki;
}
/** A határoló felületek hibái az átalakítás hibalistájából (a „Felület”: … alakúak). */
export const feluletHibak = (hibak: string[]) => hibak.filter((h) => h.startsWith('„'));
