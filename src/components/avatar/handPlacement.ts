import { Euler, MathUtils, Vector3 } from 'three';
import { FrettingStep, PluckStep, restingFret } from '../../music/handPlan';
import { StringCount } from '../../music/types';
import { NECK_BACK_Z, neckHalfWidth, pressX, STRING_Z, stringY } from './bassGeometry';
import { Digit, DigitAngles } from './handRig';

/** Onde cada mão e cada polpa de dedo devem estar, nas coordenadas do baixo. */

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const deg = MathUtils.degToRad;

/** Encaixe do baixo no corpo: braço subindo para a esquerda do músico. */
export const BASS_POSITION = v(-0.2, 0.135, 0.185);
export const BASS_ROTATION = new Euler(deg(-7), deg(-9), deg(25), 'YXZ');
/** Para onde os cotovelos apontam: esquerdo e direito, no espaço do tronco. */
export const ELBOW_HINT = [v(0.3, -1, -0.4), v(-1, -0.25, -0.75)] as const;

export interface FrettingCue {
  step: FrettingStep;
  stringIndex: number;
  fret: number;
  ghost?: boolean;
}

export interface HandGoal {
  knuckles: Vector3;
  direction: Vector3;
  palm: Vector3;
  /** Alvo da polpa de cada dedo; ausente = dedo solto, na curvatura de `curl` */
  digits: Partial<Record<Digit, Vector3>>;
  curl: Partial<Record<Digit, DigitAngles>>;
  /** Dedo que toca a nota: a mão se ajusta para ele alcançar */
  lead: Digit | null;
}

/**
 * Posição da mão ajustada por busca numérica (tools/avatar/fit_hands.fit.ts) para as
 * polpas alcançarem as casas com os dedos curvos. Cada linha é [base, efeito da
 * corda (0 = aguda, 1 = grave), efeito da abertura em metros].
 */
export type PlacementFit = number[][];
export const FRETTING_FIT: PlacementFit = [
  [-0.0095, 0.0039, -0.1049],
  [-0.0375, 0.0105, 0.064],
  [0.0108, 0.0061, -0.0984],
  [0.1992, 0.0784, 2.1129],
  [0.0874, 0.1694, -3.0481],
  [0.9722, 0.1359, 0.0413],
  [-0.0205, -0.0064, 1.9702],
];
export const PLUCKING_FIT: PlacementFit = [
  [-0.029, 0.0128, 0],
  [0.0177, -0.0117, 0],
  [0.0651, 0.0108, 0],
  [0.0505, -0.0634, 0],
  [-1.3647, 0.3503, 0],
  [0.2966, -0.0363, 0],
  [0.0242, -0.1455, 0],
];
export const SLAP_FIT: PlacementFit = [
  [0.1509, 0.0168, 0],
  [-0.0539, -0.0096, 0],
  [0.0431, 0.0219, 0],
  [-0.0435, 0.1077, 0],
  [-0.8696, 0.133, 0],
  [0.5202, -0.3698, 0],
  [0.7255, -0.5922, 0],
];

function evaluate(fit: PlacementFit, string: number, spread: number): number[] {
  return fit.map(([base, byString, bySpread]) => base + byString * string + bySpread * spread);
}

/** Direção da mão e, girando em torno do eixo das cordas, para onde a palma olha. */
function orientation(dx: number, dy: number, dz: number, roll: number, palmSide: Vector3) {
  const direction = v(dx, dy, dz).normalize();
  const palm = palmSide.clone().addScaledVector(direction, -palmSide.dot(direction)).normalize();
  palm.applyAxisAngle(direction, roll);
  return { direction, palm };
}

const FINGERS = [1, 2, 3, 4] as const;

/** Altura e recuo de cada dedo no ar: o mínimo sobe mais, como na mão de verdade. */
const HOVER = { 1: [0.013, 0.003], 2: [0.014, 0.006], 3: [0.016, 0.008], 4: [0.02, 0.005] } as const;
const HOVER_FOLLOW = 0.3;

