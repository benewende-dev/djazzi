"""Fabrique vendor/characters/ à partir du pack Quaternius (CC0) épinglé.

Décision du 30/11/2026 (étape 1 du plan « jeux haut de gamme ») : les
gabarits remplacent leurs personnages en formes simples par le mannequin
articulé de la Universal Animation Library. Le pack complet pèse 6,5 Mo avec
46 animations ; un jeu web n'en garde que celles qu'il joue, pour charger
vite sur téléphone. Ce script recopie le .glb en ne gardant que ces
animations et les données qu'elles utilisent, sans dépendance.

    python3 -I make-characters.py <AnimationLibrary_Godot_Standard.glb> <dossier de sortie>
"""
import json
import struct
import sys
from pathlib import Path

# Les animations que les gabarits jouent (characters.js et player.gd).
KEEP = [
    'Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop',
    'Crouch_Idle_Loop', 'Crouch_Fwd_Loop',
    'Pistol_Idle_Loop', 'Pistol_Aim_Neutral', 'Pistol_Aim_Up', 'Pistol_Aim_Down',
    'Pistol_Shoot', 'Pistol_Reload',
    'Hit_Chest', 'Hit_Head', 'Death01',
    'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Roll',
]


def read_glb(path):
    data = Path(path).read_bytes()
    magic, version, _ = struct.unpack_from('<4sII', data, 0)
    if magic != b'glTF' or version != 2:
        raise SystemExit(f'{path}: pas un glb 2.0')
    off, doc, binary = 12, None, b''
    while off < len(data):
        length, kind = struct.unpack_from('<I4s', data, off)
        chunk = data[off + 8: off + 8 + length]
        if kind == b'JSON':
            doc = json.loads(chunk)
        elif kind == b'BIN\x00':
            binary = chunk
        off += 8 + length
    return doc, binary


def strip(doc, binary, keep):
    names = [a.get('name') for a in doc.get('animations', [])]
    missing = [k for k in keep if k not in names]
    if missing:
        raise SystemExit(f'animations absentes du pack : {missing}')
    doc['animations'] = [a for a in doc['animations'] if a.get('name') in keep]

    # Les accesseurs encore utilisés : maillages, peau, animations gardées.
    used = set()
    for mesh in doc.get('meshes', []):
        for prim in mesh['primitives']:
            used.update(prim['attributes'].values())
            if 'indices' in prim:
                used.add(prim['indices'])
            for target in prim.get('targets', []):
                used.update(target.values())
    for skin in doc.get('skins', []):
        if 'inverseBindMatrices' in skin:
            used.add(skin['inverseBindMatrices'])
    for anim in doc['animations']:
        for sampler in anim['samplers']:
            used.update((sampler['input'], sampler['output']))
    acc_map = {old: new for new, old in enumerate(sorted(used))}
    accessors = [doc['accessors'][old] for old in sorted(used)]

    views_used = {a['bufferView'] for a in accessors if 'bufferView' in a}
    views_used.update(img['bufferView'] for img in doc.get('images', []) if 'bufferView' in img)
    view_map, views, out = {}, [], bytearray()
    for old in sorted(views_used):
        view = dict(doc['bufferViews'][old])
        start = view.get('byteOffset', 0)
        chunk = binary[start:start + view['byteLength']]
        while len(out) % 4:
            out.append(0)
        view['byteOffset'] = len(out)
        view['buffer'] = 0
        out.extend(chunk)
        view_map[old] = len(views)
        views.append(view)

    for a in accessors:
        if 'bufferView' in a:
            a['bufferView'] = view_map[a['bufferView']]
    for img in doc.get('images', []):
        if 'bufferView' in img:
            img['bufferView'] = view_map[img['bufferView']]
    for mesh in doc.get('meshes', []):
        for prim in mesh['primitives']:
            prim['attributes'] = {k: acc_map[v] for k, v in prim['attributes'].items()}
            if 'indices' in prim:
                prim['indices'] = acc_map[prim['indices']]
            prim['targets'] = [{k: acc_map[v] for k, v in t.items()} for t in prim.get('targets', [])] or None
            if prim['targets'] is None:
                del prim['targets']
    for skin in doc.get('skins', []):
        if 'inverseBindMatrices' in skin:
            skin['inverseBindMatrices'] = acc_map[skin['inverseBindMatrices']]
    for anim in doc['animations']:
        for sampler in anim['samplers']:
            sampler['input'] = acc_map[sampler['input']]
            sampler['output'] = acc_map[sampler['output']]

    while len(out) % 4:
        out.append(0)
    doc['accessors'], doc['bufferViews'] = accessors, views
    doc['buffers'] = [{'byteLength': len(out)}]
    return doc, bytes(out)


def write_glb(path, doc, binary):
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(binary)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(text), b'JSON') + text)
        f.write(struct.pack('<I4s', len(binary), b'BIN\x00') + binary)


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    src, out_dir = sys.argv[1], Path(sys.argv[2])
    out_dir.mkdir(parents=True, exist_ok=True)
    doc, binary = strip(*read_glb(src), KEEP)
    write_glb(out_dir / 'soldier.glb', doc, binary)
    (out_dir / 'LICENSE.txt').write_text(
        'Mannequin et animations : Universal Animation Library, par Quaternius (quaternius.com).\n'
        'CC0 1.0 Universal, domaine public : https://creativecommons.org/publicdomain/zero/1.0/\n')
    print(f'soldier.glb : {len(doc["animations"])} animations, {(out_dir / "soldier.glb").stat().st_size // 1024} Ko')


if __name__ == '__main__':
    main()
