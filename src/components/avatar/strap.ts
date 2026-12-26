import * as THREE from 'three';

const HALF_WIDTH = 0.024;
const LIFT = 0.01;

/**
 * Correia do chifre do baixo até as costas, passando pelo ombro esquerdo.
 * Assenta sobre a camiseta por raios, então acompanha o modelo que for usado.
 */
export function createStrap(clothes: THREE.Mesh, horn: THREE.Vector3): THREE.Mesh {
  const ray = new THREE.Raycaster();
  const hit = (origin: THREE.Vector3, direction: THREE.Vector3): THREE.Vector3 | null => {
    ray.set(origin, direction);
    const found = ray.intersectObject(clothes, false)[0];
    // Folga para fora do pano: no ombro ele é quase paralelo ao raio
    return found ? found.point.addScaledVector(direction, -LIFT / 2).addScaledVector(found.face!.normal, LIFT) : null;
  };
  const shoulderX = 0.088;
  const shoulderY = 0.6;
  const forward = new THREE.Vector3(0, 0, 1);
  const rows: THREE.Vector3[][] = [];
  const addRow = (x: number, cast: (x: number) => THREE.Vector3 | null) => {
    // Cinco pontos por fileira, para a dobra da roupa não furar a correia
    const row = [-1, -0.5, 0, 0.5, 1].map((k) => cast(x + k * HALF_WIDTH));
    if (row.every((p) => p !== null)) rows.push(row);
  };

  // Sai do botão do chifre, na frente do peito
  rows.push([-1, -0.5, 0, 0.5, 1].map((k) => new THREE.Vector3(horn.x + k * 0.012, horn.y - 0.01, horn.z)));
  for (let i = 1; i <= 18; i++) {
    const k = i / 18;
    const y = horn.y + 0.03 + (shoulderY - 0.03 - horn.y) * k;
    addRow(horn.x + (shoulderX - horn.x) * k, (x) => hit(new THREE.Vector3(x, y, 1), forward.clone().negate()));
  }
  for (const z of [0.06, 0.045, 0.03, 0.015, 0, -0.015, -0.03, -0.045]) {
    if (rows[rows.length - 1][0].z <= z) continue;
    addRow(shoulderX, (x) => hit(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0)));
  }
  for (let i = 0; i <= 16; i++) {
    const k = i / 16;
    const y = shoulderY - 0.02 - 0.34 * k;
    addRow(shoulderX - 0.22 * k, (x) => hit(new THREE.Vector3(x, y, -1), forward));
  }

  // Lapela e gola fazem degrau: a correia passa por cima, sem afundar atrás delas
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 1; i < 18 && i + 1 < rows.length; i++) {
      rows[i].forEach((p, k) => (p.z = Math.max(p.z, (rows[i - 1][k].z + rows[i + 1][k].z) / 2)));
    }
  }

  const positions: number[] = [];
  const index: number[] = [];
  rows.forEach((row, i) => {
    row.forEach((point, k) => {
      positions.push(...point.toArray());
      if (i > 0 && k > 0) {
        const p = i * 5 + k;
        index.push(p - 6, p - 5, p - 1, p - 1, p - 5, p);
      }
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const strap = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: '#6b3a1e', roughness: 0.6, side: THREE.DoubleSide })
  );
  strap.castShadow = strap.receiveShadow = true;
  return strap;
}
