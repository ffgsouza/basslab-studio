import { PlayableSong } from '../music/types';
import { bassSynth } from './bassSynth';

export type DrumPatternId =
  | 'rock-pop'
  | 'worship'
  | 'funk'
  | 'jazz'
  | 'bossa'
  | 'samba'
  | 'baiao'
  | 'reggae'
  | 'samba-rock'
  | 'odd-5-4';

export type DrumVoice =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'hihat'
  | 'hihatOpen'
  | 'ride'
  | 'surdo'
  | 'surdoMuted'
  | 'shaker'
  | 'triangle';

export interface DrumStepHit {
  voice: DrumVoice;
  velocity?: number;
}

export interface DrumPattern {
  id: DrumPatternId;
  name: string;
  styleTag: string;
  /** Number of 16th-note steps in the loop (16 for 4/4 or 2-bar 2/4, 20 for 5/4) */
  totalSteps: number;
  defaultBpm: number;
  steps: Record<number, DrumStepHit[]>;
}

export const DRUM_PATTERNS: Record<DrumPatternId, DrumPattern> = {
  'rock-pop': {
    id: 'rock-pop',
    name: 'Pop / Rock (4/4)',
    styleTag: 'Pop/Rock',
    totalSteps: 16,
    defaultBpm: 110,
    steps: {
      0: [{ voice: 'kick', velocity: 0.95 }, { voice: 'hihat', velocity: 0.75 }],
      2: [{ voice: 'hihat', velocity: 0.5 }],
      4: [{ voice: 'snare', velocity: 0.9 }, { voice: 'hihat', velocity: 0.75 }],
      6: [{ voice: 'hihat', velocity: 0.5 }],
      8: [{ voice: 'kick', velocity: 0.9 }, { voice: 'hihat', velocity: 0.75 }],
      10: [{ voice: 'kick', velocity: 0.7 }, { voice: 'hihat', velocity: 0.5 }],
      12: [{ voice: 'snare', velocity: 0.92 }, { voice: 'hihat', velocity: 0.75 }],
      14: [{ voice: 'hihat', velocity: 0.55 }],
    },
  },
  worship: {
    id: 'worship',
    name: 'Worship / Balada (4/4)',
    styleTag: 'Worship',
    totalSteps: 16,
    defaultBpm: 76,
    steps: {
      0: [{ voice: 'kick', velocity: 0.9 }, { voice: 'hihat', velocity: 0.65 }],
      2: [{ voice: 'hihat', velocity: 0.45 }],
      4: [{ voice: 'rim', velocity: 0.72 }, { voice: 'hihat', velocity: 0.6 }],
      6: [{ voice: 'kick', velocity: 0.65 }, { voice: 'hihat', velocity: 0.45 }],
      8: [{ voice: 'kick', velocity: 0.85 }, { voice: 'hihat', velocity: 0.65 }],
      10: [{ voice: 'hihat', velocity: 0.45 }],
      12: [{ voice: 'snare', velocity: 0.78 }, { voice: 'hihat', velocity: 0.65 }],
      14: [{ voice: 'hihatOpen', velocity: 0.48 }],
    },
  },
  funk: {
    id: 'funk',
    name: 'Funk / Soul Groove',
    styleTag: 'Funk',
    totalSteps: 16,
    defaultBpm: 98,
    steps: {
      0: [{ voice: 'kick', velocity: 0.95 }, { voice: 'hihat', velocity: 0.8 }],
      1: [{ voice: 'hihat', velocity: 0.35 }],
      2: [{ voice: 'hihat', velocity: 0.55 }],
      3: [{ voice: 'kick', velocity: 0.72 }, { voice: 'hihat', velocity: 0.38 }],
      4: [{ voice: 'snare', velocity: 0.92 }, { voice: 'hihat', velocity: 0.78 }],
      5: [{ voice: 'hihat', velocity: 0.35 }],
      6: [{ voice: 'hihat', velocity: 0.6 }],
      7: [{ voice: 'snare', velocity: 0.25 }, { voice: 'hihat', velocity: 0.4 }],
      8: [{ voice: 'hihat', velocity: 0.72 }],
      9: [{ voice: 'snare', velocity: 0.25 }, { voice: 'hihat', velocity: 0.38 }],
      10: [{ voice: 'kick', velocity: 0.85 }, { voice: 'hihat', velocity: 0.6 }],
      11: [{ voice: 'hihat', velocity: 0.38 }],
      12: [{ voice: 'snare', velocity: 0.95 }, { voice: 'hihat', velocity: 0.78 }],
      14: [{ voice: 'hihatOpen', velocity: 0.65 }, { voice: 'kick', velocity: 0.6 }],
      15: [{ voice: 'hihat', velocity: 0.4 }],
    },
  },
  jazz: {
    id: 'jazz',
    name: 'Jazz / Blues Swing',
    styleTag: 'Jazz',
    totalSteps: 16,
    defaultBpm: 120,
    steps: {
      0: [{ voice: 'ride', velocity: 0.78 }, { voice: 'kick', velocity: 0.45 }],
      4: [{ voice: 'ride', velocity: 0.72 }, { voice: 'hihat', velocity: 0.65 }],
      7: [{ voice: 'ride', velocity: 0.55 }],
      8: [{ voice: 'ride', velocity: 0.78 }, { voice: 'kick', velocity: 0.4 }],
      12: [{ voice: 'ride', velocity: 0.72 }, { voice: 'hihat', velocity: 0.65 }],
      15: [{ voice: 'ride', velocity: 0.55 }],
    },
  },
  bossa: {
    id: 'bossa',
    name: 'Bossa Nova (2/4)',
    styleTag: 'Bossa',
    totalSteps: 16,
    defaultBpm: 120,
    steps: {
      0: [{ voice: 'kick', velocity: 0.85 }, { voice: 'rim', velocity: 0.75 }, { voice: 'shaker', velocity: 0.5 }],
      2: [{ voice: 'shaker', velocity: 0.38 }],
      3: [{ voice: 'kick', velocity: 0.72 }, { voice: 'rim', velocity: 0.78 }],
      4: [{ voice: 'kick', velocity: 0.82 }, { voice: 'shaker', velocity: 0.5 }],
      6: [{ voice: 'rim', velocity: 0.76 }, { voice: 'shaker', velocity: 0.38 }],
      7: [{ voice: 'kick', velocity: 0.72 }],
      8: [{ voice: 'kick', velocity: 0.85 }, { voice: 'shaker', velocity: 0.5 }],
      10: [{ voice: 'rim', velocity: 0.78 }, { voice: 'shaker', velocity: 0.38 }],
      11: [{ voice: 'kick', velocity: 0.72 }],
      12: [{ voice: 'kick', velocity: 0.82 }, { voice: 'rim', velocity: 0.72 }, { voice: 'shaker', velocity: 0.5 }],
      14: [{ voice: 'shaker', velocity: 0.4 }],
      15: [{ voice: 'kick', velocity: 0.7 }],
    },
  },
  samba: {
    id: 'samba',
    name: 'Samba / Partido-Alto',
    styleTag: 'Samba',
    totalSteps: 16,
    defaultBpm: 96,
    steps: {
      0: [{ voice: 'surdoMuted', velocity: 0.78 }, { voice: 'shaker', velocity: 0.65 }],
      2: [{ voice: 'shaker', velocity: 0.42 }, { voice: 'rim', velocity: 0.65 }],
      3: [{ voice: 'shaker', velocity: 0.48 }],
      4: [{ voice: 'surdo', velocity: 0.95 }, { voice: 'shaker', velocity: 0.68 }],
      6: [{ voice: 'rim', velocity: 0.68 }, { voice: 'shaker', velocity: 0.45 }],
      7: [{ voice: 'surdoMuted', velocity: 0.6 }],
      8: [{ voice: 'surdoMuted', velocity: 0.78 }, { voice: 'shaker', velocity: 0.65 }],
      10: [{ voice: 'rim', velocity: 0.72 }, { voice: 'shaker', velocity: 0.42 }],
      12: [{ voice: 'surdo', velocity: 0.95 }, { voice: 'shaker', velocity: 0.68 }],
      14: [{ voice: 'rim', velocity: 0.65 }, { voice: 'shaker', velocity: 0.45 }],
      15: [{ voice: 'surdoMuted', velocity: 0.62 }],
    },
  },
  baiao: {
    id: 'baiao',
    name: 'Baião / Xote (Zabumba)',
    styleTag: 'Baião',
    totalSteps: 16,
    defaultBpm: 102,
    steps: {
      0: [{ voice: 'kick', velocity: 0.92 }, { voice: 'triangle', velocity: 0.62 }],
      2: [{ voice: 'triangle', velocity: 0.35 }],
      3: [{ voice: 'kick', velocity: 0.85 }],
      4: [{ voice: 'rim', velocity: 0.78 }, { voice: 'triangle', velocity: 0.68 }],
      6: [{ voice: 'kick', velocity: 0.82 }, { voice: 'triangle', velocity: 0.4 }],
      8: [{ voice: 'kick', velocity: 0.92 }, { voice: 'triangle', velocity: 0.62 }],
      10: [{ voice: 'triangle', velocity: 0.35 }],
      11: [{ voice: 'kick', velocity: 0.85 }],
      12: [{ voice: 'rim', velocity: 0.78 }, { voice: 'triangle', velocity: 0.68 }],
      14: [{ voice: 'kick', velocity: 0.78 }, { voice: 'triangle', velocity: 0.42 }],
    },
  },
  reggae: {
    id: 'reggae',
    name: 'Reggae One Drop',
    styleTag: 'Reggae',
    totalSteps: 16,
    defaultBpm: 78,
    steps: {
      0: [{ voice: 'hihat', velocity: 0.55 }],
      2: [{ voice: 'hihat', velocity: 0.42 }],
      4: [{ voice: 'hihat', velocity: 0.58 }],
      6: [{ voice: 'hihatOpen', velocity: 0.45 }],
      8: [{ voice: 'kick', velocity: 0.95 }, { voice: 'rim', velocity: 0.9 }, { voice: 'hihat', velocity: 0.62 }],
      10: [{ voice: 'hihat', velocity: 0.42 }],
      12: [{ voice: 'hihat', velocity: 0.58 }],
      14: [{ voice: 'hihat', velocity: 0.45 }],
    },
  },
  'samba-rock': {
    id: 'samba-rock',
    name: 'Samba-Rock / Swing BR',
    styleTag: 'Samba-Rock',
    totalSteps: 16,
    defaultBpm: 104,
    steps: {
      0: [{ voice: 'kick', velocity: 0.92 }, { voice: 'hihat', velocity: 0.72 }],
      2: [{ voice: 'hihat', velocity: 0.48 }],
      3: [{ voice: 'kick', velocity: 0.75 }],
      4: [{ voice: 'snare', velocity: 0.88 }, { voice: 'hihat', velocity: 0.72 }],
      6: [{ voice: 'hihatOpen', velocity: 0.52 }, { voice: 'rim', velocity: 0.55 }],
      8: [{ voice: 'kick', velocity: 0.85 }, { voice: 'hihat', velocity: 0.72 }],
      10: [{ voice: 'kick', velocity: 0.7 }, { voice: 'hihat', velocity: 0.48 }],
      12: [{ voice: 'snare', velocity: 0.9 }, { voice: 'hihat', velocity: 0.72 }],
      14: [{ voice: 'rim', velocity: 0.58 }, { voice: 'hihat', velocity: 0.5 }],
    },
  },
  'odd-5-4': {
    id: 'odd-5-4',
    name: 'Compasso 5/4 (3 + 2)',
    styleTag: '5/4',
    totalSteps: 20,
    defaultBpm: 132,
    steps: {
      0: [{ voice: 'kick', velocity: 0.92 }, { voice: 'ride', velocity: 0.75 }],
      4: [{ voice: 'ride', velocity: 0.62 }, { voice: 'hihat', velocity: 0.5 }],
      8: [{ voice: 'snare', velocity: 0.84 }, { voice: 'ride', velocity: 0.7 }],
      12: [{ voice: 'kick', velocity: 0.88 }, { voice: 'ride', velocity: 0.75 }],
      16: [{ voice: 'snare', velocity: 0.86 }, { voice: 'ride', velocity: 0.68 }, { voice: 'hihat', velocity: 0.55 }],
    },
  },
};

