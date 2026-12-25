import { describe, expect, it } from 'vitest';
import { detectPitchYIN } from '../pitchDetector';
import { midiMatches } from '../timing';

function synthSine(freq: number, sampleRate: number, length: number, amp = 0.5): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  }
  return buf;
}

/**
 * Simulates a real electric bass low E1 (41.20 Hz) where the 2nd & 3rd harmonics
 * (82.4 Hz & 123.6 Hz) are louder than the fundamental (common on pickups & small speakers).
 */
function synthHarmonicBass(freq: number, sampleRate: number, length: number): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    buf[i] =
      0.22 * Math.sin(2 * Math.PI * freq * t) +
      0.42 * Math.sin(2 * Math.PI * freq * 2 * t) +
      0.28 * Math.sin(2 * Math.PI * freq * 3 * t) +
      0.12 * Math.sin(2 * Math.PI * freq * 4 * t);
  }
  return buf;
}

describe('Bass YIN Pitch Detector', () => {
  const sampleRate = 44100;
  const bufferSize = 8192;

  it('detects B0 (30.87 Hz), E1 (41.20 Hz), A1 (55.00 Hz), D2 (73.42 Hz), and G2 (98.00 Hz)', () => {
    const targets = [
      { freq: 30.87, midi: 23, name: 'B0' },
      { freq: 41.2, midi: 28, name: 'E1' },
      { freq: 55.0, midi: 33, name: 'A1' },
      { freq: 73.42, midi: 38, name: 'D2' },
      { freq: 98.0, midi: 43, name: 'G2' },
    ];

    for (const target of targets) {
      const buf = synthSine(target.freq, sampleRate, bufferSize);
      const res = detectPitchYIN(buf, sampleRate);
      expect(res).not.toBeNull();
      expect(res!.midi).toBe(target.midi);
      expect(res!.noteName).toBe(target.name);
      expect(Math.abs(res!.frequency - target.freq)).toBeLessThan(0.6);
    }
  });

  it('avoids octave-doubling error on harmonic-heavy low E1 (41.20 Hz)', () => {
    const buf = synthHarmonicBass(41.2, sampleRate, bufferSize);
    const res = detectPitchYIN(buf, sampleRate);
    expect(res).not.toBeNull();
    expect(res!.midi).toBe(28); // E1, not E2 (40)!
    expect(res!.noteName).toBe('E1');
  });

  it('returns null below RMS noise gate (silence)', () => {
    const silent = new Float32Array(bufferSize);
    expect(detectPitchYIN(silent, sampleRate)).toBeNull();
  });

  it('handles strict vs octave-tolerant pitch matching', () => {
    const e2Buf = synthSine(82.41, sampleRate, bufferSize);
    const detectedE2 = detectPitchYIN(e2Buf, sampleRate);
    expect(detectedE2).not.toBeNull();
    expect(detectedE2!.midi).toBe(40);

    // Target is E1 (MIDI 28)
    expect(midiMatches(detectedE2!.exactMidi, 28, { octaveTolerant: false })).toBe(false);
    expect(midiMatches(detectedE2!.exactMidi, 28, { octaveTolerant: true })).toBe(true);
    // Wrong note (F2 = 41) should still fail even with octave tolerance
    expect(midiMatches(detectedE2!.exactMidi, 29, { octaveTolerant: true })).toBe(false);
  });
});
