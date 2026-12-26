// Ajuste numérico da posição das mãos. Uso: npx vitest run --config tools/avatar/vitest.config.ts
// Imprime as tabelas FRETTING_FIT, PLUCKING_FIT e SLAP_FIT de src/components/avatar/handPlacement.ts.
import { it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { FrettingStep, PluckStep } from '../../src/music/handPlan';
import { NECK_BACK_Z, neckHalfWidth } from '../../src/components/avatar/bassGeometry';
import {
  BASS_POSITION, BASS_ROTATION, ELBOW_HINT, FRETTING_FIT, frettingGoal, HandGoal, PlacementFit, PLUCKING_FIT, pluckingGoal, SLAP_FIT,
} from '../../src/components/avatar/handPlacement';
import { Digit, DIGITS, HandRig, Side } from '../../src/components/avatar/handRig';
import { loadRest } from '../../src/components/avatar/__tests__/loadRest';

const rest = loadRest('rock-homem');
const bass = new Matrix4().compose(BASS_POSITION, new Quaternion().setFromEuler(BASS_ROTATION), new Vector3(1, 1, 1));
const back = bass.clone().invert();
const turn = new Quaternion().setFromEuler(BASS_ROTATION);

interface Sample { goal: (fit: PlacementFit) => HandGoal; weight: (d: Digit) => number }

function cost(side: Side, samples: Sample[], fit: PlacementFit, verbose = false): number {
  let total = 0;
  for (const s of samples) {
    const rig = new HandRig(rest, side);
    const g = s.goal(fit);
    const arm = rig.solveArm(
      {
        knuckles: g.knuckles.clone().applyMatrix4(bass),
        direction: g.direction.clone().applyQuaternion(turn),
        palm: g.palm.clone().applyQuaternion(turn),
      },
      ELBOW_HINT[side === 'L' ? 0 : 1]
    );
    const line: string[] = [];
    // Punho sem dobra exagerada
    const forearm = arm.wrist.clone().sub(arm.elbow).normalize();
    const bend = forearm.angleTo(g.direction.clone().applyQuaternion(turn));
    total += Math.max(0, bend - 0.75) ** 2 * 3;
    for (const d of DIGITS) {
      const target = g.digits[d];
      if (!target) continue;
      const err = rig.solveDigit(d, target.clone().applyMatrix4(bass), arm, 9) * 1000;
      total += Math.min(err, 60) ** 2 * 0.02 * s.weight(d);
      const [spread, base, mid] = rig.angles[d];
      line.push(`${d}:${err.toFixed(1)}(${[spread, base, mid].map((a) => Math.round(a * 57)).join('/')})`);
      if (d > 1) {
        // Dedos curvos, com a base levemente fletida
        total += 0.25 * (spread ** 2 + Math.max(0, 0.12 - base) ** 2 * 22 + Math.max(0, 0.45 - mid) ** 2 * 2 + Math.max(0, mid - 1.15) ** 2 * 6);
      }
      const joints = rig.forward(d, rig.angles[d], arm).joints.map((p) => p.clone().applyMatrix4(back));
      if (side === 'L') {
        for (const p of joints) {
          const half = neckHalfWidth(Math.max(0.27, p.x), 4);
          // Distância de cada junta ao braço do baixo: o dedo tem uns 8 mm de raio
          const dy = Math.max(0, Math.abs(p.y) - half);
          const dz = p.z > 0 ? p.z : p.z < NECK_BACK_Z ? NECK_BACK_Z - p.z : 0;
          total += Math.max(0, 0.0095 - Math.hypot(dy, dz)) ** 2 * 6e4;
        }
      } else {
        for (const p of joints) total += Math.max(0, 0.014 - p.z) ** 2 * 6e4;
      }
    }
    if (verbose) console.log(`punho ${Math.round(bend * 57)}  ${line.join(' ')}`);
  }
  if (side === 'L') {
    // Trocar de corda é trabalho dos dedos: o punho quase não sai do lugar
    const travel = (row: number, free: number, weight: number) => Math.max(0, Math.abs(fit[row][1]) - free) ** 2 * weight;
    total += samples.length * (travel(0, 0.004, 2e4) + travel(1, 0.009, 4e4) + travel(2, 0.006, 4e4) + travel(6, 0.25, 6));
    for (const row of [3, 4, 5]) total += samples.length * travel(row, 0.12, 8);
  }
  return total / samples.length;
}

function search(side: Side, samples: Sample[], start: PlacementFit, spans: number[], columns: number, ms: number): PlacementFit {
  let seed = 11;
  const uniform = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  let best = start.map((r) => [...r]);
  let bestCost = cost(side, samples, best);
  let sigma = 0.6;
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const trial = best.map((row, r) => row.map((x, c) => (c < columns && uniform() < 0.45 ? x + normal() * sigma * spans[r] * (c === 2 ? 6 : 1) : x)));
    const value = cost(side, samples, trial);
    if (value < bestCost) {
      best = trial;
      bestCost = value;
      sigma = Math.min(1, sigma * 1.25);
    } else sigma = Math.max(0.02, sigma * 0.985);
  }
  console.log(side, 'custo', bestCost.toFixed(3), JSON.stringify(best.map((r) => r.map((x) => +x.toFixed(4)))));
  cost(side, samples, best, true);
  return best;
}

const SPANS = [0.02, 0.02, 0.02, 0.3, 0.3, 0.3, 0.4];

it('mão da escala', () => {
  const samples: Sample[] = [];
  for (const position of [1, 3, 5, 9, 12]) {
    for (const stringIndex of [0, 1, 2, 3]) {
      for (const finger of [1, 4] as const) {
        const span = position < 5 ? '1-2-4' : '1-2-3-4';
        const step: FrettingStep = { finger, position, span, shift: false };
        const fret = position + (finger === 1 ? 0 : span === '1-2-4' ? 2 : 3);
        samples.push({
          goal: (fit) => frettingGoal(4, { step, stringIndex, fret, ghost: false }, [], fit),
          weight: (d) => (d === finger + 1 ? 4 : d === 1 ? 0.6 : 0.5),
        });
      }
    }
  }
  search('L', samples, FRETTING_FIT, SPANS, 3, 45000);
}, 90000);

it('mão do ataque', () => {
  const pluck = (kind: PluckStep['kind'], finger: PluckStep['finger'], stringIndex: number): PluckStep => ({
    kind, finger, stringIndex, ghost: false, thumbRest: stringIndex < 2 ? null : 0,
  });
  const fingers: Sample[] = [0, 1, 2, 3].map((s) => ({
    goal: (fit: PlacementFit) => pluckingGoal(4, pluck('finger', 'i', s), pluck('finger', 'm', s), { fingers: fit, slap: SLAP_FIT }),
    weight: () => 1.5,
  }));
  search('R', fingers, PLUCKING_FIT, SPANS, 2, 22000);
  const slap: Sample[] = [
    ...[0, 1, 2].map((s) => pluck('slap', 'p', s)), ...[2, 3].map((s) => pluck('pop', 'i', s)),
  ].map((p) => ({
    goal: (fit: PlacementFit) => pluckingGoal(4, p, null, { fingers: PLUCKING_FIT, slap: fit }),
    weight: () => 1.5,
  }));
  search('R', slap, SLAP_FIT, SPANS, 2, 18000);
}, 90000);
