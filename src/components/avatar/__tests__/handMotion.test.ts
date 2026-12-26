import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { HandNote, planFrettingHand, planPluckingHand } from '../../../music/handPlan';
import { NoteTechnique } from '../../../music/types';
import { pressX, STRING_Z, stringY } from '../bassGeometry';
import { PerformedNote, Performance, plantedFingers, Track } from '../handMotion';
import { Digit } from '../handRig';

type Tab = [string: number, fret: number, technique?: NoteTechnique];

function perform(tab: Tab[], gap: number): PerformedNote[] {
  const notes: HandNote[] = tab.map(([stringIndex, fret, technique], i) => ({ stringIndex, fret, technique, startBeat: i }));
  const fretting = planFrettingHand(notes);
  const plucking = planPluckingHand(notes);
  return notes.map((n, i) => ({
    start: i * gap,
    end: (i + 0.95) * gap,
    fretting: { step: fretting[i], stringIndex: n.stringIndex, fret: n.fret, ghost: false },
    pluck: plucking[i],
    accent: i % 4 === 0,
  }));
}

const SCALE: Tab[] = [[1, 3], [1, 5], [2, 2], [2, 3], [2, 5], [3, 2], [3, 4], [3, 5]];
const SLAP: Tab[] = [[0, 3, 'slap'], [2, 5, 'pop'], [0, 3, 'slap'], [2, 5, 'pop']];
/** Colcheias a 80 bpm e semicolcheias a 140 bpm. */
const GAPS = [0.375, 0.107];

describe('trilha de um dedo', () => {
  it('passa pelos pontos sem ultrapassar os extremos', () => {
    const track = new Track().add(0, new Vector3(0, 0, 0)).add(0.1, new Vector3(0, 0, 1)).add(0.3, new Vector3(0, 0, 0.2));
    expect(track.at(0.1).z).toBeCloseTo(1);
    for (let t = 0; t <= 0.3; t += 0.005) {
      expect(track.at(t).z).toBeLessThanOrEqual(1.000001);
      expect(track.at(t).z).toBeGreaterThanOrEqual(-0.000001);
    }
  });
});

describe('mão da escala em movimento', () => {
  it.each(GAPS)('o dedo está na casa no instante da nota (%s s entre notas)', (gap) => {
    const notes = perform(SCALE, gap);
    const hands = new Performance(notes, 4);
    for (const { start, fretting } of notes) {
      const tip = hands.fretting(start).digits[(fretting.step.finger + 1) as Digit]!;
      const x = pressX(fretting.fret);
      expect(tip.distanceTo(new Vector3(x, stringY(fretting.stringIndex, x, 4), 0.0032))).toBeLessThan(0.001);
    }
  });

  it('cada dedo usado levanta e desce por conta própria, à vista de quem olha', () => {
    const notes = perform(SCALE, 0.375);
    const hands = new Performance(notes, 4);
    for (const finger of new Set(notes.map((n) => n.fretting.step.finger))) {
      const digit = (finger + 1) as Digit;
      let [low, high, near, far] = [Infinity, -Infinity, Infinity, -Infinity];
      for (let t = 0; t < 3; t += 0.01) {
        const { digits, knuckles } = hands.fretting(t);
        low = Math.min(low, digits[digit]!.z);
        high = Math.max(high, digits[digit]!.z);
        near = Math.min(near, digits[digit]!.y - knuckles.y);
        far = Math.max(far, digits[digit]!.y - knuckles.y);
      }
      expect(high - low).toBeGreaterThan(0.014);
      // Recuo no plano da escala: é o que aparece na câmera de frente
      expect(far - near).toBeGreaterThan(0.008);
    }
  });

  it('segura as casas de trás ao subir na mesma corda, e solta ao trocar de corda', () => {
    const notes = perform([[2, 5], [2, 7], [2, 8], [3, 5]], 0.4);
    expect(plantedFingers(notes, 2).sort()).toEqual([1, 3]);
    expect(plantedFingers(notes, 3)).toEqual([]);
  });
});

describe('mão do ataque em movimento', () => {
  it.each(GAPS)('prepara antes e atravessa a corda depois da nota (%s s entre notas)', (gap) => {
    const notes = perform(SCALE, gap);
    const hands = new Performance(notes, 4);
    for (const { start, pluck } of notes.slice(1)) {
      const digit = pluck!.finger === 'i' ? 2 : 3;
      const past = (t: number) => {
        const tip = hands.plucking(t).digits[digit]!;
        return tip.y - stringY(pluck!.stringIndex, tip.x, 4);
      };
      expect(past(start - 0.02)).toBeLessThan(0);
      expect(Math.abs(past(start))).toBeLessThan(0.005);
      expect(past(start + 0.045)).toBeGreaterThan(0.007);
    }
  });

  it('no slap o polegar encosta na corda na hora e ricocheteia', () => {
    const notes = perform(SLAP, 0.375);
    const hands = new Performance(notes, 4);
    const height = (t: number) => hands.plucking(t).digits[1]!.z;
    const { start } = notes[2];
    expect(height(start)).toBeLessThan(STRING_Z + 0.001);
    expect(height(start - 0.085)).toBeGreaterThan(STRING_Z + 0.02);
    expect(height(start + 0.12)).toBeGreaterThan(STRING_Z + 0.012);
  });

  it.each([...GAPS.map((g) => [SCALE, g] as const), ...GAPS.map((g) => [SLAP, g] as const)])(
    'nenhum dedo dá salto entre quadros',
    (tab, gap) => {
      const hands = new Performance(perform(tab, gap), 4);
      const step = 0.001;
      for (const pose of [(t: number) => hands.fretting(t), (t: number) => hands.plucking(t)]) {
        for (let t = -0.2; t < tab.length * gap + 0.3; t += step) {
          const a = pose(t).digits;
          const b = pose(t + step).digits;
          for (const digit of [1, 2, 3] as Digit[]) {
            // No slap o médio fica recolhido, sem alvo
            if (!a[digit] || !b[digit]) continue;
            // 2,5 m/s é o teto de um dedo rápido
            expect(a[digit].distanceTo(b[digit])).toBeLessThan(0.0025);
          }
        }
      }
    }
  );
});
