import { describe, expect, it } from 'vitest';
import { answers, judgeableDuration, judgePlayed, segmentNotes } from '../evaluation';
import { analyseMic, Played, renderPerformance } from './support/micSim';

const START = 0.5;
const strict = { octaveTolerant: false };

/** Sequência com uma nota a cada `ioi` segundos, dedo parando a corda `damp` segundos antes da próxima. */
const line = (midis: number[], ioi: number, damp = 0.05): Played[] =>
  midis.map((midi, i) => ({ t: START + i * ioi, midi, dur: ioi - damp, gain: 0.35 + 0.1 * (i % 2) }));

function hear(played: Played[], fps = 60) {
  const last = played[played.length - 1];
  const samples = renderPerformance(played, last.t + last.dur + 0.3);
  let seed = 1;
  for (let i = 0; i < samples.length; i++) {
    seed = (seed * 16807) % 2147483647;
    samples[i] += (seed / 2147483647 - 0.5) * 0.02;
  }
  return segmentNotes(analyseMic(samples, fps));
}

describe('segmentNotes, pelo caminho inteiro do microfone', () => {
  const lines: [string, number[], number][] = [
    ['escala em colcheias', [28, 30, 32, 33, 35, 37, 38, 40], 0.25],
    ['escala em semicolcheias a 120', [33, 35, 37, 38, 40, 42, 43, 45], 0.125],
    ['Mi grave repetido', [28, 28, 28, 28], 0.5],
    ['Si grave repetido', [23, 23, 23, 23], 0.5],
    ['Lá repetido em colcheias', [33, 33, 33, 33, 33, 33], 0.25],
    ['oitavas', [28, 40, 28, 40, 33, 45], 0.3],
  ];
  for (const fps of [60, 30]) {
    it.each(lines)(`ouve um ataque por nota, a ${fps} quadros: %s`, (_name, midis, ioi) => {
      const notes = hear(line(midis, ioi), fps);
      expect(notes.map((n) => n.midi)).toEqual(midis);
      notes.forEach((n, i) => expect(Math.abs(n.time - START - i * ioi)).toBeLessThan(0.045));
    });
  }

  it('nota longa é um ataque só', () => {
    expect(hear([{ t: START, midi: 28, dur: 2.5 }])).toHaveLength(1);
    expect(hear([{ t: START, midi: 43, dur: 2.5 }])).toHaveLength(1);
  });

  it('não inventa notas na passagem de uma altura para outra', () => {
    expect(hear(line([28, 40, 31, 43], 0.4, 0)).map((n) => n.midi)).toEqual([28, 40, 31, 43]);
  });
});

describe('judgePlayed', () => {
  const judge = (played: Played[], midi: number, expected: number, durSec = 0.5) =>
    judgePlayed(hear(played), { midi, expected, durSec }, 0, strict);

  it('acerta a nota no tempo e mede o atraso', () => {
    expect(judge(line([28, 33], 0.5), 33, 1).result).toBe('hit');
    expect(judge(line([28, 33], 0.5), 33, 1).timing!.label).toBe('no-tempo');
    const late = judge(line([28, 33], 0.5), 33, 0.9);
    expect(late.timing!.label).toBe('atrasado');
    expect(Math.abs(late.timing!.offsetSec - 0.1)).toBeLessThan(0.04);
  });

  it('não dá acerto para a mesma nota que só continua soando', () => {
    expect(judge([{ t: START, midi: 28, dur: 2 }], 28, 1).result).toBe('held');
  });

  it('não aceita altura de passagem: de Mi a Lá, ninguém tocou Sol', () => {
    const j = judge(line([28, 33], 0.5, 0), 31, 1);
    expect(j.result).toBe('wrong');
    expect(j.played!.midi).toBe(33);
  });

  it('acusa nota ausente', () => {
    expect(judge(line([28], 0.4), 33, 1.4).result).toBe('missed');
  });

  it('um ataque responde a uma nota só', () => {
    const played = hear([{ t: 1, midi: 33, dur: 0.6 }]);
    const first = judgePlayed(played, { midi: 33, expected: 0.95, durSec: 0.25 }, 0, strict);
    expect(first.result).toBe('hit');
    const second = judgePlayed(played, { midi: 33, expected: 1.1, durSec: 0.25 }, 0, strict, first.played!.time);
    expect(second.result).not.toBe('hit');
  });

  it('salto de oitava sem ataque só vale se for a nota exata', () => {
    const jump = { time: 1, end: 2, exactMidi: 40, midi: 40, octaveJump: true };
    expect(answers(jump, 28, { octaveTolerant: true })).toBe(false);
    expect(answers(jump, 40, { octaveTolerant: true })).toBe(true);
    expect(answers({ ...jump, octaveJump: false }, 28, { octaveTolerant: true })).toBe(true);
  });
});

describe('judgeableDuration', () => {
  const n = (startBeat: number, durationBeats = 1, technique?: string) => ({ startBeat, durationBeats, technique });

  it('usa a distância até a próxima nota', () => {
    expect(judgeableDuration([n(0, 0.1), n(1)], 0, 0.5)).toBeCloseTo(0.5);
    expect(judgeableDuration([n(0), n(1, 2)], 1, 0.5)).toBeCloseTo(1);
  });

  it('deixa fora ghost note, acorde e nota curta demais', () => {
    expect(judgeableDuration([n(0, 1, 'ghost')], 0, 0.5)).toBeNull();
    expect(judgeableDuration([n(0), n(0)], 0, 0.5)).toBeNull();
    expect(judgeableDuration([n(0), n(0)], 1, 0.5)).toBeNull();
    expect(judgeableDuration([n(0), n(0.125)], 0, 0.5)).toBeNull();
  });
});
