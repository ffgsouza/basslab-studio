import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Cinemática de um braço com mão. Os ossos do modelo têm rotação identidade na
 * pose original, então cada rotação aqui é a do osso no espaço do tronco.
 */

export type Side = 'L' | 'R';

export interface BoneRest {
  head: Vector3;
  tail: Vector3;
}
export type RestPose = Record<string, BoneRest>;
export type BoneRotations = Map<string, Quaternion>;

/** Polegar = 1, indicador = 2, médio = 3, anular = 4, mínimo = 5 (nomes do modelo). */
export type Digit = 1 | 2 | 3 | 4 | 5;
export const DIGITS: Digit[] = [1, 2, 3, 4, 5];

/** Ângulos: abertura lateral, flexão da base e flexão da falange média. */
export type DigitAngles = [number, number, number];

interface DigitRest {
  bones: [string, string, string];
  heads: [Vector3, Vector3, Vector3];
  /** Polpa do dedo, que é o que toca a corda */
  pad: Vector3;
  flexAxis: Vector3;
  spreadAxis: Vector3;
  limits: [[number, number], [number, number], [number, number]];
  relaxed: DigitAngles;
}

/** A falange distal acompanha a média, como no tendão real. */
const DISTAL_COUPLING = 0.62;
const PAD_BACK = 0.009;
const PAD_DEPTH = 0.0055;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Erro a partir do qual a solução está presa, e não só no fim do alcance. */
const STUCK = 0.012;
const RESTARTS: DigitAngles[] = [[0, 0, rad(30)], [rad(35), 0, rad(20)], [rad(-35), 0, rad(20)], [0, rad(-40), rad(20)]];

/** Rotação que leva o par de eixos (a1, b1) ao par (a2, b2). */
function alignFrames(a1: Vector3, b1: Vector3, a2: Vector3, b2: Vector3): Quaternion {
  const frame = (a: Vector3, b: Vector3) => {
    const x = a.clone().normalize();
    const z = x.clone().cross(b).normalize();
    return new Matrix4().makeBasis(x, z.clone().cross(x), z);
  };
  return new Quaternion().setFromRotationMatrix(frame(a2, b2).multiply(frame(a1, b1).transpose()));
}

export interface HandPose {
  /** Centro da linha das articulações da base dos dedos */
  knuckles: Vector3;
  /** Direção do punho para os dedos */
  direction: Vector3;
  /** Direção para onde a palma olha */
  palm: Vector3;
}

export interface ArmSolution {
  rotations: BoneRotations;
  elbow: Vector3;
  wrist: Vector3;
  hand: Quaternion;
}

export class HandRig {
  readonly digits: Record<Digit, DigitRest>;
  private readonly name: (bone: string) => string;
  private readonly wrist: Vector3;
  private readonly middleKnuckle: Vector3;
  private readonly direction: Vector3;
  private readonly palm: Vector3;
  private readonly shoulder: Vector3;
  private readonly elbow: Vector3;
  /** Última solução de cada dedo: ponto de partida do próximo quadro */
  readonly angles: Record<Digit, DigitAngles>;

  constructor(rest: RestPose, side: Side) {
    this.name = (bone) => `${bone}_${side}`;
    const head = (bone: string) => rest[this.name(bone)].head;
    this.wrist = head('wrist');
    this.shoulder = head('upperarm01');
    this.elbow = head('lowerarm01');
    this.middleKnuckle = head('finger3-1').clone().add(head('finger4-1')).multiplyScalar(0.5);
    this.direction = this.middleKnuckle.clone().sub(this.wrist).normalize();
    const radial = head('finger2-1').clone().sub(head('finger5-1'));
    radial.addScaledVector(this.direction, -radial.dot(this.direction)).normalize();
    this.palm =
      side === 'L' ? this.direction.clone().cross(radial) : radial.clone().cross(this.direction);

    const build = (digit: Digit): DigitRest => {
      const bones = [1, 2, 3].map((j) => this.name(`finger${digit}-${j}`)) as [string, string, string];
      const heads = bones.map((b) => rest[b].head) as [Vector3, Vector3, Vector3];
      const tail = rest[bones[2]].tail;
      const along = tail.clone().sub(heads[0]).normalize();
      // O polegar fecha contra os outros dedos, não na direção da palma
      const inward =
        digit === 1 ? this.palm.clone().multiplyScalar(0.55).addScaledVector(radial, -0.85) : this.palm.clone();
      const flexAxis = along.clone().cross(inward).normalize();
      const spreadAxis = flexAxis.clone().cross(along).normalize();
      const last = tail.clone().sub(heads[2]).normalize();
      const under = flexAxis.clone().cross(last).normalize();
      return {
        bones,
        heads,
        pad: tail.clone().addScaledVector(last, -PAD_BACK).addScaledVector(under, PAD_DEPTH),
        flexAxis,
        spreadAxis,
        limits:
          digit === 1
            ? [[rad(-60), rad(60)], [rad(-60), rad(50)], [rad(-20), rad(60)]]
            : [[rad(-24), rad(24)], [rad(-28), rad(88)], [rad(2), rad(108)]],
        relaxed: digit === 1 ? [0, rad(5), rad(12)] : [0, rad(28), rad(36)],
      };
    };
    this.digits = { 1: build(1), 2: build(2), 3: build(3), 4: build(4), 5: build(5) };
    this.angles = {
      1: [...this.digits[1].relaxed],
      2: [...this.digits[2].relaxed],
      3: [...this.digits[3].relaxed],
      4: [...this.digits[4].relaxed],
      5: [...this.digits[5].relaxed],
    };
  }