export const DRUM_PATTERN_LIST: DrumPattern[] = Object.values(DRUM_PATTERNS);

export function recommendDrumPatternForSong(
  song: Pick<PlayableSong, 'title' | 'timeSignature'>
): DrumPatternId {
  if (song.timeSignature[0] === 5 && song.timeSignature[1] === 4) {
    return 'odd-5-4';
  }
  const t = song.title.toLowerCase();
  if (t.includes('bossa')) return 'bossa';
  if (t.includes('samba-rock')) return 'samba-rock';
  if (t.includes('samba') || t.includes('choro')) return 'samba';
  if (t.includes('baião') || t.includes('baiao') || t.includes('forró') || t.includes('forro') || t.includes('xote')) {
    return 'baiao';
  }
  if (t.includes('reggae')) return 'reggae';
  if (t.includes('worship') || t.includes('gospel')) return 'worship';
  if (t.includes('funk') || t.includes('slap') || t.includes('motown') || t.includes('soul')) return 'funk';
  if (t.includes('jazz') || t.includes('walking') || t.includes('blues') || t.includes('swing') || t.includes('alterada') || t.includes('melódica')) {
    return 'jazz';
  }
  if (t.includes('5/4')) return 'odd-5-4';
  return 'rock-pop';
}

class DrumMachineEngine {
  private volume = 0.78;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureOutput(): { ctx: AudioContext; out: GainNode } {
    const ctx = bassSynth.getContext();
    if (!this.masterGain || this.masterGain.context !== ctx) {
      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, ctx.currentTime);
      this.masterGain.connect(ctx.destination);
    }
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return { ctx, out: this.masterGain };
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.masterGain.context.currentTime, 0.015);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  /** `when` é o tempo do AudioContext em que o passo deve soar (padrão: agora). */
  public triggerStep(patternId: DrumPatternId, globalStepIndex: number, when?: number): void {
    const pattern = DRUM_PATTERNS[patternId] ?? DRUM_PATTERNS['rock-pop'];
    const step = ((globalStepIndex % pattern.totalSteps) + pattern.totalSteps) % pattern.totalSteps;
    const hits = pattern.steps[step];
    if (!hits || hits.length === 0) return;

    for (const hit of hits) {
      this.playVoice(hit.voice, hit.velocity ?? 0.8, when);
    }
  }

  public playVoice(voice: DrumVoice, velocity = 0.8, when?: number): void {
    const { ctx, out } = this.ensureOutput();
    const now = Math.max(ctx.currentTime, when ?? ctx.currentTime + 0.004);
    const vel = Math.max(0.05, Math.min(1, velocity));

    switch (voice) {
      case 'kick': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(46, now + 0.11);
        gain.gain.setValueAtTime(0.95 * vel, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.26);
        break;
      }

      case 'surdo':
      case 'surdoMuted': {
        const isMuted = voice === 'surdoMuted';
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isMuted ? 98 : 88, now);
        osc.frequency.exponentialRampToValueAtTime(isMuted ? 68 : 54, now + (isMuted ? 0.09 : 0.28));
        gain.gain.setValueAtTime((isMuted ? 0.68 : 0.92) * vel, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (isMuted ? 0.13 : 0.36));
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.38);
        break;
      }

      case 'snare': {
        // Tone body
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(115, now + 0.08);
        oscGain.gain.setValueAtTime(0.42 * vel, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(oscGain);
        oscGain.connect(out);
        osc.start(now);
        osc.stop(now + 0.12);

        // Snare wires noise
        this.playNoiseBurst(ctx, out, now, 0.16, 1600, 'highpass', 0.52 * vel);
        break;
      }

      case 'rim': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(780, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.028);
        gain.gain.setValueAtTime(0.48 * vel, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }

      case 'hihat':
      case 'hihatOpen': {
        const open = voice === 'hihatOpen';
        this.playNoiseBurst(ctx, out, now, open ? 0.24 : 0.055, 6800, 'highpass', (open ? 0.36 : 0.28) * vel);
        break;
      }

      case 'ride': {
        this.playNoiseBurst(ctx, out, now, 0.26, 4800, 'bandpass', 0.32 * vel);
        const ping = ctx.createOscillator();
        const gain = ctx.createGain();
        ping.type = 'sine';
        ping.frequency.setValueAtTime(1180, now);
        gain.gain.setValueAtTime(0.11 * vel, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        ping.connect(gain);
        gain.connect(out);
        ping.start(now);
        ping.stop(now + 0.2);
        break;
      }

      case 'shaker': {
        this.playNoiseBurst(ctx, out, now, 0.06, 5200, 'bandpass', 0.22 * vel);
        break;
      }

      case 'triangle': {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(2480, now);
        osc2.frequency.setValueAtTime(3720, now);
        gain.gain.setValueAtTime(0.18 * vel, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(out);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.21);
        osc2.stop(now + 0.21);
        break;
      }
    }
  }

  private playNoiseBurst(
    ctx: AudioContext,
    out: AudioNode,
    startTime: number,
    durationSec: number,
    freq: number,
    filterType: BiquadFilterType,
    amp: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(amp, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.02);
  }
}

export const drumMachine = new DrumMachineEngine();
