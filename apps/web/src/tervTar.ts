/**
 * A projekthez csatolt tervlapok (PDF) és a belőlük épített 3D-modell tárolása – hogy a projekthez kapcsolva
 * maradjanak, és bármikor megnézhetők legyenek (Balázs, 2026-11-30: „a beolvasott rajzok és 3dmodellek maradjanak a
 * projekthez kapcsolva, és bármikor legyen megnézhető”).
 *
 * Helyben: a böngésző IndexedDB-jében (a projekt `azonosito`-ja alatt) – minden módban. Irodai (szerveren mentett)
 * projektnél ezen felül a saját Supabase-tároló `tervek` vödrébe is (`<projekt id>/<fájl id>`; a hozzáférés a projekt
 * irodájának tagjaira korlátozva – `supabase/migrations/20261130000001_tervek_tarolo.sql`). A tervlapok személyes adatot
 * tartalmazhatnak: harmadik félhez nem kerülnek, csak a felhasználó saját tárolójába.
 *
 * A projekt JSON-ja csak a hivatkozásokat tartja (`Projekt.tervFajlok`, `Projekt.modell3d`), a fájlok nem.
 */
import { sb } from './tarolo';

export interface TervFajl {
  id: string; nev: string; meret: number; tipus: string;
  /** A csatolás ideje (ISO). */
  datum: string;
  /** Feltöltve az irodai tárolóba is. */
  felho?: boolean;
}

/** A szerveren mentett, megnyitott projekt azonosítója (a `main.tsx` állítja) – ehhez kerülnek fel a fájlok. */
export const felhoProjekt: { id: string | null } = { id: null };

const DB = 'navitherm-tervek', TAR = 'fajl';
let dbIg: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbIg ??= new Promise((ok, hiba) => {
    if (typeof indexedDB === 'undefined') { hiba(new Error('A böngésző nem támogatja a helyi fájltárolást.')); return; }
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const s = r.result.createObjectStore(TAR, { keyPath: 'kulcs' }); s.createIndex('projekt', 'projekt'); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { dbIg = null; hiba(r.error ?? new Error('A helyi fájltár nem nyitható meg.')); };
  });
  return dbIg;
}
interface Sor { kulcs: string; projekt: string; id: string; blob: Blob }
async function muvelet<T>(mod: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, hiba) => {
    const tx = d.transaction(TAR, mod); const r = f(tx.objectStore(TAR));
    tx.oncomplete = () => ok(r.result); tx.onerror = () => hiba(tx.error ?? r.error); tx.onabort = () => hiba(tx.error ?? new Error('megszakítva'));
  });
}

const MODELL_ID = 'modell3d';
const felhoUt = (projektId: string, id: string) => `${projektId}/${id}`;

/** Új fájlazonosító (a fájlnév nélkül – a név a projektben van). */
export const ujFajlId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** Fájl mentése helyben; ha a projekt szerveren is mentett, a tárolóba is (sikertelen feltöltésnél csak helyben marad). */
export async function fajlMent(projekt: string, id: string, blob: Blob): Promise<{ felho: boolean }> {
  await muvelet('readwrite', (s) => s.put({ kulcs: `${projekt}/${id}`, projekt, id, blob } satisfies Sor));
  return { felho: await felhobe(id, blob) };
}

/** Feltöltés a megnyitott irodai projekt tárolójába. */
export async function felhobe(id: string, blob: Blob): Promise<boolean> {
  const pid = felhoProjekt.id;
  if (!sb || !pid) return false;
  try {
    const { error } = await sb.storage.from('tervek').upload(felhoUt(pid, id), blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
    return !error;
  } catch { return false; }
}

/** Fájl a helyi tárból; ha ott nincs (másik gépen nyitott irodai projekt), a tárolóból – és helyben is eltesszük. */
export async function fajlOlvas(projekt: string, id: string): Promise<Blob | null> {
  try { const s = await muvelet<Sor | undefined>('readonly', (t) => t.get(`${projekt}/${id}`)); if (s?.blob) return s.blob; } catch { /* nincs helyi tár */ }
  const pid = felhoProjekt.id;
  if (!sb || !pid) return null;
  try {
    const { data, error } = await sb.storage.from('tervek').download(felhoUt(pid, id));
    if (error || !data) return null;
    try { await muvelet('readwrite', (s) => s.put({ kulcs: `${projekt}/${id}`, projekt, id, blob: data } satisfies Sor)); } catch { /* */ }
    return data;
  } catch { return null; }
}

/** Fájl törlése helyben és a tárolóból. */
export async function fajlTorol(projekt: string, id: string): Promise<void> {
  try { await muvelet('readwrite', (s) => s.delete(`${projekt}/${id}`)); } catch { /* */ }
  const pid = felhoProjekt.id;
  if (sb && pid) { try { await sb.storage.from('tervek').remove([felhoUt(pid, id)]); } catch { /* */ } }
}

/** A tervekből épített 3D-modell (az `EpuletModell` JSON-ja) mentése / olvasása. */
export async function modellMent(projekt: string, modell: unknown): Promise<{ felho: boolean }> {
  return fajlMent(projekt, MODELL_ID, new Blob([JSON.stringify(modell)], { type: 'application/json' }));
}
export async function modellOlvas<T>(projekt: string): Promise<T | null> {
  const b = await fajlOlvas(projekt, MODELL_ID);
  if (!b) return null;
  try { return JSON.parse(await b.text()) as T; } catch { return null; }
}
export const modellTorol = (projekt: string) => fajlTorol(projekt, MODELL_ID);

/** A projekt helyben meglévő, de a tárolóba még fel nem töltött fájljai feltöltése (a projekt szerverre mentése után). */
export async function felhoSzinkron(projekt: string, fajlok: TervFajl[], modell: boolean): Promise<{ fajlok: string[]; modell: boolean }> {
  const kesz: string[] = [];
  for (const f of fajlok) {
    if (f.felho) continue;
    const b = await fajlOlvas(projekt, f.id);
    if (b && await felhobe(f.id, b)) kesz.push(f.id);
  }
  let m = false;
  if (modell) { const b = await fajlOlvas(projekt, MODELL_ID); m = !!b && await felhobe(MODELL_ID, b); }
  return { fajlok: kesz, modell: m };
}

/** Egy tervlap lapkulcsa (a fájl neve és az oldal) – az átvett lapok megjelöléséhez. */
export const lapKulcs = (fajl: string, oldal: number) => `${fajl}#${oldal}`;
