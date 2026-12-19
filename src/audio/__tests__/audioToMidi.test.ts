import { describe, expect, it } from 'vitest';
import { parseMidiFileBuffer } from '../../music/fileImporter';
import { BASS_TUNINGS } from '../../music/tuning';
import {
  buildMidiBufferFromExtractedNotes,
  filterAndMonophonizeBassNotes,
  getBassTranscriptionRange,
  transcribePcmWithYinBass,
} from '../audioToMidi';

function synthesizeBassSequence(sampleRate: number): Float32Array {
  // E1 (41.20 Hz -> MIDI 28), A1 (55.00 Hz -> MIDI 33), D2 (73.42 Hz -> MIDI 38), G2 (98.00 Hz -> MIDI 43)
  const seq = [
    { freq: 41.203, dur: 0.5 },
    { freq: 55.0, dur: 0.5 },
    { freq: 73.416, dur: 0.5 },
    { freq: 97.999, dur: 0.5 },
  ];
  const gapSec = 0.08;
  const totalSec = seq.reduce((s, n) => s + n.dur + gapSec, 0.1);
  const out = new Float32Array(Math.floor(totalSec * sampleRate));

  let offset = Math.floor(0.05 * sampleRate);
  for (const n of seq) {
    const len = Math.floor(n.dur * sampleRate);
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, i / 150) * Math.min(1, (len - i) / 250);
      // Mix fundamental + subtle 2nd harmonic like an electric bass string
      out[offset + i] =
        env * 0.7 * (Math.sin(2 * Math.PI * n.freq * t) + 0.35 * Math.sin(4 * Math.PI * n.freq * t));
    }
    offset += len + Math.floor(gapSec * sampleRate);
  }
  return out;
}

describe('Audio-to-MIDI bass transcription engine', () => {
  it('transcribes a synthesized 4-note bassline via YIN DSP', () => {
    const sr = 22050;
    const pcm = synthesizeBassSequence(sr);
    const notes = transcribePcmWithYinBass(pcm, sr, 0.6);

    expect(notes.length).toBeGreaterThanOrEqual(4);
    const expected = [28, 33, 38, 43];
    expected.forEach((targetMidi, idx) => {
      const found = notes[idx];
      expect(found).toBeDefined();
      expect(Math.abs(found.midi - targetMidi)).toBeLessThanOrEqual(1);
    });
  });

  it('filters out high non-bass notes and resolves overlaps by keeping the lower bass note', () => {
    const cleaned = filterAndMonophonizeBassNotes([
      { midi: 75, startSec: 0, durationSec: 0.4, velocity: 0.9 }, // out of range
      { midi: 40, startSec: 0.1, durationSec: 0.4, velocity: 0.8 },
      { midi: 52, startSec: 0.11, durationSec: 0.4, velocity: 0.9 }, // simultaneous higher note
      { midi: 33, startSec: 0.2, durationSec: 0.02, velocity: 0.9 }, // too short glitch
      { midi: 38, startSec: 0.6, durationSec: 0.5, velocity: 0.85 },
    ]);

    expect(cleaned).toHaveLength(2);
    expect(cleaned[0].midi).toBe(40);
    expect(cleaned[1].midi).toBe(38);
  });

  it('round-trips extracted notes through SMF MIDI export and bass-track parser', () => {
    const midiBuf = buildMidiBufferFromExtractedNotes(
      [
        { midi: 28, startSec: 0, durationSec: 0.5, velocity: 0.9 },
        { midi: 33, startSec: 0.5, durationSec: 0.5, velocity: 0.85 },
        { midi: 38, startSec: 1.0, durationSec: 0.5, velocity: 0.88 },
        { midi: 43, startSec: 1.5, durationSec: 0.5, velocity: 0.9 },
      ],
      120,
      'Teste Baixo'
    );

    const parsed = parseMidiFileBuffer(midiBuf, 'teste-baixo.mid');
    const rec = parsed.tracks.find((t) => t.index === parsed.recommendedTrackIndex);
    expect(rec?.name).toBe('Electric Bass (Finger)');
    expect(rec?.isLikelyBass).toBe(true);

    const song = parsed.buildSongForTrack(parsed.recommendedTrackIndex, BASS_TUNINGS['4-standard']);
    expect(song.notes).toHaveLength(4);
    expect(song.notes.map((n) => n.midi)).toEqual([28, 33, 38, 43]);
  });

  it('cobre o braço inteiro quando o áudio já é só de baixo, e foca na fundamental no mix filtrado', () => {
    const midiToHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
    const full = getBassTranscriptionRange(false);
    // Casa 24 da corda C aguda de um 6 cordas (C4 + 24 = C6, MIDI 84, 1046,5 Hz)
    expect(full.maxMidi).toBeGreaterThanOrEqual(84);
    expect(full.maxFreqHz).toBeGreaterThanOrEqual(midiToHz(84));
    // B0 do 5 cordas (MIDI 23, 30,87 Hz)
    expect(full.minMidi).toBeLessThanOrEqual(23);
    expect(full.minFreqHz).toBeLessThanOrEqual(midiToHz(23));

    const mix = getBassTranscriptionRange(true);
    expect(mix.maxFreqHz).toBeLessThanOrEqual(400);
    expect(mix.minFreqHz).toBeLessThanOrEqual(midiToHz(23));

    const high = [{ midi: 79, startSec: 0, durationSec: 0.3, velocity: 0.8 }]; // G5 (784 Hz): só alcançável na corda C aguda do 6 cordas (casa 19)
    expect(filterAndMonophonizeBassNotes(high, full.minMidi, full.maxMidi)).toHaveLength(1);
    expect(filterAndMonophonizeBassNotes(high, mix.minMidi, mix.maxMidi)).toHaveLength(0);
  });
});
