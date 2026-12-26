import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { FrettingStep, PluckStep } from '../../../music/handPlan';
import { StringCount } from '../../../music/types';
import { stageLayout } from '../BassistStage';
import { BASS_POSITION, BASS_ROTATION, ELBOW_HINT, frettingGoal, HandGoal, pluckingGoal } from '../handPlacement';
import { Digit, HandRig, RestPose } from '../handRig';
import { TEACHER_AVATARS } from '../../../profile/teacherAvatars';
import { loadRest } from './loadRest';

const turn = new Quaternion().setFromEuler(BASS_ROTATION);
const bass = new Matrix4().compose(BASS_POSITION, turn, new Vector3(1, 1, 1));

/** Distância, em milímetros, entre a polpa e o ponto que ela deveria tocar. */
function missMm(rest: RestPose, side: 'L' | 'R', goal: HandGoal, digit: Digit): number {
  const rig = new HandRig(rest, side);
  const target = goal.digits[digit]!.clone().applyMatrix4(bass);
  const lead = goal.lead === null ? undefined : goal.digits[goal.lead]!.clone().applyMatrix4(bass);
  const pose = {
    knuckles: goal.knuckles.clone().applyMatrix4(bass),
    direction: goal.direction.clone().applyQuaternion(turn),
    palm: goal.palm.clone().applyQuaternion(turn),
  };
  const hint = ELBOW_HINT[side === 'L' ? 0 : 1];
  pose.knuckles.add(rig.reachOffset(pose, hint, goal.lead, lead));
  const arm = rig.solveArm(pose, hint);
  return rig.solveDigit(digit, target, arm, 20) * 1000;
}

const COUNTS: StringCount[] = [4, 5, 6];
/** Todo professor precisa alcançar as mesmas casas e cordas. */
const CASES = TEACHER_AVATARS.flatMap(({ id }) => COUNTS.map((count) => [id, count] as const));

describe('mão da escala do baixista', () => {
  it.each(CASES)('o dedo indicado alcança a casa: %s, %i cordas', (teacher, count) => {
    const rest = loadRest(teacher);
    const misses: string[] = [];
    for (let position = 1; position <= 17; position++) {
      const span = position < 5 ? '1-2-4' : '1-2-3-4';
      const offsets = span === '1-2-4' ? { 1: 0, 2: 1, 4: 2 } : { 1: 0, 2: 1, 3: 2, 4: 3 };
      for (let stringIndex = 0; stringIndex < count; stringIndex++) {
        for (const [finger, offset] of Object.entries(offsets)) {
          const step: FrettingStep = { finger: Number(finger) as FrettingStep['finger'], position, span, shift: false };
          const goal = frettingGoal(count, { step, stringIndex, fret: position + offset });
          const mm = missMm(rest, 'L', goal, (step.finger + 1) as Digit);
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

  it.each(CASES)('indicador, médio e polegar alcançam as cordas: %s, %i cordas', (teacher, count) => {
    const rest = loadRest(teacher);
    const misses: string[] = [];
    for (let s = 0; s < count; s++) {
      for (const finger of ['i', 'm'] as const) {
        const goal = pluckingGoal(count, pluck('finger', finger, s), null);
        for (const digit of [1, finger === 'i' ? 2 : 3] as Digit[]) {
          const mm = missMm(rest, 'R', goal, digit);
          if (mm > 3) misses.push(`corda ${s}, ${finger}, dedo ${digit}: ${mm.toFixed(1)} mm`);
        }
      }
      for (const [kind, finger, digit] of [['slap', 'p', 1], ['pop', 'i', 2]] as const) {
        const mm = missMm(rest, 'R', pluckingGoal(count, pluck(kind, finger, s), null), digit);
        if (mm > 3) misses.push(`${kind} na corda ${s}: ${mm.toFixed(1)} mm`);
      }
    }
    expect(misses).toEqual([]);
  });
});

describe('enquadramento por largura do contêiner', () => {
  const shots = (width: number, plucking = true) => stageLayout(width, 900, plucking).panes.map((p) => p.shot);

  it('mostra quem toca e os closes na tela larga e na média, e só as mãos na estreita', () => {
    expect(shots(1100)).toEqual(['wide', 'fretting', 'plucking']);
    expect(shots(560)).toEqual(['portrait', 'fretting', 'plucking']);
    expect(shots(340)).toEqual(['fretting', 'plucking']);
  });

  it('tira o close do ataque quando a técnica não tem pose', () => {
    expect(shots(1100, false)).toEqual(['wide', 'fretting']);
    expect(shots(340, false)).toEqual(['fretting']);
  });
});