  /** Coloca a mão na pose pedida e dobra o braço para alcançá-la. */
  solveArm(pose: HandPose, elbowHint: Vector3): ArmSolution {
    const hand = alignFrames(this.direction, this.palm, pose.direction, pose.palm);
    const wrist = pose.knuckles.clone().sub(this.middleKnuckle.clone().sub(this.wrist).applyQuaternion(hand));

    const upperRest = this.elbow.clone().sub(this.shoulder);
    const lowerRest = this.wrist.clone().sub(this.elbow);
    const upper = upperRest.length();
    const lower = lowerRest.length();
    const reach = wrist.clone().sub(this.shoulder);
    const distance = Math.min(Math.max(reach.length(), Math.abs(upper - lower) + 1e-3), upper + lower - 1e-3);
    const along = reach.normalize();
    const cos = (upper * upper + distance * distance - lower * lower) / (2 * upper * distance);
    const pole = elbowHint.clone().addScaledVector(along, -elbowHint.dot(along)).normalize();
    const elbow = this.shoulder
      .clone()
      .addScaledVector(along, upper * cos)
      .addScaledVector(pole, upper * Math.sqrt(Math.max(0, 1 - cos * cos)));

    const upperDir = elbow.clone().sub(this.shoulder);
    const lowerDir = wrist.clone().sub(elbow);
    const hingeRest = upperRest.clone().cross(lowerRest);
    const hinge = upperDir.clone().cross(lowerDir);
    const upperArm = alignFrames(upperRest, hingeRest, upperDir, hinge);
    const forearm = alignFrames(lowerRest, hingeRest, lowerDir, hinge);

    // A pronação se distribui pelo antebraço, em vez de torcer só o punho
    const relative = forearm.clone().invert().multiply(hand);
    const axis = lowerRest.clone().normalize();
    const projection = axis.dot(new Vector3(relative.x, relative.y, relative.z));
    let twist = 2 * Math.atan2(projection, relative.w);
    if (twist > Math.PI) twist -= 2 * Math.PI;
    if (twist < -Math.PI) twist += 2 * Math.PI;
    const twisted = (part: number) => forearm.clone().multiply(new Quaternion().setFromAxisAngle(axis, twist * part));

    const rotations: BoneRotations = new Map();
    rotations.set(this.name('upperarm01'), upperArm);
    rotations.set(this.name('lowerarm01'), twisted(0.2));
    rotations.set(this.name('lowerarm02'), twisted(0.65));
    rotations.set(this.name('wrist'), hand);
    for (let i = 1; i <= 4; i++) rotations.set(this.name(`metacarpal${i}`), hand);
    return { rotations, elbow, wrist, hand };
  }

  /**
   * Quanto a mão inteira precisa ceder para o dedo que toca chegar ao alvo, como
   * quem ajusta o punho para alcançar uma corda distante.
   */
  reachOffset(pose: HandPose, elbowHint: Vector3, lead: Digit | null, target: Vector3 | undefined): Vector3 {
    const offset = new Vector3();
    if (lead === null || !target) return offset;
    const angles: DigitAngles = [...this.angles[lead]];
    for (let i = 0; i < 4; i++) {
      const arm = this.solveArm({ ...pose, knuckles: pose.knuckles.clone().add(offset) }, elbowHint);
      if (this.solveDigit(lead, target, arm) < 5e-4) break;
      offset.add(target).sub(this.forward(lead, this.angles[lead], arm).pad);
    }
    // Só mede: quem dobra o dedo de verdade é a solução final
    this.angles[lead] = angles;
    return offset;
  }

