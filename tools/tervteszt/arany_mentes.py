"""A jóváhagyó oldal (attekinto.html) jóváhagyásaiból aranyadat-fájlok (golden/<terv>.json) – az arany.mjs sémája szerint.

Használat: python3 arany_mentes.py <jovahagyas-export.json> <golden-mappa>
Az export: a „jovahagyas” gyűjtemény dokumentumai ({id, data} vagy {terv: {...}} alakban – az ArtifactData list kimenete).
Csak a jóváhagyott (verified) blokkok kerülnek át; a visszavont blokk a fájlból is kikerül.
"""
import json, os, sys, datetime

src, cel = sys.argv[1:3]
os.makedirs(cel, exist_ok=True)
nyers = json.load(open(src))
docs = nyers.get('documents') or nyers.get('docs') or nyers
if isinstance(docs, dict): docs = [{'id': k, 'data': v} for k, v in docs.items()]
db = 0
for d in docs:
    j = d.get('data') or d
    terv = j.get('terv') or d.get('id')
    if not terv: continue
    g = {'planId': terv, 'updatedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), 'notes': j.get('megjegyzes') or '', 'blocks': {}, 'jovahagyasok': []}
    sm = j.get('smoke') or {}
    if sm.get('verified'):
        g['smoke'] = {'verified': True, 'forras': sm.get('forras'), 'levels': sm.get('levels'),
                      'heatedAreaM2': {'value': sm.get('heatedAreaM2'), 'tolerancePct': 3}, 'roomCount': {'value': sm.get('roomCount'), 'toleranceAbs': 0}}
        g['jovahagyasok'].append({'blokk': 'smoke', 'datum': sm.get('datum'), 'commit': sm.get('commit'), 'forras': sm.get('forras')})
    for k in ('levels', 'rooms', 'openings', 'surfaces'):
        b = j.get(k) or {}
        if b.get('verified'):
            g['blocks'][k] = {'verified': True, 'forras': b.get('forras'), 'data': b.get('data') or []}
            g['jovahagyasok'].append({'blokk': k, 'datum': b.get('datum'), 'commit': b.get('commit'), 'forras': b.get('forras')})
    if not g['jovahagyasok']: continue
    json.dump(g, open(os.path.join(cel, f'{terv}.json'), 'w'), ensure_ascii=False, indent=2)
    db += 1
print('aranyadat-fájl:', db)
