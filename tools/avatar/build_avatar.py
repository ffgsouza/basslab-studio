"""Gera public/models/bassist/bassist.glb a partir dos dados do MakeHuman (CC0).

Fonte: pacote npm makehuman-data 0.0.2 (malha base, alvos, roupa, cabelo e pele do
MakeHuman, liberados em CC0: static.makehumancommunity.org/about/license.html).

  npm pack makehuman-data && tar xzf makehuman-data-0.0.2.tgz
  python3 tools/avatar/build_avatar.py package public/models/bassist/bassist.glb

Requer numpy e Pillow. Unidade de saída: metro, Y para cima, personagem olhando para +Z.
"""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(sys.argv[1])
OUT = Path(sys.argv[2])
DATA = ROOT / 'public' / 'data'
DM_TO_M = 0.1

TARGETS = {
    'data/targets/macrodetails/caucasian-male-young.target': 1.0,
    'data/targets/macrodetails/universal-male-young-averagemuscle-averageweight.target': 0.75,
    'data/targets/macrodetails/universal-male-young-maxmuscle-averageweight.target': 0.25,
}
CLOTHES = 'clothes/male_casualsuit06'
HAIR = 'hair/short02'
BROWS = 'eyebrows/eyebrow001'
EYES = 'eyes/Low-Poly'
SKIN = 'skins/young_caucasian_male/textures/young_lightskinned_male_diffuse2.png'

# Ossos que se movem no app; os demais são fundidos no ancestral mais próximo da lista.
SIDE_BONES = ['clavicle', 'upperarm01', 'lowerarm01', 'lowerarm02', 'wrist',
              'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4',
              *[f'finger{f}-{j}' for f in range(1, 6) for j in range(1, 4)]]
KEEP = ['root', 'neck01', 'head'] + [f'{b}.{s}' for s in 'LR' for b in SIDE_BONES]


def load_json(path):
    return json.loads(Path(path).read_text())


def parse_faces(flat):
    """Faces do formato JSON 3 do three.js: quads (flag 1) com material e UV por vértice."""
    quads, quvs, mats = [], [], []
    i = 0
    while i < len(flat):
        flag = flat[i]
        n = 4 if flag & 1 else 3
        v = flat[i + 1:i + 1 + n]
        i += 1 + n
        m = 0
        if flag & 2:
            m = flat[i]
            i += 1
        uv = [0] * n
        if flag & 8:
            uv = flat[i:i + n]
            i += n
        if flag & ~11:
            raise ValueError(f'flag {flag} inesperada')
        if n == 3:
            v, uv = v + [v[2]], uv + [uv[2]]
        quads.append(v)
        quvs.append(uv)
        mats.append(m)
    return np.array(quads), np.array(quvs), np.array(mats)


base = load_json(DATA / 'models' / 'human_full_size.json')
verts = np.array(base['vertices'], float).reshape(-1, 3)
target_names = sorted(load_json(ROOT / 'src/json/targets/target-list.json')['targets'])
bin_targets = np.memmap(DATA / 'targets/targets.bin', np.int16, 'r').reshape(len(target_names), -1, 3)
for name, amount in TARGETS.items():
    verts = verts + bin_targets[target_names.index(name)] * 1e-3 * amount

bones = [b['name'] for b in base['bones']]
parents = [b['parent'] for b in base['bones']]
joints_idx = base['metadata']['joint_pos_idxs']


def joint(name, end='head'):
    return verts[joints_idx[f'{name}____{end}']].mean(0)


def keep_index(bone):
    """Índice em KEEP do ancestral mantido."""
    while bone >= 0:
        name = bones[bone].replace('____head', '')
        if name in KEEP:
            return KEEP.index(name)
        bone = parents[bone]
    return 0


to_keep = np.array([keep_index(i) for i in range(len(bones))])


def dense_weights(doc, count):
    k = doc.get('influencesPerVertex', 4)
    idx = np.array(doc['skinIndices']).reshape(-1, k)
    w = np.array(doc['skinWeights'], float).reshape(-1, k)
    out = np.zeros((count, len(KEEP)))
    for j in range(k):
        np.add.at(out, (np.arange(count), to_keep[idx[:, j]]), w[:, j])
    return out / np.maximum(out.sum(1, keepdims=True), 1e-9)


base_w = dense_weights(base, len(verts))
quads, quvs, mats = parse_faces(base['faces'])
uvs = np.array(base['uvs'][0], float).reshape(-1, 2)


