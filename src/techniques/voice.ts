/**
 * Síntese das técnicas por soma de harmônicos.
 *
 * O sintetizador geral do app dispara um ataque novo em cada nota, então hammer-on, pull-off
 * e slide soam como notas comuns. Aqui cada "voz" é uma corda vibrando: as notas ligadas
 * mudam a altura da mesma vibração, sem novo ataque, como acontece no instrumento.
 * As funções são puras (devolvem amostras), o que permite testar o resultado sem navegador.
 */
import { midiToFreq } from '../music/tuning';
import { isLegato } from './exercise';
import { Articulation, ResolvedNote } from './types';

export interface VoiceSegment {
  /** Início em segundos, relativo ao começo da voz. */
  t: number;
  dur: number;
  midi: number;
  art: Articulation;
  bendCents?: number;
}

export interface Voice {
  startBeat: number;
  notes: ResolvedNote[];
}

const EPS = 1e-6;

/** Junta em uma voz só as notas ligadas (hammer, pull, slide, tap) à nota anterior da corda. */
export function groupIntoVoices(notes: readonly ResolvedNote[]): Voice[] {
  const voices: Voice[] = [];
  for (const note of notes) {
    const current = voices[voices.length - 1];
    const prev = current?.notes[current.notes.length - 1];
    const continues =
      prev !== undefined &&
      isLegato(note.art) &&
      prev.stringIndex === note.stringIndex &&
      Math.abs(prev.startBeat + prev.beats - note.startBeat) < EPS;
    if (continues) current.notes.push(note);
    else voices.push({ startBeat: note.startBeat, notes: [note] });
  }
  return voices;
}

export function voiceSegments(voice: Voice, secPerBeat: number): VoiceSegment[] {
  return voice.notes.map((n) => ({
    t: (n.startBeat - voice.startBeat) * secPerBeat,
    dur: n.beats * secPerBeat,
    midi: n.midi,
    art: n.art,
    bendCents: n.bendCents,
  }));
}

interface Timbre {
  /** Ponto do ataque, em fração da corda a partir da ponte. */
  pluck: number;
  /** Queda dos harmônicos: menor = mais brilhante. */
  tilt: number;
  /** Decaimento do fundamental (s) e quanto os agudos caem mais rápido. */
  tau: number;
  damp: number;
  gain: number;
  noise: number;
  noiseTau: number;
  /** true = ruído agudo (corda no traste); false = ruído grave (dedo na corda). */
  noiseBright: boolean;
}

const FINGER: Timbre = { pluck: 0.2, tilt: 1.5, tau: 1.7, damp: 0.3, gain: 0.8, noise: 0.03, noiseTau: 0.008, noiseBright: false };

const TIMBRES: Record<Articulation, Timbre> = {
  finger: FINGER,
  bend: FINGER,
  vibrato: FINGER,
  pick: { ...FINGER, pluck: 0.12, tilt: 1.0, gain: 0.8, noise: 0.12, noiseTau: 0.004, noiseBright: true },
  'palm-mute': { ...FINGER, pluck: 0.1, tilt: 1.6, tau: 0.16, damp: 0.5, gain: 0.95, noise: 0.05 },
  slap: { ...FINGER, pluck: 0.3, tilt: 0.75, tau: 1.3, damp: 0.22, gain: 0.95, noise: 0.3, noiseTau: 0.007, noiseBright: true },
  pop: { ...FINGER, pluck: 0.14, tilt: 0.6, tau: 1.0, damp: 0.2, gain: 0.95, noise: 0.42, noiseTau: 0.006, noiseBright: true },
  ghost: { ...FINGER, tilt: 1.4, tau: 0.022, damp: 0.2, gain: 0.5, noise: 0.3, noiseTau: 0.016 },
  'ghost-slap': { ...FINGER, tilt: 1.0, tau: 0.024, damp: 0.15, gain: 0.6, noise: 0.4, noiseTau: 0.012, noiseBright: true },
  'ghost-pop': { ...FINGER, tilt: 0.7, tau: 0.018, damp: 0.1, gain: 0.5, noise: 0.5, noiseTau: 0.01, noiseBright: true },
  'ghost-left': { ...FINGER, tilt: 1.5, tau: 0.02, damp: 0.2, gain: 0.45, noise: 0.24, noiseTau: 0.014 },
  hammer: { ...FINGER, pluck: 0.45, tilt: 1.6, gain: 0.62, noise: 0.03 },
  pull: { ...FINGER, pluck: 0.4, tilt: 1.4, gain: 0.66, noise: 0.03 },
  slide: { ...FINGER, gain: 0.5, noise: 0 },
  tap: { ...FINGER, pluck: 0.45, tilt: 1.2, gain: 0.72, noise: 0.06, noiseBright: true },
  harmonic: { ...FINGER, tilt: 2.6, tau: 2.4, damp: 0.12, gain: 0.6, noise: 0.02 },
};

const PICKUP_POSITION = 0.17;
const MAX_HARMONICS = 28;
const RELEASE_SEC = 0.03;
/** Vibrato de referência usado no exemplo sonoro. */
export const DEMO_VIBRATO_HZ = 5;
export const DEMO_VIBRATO_CENTS = 30;

