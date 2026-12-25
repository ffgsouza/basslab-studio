import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { FrettingStep, PluckStep } from '../../../music/handPlan';
import { StringCount } from '../../../music/types';
import { stageLayout } from '../BassistStage';
import { BASS_POSITION, BASS_ROTATION, ELBOW_HINT, frettingGoal, HandGoal, pluckingGoal } from '../handPlacement';
import { Digit, HandRig } from '../handRig';
import { loadRest } from './loadRest';

const rest = loadRest();
const turn = new Quaternion().setFromEuler(BASS_ROTATION);
const bass = new Matrix4().compose(BASS_POSITION, turn, new Vector3(1, 1, 1));

/** Distância, em milímetros, entre a polpa e o ponto que ela deveria tocar. */
function missMm(side: 'L' | 'R', goal: HandGoal, digit: Digit): number {
  const rig = new HandRig(rest, side);
  const target = goal.digits[digit]!.clone().applyMatrix4(bass);
  const lead = goal.lead === null ? undefined : goal.digits[goal.lead]!.clone().applyMatrix4(bass);
  const arm = rig.solveReach(
    {
      knuckles: goal.knuckles.clone().applyMatrix4(bass),
      direction: goal.direction.clone().applyQuaternion(turn),
      palm: goal.palm.clone().applyQuaternion(turn),
    },
    ELBOW_HINT[side === 'L' ? 0 : 1],
    goal.lead,
    lead
  );
  return rig.solveDigit(digit, target, arm, 20) * 1000;
}

const COUNTS: StringCount[] = [4, 5, 6];

describe('mão da escala do baixista', () => {
  it.each(COUNTS)('o dedo indicado alcança a casa em %i cordas', (count) => {
    const misses: string[] = [];
    for (let position = 1; position <= 17; position++) {
      const span = position < 5 ? '1-2-4' : '1-2-3-4';
      const offsets = span === '1-2-4' ? { 1: 0, 2: 1, 4: 2 } : { 1: 0, 2: 1, 3: 2, 4: 3 };
      for (let stringIndex = 0; stringIndex < count; stringIndex++) {
        for (const [finger, offset] of Object.entries(offsets)) {
          const step: FrettingStep = { finger: Number(finger) as FrettingStep['finger'], position, span, shift: false };
          const goal = frettingGoal(count, { step, stringIndex, fret: position + offset }, null, true);
          const mm = missMm('L', goal, (step.finger + 1) as Digit);
          if (mm > 3) misses.push(`casa ${position + offset}, corda ${stringIndex}, dedo ${finger}: ${mm.toFixed(1)} mm`);
        }
      }
    }
    expect(misses).toEqual([]);
  });
});

describe('mão do ataque do baixista', () => {
  const pluck = (kind: PluckStep['kind'], finger: PluckStep['finger'], stringIndex: number): PluckStep => ({
    kind, finger, stringIndex, ghost: false, thumbRest: kind === 'finger' && stringIndex >= 2 ? 0 : null,
  });

  it.each(COUNTS)('indicador, médio e polegar alcançam as cordas em %i cordas', (count) => {
    const misses: string[] = [];
    for (let s = 0; s < count; s++) {
      for (const finger of ['i', 'm'] as const) {
        for (const struck of [false, true]) {
          const goal = pluckingGoal(count, pluck('finger', finger, s), null, struck);
          for (const digit of [1, finger === 'i' ? 2 : 3] as Digit[]) {
            const mm = missMm('R', goal, digit);
            if (mm > 3) misses.push(`corda ${s}, ${finger}, dedo ${digit}: ${mm.toFixed(1)} mm`);
          }
        }
      }
      for (const [kind, finger, digit] of [['slap', 'p', 1], ['pop', 'i', 2]] as const) {
        const mm = missMm('R', pluckingGoal(count, pluck(kind, finger, s), null, true), digit);
        if (mm > 3) misses.push(`${kind} na corda ${s}: ${mm.toFixed(1)} mm`);
      }
    }
    expect(misses).toEqual([]);
  });
});

describe('enquadramento por largura do contêiner', () => {
  const shots = (width: number, plucking = true) => stageLayout(width, 900, plucking).panes.map((p) => p.shot);

  it('mostra o baixista e os closes na tela larga, e só as mãos na estreita', () => {
    expect(shots(1100)).toEqual(['wide', 'fretting', 'plucking']);
    expect(shots(560)).toEqual(['plucking', 'fretting']);
    expect(shots(340)).toEqual(['fretting', 'plucking']);
  });

  it('tira o close do ataque quando a técnica não tem pose', () => {
    expect(shots(1100, false)).toEqual(['wide', 'fretting']);
    expect(shots(340, false)).toEqual(['fretting']);
  });
});
