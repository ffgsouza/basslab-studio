import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BassTuning } from '../../music/types';
import { FRET_COUNT, fretX, NECK_BACK_Z, neckHalfWidth, SCALE_LENGTH, STRING_Z, stringY } from './bassGeometry';

const BODY_FRONT_Z = -0.006;
const BODY_THICKNESS = 0.04;
const HEAD_LENGTH = 0.19;
const DOT_FRETS = [3, 5, 7, 9, 15, 17, 19];

/** Contorno do corpo (x, y), sentido horário, passado por uma curva suave. */
const BODY_OUTLINE: Array<[number, number]> = [
  [-0.125, 0.0], [-0.118, 0.085], [-0.07, 0.145], [0.0, 0.158], [0.07, 0.132], [0.125, 0.108],
  [0.19, 0.116], [0.262, 0.147], [0.335, 0.152], [0.368, 0.128], [0.345, 0.1], [0.292, 0.07],
  [0.268, 0.04], [0.268, -0.04], [0.285, -0.066], [0.318, -0.094], [0.312, -0.126], [0.262, -0.14],
  [0.195, -0.126], [0.135, -0.112], [0.075, -0.134], [0.0, -0.168], [-0.072, -0.156], [-0.118, -0.09],
];

/** Escudo: acompanha a metade aguda do corpo. */
const GUARD_OUTLINE: Array<[number, number]> = [
  [0.262, 0.036], [0.262, -0.05], [0.29, -0.088], [0.282, -0.112], [0.24, -0.122], [0.185, -0.108],
  [0.13, -0.094], [0.075, -0.112], [0.028, -0.128], [-0.01, -0.108], [0.0, -0.062], [0.04, -0.046],
  [0.09, -0.044], [0.12, 0.0], [0.14, 0.052], [0.19, 0.066], [0.235, 0.058],
];

function smoothShape(points: Array<[number, number]>): THREE.Shape {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    'centripetal'
  );
  return new THREE.Shape(curve.getPoints(140).map((p) => new THREE.Vector2(p.x, p.y)));
}

