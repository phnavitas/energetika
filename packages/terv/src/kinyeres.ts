/**
 * PDF tervlap nyers tartalmának kinyerése pdf.js-szel: szövegelemek és vektoros útvonalak oldal-koordinátában
 * (pont, bal felső origó, y lefelé). A pdf.js névteret paraméterként kapja, így böngészőben és Node-ban is fut.
 */
export interface Szoveg { s: string; x: number; y: number; meret: number; szog: number; szel: number }
export interface Utvonal { pontok: number[][]; zart: boolean[]; muvelet: 'stroke' | 'fill' | 'fillStroke' | 'none'; vastagsag: number; vonalSzin: string; toltoSzin: string; bbox: [number, number, number, number];
  /** Mintázattal (tiling pattern) kitöltött felület. */
  minta?: boolean;
  /** A PDF réteg (optional content group, pl. ArchiCAD-réteg) neve, amelyen az elem van. */
  reteg?: string;
  /** Az útvonalban görbe (Bézier) szakasz is van – a görbét a húrja közelíti (kör, ív, kavicsjel). */
  gorbe?: boolean }
export interface Lap { szel: number; mag: number; szovegek: Szoveg[]; utvonalak: Utvonal[];
  /** A lapon előforduló PDF-rétegek neve (ha a PDF rétegzett). */
  retegek?: string[];
  /** ArchiCAD-zónák (helyiségek) a PDF-ből: név és körvonal lapkoordinátában (pt). */
  zonak?: { nev: string; pontok: [number, number][] }[] }

type M = [number, number, number, number, number, number];
/** Egy részútvonalú útvonalak közös (csak olvasott) `zart` tömbjei – memória. */
const ZART_I: boolean[] = [true], ZART_N: boolean[] = [false];
const szoroz = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const alkalmaz = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

const szin = (a: unknown): string => {
  if (typeof a === 'string') return a;
  if (Array.isArray(a) && typeof a[0] === 'string') return a[0];
  if (Array.isArray(a) || ArrayBuffer.isView(a)) { const v = Array.from(a as ArrayLike<number>); return '#' + v.slice(0, 3).map((x) => Math.round(x <= 1 && v.every((y) => y <= 1) ? x * 255 : x).toString(16).padStart(2, '0')).join(''); }
  return '#000000';
};

/**
 * A betűkészlet-váltásnál szétvágott szavak egyesítése (2026-12-05, Matplotlibbel rajzolt felmérési alaprajz: az alap
 * betűkészletben nem lévő ékezetes betű – „ő”, „ű” – külön szövegelem, így „El” · „ő” · „szoba”, „Fürd” · „ő” lett a
 * helyiségnév). Két egymást követő elem egy szó, ha az egyik csak 1–2 nem ASCII betű, egy sorban, azonos irányban és
 * méretben állnak, és a második ott kezdődik, ahol az első véget ér (± 0,35 betűméret; 0,18 fölötti hézagnál szóközzel).
 * A felső index („m” · „²”) és a különálló feliratok nem érintettek.
 */