def fit_proxy(path):
    """Ajusta roupa, cabelo ou olho ao corpo pelos três vértices de referência do MakeHuman."""
    folder = DATA / 'proxies' / path
    doc = load_json(folder / f'{Path(path).name}.json')
    m = doc['metadata']
    ref = np.array(doc.get('ref_vIdxs') or m['ref_vIdxs'])
    w = np.array(doc.get('weights') or m['weights'], float)
    off = np.array(doc.get('offsets') or m['offsets'], float)
    v = (verts[ref] * w[:, :, None]).sum(1) + off
    skin = (base_w[ref] * np.clip(w, 0, None)[:, :, None]).sum(1)
    skin /= np.maximum(skin.sum(1, keepdims=True), 1e-9)
    q, qu, _ = parse_faces(doc['faces'])
    hidden = np.array(m.get('deleteVerts') or [0] * len(verts), bool)
    return v, q, np.array(doc['uvs'][0], float).reshape(-1, 2), qu, skin, hidden, folder


def subdivide(v, q, uv, qu, w):
    """Um passo de Catmull-Clark; a borda aberta fica no lugar para não abrir fresta."""
    nv = len(v)
    fc, fw = v[q].mean(1), w[q].mean(1)
    edges = {}
    for f, quad in enumerate(q):
        for k in range(4):
            a, b = quad[k], quad[(k + 1) % 4]
            edges.setdefault((min(a, b), max(a, b)), []).append(f)
    eidx = {e: nv + len(q) + i for i, e in enumerate(edges)}
    ep, ew = [], []
    acc_f, cnt_f = np.zeros((nv, 3)), np.zeros(nv)
    acc_e, cnt_e = np.zeros((nv, 3)), np.zeros(nv)
    border = np.zeros(nv, bool)
    for f, quad in enumerate(q):
        acc_f[quad] += fc[f]
        cnt_f[quad] += 1
    for (a, b), fs in edges.items():
        mid = (v[a] + v[b]) / 2
        ep.append((v[a] + v[b] + fc[fs].sum(0)) / 4 if len(fs) == 2 else mid)
        ew.append((w[a] + w[b]) / 2)
        if len(fs) != 2:
            border[[a, b]] = True
        for i in (a, b):
            acc_e[i] += mid
            cnt_e[i] += 1
    n = np.maximum(cnt_f, 1)[:, None]
    smooth = (acc_f / n + 2 * acc_e / np.maximum(cnt_e, 1)[:, None] + (n - 3) * v) / n
    vp = np.where((border | (cnt_f == 0))[:, None], v, smooth)
    v2 = np.vstack([vp, fc, np.array(ep)])
    w2 = np.vstack([w, fw, np.array(ew)])
    q2, uv2, qu2 = [], [], []
    for f, quad in enumerate(q):
        c = uv[qu[f]]
        mids = (c + np.roll(c, -1, 0)) / 2
        center = c.mean(0)
        for k in range(4):
            a, b, p = quad[k], quad[(k + 1) % 4], quad[k - 1]
            q2.append([a, eidx[(min(a, b), max(a, b))], nv + f, eidx[(min(a, p), max(a, p))]])
            qu2.append(range(len(uv2), len(uv2) + 4))
            uv2 += [c[k], mids[k], center, mids[k - 1]]
    return v2, np.array(q2), np.array(uv2), np.array([list(r) for r in qu2]), w2


