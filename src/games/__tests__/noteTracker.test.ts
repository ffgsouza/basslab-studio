import { describe, expect, it } from 'vitest';
import { decimateBuffer, detectPitchYIN } from '../../audio/pitchDetector';
import { midiToFreq } from '../../music/tuning';
import { NoteTracker, PlayedNote } from '../noteTracker';

const SR = 48000;
const WINDOW = 4096;

interface Pluck {
  at: number;
  midi: number;
  amp?: number;
}

/** Baixo sintético: uma corda só, cada ataque corta a nota anterior. */
function renderBass(plucks: Pluck[], seconds: number): Float32Array {
  const out = new Float32Array(Math.ceil(seconds * SR));
  plucks.forEach((p, i) => {
    const end = Math.min(out.length, Math.floor((plucks[i + 1]?.at ?? seconds) * SR));
    const f = midiToFreq(p.midi);
    for (let n = Math.floor(p.at * SR); n < end; n++) {
      const t = n / SR - p.at;
      const env = (p.amp ?? 0.4) * Math.min(1, t / 0.006) * Math.exp(-t / 0.9);
      out[n] +=
        env *
        (0.6 * Math.sin(2 * Math.PI * f * t) +
          0.35 * Math.sin(4 * Math.PI * f * t + 0.7) +
          0.15 * Math.sin(6 * Math.PI * f * t + 1.9));
    }
  });
  return out;
}

/** Mesmo caminho do app: janela deslizante a 60 quadros/s, decimação, YIN e rastreador. */
function track(signal: Float32Array, armAt = 0, ringing = false): PlayedNote[] {
  const tracker = new NoteTracker();
  tracker.arm(armAt, ringing);
  const notes: PlayedNote[] = [];
  for (let end = WINDOW; end <= signal.length; end += SR / 60) {
    const e = Math.floor(end);
    const time = (e - WINDOW / 2) / SR;
    if (time <= armAt) continue;
    const pitch = detectPitchYIN(decimateBuffer(signal.subarray(e - WINDOW, e), 6), SR / 6, { threshold: 0.21 });
    if (!pitch) continue;
    const note = tracker.push({ time, ...pitch });
    if (note) notes.push(note);
  }
  return notes;
}

const midis = (notes: PlayedNote[]) => notes.map((n) => n.midi);

describe('NoteTracker com som sintetizado', () => {
  it('uma nota sustentada gera um único evento', () => {
    expect(midis(track(renderBass([{ at: 0.3, midi: 33 }], 2.5)))).toEqual([33]);
  });

  it('reconhece uma sequência em toda a extensão usada nos jogos', () => {
    const seq = [23, 28, 35, 40, 45, 38, 52, 60];
    const plucks = seq.map((midi, i) => ({ at: 0.3 + i * 0.5, midi }));
    expect(midis(track(renderBass(plucks, 4.6)))).toEqual(seq);
  });

  it('a mesma nota tocada duas vezes conta duas vezes', () => {
    expect(
      midis(
        track(
          renderBass(
            [
              { at: 0.3, midi: 36 },
              { at: 1.4, midi: 36 },
            ],
            2.4
          )
        )
      )
    ).toEqual([36, 36]);
  });

  it('ignora a nota que já soava quando a escuta abriu, mas ouve a seguinte', () => {
    const signal = renderBass(
      [
        { at: 0.2, midi: 40 },
        { at: 1.5, midi: 43 },
      ],
      2.3
    );
    expect(midis(track(signal, 0.8, true))).toEqual([43]);
  });

  it('nota tocada no instante em que a escuta abre, vinda do silêncio, vale', () => {
    expect(midis(track(renderBass([{ at: 0.82, midi: 34 }], 1.8), 0.8))).toEqual([34]);
  });
});

describe('NoteTracker quadro a quadro', () => {
  const feed = (tracker: NoteTracker, from: number, midi: number, rms: (i: number) => number, count = 20) => {
    const notes: PlayedNote[] = [];
    for (let i = 0; i < count; i++) {
      const n = tracker.push({ time: from + i / 60, midi, exactMidi: midi, clarity: 0.9, rms: rms(i) });
      if (n) notes.push(n);
    }
    return midis(notes);
  };

  it('salto de oitava sem novo ataque é erro do detector; com ataque é nota', () => {
    const t = new NoteTracker();
    t.arm(0, false);
    expect(feed(t, 1, 28, (i) => 0.2 * 0.98 ** i)).toEqual([28]);
    expect(feed(t, 1 + 20 / 60, 40, (i) => 0.13 * 0.98 ** i)).toEqual([]);
    expect(feed(t, 1 + 40 / 60, 28, () => 0.3)).toEqual([28]);
  });

  it('transiente curto e som muito fraco não viram nota', () => {
    const t = new NoteTracker();
    t.arm(0, false);
    expect(feed(t, 1, 50, () => 0.2, 2)).toEqual([]);
    expect(feed(t, 1 + 2 / 60, 33, () => 0.2)).toEqual([33]);
    expect(feed(t, 1 + 22 / 60, 38, () => 0.02)).toEqual([]);
  });
});
