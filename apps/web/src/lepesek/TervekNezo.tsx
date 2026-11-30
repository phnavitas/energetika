/**
 * A projekthez csatolt tervlapok és a belőlük épített 3D-modell – bármelyik lépésből megnézhető (oldalsáv: „Tervek és
 * 3D-modell”). A fájlok a helyi / irodai tárolóban (`tervTar.ts`), a projektben csak a hivatkozásuk.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { pdfjsBetolt } from '@terv/elemzes';
import type { EpuletModell } from '@terv/epulet';
import type { Projekt } from '../modell';
import { fajlOlvas, fajlTorol, modellOlvas, modellTorol, type TervFajl } from '../tervTar';
import { Epulet3D } from './Epulet3D';

type Modosit = (f: (q: Projekt) => void) => void;

const meretSz = (b: number) => (b >= 1048576 ? `${(b / 1048576).toLocaleString('hu-HU', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(b / 1024))} kB`);
const datumSz = (d: string) => { try { return new Date(d).toLocaleString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return d; } };

export function TervekNezo({ p, modosit, bezar }: { p: Projekt; modosit: Modosit; bezar: () => void }) {
  const fajlok = p.tervFajlok ?? [];
  const [mit, setMit] = useState<'3d' | string | null>(p.modell3d ? '3d' : fajlok[0]?.id ?? null);
  const [url, setUrl] = useState<string | null>(null);
  const [modell, setModell] = useState<EpuletModell | null>(null);
  const [toltes, setToltes] = useState(false);
  const [hiba, setHiba] = useState<string | null>(null);
  const [torolKerdes, setTorolKerdes] = useState<string | null>(null);

  // a kiválasztott PDF (objektum-URL) vagy a 3D-modell betöltése
  useEffect(() => {
    let el = false, u: string | null = null;
    setHiba(null); setUrl(null);
    const az = p.azonosito;
    if (!mit || !az) return;
    setToltes(true);
    if (mit === '3d') {
      if (modell) { setToltes(false); return; }
      modellOlvas<EpuletModell>(az).then((m) => { if (el) return; if (m) setModell(m); else setHiba('A 3D-modell ezen a gépen nem található (másik gépen készült, és az irodai tárolóba nem került fel).'); })
        .catch((e) => { if (!el) setHiba(String((e as Error)?.message ?? e)); }).finally(() => { if (!el) setToltes(false); });
    } else {
      const f = fajlok.find((x) => x.id === mit);
      fajlOlvas(az, mit).then((b) => {
        if (el) return;
        if (!b) { setHiba(`${f?.nev ?? 'A fájl'} ezen a gépen nem található (másik gépen csatolták, és az irodai tárolóba nem került fel).`); return; }
        u = URL.createObjectURL(new Blob([b], { type: f?.tipus || 'application/pdf' })); setUrl(u);
      }).catch((e) => { if (!el) setHiba(String((e as Error)?.message ?? e)); }).finally(() => { if (!el) setToltes(false); });
    }
    return () => { el = true; if (u) URL.revokeObjectURL(u); };
  }, [mit, p.azonosito]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') bezar(); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  async function levalaszt(f: TervFajl) {
    if (p.azonosito) await fajlTorol(p.azonosito, f.id);
    modosit((q) => { q.tervFajlok = (q.tervFajlok ?? []).filter((x) => x.id !== f.id); q.tervAtvett = (q.tervAtvett ?? []).filter((k) => !k.startsWith(`${f.nev}#`)); });
    setTorolKerdes(null);
    if (mit === f.id) setMit(p.modell3d ? '3d' : fajlok.find((x) => x.id !== f.id)?.id ?? null);
  }
  async function modellLevalaszt() {
    if (p.azonosito) await modellTorol(p.azonosito);
    modosit((q) => { delete q.modell3d; });
    setModell(null); setTorolKerdes(null); setMit(fajlok[0]?.id ?? null);
  }

  const kiv = fajlok.find((x) => x.id === mit);
  return (
    <div class="modal-hatter" onClick={(e) => { if (e.target === e.currentTarget) bezar(); }}>
      <div class="modal tervek-modal" role="dialog" aria-modal="true" aria-label="Tervek és 3D-modell">
        <div class="tervek-fej">
          <h2>Tervek és 3D-modell</h2>
          <button class="gomb halk-gomb semleges" onClick={bezar} aria-label="Bezárás">Bezárás</button>
        </div>
        {!fajlok.length && !p.modell3d
          ? <p class="halk">A projekthez még nincs csatolt tervlap. A „Tervből” lépésben beolvasott PDF-ek automatikusan a projekthez kerülnek, az átvétel után a 3D-modell is.</p>
          : (
            <div class="tervek-test">
              <ul class="tervek-lista">
                {p.modell3d && (
                  <li class={mit === '3d' ? 'aktiv' : ''}>
                    <button class="tervek-elem" onClick={() => setMit('3d')}><strong>3D-modell</strong><span class="halkabb">{datumSz(p.modell3d.datum)}{p.modell3d.felho ? ' · irodai tárolóban is' : ' · csak ezen a gépen'}</span></button>
                    {torolKerdes === '3d'
                      ? <span class="tervek-torol"><button class="gomb kis-gomb" onClick={() => void modellLevalaszt()}>Törlés</button><button class="gomb kis-gomb halk-gomb semleges" onClick={() => setTorolKerdes(null)}>Mégse</button></span>
                      : <button class="gomb kis-gomb halk-gomb semleges" title="A 3D-modell törlése a projektből" onClick={() => setTorolKerdes('3d')}>×</button>}
                  </li>
                )}
                {fajlok.map((f) => (
                  <li class={mit === f.id ? 'aktiv' : ''}>
                    <button class="tervek-elem" onClick={() => setMit(f.id)} title={f.nev}><strong>{f.nev}</strong><span class="halkabb">{meretSz(f.meret)} · {datumSz(f.datum)}{f.felho ? ' · irodai tárolóban is' : ' · csak ezen a gépen'}</span></button>
                    {torolKerdes === f.id
                      ? <span class="tervek-torol"><button class="gomb kis-gomb" onClick={() => void levalaszt(f)}>Leválasztás</button><button class="gomb kis-gomb halk-gomb semleges" onClick={() => setTorolKerdes(null)}>Mégse</button></span>
                      : <button class="gomb kis-gomb halk-gomb semleges" title="Leválasztás a projektről (a fájl törlődik a tárolóból)" onClick={() => setTorolKerdes(f.id)}>×</button>}
                  </li>
                ))}
              </ul>
              <div class="tervek-nezo">
                {hiba && <div class="hiba-doboz">{hiba}</div>}
                {toltes && <p class="halk" role="status">Betöltés…</p>}
                {mit === '3d' && modell && <Epulet3D modell={modell} magassag={Math.round(Math.min(720, Math.max(360, window.innerHeight * 0.62)))} />}
                {kiv && url && (
                  <>
                    <PdfLapok url={url} nev={kiv.nev} />
                    <div class="gombsor" style="margin-top:8px;justify-content:flex-start">
                      <a class="gomb" href={url} target="_blank" rel="noopener">Megnyitás új lapon</a>
                      <a class="gomb halk-gomb semleges" href={url} download={kiv.nev}>Letöltés</a>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
      </div>
    </div>
  );
}

/** A PDF lapjai képként (pdf.js) – a böngésző beépített PDF-nézőjétől függetlenül mindenhol látszik. */
function PdfLapok({ url, nev }: { url: string; nev: string }) {
  const hely = useRef<HTMLDivElement>(null);
  const [allapot, setAllapot] = useState<string | null>('A lapok rajzolása…');
  useEffect(() => {
    let el = false;
    const doboz = hely.current; if (!doboz) return;
    doboz.innerHTML = '';
    (async () => {
      try {
        const pdfjs = await pdfjsBetolt();
        const doc = await pdfjs.getDocument({ url }).promise;
        const szel = Math.max(600, Math.min(1600, doboz.clientWidth || 1000)) * Math.min(2, window.devicePixelRatio || 1);
        for (let i = 1; i <= doc.numPages && !el; i++) {
          setAllapot(doc.numPages > 1 ? `${i}. / ${doc.numPages}. oldal rajzolása…` : 'A lap rajzolása…');
          const lap = await doc.getPage(i);
          const v0 = lap.getViewport({ scale: 1 });
          const vp = lap.getViewport({ scale: szel / v0.width });
          const c = document.createElement('canvas');
          c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          c.className = 'tervek-lap'; c.setAttribute('aria-label', `${nev} – ${i}. oldal`);
          await lap.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
          if (!el) doboz.appendChild(c);
        }
        if (!el) setAllapot(null);
      } catch (e) { if (!el) setAllapot(`A PDF nem rajzolható ki (${(e as Error)?.message ?? e}) – „Megnyitás új lapon”.`); }
    })();
    return () => { el = true; };
  }, [url]);
  return <>{allapot && <p class="halk" role="status">{allapot}</p>}<div ref={hely} class="tervek-pdf" /></>;
}