def smooth_normals(v, q):
    n = np.zeros_like(v)
    fn = np.cross(v[q[:, 2]] - v[q[:, 0]], v[q[:, 3]] - v[q[:, 1]])
    for k in range(4):
        np.add.at(n, q[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def primitive(v, q, uv, qu, w, normals=None):
    """Separa os vértices por UV e triangula."""
    normals = smooth_normals(v, q) if normals is None else normals
    keys = {}
    order = []
    corner = np.zeros(q.shape, int)
    for f in range(len(q)):
        for k in range(4):
            key = (q[f, k], round(uv[qu[f, k], 0], 5), round(uv[qu[f, k], 1], 5))
            if key not in keys:
                keys[key] = len(order)
                order.append((q[f, k], qu[f, k]))
            corner[f, k] = keys[key]
    order = np.array(order)
    tris = np.vstack([corner[:, [0, 1, 2]], corner[:, [0, 2, 3]]])
    tris = tris[(tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 0] != tris[:, 2])]
    ww = w[order[:, 0]]
    top = np.argsort(-ww, 1)[:, :4]
    tw = np.take_along_axis(ww, top, 1)
    tw /= tw.sum(1, keepdims=True)
    t = uv[order[:, 1]].copy()
    t[:, 1] = 1 - t[:, 1]
    return dict(pos=v[order[:, 0]] * DM_TO_M, nor=normals[order[:, 0]], uv=t, joints=top, weights=tw, tris=tris)


# --- Corpo: só o que a roupa não cobre -------------------------------------------------
cv, cq, cuv, cqu, cw, hidden, cdir = fit_proxy(CLOTHES)
body = mats == 0
body &= ~hidden[quads].all(1)
# Pés e tornozelos ficam fora do quadro
body &= verts[quads][:, :, 1].mean(1) > joint('lowerleg01.L')[1]
arm = [KEEP.index(n) for n in KEEP if n[0] in 'ulwmf']
in_hand = base_w[:, arm].sum(1) > 0.5
hand_faces = body & in_hand[quads].all(1)
rest_faces = body & ~hand_faces

hand = subdivide(verts, quads[hand_faces], uvs, quvs[hand_faces], base_w)
skin_normals = smooth_normals(verts, quads[mats == 0])
rest = primitive(verts, quads[rest_faces], uvs, quvs[rest_faces], base_w, skin_normals)
hn = smooth_normals(hand[0], hand[1])
# Na emenda com o resto do braço vale a normal da malha original
edge_v = np.intersect1d(quads[hand_faces], quads[rest_faces])
hn[edge_v] = skin_normals[edge_v]
hands = primitive(*hand, hn)


def build_nails():
    """Placas das unhas: grade projetada sobre o dorso da última falange."""
    v, w = hand[0], hand[4]
    tri = np.vstack([hand[1][:, [0, 1, 2]], hand[1][:, [0, 2, 3]]])
    pos, quad, uv, weight = [], [], [], []
    nu, nv = 9, 8
    for side in 'LR':
        palm_ref = (joint(f'finger3-1.{side}') + joint(f'finger4-1.{side}')) / 2 - joint(f'wrist.{side}')
        radial = joint(f'finger2-1.{side}') - joint(f'finger5-1.{side}')
        palm = np.cross(palm_ref, radial) if side == 'L' else np.cross(radial, palm_ref)
        palm /= np.linalg.norm(palm)
        for f in range(1, 6):
            bone = f'finger{f}-3.{side}'
            root, tip = joint(bone), joint(bone, 'tail')
            along = tip - root
            length = np.linalg.norm(along)
            along /= length
            inward = palm if f > 1 else palm * 0.55 - radial / np.linalg.norm(radial) * 0.85
            up = -(inward - along * inward.dot(along))
            up /= np.linalg.norm(up)
            across = np.cross(along, up)
            near = tri[(w[tri][:, :, KEEP.index(bone)] > 0.3).any(1)]
            a, b, c = v[near[:, 0]], v[near[:, 1]], v[near[:, 2]]
            near_pts = v[np.unique(near)] - root
            half = np.ptp(near_pts[near_pts.dot(along) > length * 0.4] @ across) / 2 * 0.66
            end = (near_pts @ along).max()
            start = len(pos)
            for j in range(nv + 1):
                for i in range(nu + 1):
                    s = i / nu * 2 - 1
                    t = j / nv
                    # Contorno arredondado na cutícula e na ponta
                    curve = 0.16 * s * s
                    y = end * (0.50 + curve * (1 - t)) * (1 - t) + end * (0.985 - curve * 0.9) * t
                    o = root + along * y + across * (s * half * (0.94 + 0.06 * t)) + up * 1.0
                    e1, e2 = b - a, c - a
                    h = np.cross(-up, e2)
                    det = (e1 * h).sum(1)
                    det = np.where(np.abs(det) < 1e-12, 1e-12, det)
                    sv = o - a
                    uu = (sv * h).sum(1) / det
                    qv = np.cross(sv, e1)
                    vv = (qv @ -up) / det
                    dist = (e2 * qv).sum(1) / det
                    ok = (uu >= -1e-6) & (vv >= -1e-6) & (uu + vv <= 1 + 1e-6) & (dist > 0)
                    drop = dist[ok].min() if ok.any() else np.nan
                    pos.append(o - up * (drop - 0.0035 * (1 - s ** 4) - 0.0005))
                    uv.append([i / nu, t])
                    ww = np.zeros(len(KEEP))
                    ww[KEEP.index(bone)] = 1
                    weight.append(ww)
            block = np.array(pos[start:])
            missing = np.isnan(block).any(1)
            assert not missing.any(), (bone, missing.sum())
            for j in range(nv):
                for i in range(nu):
                    k = start + j * (nu + 1) + i
                    quad.append([k, k + 1, k + nu + 2, k + nu + 1])
    pos, quad = np.array(pos), np.array(quad)
    return primitive(pos, quad, np.array(uv), quad, np.array(weight))


nails = build_nails()
n_img = np.zeros((64, 64, 3))
yy = (np.arange(64) / 63)[:, None]
pink, lunula, edge_c = np.array([226, 160, 143]), np.array([238, 196, 182]), np.array([243, 222, 208])
t_l = np.clip((0.2 - yy) / 0.1, 0, 1)
t_e = np.clip((yy - 0.86) / 0.05, 0, 1)
n_img[:] = (pink * (1 - t_l) + lunula * t_l)[:, None] * (1 - t_e[:, None]) + edge_c * t_e[:, None]
nail_t = Image.fromarray(n_img[::-1].astype(np.uint8))

# --- Texturas --------------------------------------------------------------------------
def encode(img, fmt='JPEG', **kw):
    buf = io.BytesIO()
    img.save(buf, fmt, **kw)
    return buf.getvalue(), 'image/jpeg' if fmt == 'JPEG' else 'image/png'


skin = Image.open(DATA / SKIN).convert('RGB').resize((1024, 1024), Image.LANCZOS)

cloth = Image.open(cdir / 'textures/male_casualsuit06_diffuse.png').convert('RGB')
ca = np.asarray(cloth).astype(float)
gray = ca.min(2)
shirt = np.zeros(gray.shape, bool)
shirt[:int(gray.shape[0] * 0.42)] = True
# Camiseta preta lisa: mantém só a sombra das dobras
folds = np.asarray(cloth.convert('L').filter(ImageFilter.GaussianBlur(2))).astype(float)
folds = np.where(folds > 170, folds, 205) / 205
ca[shirt] = np.stack([folds * 33, folds * 33, folds * 37], -1)[shirt]
ca[~shirt] = ca[~shirt] * [0.42, 0.46, 0.55]
cloth = Image.fromarray(np.clip(ca, 0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
cloth_n = Image.open(cdir / 'textures/male_casualsuit06_normal.png').convert('RGB')

hv, hq, huv, hqu, hw, _, hdir = fit_proxy(HAIR)
bv, bq, buv, bqu, bw, _, bdir = fit_proxy(BROWS)
ev, eq, euv, equ, ew, _, edir = fit_proxy(EYES)
hair_t = Image.open(next((hdir / 'textures').glob('*diffuse.png'))).convert('RGBA')
brow_t = Image.open(next((bdir / 'textures').glob('*.png'))).convert('RGBA').resize((256, 256))
eye_t = Image.open(edir / 'textures/brown_eye.png').convert('RGBA').resize((256, 256))

meshes = [
    ('skin', rest, encode(skin, quality=88), None, 'OPAQUE'),
    ('hands', hands, None, None, 'OPAQUE'),
    ('nails', nails, encode(nail_t, 'PNG'), None, 'OPAQUE'),
    ('clothes', primitive(cv, cq, cuv, cqu, cw), encode(cloth, quality=85), encode(cloth_n, quality=88), 'OPAQUE'),
    ('hair', primitive(hv, hq, huv, hqu, hw), encode(hair_t, 'PNG'), None, 'MASK'),
    ('brows', primitive(bv, bq, buv, bqu, bw), encode(brow_t, 'PNG'), None, 'BLEND'),
    ('eyes', primitive(ev, eq, euv, equ, ew), encode(eye_t, 'PNG'), None, 'MASK'),
]

# --- GLB -------------------------------------------------------------------------------
blob = bytearray()
views, accessors = [], []


def view(data, target=None):
    while len(blob) % 4:
        blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})})
    blob.extend(data)
    return len(views) - 1


