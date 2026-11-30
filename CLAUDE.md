# Navitherm (energetika) – első olvasnivaló

- A nyelv magyar: kód, megjegyzés, commit-üzenet, válasz.
- Munkaág: `folytat`. Élesre (`main`, Cloudflare): **automatikusan mehet** (Balázs, 2026-11-24: „Navithermnél mehet
  automatikusan élesre, mert még nem publikus”) – de csak ha a regresszió (`/root/wwteszt/futtat.sh`) és a vakteszt
  nem romlik, ill. az eltérések megmagyarázottak.
- Az ELBA-csomag (`tools/elba/csomag.mjs`) változásakor az `elba` repó `teszt` ágára is (az ELBA élesére soha).
- A minta-PDF-ek, .wwp, tanusit.xml személyes adatot tartalmaznak: a repóba csak származtatott számok kerülnek.
- A 3D-modell a ház építésének sorrendjében épül (Balázs, 2026-11-30): **`docs/3d-felepites.md`** – új szerkezetet
  ebben a sorrendben és módszerrel (illesztés, folytonosság-ellenőrzés) építs be.
