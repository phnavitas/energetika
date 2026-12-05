"""Az aranyadat-jóváhagyó oldal (attekinto.html) adatai a regressziós kimenetekből.

Használat: python3 attekinto_adat.py <kimenet-mappa> <kép-mappa (vak-meres: <terv>_lapN.png, <terv>_3d.png)> <winwatt.json> <ki-mappa>
A ki-mappába: adat.json, kep/<terv>_*.jpg (≤ 1600 px, JPEG). Az oldalt és ezeket együtt kell közzétenni.
Ügyféladat (név, cím) nem kerül bele: csak szintek, helyiségnevek, területek, és a program saját 2D-/3D-képe.
"""
import json, os, re, sys, glob, subprocess, datetime

kimenet, kepdir, wwf, ki = sys.argv[1:5]
os.makedirs(os.path.join(ki, 'kep'), exist_ok=True)
winwatt = json.load(open(wwf)) if os.path.exists(wwf) else {}

SZINT = {'Földszint': 'F', 'Pince': 'P', 'Alagsor': 'P', 'Tetőtér': 'T'}
def szint_kod(n):
    if not n: return '?'
    if n in SZINT: return SZINT[n]
    m = re.match(r'(\d+)\.\s*emelet', n, re.I)
    if m: return m.group(1)
    return 'T' if re.search('tetőtér', n, re.I) else n
def nev_kod(n):
    m = re.match(r'^(.*?)\s*\(([^()]+)\)\s*$', n or '')
    return (m.group(1).strip(), m.group(2).strip()) if m else ((n or '').strip(), None)
def olv(f):
    try: return json.load(open(f))
    except Exception: return None

def kep(src, cel):
    try:
        from PIL import Image
        im = Image.open(src).convert('RGB')
        if im.width > 1600: im = im.resize((1600, round(im.height * 1600 / im.width)))
        im.save(cel, 'JPEG', quality=72, optimize=True)
        return True
    except Exception as e:
        print('kép hiba', src, e); return False

tervek = []
for f in sorted(glob.glob(os.path.join(kimenet, '*_epulet.json'))):
    n = os.path.basename(f)[:-len('_epulet.json')]
    p, e, ell, inv = olv(os.path.join(kimenet, n + '.json')), olv(f), olv(os.path.join(kimenet, n + '_ellenor.json')), olv(os.path.join(kimenet, n + '_invarians.json'))
    if not p or not e or 'hiba' in e: continue
    lap_szint = {l['lap']: (l.get('szintek') or ['?'])[0] for l in e.get('lapok', [])}
    raszter = {}
    jegyzek = []
    for l in (ell or {}).get('lapok', []):
        sk = lap_szint.get(l['i'], '?')
        for h in l.get('helyisegek') or []: raszter[(sk, h.get('kod'), h['nev'])] = h.get('Araszter')
        for h in l.get('pecsetek') or []:
            if h.get('forras') == 'jegyzek': jegyzek.append({'level': sk, 'code': h.get('kod'), 'name': h['nev'], 'areaM2': h['A'], 'heated': None})
    rooms = []
    for h in p.get('helyisegek', []):
        nev, kod = nev_kod(h['nev']); sk = szint_kod(h.get('szint'))
        rooms.append({'level': sk, 'code': kod, 'name': nev, 'areaM2': h.get('A'), 'areaRaster': raszter.get((sk, kod, nev)), 'heated': h.get('kategoria') == 'kondicionalt'})
    homl = {}
    for x in p.get('feluletek', []):
        if x.get('fajta') == 'opak' and x.get('hatar') == 'kulso' and x.get('hajlasszog') == 90 and not x.get('talajFal'):
            homl[x.get('tajolas') or '–'] = round(homl.get(x.get('tajolas') or '–', 0) + (x.get('A') or 0), 1)
    kepek = []
    for k in sorted(glob.glob(os.path.join(kepdir, n + '_lap*.png')), key=lambda s: int(re.search(r'_lap(\d+)', s).group(1))) + sorted(glob.glob(os.path.join(kepdir, n + '_3d.png'))):
        cel = os.path.join('kep', os.path.basename(k)[:-4] + '.jpg')
        if kep(k, os.path.join(ki, cel)): kepek.append({'src': cel, 'cim': '3D-modell' if k.endswith('_3d.png') else f"alaprajz {re.search(r'_lap(\d+)', k).group(1)}. lap – a program felismerése"})
    tervek.append({
        'id': n,
        'program': {'levels': [s['id'] for s in e['szintek']], 'levelData': [{'id': s['id'], 'nev': s.get('nev'), 'z0': s['z0'], 'h': s['h']} for s in e['szintek']],
                    'heatedAreaM2': round(sum(h.get('A') or 0 for h in p.get('helyisegek', []) if h.get('kategoria') == 'kondicionalt'), 2),
                    'roomCount': len(p.get('helyisegek', [])), 'rooms': rooms, 'homlokzat': homl},
        'jegyzek': jegyzek, 'winwatt': winwatt.get(n), 'inv': (inv or {}).get('invariants', {}).get('violations', []), 'kepek': kepek,
    })
commit = subprocess.run(['git', '-C', os.path.dirname(os.path.abspath(__file__)), 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
json.dump({'datum': datetime.date.today().isoformat(), 'commit': commit, 'tervek': tervek}, open(os.path.join(ki, 'adat.json'), 'w'), ensure_ascii=False)
print('tervek', len(tervek), 'kép', sum(len(t['kepek']) for t in tervek))