def accessor(a, comp, kind, target=34962, normalized=False, bounds=False):
    acc = {'bufferView': view(a.tobytes(), target), 'componentType': comp, 'count': len(a), 'type': kind}
    if normalized:
        acc['normalized'] = True
    if bounds:
        acc['min'], acc['max'] = a.min(0).tolist(), a.max(0).tolist()
    accessors.append(acc)
    return len(accessors) - 1


heads = np.array([joint(n) for n in KEEP]) * DM_TO_M
nodes = []
for i, name in enumerate(KEEP):
    b = bones.index(name)
    p = parents[b]
    while p >= 0 and bones[p].replace('____head', '') not in KEEP or p >= 0 and bones[p].replace('____head', '') == name:
        p = parents[p]
    parent = KEEP.index(bones[p].replace('____head', '')) if p >= 0 else -1
    pos = heads[i] - (heads[parent] if parent >= 0 else 0)
    nodes.append({'name': name.replace('.', '_'), 'translation': pos.tolist(), 'children': [], '_p': parent,
                  'extras': {'tail': ((joint(name, 'tail') * DM_TO_M) - heads[i]).round(5).tolist()}})
for i, n in enumerate(nodes):
    if n['_p'] >= 0:
        nodes[n['_p']]['children'].append(i)
for n in nodes:
    del n['_p']
    if not n['children']:
        del n['children']