  /** Rotação das três falanges e posição da polpa para um conjunto de ângulos. */
  forward(digit: Digit, angles: DigitAngles, arm: Pick<ArmSolution, 'wrist' | 'hand'>) {
    const d = this.digits[digit];
    const turn = (angle: number) => new Quaternion().setFromAxisAngle(d.flexAxis, angle);
    const q1 = arm.hand
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(d.spreadAxis, angles[0]))
      .multiply(turn(angles[1]));
    const q2 = q1.clone().multiply(turn(angles[2]));
    const q3 = q2.clone().multiply(turn(angles[2] * DISTAL_COUPLING));
    const p1 = d.heads[0].clone().sub(this.wrist).applyQuaternion(arm.hand).add(arm.wrist);
    const p2 = d.heads[1].clone().sub(d.heads[0]).applyQuaternion(q1).add(p1);
    const p3 = d.heads[2].clone().sub(d.heads[1]).applyQuaternion(q2).add(p2);
    const pad = d.pad.clone().sub(d.heads[2]).applyQuaternion(q3).add(p3);
    return { rotations: [q1, q2, q3] as const, joints: [p1, p2, p3] as const, pad };
  }

  /** Dobra o dedo até a polpa chegar ao alvo. Devolve o erro em metros. */
  solveDigit(digit: Digit, target: Vector3, arm: ArmSolution, iterations = 7): number {
    let best = this.descend(this.angles[digit], digit, target, arm, iterations);
    let angles = this.angles[digit];
    // Preso no limite de uma junta, longe do alvo: recomeça de outra postura
    if (best > STUCK) {
      for (const seed of RESTARTS) {
        const attempt: DigitAngles = [...seed];
        const miss = this.descend(attempt, digit, target, arm, 14);
        if (miss < best - 0.002) [best, angles] = [miss, attempt];
      }
      this.angles[digit] = angles;
    }
    this.forward(digit, angles, arm).rotations.forEach((q, j) => arm.rotations.set(this.digits[digit].bones[j], q));
    return best;
  }

  /** Gauss-Newton amortecido, com os limites das articulações. Altera `angles`. */
  private descend(angles: DigitAngles, digit: Digit, target: Vector3, arm: ArmSolution, iterations: number): number {
    const d = this.digits[digit];
    const step = 1e-3;
    const regular = 2e-7;
    for (let it = 0; it < iterations; it++) {
      const pad = this.forward(digit, angles, arm).pad;
      const residual = target.clone().sub(pad);
      if (residual.length() < 2e-4) break;
      const columns = [0, 1, 2].map((k) => {
        const moved: DigitAngles = [...angles];
        moved[k] += step;
        return this.forward(digit, moved, arm).pad.sub(pad).divideScalar(step);
      });
      const a = (r: number, c: number) => columns[r].dot(columns[c]) + (r === c ? 1e-6 + regular : 0);
      const b = columns.map((c, k) => c.dot(residual) + regular * (d.relaxed[k] - angles[k]));
      const normal = new Matrix4().set(
        a(0, 0), a(0, 1), a(0, 2), 0, a(1, 0), a(1, 1), a(1, 2), 0, a(2, 0), a(2, 1), a(2, 2), 0, 0, 0, 0, 1
      );
      const delta = new Vector3(b[0], b[1], b[2]).applyMatrix4(normal.invert());
      [delta.x, delta.y, delta.z].forEach((change, k) => {
        const [min, max] = d.limits[k];
        angles[k] = Math.min(max, Math.max(min, angles[k] + Math.min(0.5, Math.max(-0.5, change))));
      });
    }
    return this.forward(digit, angles, arm).pad.distanceTo(target);
  }

  /** Aproxima o dedo de uma curvatura livre, para os que não têm alvo. */
  relaxDigit(digit: Digit, goal: DigitAngles, arm: ArmSolution, amount: number) {
    const angles = this.angles[digit];
    goal.forEach((g, k) => (angles[k] += (g - angles[k]) * amount));
    this.forward(digit, angles, arm).rotations.forEach((q, j) => arm.rotations.set(this.digits[digit].bones[j], q));
  }
}
