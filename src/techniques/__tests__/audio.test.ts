import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_WINDOW,
  decimateBuffer,
  detectPitchYIN,
  pitchDecimationFactor,
} from '../../audio/pitchDetector';
import { PitchFrame } from '../../audio/timing';
import { evaluationWindow, isJudgeable, judgeNote, measureBend, measureVibrato } from '../analysis';
import { Articulation, ResolvedNote } from '../types';
import { DEMO_VIBRATO_CENTS, DEMO_VIBRATO_HZ, groupIntoVoices, pitchAt, renderVoice, VoiceSegment } from '../voice';

const SR = 48000;

/** Mesmo caminho do microfone: janela de 4096, decimação e YIN, um quadro a cada 1/60 s. */
function analyse(samples: Float32Array): PitchFrame[] {
  const factor = pitchDecimationFactor(SR);
  const frames: PitchFrame[] = [];
  for (let end = ANALYSIS_WINDOW; end <= samples.length; end += SR / 60) {
    const window = decimateBuffer(samples.slice(end - ANALYSIS_WINDOW, end), factor);
    const p = detectPitchYIN(window, SR / factor, { threshold: 0.21 });
    if (p) frames.push({ time: (end - ANALYSIS_WINDOW / 2) / SR, midi: p.midi, exactMidi: p.exactMidi, clarity: p.clarity });
  }
  return frames;
}

const seg = (art: Articulation, midi: number, t = 0, dur = 0.5, bendCents?: number): VoiceSegment => ({ art, midi, t, dur, bendCents });
const rms = (b: Float32Array, from: number, to: number) => {
  const part = b.subarray(Math.floor(from * SR), Math.floor(to * SR));
  return Math.sqrt(part.reduce((a, v) => a + v * v, 0) / part.length);
};
const note = (art: Articulation, startBeat: number, beats: number, stringIndex = 1): ResolvedNote => ({
  id: `${startBeat}`, midi: 36, stringIndex, fret: 3, finger: 1, startBeat, beats, art,
});

describe('síntese das técnicas', () => {
  it('soa na altura certa em todas as articulações com altura definida', () => {
    for (const art of ['finger', 'pick', 'slap', 'pop', 'tap', 'harmonic'] as const) {
      const frames = analyse(renderVoice([seg(art, 40, 0, 0.6)], SR));
      const mid = frames[Math.floor(frames.length / 2)];
      expect(Math.abs(mid.exactMidi - 40), art).toBeLessThan(0.15);
    }
  });

  it('não satura nem gera valores inválidos', () => {
    for (const art of ['finger', 'pick', 'palm-mute', 'slap', 'pop', 'ghost', 'ghost-slap', 'ghost-pop', 'ghost-left', 'harmonic'] as const) {
      const buf = renderVoice([seg(art, 28, 0, 0.4)], SR);
      const peak = buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak, art).toBeGreaterThan(0.05);
      expect(peak, art).toBeLessThan(2);
      expect(buf.every(Number.isFinite), art).toBe(true);
    }
  });

  it('hammer-on troca a altura sem silêncio nem ataque mais forte que o primeiro', () => {
    const buf = renderVoice([seg('finger', 38, 0, 0.5), seg('hammer', 40, 0.5, 0.5)], SR);
    const frames = analyse(buf);
    expect(frames.find((f) => f.time > 0.35)!.exactMidi).toBeCloseTo(38, 0);
    expect(frames.find((f) => f.time > 0.7)!.exactMidi).toBeCloseTo(40, 0);
    expect(rms(buf, 0.5, 0.53)).toBeGreaterThan(0.05);
    expect(rms(buf, 0.52, 0.6)).toBeLessThan(rms(buf, 0.02, 0.1));
  });

  it('slide passa pelos semitons intermediários', () => {
    const segs = [seg('finger', 36, 0, 0.5), seg('slide', 40, 0.5, 0.5)];
    const visited = new Set<number>();
    for (let t = 0; t < 1; t += 0.002) visited.add(pitchAt(segs, t));
    expect([...visited]).toEqual([36, 37, 38, 39, 40]);
  });

  it('palm mute e ghost note morrem antes da nota comum', () => {
    const tail = (art: Articulation) => rms(renderVoice([seg(art, 33, 0, 0.5)], SR), 0.35, 0.45);
    expect(tail('palm-mute')).toBeLessThan(tail('finger') * 0.4);
    expect(tail('ghost')).toBeLessThan(tail('finger') * 0.01);
  });

  it('só liga notas ligadas, contíguas e na mesma corda', () => {
    const count = (b: ResolvedNote) => groupIntoVoices([note('finger', 0, 1), b]).length;
    expect(count(note('hammer', 1, 1))).toBe(1);
    expect(count(note('finger', 1, 1))).toBe(2);
    expect(count(note('hammer', 1, 1, 2))).toBe(2);
    expect(count(note('hammer', 1.5, 1))).toBe(2);
  });
});

