import { renderVoice } from '../../../techniques/voice';
import { ANALYSIS_WINDOW, decimateBuffer, detectPitchYIN, pitchDecimationFactor } from '../../pitchDetector';
import { recentLevel } from '../../evaluation';
import { PitchFrame } from '../../timing';

export const SR = 48000;

export interface Played {
  t: number;
  midi: number;
  dur: number;
  gain?: number;
}

/** Baixo sintetizado: cada item é um ataque novo, com a corda soando por `dur`. */
export function renderPerformance(played: readonly Played[], totalSec: number): Float32Array {
  const out = new Float32Array(Math.ceil(totalSec * SR));
  for (const p of played) {
    const voice = renderVoice([{ t: 0, dur: p.dur, midi: p.midi, art: 'finger' }], SR);
    const at = Math.round(p.t * SR);
    for (let i = 0; i < voice.length && at + i < out.length; i++) out[at + i] += voice[i] * (p.gain ?? 0.5);
  }
  return out;
}

type Coefs = [b0: number, b1: number, b2: number, a1: number, a2: number];

/** Filtro igual ao BiquadFilterNode (Q de 1 dB, o padrão do Web Audio). */
function biquad(type: 'lowpass' | 'highpass', freq: number): Coefs {
  const w = (2 * Math.PI * freq) / SR;
  const alpha = Math.sin(w) / (2 * Math.pow(10, 1 / 20));
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  const edge = type === 'lowpass' ? (1 - cos) / 2 : (1 + cos) / 2;
  const mid = type === 'lowpass' ? 1 - cos : -(1 + cos);
  return [edge / a0, mid / a0, edge / a0, (-2 * cos) / a0, (1 - alpha) / a0];
}

function filter(input: Float32Array, [b0, b1, b2, a1, a2]: Coefs): Float32Array {
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const y = b0 * input[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = input[i];
    y2 = y1;
    y1 = y;
    out[i] = y;
  }
  return out;
}

/** Mesmo caminho do microfone: filtros, janela de 4096, decimação e YIN, um quadro a cada 1/60 s. */
export function analyseMic(samples: Float32Array, fps = 60): PitchFrame[] {
  const filtered = filter(filter(samples, biquad('highpass', 24)), biquad('lowpass', 380));
  const padded = new Float32Array(filtered.length + ANALYSIS_WINDOW);
  padded.set(filtered, ANALYSIS_WINDOW);
  const factor = pitchDecimationFactor(SR);
  const frames: PitchFrame[] = [];
  for (let end = ANALYSIS_WINDOW; end <= padded.length; end += Math.round(SR / fps)) {
    const window = padded.subarray(end - ANALYSIS_WINDOW, end);
    const p = detectPitchYIN(decimateBuffer(window, factor), SR / factor, { threshold: 0.21 });
    if (!p) continue;
    frames.push({
      time: (end - ANALYSIS_WINDOW * 1.5) / SR,
      midi: p.midi,
      exactMidi: p.exactMidi,
      clarity: p.clarity,
      level: recentLevel(window, SR, p.frequency),
    });
  }
  return frames;
}