export function szovegFutasEgyesit(sz: Szoveg[]): void {
  const egyBetu = (s: string) => /^[^\x00-\x7F]{1,2}$/u.test(s) && /\p{L}/u.test(s);
  const osszevont = new Set<Szoveg>(); // ékezetes betűvel már egyesített elem – a szó folytatódhat („El” · „ő” · „tér”)
  for (let i = 0; i + 1 < sz.length; i++) {
    const a = sz[i]!, b = sz[i + 1]!;
    // (előjel külön elemként: „−” · „0,50 terep”)
    const elojel = /^[−–±]$/.test(a.s) && /^\d/.test(b.s);
    if (!elojel && !(egyBetu(a.s) || egyBetu(b.s) || (osszevont.has(a) && egyBetu(a.s.slice(-1))))) continue;
    if (!elojel && (!/\p{L}$/u.test(a.s) || !/^\s?\p{L}/u.test(b.s))) continue;
    if (Math.abs(a.szog - b.szog) > 1 || Math.abs(a.meret - b.meret) > 0.12 * a.meret) continue;
    const r = (a.szog * Math.PI) / 180, ux = Math.cos(r), uy = Math.sin(r);
    // a második kezdőpontja az első irányában (menti) és rá merőlegesen (keresztben)
    const dx = b.x - a.x, dy = b.y - a.y;
    const menti = dx * ux - dy * uy, kereszt = dx * uy + dy * ux;
    if (Math.abs(kereszt) > 0.2 * a.meret) continue;
    const hezag = menti - a.szel;
    if (hezag < -0.35 * a.meret || hezag > 0.35 * a.meret) continue;
    a.s = a.s + (!elojel && hezag > 0.18 * a.meret && !/^\s/.test(b.s) ? ' ' : '') + b.s;
    a.szel = menti + b.szel;
    osszevont.add(a);
    sz.splice(i + 1, 1); i--;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function lapKinyer(pdfjs: any, page: any, oc?: { getGroup(id: string): { name?: string } | null } | null): Promise<Lap> {
  const vp = page.getViewport({ scale: 1 });
  const alap: M = vp.transform as M; // PDF → nézet (y lefelé)
  const tc = await page.getTextContent();
  const szovegek: Szoveg[] = [];
  for (const it of tc.items as { str: string; transform: number[]; width: number }[]) {
    if (!it.str || !it.str.trim()) continue;
    const t = it.transform as M;
    const [x, y] = alkalmaz(alap, t[4], t[5]);
    const meret = Math.hypot(t[2], t[3]);
    szovegek.push({ s: it.str, x, y, meret, szog: Math.atan2(t[1], t[0]) * 180 / Math.PI, szel: it.width });
  }
  szovegFutasEgyesit(szovegek);
  const ol = await page.getOperatorList();
  const O = pdfjs.OPS;
  const utvonalak: Utvonal[] = [];
  let ctm: M = alap;
  const verem: { ctm: M; lw: number; vs: string; ts: string; minta: boolean }[] = [];
  let lw = 1, vs = '#000000', ts = '#000000', minta = false;
  // a színszövegek közös példányai (nagy lapon útvonalanként új szöveg lenne – memória)
  const szinek = new Map<string, string>();
  const szinK = (a: unknown) => { const s = szin(a); const r = szinek.get(s); if (r !== undefined) return r; szinek.set(s, s); return s; };
  const formVerem: M[] = [];
  // rétegek (BDC /OC … EMC): a jelölt tartalom verme; az aktuális réteg a legbelső OC-jelölés
  const mcVerem: (string | null)[] = []; let reteg: string | undefined; const retegek = new Set<string>();
  const ocNev = (p: unknown): string | null => {
    const q = p as { id?: string; ids?: string[] } | undefined; const id = q?.id ?? q?.ids?.[0];
    if (!id || !oc) return null; try { return oc.getGroup(id)?.name ?? null; } catch { return null; }
  };
  const aktReteg = () => { for (let k = mcVerem.length - 1; k >= 0; k--) if (mcVerem[k]) return mcVerem[k]!; return undefined; };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i], a = ol.argsArray[i];
    switch (fn) {
      case O.beginMarkedContent: mcVerem.push(null); break;
      case O.beginMarkedContentProps: { const n = a?.[0] === 'OC' ? ocNev(a[1]) : null; mcVerem.push(n); if (n) retegek.add(n); reteg = aktReteg(); break; }
      case O.endMarkedContent: mcVerem.pop(); reteg = aktReteg(); break;
      case O.save: verem.push({ ctm, lw, vs, ts, minta }); break;
      case O.restore: { const s = verem.pop(); if (s) ({ ctm, lw, vs, ts, minta } = s); break; }
      case O.transform: ctm = szoroz(ctm, a as M); break;
      case O.paintFormXObjectBegin: formVerem.push(ctm); if (a?.[0]) ctm = szoroz(ctm, a[0] as M); break;
      case O.paintFormXObjectEnd: ctm = formVerem.pop() ?? ctm; break;
      case O.setLineWidth: lw = a[0]; break;
      case O.setStrokeRGBColor: case O.setStrokeColor: vs = szinK(a); break;
      case O.setFillRGBColor: case O.setFillColor: ts = szinK(a); minta = false; break;
      case O.setStrokeGray: vs = szinK([a[0], a[0], a[0]]); break;
      case O.setFillGray: ts = szinK([a[0], a[0], a[0]]); minta = false; break;
      // mintázattal (tiling pattern) kitöltött felület – jellemzően sraffozott falmetszet; a mintázat vonalszíne adja a színt
      case O.setFillColorN: {
        if (Array.isArray(a) && a[0] === 'TilingPattern') {
          const belso = a[2] as { fnArray?: number[]; argsArray?: unknown[] } | undefined;
          const k = belso?.fnArray?.findIndex((f) => f === O.setStrokeRGBColor || f === O.setStrokeColor || f === O.setFillRGBColor) ?? -1;
          const c = k >= 0 ? szinK(belso!.argsArray![k]) : '#808080';
          // a mintázat nem egybefüggő kitöltés: a nagyon világos vonalszín is „színes” falmetszetnek számít
          ts = /^#(f[0-9a-f]){3}$/i.test(c) ? '#d0d0d0' : c; minta = true;
        } else { ts = szinK(a); minta = false; }
        break;
      }
      case O.constructPath: {
        const [rajz, [buf]] = a as [number, [ArrayLike<number> | null]];
        if (!buf) break;
        const pontok: number[][] = []; const zart: boolean[] = [];
        let akt: number[] = []; let gorbe = false;
        let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
        const add = (x: number, y: number) => { const [px, py] = alkalmaz(ctm, x, y); akt.push(px, py); minx = Math.min(minx, px); maxx = Math.max(maxx, px); miny = Math.min(miny, py); maxy = Math.max(maxy, py); };
        // (pontos méretű tömbök: a növekvő tömb tartalék kapacitása nagy lapon – több százezer útvonal – sok memória)
        const lezar = (z: boolean) => { if (akt.length >= 4) { pontok.push(akt.slice()); zart.push(z); } akt = []; };
        for (let j = 0; j < buf.length;) {
          const op = buf[j++];
          if (op === 0) { lezar(false); add(buf[j]!, buf[j + 1]!); j += 2; }
          else if (op === 1) { add(buf[j]!, buf[j + 1]!); j += 2; }
          else if (op === 2) { add(buf[j + 4]!, buf[j + 5]!); j += 6; gorbe = true; }
          else if (op === 3) { add(buf[j + 2]!, buf[j + 3]!); j += 4; gorbe = true; }
          else if (op === 4) { lezar(true); }
          else break;
        }
        lezar(false);
        const muvelet = rajz === O.stroke || rajz === O.closeStroke ? 'stroke' : rajz === O.fill || rajz === O.eoFill ? 'fill' : rajz === O.fillStroke || rajz === O.eoFillStroke || rajz === O.closeFillStroke || rajz === O.closeEOFillStroke ? 'fillStroke' : 'none';
        if (muvelet === 'none' || !pontok.length) break;
        const sk = Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]));
        const vast = lw * sk;
        const u: Utvonal = { pontok: pontok.slice(), zart: zart.length === 1 ? (zart[0] ? ZART_I : ZART_N) : zart.slice(), muvelet, vastagsag: vast, vonalSzin: vs, toltoSzin: ts, bbox: [minx, miny, maxx, maxy] };
        if (minta && muvelet !== 'stroke') u.minta = true;
        if (reteg) u.reteg = reteg;
        if (gorbe) u.gorbe = true;
        utvonalak.push(u);
        break;
      }
    }
  }
  return { szel: vp.width, mag: vp.height, szovegek, utvonalak, ...(retegek.size ? { retegek: [...retegek] } : {}) };
}
