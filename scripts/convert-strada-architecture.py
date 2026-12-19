"""Convert the MIT Strada SER1 architectural kit into local two-LOD GLBs.

Usage: python scripts/convert-strada-architecture.py villages.bin villages.webp
Requires Pillow. Inputs from Leonxlnx/Strada commit recorded below.
SER1 decoding adapted from src/villages.js (MIT, Leonxlnx and contributors).
The exported geometry is authored by Strada; this is format conversion, not new art.
"""
import hashlib
import json
from pathlib import Path
import struct
import sys
from PIL import Image

COMMIT = '49c6e860c5370dbeac152e8b1a59f57cb88c219a'
NAMES = ['Luna', 'Castello', 'Alba', 'Pineta', 'DuePini', 'Rocca']
OUT = Path(__file__).resolve().parents[1] / 'public/models/architecture'
OUT.mkdir(parents=True, exist_ok=True)
data = Path(sys.argv[1]).read_bytes()
assert data[:4] == b'SER1'
models = {}
o = 8
for _ in range(struct.unpack_from('<I', data, 4)[0]):
    raw, count, indices = struct.unpack_from('<32sII', data, o)
    name = raw.split(b'\0')[0].decode()
    o += 40
    vertices = [struct.unpack_from('<5h3b5B', data, o + i*18) for i in range(count)]
    o += count*18
    idx = data[o:o+indices*2]
    o += indices*2
    models[name] = (vertices, idx)

files = []
for name in NAMES:
    binary = bytearray()
    views, accessors, meshes = [], [], []
    def attr(values, fmt, typ, component, minimum=None, maximum=None):
        while len(binary) % 4:
            binary.append(0)
        start = len(binary)
        for row in values:
            binary.extend(struct.pack(fmt, *row))
        views.append({'buffer': 0, 'byteOffset': start, 'byteLength': len(binary)-start})
        a = {'bufferView': len(views)-1, 'componentType': component, 'count': len(values), 'type': typ}
        if minimum is not None:
            a.update(min=minimum, max=maximum)
        accessors.append(a)
        return len(accessors)-1
    triangles = []
    for suffix in ['', '.far']:
        rows, idx = models[name+suffix]
        p = [(r[0]/512, r[2]/512, -r[1]/512) for r in rows]
        normal = [(r[5]/127, r[7]/127, -r[6]/127) for r in rows]
        uv = [(r[3]/512, r[4]/512) for r in rows]
        colors = [tuple((r[i]/220)**2.2 for i in (9, 10, 11)) for r in rows]
        # Do not invent Italian shop identities on mapped Sochi buildings.
        tiles = [(float(0 if 24 <= r[8] % 64 < 40 else r[8] % 64),) for r in rows]
        attrs = {
            'POSITION': attr(p, '<3f', 'VEC3', 5126, [min(v[j] for v in p) for j in range(3)], [max(v[j] for v in p) for j in range(3)]),
            'NORMAL': attr(normal, '<3f', 'VEC3', 5126),
            'TEXCOORD_0': attr(uv, '<2f', 'VEC2', 5126),
            'COLOR_0': attr(colors, '<3f', 'VEC3', 5126),
            '_TILE': attr(tiles, '<f', 'SCALAR', 5126),
        }
        indices = attr(list(struct.iter_unpack('<H', idx)), '<H', 'SCALAR', 5123)
        meshes.append({'name': name+suffix, 'primitives': [{'attributes': attrs, 'indices': indices, 'material': 0}]})
        triangles.append(len(idx)//6)
    g = {'asset': {'version': '2.0', 'generator': 'gtasochi Strada SER1 converter', 'copyright': '2026 Leonxlnx and Strada contributors, MIT'},
         'scene': 0, 'scenes': [{'nodes': [0, 1]}], 'nodes': [{'name': 'high', 'mesh': 0}, {'name': 'low', 'mesh': 1}],
         'meshes': meshes, 'materials': [{'name': 'Strada architectural atlas', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .86}}],
         'buffers': [{'byteLength': len(binary)}], 'bufferViews': views, 'accessors': accessors}
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    binary.extend(b'\0' * (-len(binary) % 4))
    glb = struct.pack('<III', 0x46546c67, 2, 28+len(js)+len(binary)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(binary), b'BIN\0') + binary
    path = OUT / (name.lower()+'.glb')
    path.write_bytes(glb)
    files.append({'file': path.name, 'triangles': triangles, 'bytes': len(glb), 'sha256': hashlib.sha256(glb).hexdigest()})
image = Image.open(sys.argv[2]).convert('RGB')
image.resize((1536, 1536), Image.Resampling.LANCZOS).save(OUT/'atlas.webp', quality=86)
b = (OUT/'atlas.webp').read_bytes()
files.append({'file': 'atlas.webp', 'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest()})
(OUT/'sources.json').write_text(json.dumps({'license': 'MIT', 'author': 'Leonxlnx and Strada contributors', 'repository': 'https://github.com/Leonxlnx/Strada', 'commit': COMMIT,
    'inputs': [{'path': 'public/models/villages.bin', 'sha256': hashlib.sha256(data).hexdigest()}, {'path': 'public/surface/villages.webp', 'sha256': hashlib.sha256(Path(sys.argv[2]).read_bytes()).hexdigest()}],
    'changes': 'Six authored architecture variants converted from SER1 to GLB, coordinate conversion, explicit near/far nodes, linear vertex colours, Italian sign tiles replaced with plaster, shared 1536px RGB atlas. Runtime uses standard lighting with adapted atlas addressing. No Strada music or physics copied.', 'files': files}, indent=2)+'\n')
print(json.dumps(files, indent=2))
