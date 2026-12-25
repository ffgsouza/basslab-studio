import { describe, expect, it } from 'vitest';
import {
  centsFromMidi,
  computeLatencyCalibration,
  formatTimingVerdict,
  judgeTiming,
} from '../timing';

describe('judgeTiming', () => {
  it('desconta a latência e classifica', () => {
    expect(judgeTiming(1.12, 1.0, 0.1).label).toBe('no-tempo');
    const late = judgeTiming(1.2, 1.0, 0.1);
    expect(late.label).toBe('atrasado');
    expect(formatTimingVerdict(late)).toBe('atrasado 100 ms');
    expect(judgeTiming(1.02, 1.0, 0.1).label).toBe('adiantado');
  });
});

describe('computeLatencyCalibration', () => {
  const expected = [0, 0.75, 1.5, 2.25, 3, 3.75, 4.5, 5.25];

  it('usa a mediana dos atrasos', () => {
    const lags = [0.11, 0.12, 0.13, 0.12, 0.3, 0.12, 0.11, 0.12];
    const onsets = expected.map((t, i) => t + lags[i]);
    const r = computeLatencyCalibration(expected, onsets);
    expect(r).not.toBeNull();
    expect(r!.latencySec).toBeCloseTo(0.12, 3);
    expect(r!.matched).toBe(8);
  });

  it('falha com poucas notas', () => {
    expect(computeLatencyCalibration(expected, [0.1, 0.85])).toBeNull();
  });

  it('não usa o mesmo início para dois cliques', () => {
    const r = computeLatencyCalibration([0, 0.1, 0.2, 0.3], [0.15, 0.25, 0.35, 0.45]);
    expect(r!.matched).toBe(4);
  });
});

describe('centsFromMidi', () => {
  it('mede desvio com referência configurável', () => {
    expect(centsFromMidi(41.2034, 28)).toBeCloseTo(0, 0);
    expect(centsFromMidi(442, 69, 442)).toBeCloseTo(0, 5);
    expect(centsFromMidi(440 * Math.pow(2, 10 / 1200), 69)).toBeCloseTo(10, 5);
  });
});