function harmonicAmplitudes(timbre: Timbre, count: number): Float64Array {
  const out = new Float64Array(count);
  let energy = 0;
  for (let n = 1; n <= count; n++) {
    const a =
      (Math.abs(Math.sin(n * Math.PI * timbre.pluck)) + 0.02) *
      (Math.abs(Math.sin(n * Math.PI * PICKUP_POSITION)) + 0.05) *
      Math.pow(n, -timbre.tilt);
    out[n - 1] = a;
    energy += a * a;
  }
  const scale = timbre.gain / Math.sqrt(energy);
  for (let n = 0; n < count; n++) out[n] *= scale;
  return out;
}

/** Altura (em semitons MIDI) no instante `t` da voz, incluindo slide, bend e vibrato. */
export function pitchAt(segments: readonly VoiceSegment[], t: number): number {
  let i = 0;
  while (i + 1 < segments.length && t >= segments[i + 1].t) i++;
  const seg = segments[i];
  const next = segments[i + 1];
  const local = t - seg.t;

  if (next?.art === 'slide') {
    const glide = Math.min(0.18, seg.dur * 0.45);
    const start = next.t - glide;
    if (t >= start) {
      const total = next.midi - seg.midi;
      // Em braço com trastes a altura anda de semitom em semitom, não em glissando contínuo
      return seg.midi + Math.trunc(((t - start) / glide) * total);
    }
  }
  if (seg.art === 'bend' && seg.bendCents) {
    const from = seg.dur * 0.2;
    const to = seg.dur * 0.45;
    const x = Math.max(0, Math.min(1, (local - from) / (to - from)));
    return seg.midi + (seg.bendCents / 100) * x * x * (3 - 2 * x);
  }
  if (seg.art === 'vibrato') {
    const onset = Math.min(0.3, seg.dur * 0.25);
    if (local > onset) {
      // Vibrato transversal: estica a corda e volta, então a altura só sobe a partir da nota
      const phase = 2 * Math.PI * DEMO_VIBRATO_HZ * (local - onset);
      return seg.midi + (DEMO_VIBRATO_CENTS / 100) * 0.5 * (1 - Math.cos(phase));
    }
  }
  return seg.midi;
}

export function renderVoice(segments: readonly VoiceSegment[], sampleRate: number): Float32Array {
  const last = segments[segments.length - 1];
  if (!last) return new Float32Array(0);
  const end = last.t + last.dur;
  const length = Math.ceil((end + RELEASE_SEC) * sampleRate);
  const out = new Float32Array(length);

  const maxMidi = Math.max(...segments.map((s) => s.midi + (s.bendCents ?? 0) / 100)) + 1;
  const count = Math.max(3, Math.min(MAX_HARMONICS, Math.floor(6500 / midiToFreq(maxMidi))));

  const target = new Float64Array(count);
  const level = new Float64Array(count);
  const decay = new Float64Array(count).fill(1);
  const attackCoef = 1 - Math.exp(-1 / (0.0018 * sampleRate));
  const pitchCoef = 1 - Math.exp(-1 / (0.003 * sampleRate));

  let phase = 0;
  let midi = segments[0].midi;
  let segIdx = -1;
  let noiseLevel = 0;
  let noiseDecay = 1;
  let noiseBright = false;
  let lowNoise = 0;
  let seed = 0x2f6e2b1;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;

    while (segIdx + 1 < segments.length && t >= segments[segIdx + 1].t) {
      segIdx++;
      const seg = segments[segIdx];
      const timbre = TIMBRES[seg.art];
      const amps = harmonicAmplitudes(timbre, count);
      for (let n = 0; n < count; n++) {
        const legato = segIdx > 0;
        // O slide só redistribui a energia que resta; hammer, pull e tap devolvem alguma
        target[n] = !legato ? amps[n] : seg.art === 'slide' ? target[n] * 0.9 : Math.max(target[n] * 0.8, amps[n]);
        decay[n] = Math.exp(-(1 + timbre.damp * n) / (timbre.tau * sampleRate));
      }
      noiseLevel = timbre.noise;
      noiseDecay = Math.exp(-1 / (timbre.noiseTau * sampleRate));
      noiseBright = timbre.noiseBright;
    }

    midi += (pitchAt(segments, t) - midi) * pitchCoef;
    phase += (2 * Math.PI * midiToFreq(midi)) / sampleRate;
    if (phase > 2 * Math.PI) phase -= 2 * Math.PI;

    // sin(n·fase) por recorrência, para calcular um seno só por amostra
    const twoCos = 2 * Math.cos(phase);
    let sPrev = 0;
    let s = Math.sin(phase);
    let sum = 0;
    for (let n = 0; n < count; n++) {
      target[n] *= decay[n];
      level[n] += (target[n] - level[n]) * attackCoef;
      sum += s * level[n];
      const sNext = twoCos * s - sPrev;
      sPrev = s;
      s = sNext;
    }

    if (noiseLevel > 1e-4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const white = seed / 2147483648;
      lowNoise += (white - lowNoise) * 0.08;
      sum += noiseLevel * (noiseBright ? white - lowNoise : lowNoise * 3);
      noiseLevel *= noiseDecay;
    }

    const release = t > end ? Math.max(0, 1 - (t - end) / RELEASE_SEC) : 1;
    out[i] = sum * release * 0.7;
  }
  return out;
}