/** Pose da mão da escala numa nota. `planted` = dedos de trás que seguem apertados. */
export function frettingGoal(
  count: StringCount,
  cue: FrettingCue | null,
  planted: number[] = [],
  fit = FRETTING_FIT
): HandGoal {
  const step: FrettingStep = cue?.step ?? { finger: 0, position: 3, span: '1-2-4', shift: false };
  const string = cue ? cue.stringIndex : 1;

  const tips = FINGERS.map((finger) => {
    const active = finger === step.finger && cue !== null;
    let x = pressX(restingFret(step.position, step.span, finger));
    if (finger === 3 && step.span === '1-2-4') x += 0.016;
    if (active) x = pressX(cue.fret);
    const y = stringY(string, x, count);
    if (active) return v(x, y, cue.ghost ? STRING_Z + 0.001 : 0.0032);
    if (planted.includes(finger)) return v(x, y, 0.0034);
    // Abafando a corda solta, os dedos deitam sobre ela
    if (cue?.ghost && cue.fret === 0) return v(x, y - 0.002, STRING_Z + 0.001);
    // Dedo no ar pertence à mão, não à corda: acompanha só um pouco a troca de corda
    const middle = stringY((count - 1) / 2, x, count);
    const [height, back] = HOVER[finger];
    return v(x, middle + (y - middle) * HOVER_FOLLOW - back, height);
  });
  // Dois dedos na mesma casa: o que não toca abre espaço
  if (step.finger > 0) {
    const target = tips[step.finger - 1];
    tips.forEach((tip, i) => {
      if (i + 1 === step.finger) return;
      if (Math.abs(tip.x - target.x) < 0.014 && Math.abs(tip.y - target.y) < 0.012) {
        tip.x = target.x + (i + 1 < step.finger ? 0.017 : -0.017);
      }
    });
  }

  const center = tips.reduce((sum, t) => sum + t.x, 0) / 4;
  const half = neckHalfWidth(center, count);
  const top = stringY(count - 1, center, count);
  const rise = (stringY(string, center, count) - top) / 0.04;
  const spread = tips[0].x - tips[3].x;
  const [kx, ky, kz, dx, dy, dz, roll] = evaluate(fit, rise, spread);
  return {
    knuckles: v(center + kx, -half + ky, kz),
    ...orientation(dx, dy, dz, roll, v(0, 0.76, -0.65)),
    digits: {
      1: v(tips[1].x - 0.004, -0.004, NECK_BACK_Z - 0.003),
      2: tips[0],
      3: tips[1],
      4: tips[2],
      5: tips[3],
    },
    curl: {},
    lead: step.finger > 0 && cue ? ((step.finger + 1) as Digit) : null,
  };
}

/** Entre os dois captadores, onde o indicador e o médio atacam. */
const PLUCK_X = 0.1;
/** Fim do braço, onde o polegar bate no slap. */
const SLAP_X = 0.262;

export function isSlapPose(pluck: PluckStep | null, next: PluckStep | null): boolean {
  const slaps = (p: PluckStep | null) => p?.kind === 'slap' || p?.kind === 'pop';
  return slaps(pluck) || (pluck?.kind === 'legato' && slaps(next));
}

export function pluckingGoal(
  count: StringCount,
  pluck: PluckStep | null,
  next: PluckStep | null,
  fits = { fingers: PLUCKING_FIT, slap: SLAP_FIT }
): HandGoal {
  const string = pluck?.stringIndex ?? 0;
  if (isSlapPose(pluck, next)) {
    const popping = pluck?.kind === 'pop';
    // Polegar e indicador ficam a duas cordas um do outro, a abertura da oitava
    const thumbString = popping ? Math.max(0, string - 2) : string;
    const popString = popping ? string : Math.min(count - 1, string + 2);
    const y = stringY(thumbString, SLAP_X, count);
    const hookX = SLAP_X - 0.052;
    const [kx, ky, kz, dx, dy, dz, roll] = evaluate(fits.slap, y / 0.03, 0);
    return {
      knuckles: v(kx, ky + y * 0.5, kz),
      ...orientation(dx, dy, dz, roll, v(0, 0, -1)),
      digits: {
        1: v(SLAP_X, y, STRING_Z + 0.02),
        2: v(hookX, stringY(popString, hookX, count) - 0.006, STRING_Z + 0.001),
      },
      curl: { 3: [0, deg(50), deg(78)], 4: [0, deg(58), deg(84)], 5: [0, deg(60), deg(80)] },
      lead: popping ? 2 : 1,
    };
  }

  // Polpa armada logo antes da corda, do lado agudo
  const tip = (finger: 'i' | 'm') => {
    const x = PLUCK_X + (finger === 'i' ? 0.01 : -0.012);
    return v(x, stringY(string, x, count) - 0.0065, 0.0025);
  };
  const y = stringY(string, PLUCK_X, count);
  const [kx, ky, kz, dx, dy, dz, roll] = evaluate(fits.fingers, y / 0.03, 0);
  const rest = pluck?.thumbRest ?? null;
  const thumbX = 0.151;
  return {
    knuckles: v(PLUCK_X + kx, y + ky, kz),
    ...orientation(dx, dy, dz, roll, v(0, 0, -1)),
    digits: {
      1: rest === null
        ? v(thumbX, stringY(0, thumbX, count) + 0.0125, 0.003)
        : v(thumbX, stringY(rest, thumbX, count) + 0.003, 0.006),
      2: tip('i'),
      3: tip('m'),
    },
    curl: { 4: [0, deg(34), deg(46)], 5: [deg(-4), deg(30), deg(42)] },
    lead: pluck?.finger === 'm' ? 3 : pluck?.finger === 'i' ? 2 : null,
  };
}