describe('medição pelo microfone', () => {
  it('mede a altura do bend em cents', () => {
    for (const cents of [50, 100]) {
      const m = measureBend(analyse(renderVoice([seg('bend', 48, 0, 1.4, cents)], SR)));
      expect(Math.abs(m!.peakCents - cents)).toBeLessThan(6);
    }
    expect(Math.abs(measureBend(analyse(renderVoice([seg('finger', 48, 0, 1.4)], SR)))!.peakCents)).toBeLessThan(4);
  });

  it('mede velocidade e profundidade do vibrato e ignora nota parada', () => {
    const m = measureVibrato(analyse(renderVoice([seg('vibrato', 45, 0, 2)], SR)))!;
    expect(Math.abs(m.rateHz - DEMO_VIBRATO_HZ)).toBeLessThan(0.3);
    expect(Math.abs(m.depthCents - DEMO_VIBRATO_CENTS)).toBeLessThan(6);
    expect(m.irregularity).toBeLessThan(0.1);
    expect(measureVibrato(analyse(renderVoice([seg('finger', 45, 0, 2)], SR)))).toBeNull();
  });

  const run = (midi: number, from: number, to: number): PitchFrame[] =>
    Array.from({ length: Math.round((to - from) * 60) }, (_, i) => ({ time: from + i / 60, midi, exactMidi: midi, clarity: 0.95 }));
  const opts = { octaveTolerant: false };
  const win = evaluationWindow(1, 0.6);

  it('julga o tempo descontando a latência', () => {
    const v = judgeNote([...run(36, 0.2, 1), ...run(38, 1.18, 1.6)], 38, 1, 0.1, win, opts);
    expect(v.heard).toBe(true);
    expect(v.timing!.offsetSec).toBeCloseTo(0.08, 1);
    expect(v.timing!.label).toBe('atrasado');
  });

  it('não dá veredito de tempo quando a mesma nota já soava', () => {
    expect(judgeNote(run(36, 0.2, 1.6), 36, 1, 0.1, win, opts)).toEqual({ heard: true, timing: null });
  });

  it('não aceita a altura que aparece só de passagem na troca de nota', () => {
    const passing = [...run(36, 0.5, 1.1), ...run(38, 1.1, 1.13), ...run(39, 1.133, 1.6)];
    expect(judgeNote(passing, 38, 1, 0.1, win, opts).heard).toBe(false);
  });

  it('acusa nota ausente', () => {
    expect(judgeNote(run(41, 0.2, 1.6), 36, 1, 0.1, win, opts).heard).toBe(false);
  });

  it('deixa ghost note e nota curta demais fora da avaliação', () => {
    expect(isJudgeable(note('ghost', 0, 1), 0.6)).toBe(false);
    expect(isJudgeable(note('finger', 0, 0.25), 0.4)).toBe(false);
    expect(isJudgeable(note('finger', 0, 0.25), 0.6)).toBe(true);
  });
});