ibm = np.tile(np.eye(4, dtype=np.float32), (len(KEEP), 1, 1))
ibm[:, 3, :3] = -heads
skins = [{'joints': list(range(len(KEEP))), 'skeleton': 0,
          'inverseBindMatrices': accessor(ibm.astype(np.float32), 5126, 'MAT4', None)}]
images, textures, materials, gmeshes = [], [], [], []


def texture(enc):
    images.append({'bufferView': view(enc[0]), 'mimeType': enc[1]})
    textures.append({'source': len(images) - 1, 'sampler': 0})
    return {'index': len(textures) - 1}


scene_nodes = [0]
for name, p, tex, nrm, alpha in meshes:
    pbr = {'metallicFactor': 0, 'roughnessFactor': 0.8}
    mat = {'name': name, 'pbrMetallicRoughness': pbr}
    if tex:
        pbr['baseColorTexture'] = texture(tex)
    elif name == 'hands':
        pbr['baseColorTexture'] = {'index': 0}
    if nrm:
        mat['normalTexture'] = texture(nrm)
    if alpha != 'OPAQUE':
        mat.update(alphaMode=alpha, doubleSided=True)
        if alpha == 'MASK':
            mat['alphaCutoff'] = 0.4
    materials.append(mat)
    idx = p['tris'].astype(np.uint16 if len(p['pos']) < 65536 else np.uint32).reshape(-1)
    attrs = {
        'POSITION': accessor(p['pos'].astype(np.float32), 5126, 'VEC3', bounds=True),
        'NORMAL': accessor(np.pad(np.round(p['nor'] * 127), ((0, 0), (0, 1))).astype(np.int8), 5120, 'VEC3', normalized=True),
        'TEXCOORD_0': accessor(np.round(np.clip(p['uv'], 0, 1) * 65535).astype(np.uint16), 5123, 'VEC2', normalized=True),
        'JOINTS_0': accessor(p['joints'].astype(np.uint8), 5121, 'VEC4'),
    }
    # Pesos em 8 bits somando exatamente 255
    w8 = np.round(p['weights'] * 255).astype(int)
    w8[:, 0] += 255 - w8.sum(1)
    attrs['WEIGHTS_0'] = accessor(w8.astype(np.uint8), 5121, 'VEC4', normalized=True)
    for key in ('NORMAL',):
        views[accessors[attrs[key]]['bufferView']]['byteStride'] = 4
    gmeshes.append({'name': name, 'primitives': [{
        'attributes': attrs, 'material': len(materials) - 1,
        'indices': accessor(idx, 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR', 34963)}]})
    nodes.append({'name': f'mesh_{name}', 'mesh': len(gmeshes) - 1, 'skin': 0})
    scene_nodes.append(len(nodes) - 1)
    print(name, len(p['pos']), 'vértices', len(p['tris']), 'triângulos')

while len(blob) % 4:
    blob.append(0)
gltf = {'asset': {'version': '2.0', 'generator': 'basslab build_avatar.py', 'copyright': 'MakeHuman assets, CC0'},
        'scene': 0, 'scenes': [{'nodes': scene_nodes}], 'nodes': nodes, 'skins': skins, 'meshes': gmeshes,
        'materials': materials, 'textures': textures, 'images': images,
        'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'accessors': accessors,
        'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
js = json.dumps(gltf, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A)
                + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
# Esqueleto em repouso, usado pelos testes de alcance e por fit_hands.fit.ts
skeleton = {name.replace('.', '_'): [(joint(name) * DM_TO_M).round(5).tolist(), (joint(name, 'tail') * DM_TO_M).round(5).tolist()]
            for name in KEEP}
(Path(__file__).parents[2] / 'src/components/avatar/__tests__/skeleton.json').write_text(json.dumps(skeleton) + '\n')
print(OUT, OUT.stat().st_size // 1024, 'KB')
