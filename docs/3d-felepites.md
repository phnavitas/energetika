# A 3D-modell felépítésének elve és sorrendje

> Balázs, 2026-11-30: „Mindig ezt a sorrendet és metódust kövesd, mintha a házat építenéd fel. Így akár majd a
> 3d modellből tudunk aktuális állapotot mutatni. A tetők és födémek terén vagyunk jelenleg elmaradva a kívánt
> szinttől.”

A modell (`packages/terv/src/epulet.ts` – `epuletModell`, a 3D-elemek: `apps/web/src/nezo3d/epuletElemek.ts`, az
ELBA-elemek: `elba/app/elba-bim-pdf.js`) a ház építésének sorrendjében épül: minden lépés az előzőkre támaszkodik,
és minden lépés ellenőrzi a saját folytonosságát / illeszkedését. Új szerkezet beépítésekor a helyét ebben a sorban
keresd, és ne előzze meg azt, amire épül (pl. kiváltó a nyílás után, peremszigetelés a födém után).

| # | Lépés | Mire épül, mit ellenőriz |
|---|-------|--------------------------|
| 1 | Helyszínrajz és alaprajzok illesztése | szintjelek, tengelyek, fix pontok (lépcső, sarkok) – `illesztes.ts`, `lapIllesztes.ts` |
| 2 | Falak felépítése, egymásra illesztése fix pontok alapján | lépcső, sarokpontok, tengelyek |
| 3 | Falak folytonossága, zártság, magasság | `zartsag.ts`, `sarokZaras`, `falMagPontosit` |
| 4 | Egy vonalban toldott falszakaszok összevonása, egyszerűsítés | `falOsszefuz` |
| 5 | Sávalap, lemezalap, pontalap, egyéb alapok | `alapozasKeres` |
| 6 | Mélyalapozás (ha van) | – |
| 7 | Nyílászárók elhelyezése a falakban | `nyilasFalban` |
| 8 | Kiváltók a nyílászárók és nyílások fölött | áthidalók |
| 9 | Koszorú (ha van) | `koszoruKeres` |
| 10 | Födémek, erkélylemezek, padlók – **padló a nettó (helyiség) területen, födém a bruttón**; a födém szélén a peremszigetelés | a falak és a koszorú |
| 11 | Külső hőszigetelés a falakon – folytonosság, illesztés | `kulsoFalRetegek` |
| 12 | Felső záró hőszigetelés: padlásfödém, tetőtéri ferde részek – folytonosság, illesztés | `vizszintesBurok` |
| 13 | Magastető szerkezete – geometria a helyszínrajzból / tetőfelülnézetből és a homlokzatokból, hajlás a metszetből / homlokzatból | `magastetoEpit` |
| 14 | Tetőhéjalás, rétegek | |
| 15 | Bádogozás (ereszcsatorna, vápa stb.) | |
| 16 | Lapostetők, tetőteraszok rétegekkel; attika a tetőfelülnézet / helyszínrajz és a metszetek szerint, a homlokzatokkal ellenőrizve | |
| 17 | Lakatosszerkezetek, korlátok, egyebek | |
| 18 | Kémény (ha van) | |
| 19 | A maradék ELBA-elemek, -alelemek az épületen | |
| 20 | Kültér az ELBA-elemek és a helyszínrajz szerint (burkolatok, járda, kerítés, vízóraakna stb.) | |

## Állapot (2026-11-30)

- **1–4** kész, folyamatosan javul (illesztés: `docs/illesztes.md`).
- **5** sávalap, pontalap, lemezalap a metszetből; **6** nincs.
- **7–9** kész (nyílás a falban, áthidaló / monolit kiváltó, koszorú, attika).
- **10** (2026-11-30): a szerkezeti födém a bruttón (a homlokzati hőszigetelés síkján belül), a szélén 5 cm
  peremszigetelés, a padlórétegek a helyiségek nettó területén külön testként (`fodemReszek`); a hihetetlen
  (< 15 cm) rétegrend-vastagság helyett a szintmagasság és a belmagasság különbsége. Hiányzik: erkélylemez, a
  peremszigetelés vastagsága a metszetből, a födém a teherhordó falakon (nem a fal külső síkjáig) – lemezalapnál más.
- **11** a fal rétegrendjében (rétegként), külön folytonosság-ellenőrzés nincs.
- **12** a hőtechnikai felületekben (vizszintes burok) igen, 3D-testként nem.
- **13** magastető: felülnézetből, szintjelekből, metszetből; hibái: `gerincTul`, `magastetoElvetve`. Tört (manzárd)
  tető (2026-11-30): a metszet második, laposabb hajlásfelirata és az eresz–törés–gerinc szintjel-hármas
  (`toresJelekbol`) alapján – alul a meredek tető a törés síkjáig, fölötte a lapos. Tata, Baji u.-n még nem lép
  életbe: a metszeten nincs ±0,00, a szintek felismerése (`szintekKeres`) a −1,42-es alapjelből indul, így a
  tetőtér padlója +7,44 lesz a valódi ~+6,19 helyett, és az eresz (+6,16) a keresési tartomány alá esik – az 1. lépés
  (szintek) javítása kell előbb.
- **14** a tető egy vastag test (a metszet rétegrendjének vastagságával); rétegek, héjalás külön nincs.
- **15, 17–20** nincs.
- **16** lapostető a felső szint által nem fedett részen, attika a koszorúnál; rétegek csak mennyiségként.

A soron következő munka: **10** (födém / padló / peremszigetelés), majd **12–16** (tetők).