/** Laqueado sunburst pintado em cor de vértice: claro no centro, escuro na borda. */
function paintBurst(geometry: THREE.BufferGeometry, outline: THREE.Vector2[], finish: string) {
  const pos = geometry.attributes.position;
  const inner = new THREE.Color(finish);
  const edge = inner.clone().multiplyScalar(0.12);
  const color = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const p = new THREE.Vector2(pos.getX(i), pos.getY(i));
    const d = Math.min(...outline.map((o) => o.distanceTo(p)));
    color.lerpColors(edge, inner, THREE.MathUtils.smoothstep(d, 0.005, 0.07));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Tampo com malha interna, para o degradê não depender só da borda. */
function bodyFace(shape: THREE.Shape): THREE.BufferGeometry {
  const outline = shape.getPoints();
  const center = new THREE.Vector2(0.08, 0);
  const rings = 8;
  const positions: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const k = r / rings;
    for (const p of outline) positions.push(center.x + (p.x - center.x) * k, center.y + (p.y - center.y) * k, 0);
  }
  const n = outline.length;
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = r * n + i;
      const b = r * n + j;
      index.push(a, b + n, a + n, a, b, b + n);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function woodTexture(base: string, grain: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 64);
  ctx.strokeStyle = grain;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    ctx.globalAlpha = 0.08 + random() * 0.22;
    ctx.lineWidth = 0.4 + random();
    const y = random() * 64;
    ctx.beginPath();
    ctx.moveTo(random() * 400, y);
    ctx.lineTo(random() * 200 + 300, y + random() * 3 - 1.5);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export interface BassString {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  color: THREE.Color;
}

export interface BassModel {
  group: THREE.Group;
  strings: BassString[];
}

export const DEFAULT_FINISH = '#ab1b16';

export function createBass(tuning: BassTuning, finish = DEFAULT_FINISH): BassModel {
  const group = new THREE.Group();
  const count = tuning.stringCount;
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const lacquer = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.18, envMapIntensity: 0.3,
  });
  const chrome = new THREE.MeshStandardMaterial({ color: '#d8d6d2', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.6 });
  const black = new THREE.MeshStandardMaterial({ color: '#101114', roughness: 0.45 });
  const guard = new THREE.MeshPhysicalMaterial({ color: '#e2d8c4', roughness: 0.4, clearcoat: 0.5 });
  const maple = new THREE.MeshPhysicalMaterial({
    map: woodTexture('#c98f4e', '#8a5524'), roughness: 0.45, clearcoat: 0.4,
  });
  const rosewood = new THREE.MeshStandardMaterial({ map: woodTexture('#4a2c1c', '#1d0f08'), roughness: 0.7 });
  const pearl = new THREE.MeshStandardMaterial({ color: '#f2ede2', roughness: 0.3 });

  // --- Corpo ---
  const shape = smoothShape(BODY_OUTLINE);
  const bevel = 0.007;
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: BODY_THICKNESS - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, bevelOffset: -bevel,
  });
  const outline = shape.getPoints();
  paintBurst(body, outline, finish);
  add(body, lacquer, 0, 0, BODY_FRONT_Z - BODY_THICKNESS + bevel);
  const face = bodyFace(new THREE.Shape(outline.map((p) => {
    const c = new THREE.Vector2(0.08, 0);
    return p.clone().sub(c).multiplyScalar(0.955).add(c);
  })));
  paintBurst(face, outline, finish);
  add(face, lacquer, 0, 0, BODY_FRONT_Z + 0.0004);
  add(
    new THREE.ExtrudeGeometry(smoothShape(GUARD_OUTLINE), {
      depth: 0.0012, bevelSize: 0.0008, bevelThickness: 0.0006, bevelSegments: 2,
    }),
    guard, 0, 0, BODY_FRONT_Z + 0.0006
  );

  // --- Braço: perfil arredondado atrás, largura crescendo para o corpo ---
  const neckStart = fretX(FRET_COUNT) - 0.012;
  const neckGeometry = (from: number, to: number, front: number, back: number, round: boolean) => {
    const segments = 24;
    const around = 14;
    const positions: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const x = from + ((to - from) * i) / segments;
      const w = neckHalfWidth(x, count);
      for (let a = 0; a <= around; a++) {
        const t = (Math.PI * a) / around;
        const y = Math.cos(t) * w;
        const z = round ? front + (back - front) * Math.sin(t) ** 0.75 : a === 0 || a === around ? back : front;
        positions.push(x, y, z);
        uvs.push(x * 2.5, a / around);
      }
    }
    for (let i = 0; i < segments; i++) {
      for (let a = 0; a < around; a++) {
        const p = i * (around + 1) + a;
        const q = p + around + 1;
        if (round) index.push(p, q, p + 1, q, q + 1, p + 1);
        else index.push(p, p + 1, q, q, p + 1, q + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  add(neckGeometry(neckStart, SCALE_LENGTH + 0.004, -0.0055, NECK_BACK_Z, true), maple);
  add(neckGeometry(neckStart, SCALE_LENGTH, 0, -0.0056, false), rosewood);

  for (let fret = 1; fret <= FRET_COUNT; fret++) {
    const x = fretX(fret);
    const wire = new THREE.CapsuleGeometry(0.0011, neckHalfWidth(x, count) * 2 - 0.003, 3, 8);
    add(wire, chrome, x, 0, 0.0003);
  }
  const dot = new THREE.CircleGeometry(0.0033, 20);
  for (const fret of DOT_FRETS) add(dot, pearl, (fretX(fret) + fretX(fret - 1)) / 2, 0, 0.0002);
  for (const side of [-1, 1]) {
    const x = (fretX(12) + fretX(11)) / 2;
    add(dot, pearl, x, side * neckHalfWidth(x, count) * 0.5, 0.0002);
  }
  const nutHalf = neckHalfWidth(SCALE_LENGTH, count);
  add(new THREE.BoxGeometry(0.004, nutHalf * 2, 0.0085), pearl, SCALE_LENGTH + 0.002, 0, 0.0005);

  // --- Mão do baixo e tarraxas ---
  const L = SCALE_LENGTH;
  const headShape = smoothShape([
    [L + 0.002, -nutHalf], [L + 0.03, -nutHalf - 0.008], [L + 0.1, -nutHalf - 0.012], [L + 0.165, -nutHalf - 0.004],
    [L + HEAD_LENGTH, 0.012], [L + HEAD_LENGTH - 0.012, nutHalf + 0.03], [L + 0.13, nutHalf + 0.032],
    [L + 0.05, nutHalf + 0.018], [L + 0.018, nutHalf + 0.006], [L + 0.002, nutHalf],
  ]);
  add(
    new THREE.ExtrudeGeometry(headShape, { depth: 0.011, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 3 }),
    maple, 0, 0, -0.0175
  );
  const pegs = tuning.strings.map((_, i) => ({
    x: L + 0.034 + i * (0.125 / (count - 1)),
    y: nutHalf + 0.004 - i * (0.012 / count) - (i / count) * 0.006,
  }));
  for (const peg of pegs) {
    const post = add(new THREE.CylinderGeometry(0.0055, 0.0062, 0.014, 18), chrome, peg.x, peg.y, 0.0005);
    post.rotation.x = Math.PI / 2;
    const plate = add(new THREE.CylinderGeometry(0.009, 0.009, 0.0015, 20), chrome, peg.x, peg.y, -0.0046);
    plate.rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.0028, 0.0028, 0.04, 10), chrome, peg.x, peg.y + 0.03, -0.018);
    const key = add(new THREE.SphereGeometry(0.0105, 18, 12), chrome, peg.x, peg.y + 0.053, -0.018);
    key.scale.set(1, 1, 0.32);
  }

  // --- Ponte, captadores e botões ---
  const bridgeHalf = stringY(0, 0, count) + 0.012;
  add(new THREE.BoxGeometry(0.052, bridgeHalf * 2, 0.003), chrome, -0.012, 0, BODY_FRONT_Z + 0.002);
  add(new THREE.BoxGeometry(0.004, bridgeHalf * 2, 0.013), chrome, -0.036, 0, BODY_FRONT_Z + 0.007);
  for (const x of [0.058, 0.15]) {
    const half = stringY(0, x, count) + 0.011;
    const pickup = new THREE.Shape();
    const r = 0.005;
    pickup.moveTo(-0.0115 + r, -half);
    pickup.lineTo(0.0115 - r, -half);
    pickup.quadraticCurveTo(0.0115, -half, 0.0115, -half + r);
    pickup.lineTo(0.0115, half - r);
    pickup.quadraticCurveTo(0.0115, half, 0.0115 - r, half);
    pickup.lineTo(-0.0115 + r, half);
    pickup.quadraticCurveTo(-0.0115, half, -0.0115, half - r);
    pickup.lineTo(-0.0115, -half + r);
    pickup.quadraticCurveTo(-0.0115, -half, -0.0115 + r, -half);
    add(
      new THREE.ExtrudeGeometry(pickup, { depth: 0.006, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 2 }),
      black, x, 0, BODY_FRONT_Z
    );
    for (let i = 0; i < count; i++) {
      for (const dy of [-0.004, 0.004]) {
        const pole = add(
          new THREE.CylinderGeometry(0.0019, 0.0019, 0.001, 12), chrome, x, stringY(i, x, count) + dy, BODY_FRONT_Z + 0.0072
        );
        pole.rotation.x = Math.PI / 2;
      }
    }
  }
  for (const [x, y] of [[0.02, -0.09], [-0.028, -0.112], [-0.07, -0.108]]) {
    const knob = add(new THREE.CylinderGeometry(0.0085, 0.0095, 0.014, 28), black, x, y, BODY_FRONT_Z + 0.008);
    knob.rotation.x = Math.PI / 2;
  }

  // --- Cordas: fio cilíndrico com a cor que cada corda tem no resto do app ---
  const strings = tuning.strings.map((spec, i) => {
    const radius = 0.00075 + (count - 1 - i) * 0.00028;
    const color = new THREE.Color(spec.color);
    const material = new THREE.MeshStandardMaterial({
      color: color.clone().lerp(new THREE.Color('#ffffff'), 0.12), metalness: 0.45, roughness: 0.3,
      emissive: color, emissiveIntensity: 0.18,
    });
    const saddle = add(
      new THREE.BoxGeometry(0.014, 0.0095, 0.008), chrome, -0.006, stringY(i, 0, count), BODY_FRONT_Z + 0.006
    );
    saddle.castShadow = false;
    const segments = 48;
    const points = Array.from({ length: segments + 1 }, (_, k) => {
      const x = (SCALE_LENGTH * k) / segments;
      return new THREE.Vector3(x, stringY(i, x, count), STRING_Z + 0.0008 * (1 - x / SCALE_LENGTH));
    });
    points.unshift(new THREE.Vector3(-0.034, stringY(i, 0, count), BODY_FRONT_Z + 0.008));
    points.push(new THREE.Vector3(pegs[i].x, pegs[i].y - 0.005, 0.0015));
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let k = 1; k < points.length; k++) path.add(new THREE.LineCurve3(points[k - 1], points[k]));
    const mesh = add(new THREE.TubeGeometry(path, 160, radius, 7), material);
    return { mesh, material, color };
  });

  mergeStatic(group, new Set(strings.map((s) => s.mesh)));
  return { group, strings };
}

/**
 * Junta as peças fixas de mesmo material em uma malha só. São mais de cem peças
 * (trastes, tarraxas, polos), e cada uma custaria uma chamada por câmera.
 */
function mergeStatic(group: THREE.Group, keep: Set<THREE.Mesh>) {
  const byMaterial = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of group.children as THREE.Mesh[]) {
    if (keep.has(child)) continue;
    const material = child.material as THREE.Material;
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), child]);
  }
  for (const [material, meshes] of byMaterial) {
    const used = material instanceof THREE.MeshStandardMaterial && material.map ? ['position', 'normal', 'uv'] : ['position', 'normal'];
    if ((material as THREE.MeshStandardMaterial).vertexColors) used.push('color');
    const parts = meshes.map((mesh) => {
      mesh.updateMatrix();
      const part = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(part.attributes)) if (!used.includes(name)) part.deleteAttribute(name);
      return part.applyMatrix4(mesh.matrix);
    });
    const merged = new THREE.Mesh(mergeGeometries(parts), material);
    merged.castShadow = merged.receiveShadow = true;
    for (const mesh of meshes) {
      group.remove(mesh);
      mesh.geometry.dispose();
    }
    parts.forEach((part) => part.dispose());
    group.add(merged);
  }
}
