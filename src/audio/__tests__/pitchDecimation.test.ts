import { describe, expect, it } from 'vitest';
import { decimateBuffer, detectPitchYIN, pitchDecimationFactor } from '../pitchDetector';

function bassTone(freq: number, sampleRate: number, length: number): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    buf[i] =
      0.3 * Math.sin(2 * Math.PI * freq * t) +
      0.15 * Math.sin(2 * Math.PI * 2 * freq * t + 1) +
      0.08 * Math.sin(2 * Math.PI * 3 * freq * t + 2);
  }
  return buf;
}

describe('decimação antes do YIN', () => {
  it('escolhe fator inteiro perto de 8 kHz', () => {
    expect(pitchDecimationFactor(48000)).toBe(6);
    expect(pitchDecimationFactor(44100)).toBe(5);
    expect(pitchDecimationFactor(8000)).toBe(1);
  });

  it('média de blocos com o tamanho certo', () => {
    const out = decimateBuffer(new Float32Array([1, 3, 5, 7, 9]), 2);
    expect(Array.from(out)).toEqual([2, 6]);
  });

  it.each([30.87, 41.2, 55, 98, 196, 261.63])(
    'mantém a afinação de %f Hz dentro de 2 cents (48 kHz)',
    (freq) => {
      const sr = 48000;
      const factor = pitchDecimationFactor(sr);
      const dec = decimateBuffer(bassTone(freq, sr, 8192), factor);
      const result = detectPitchYIN(dec, sr / factor, { threshold: 0.21 });
      expect(result).not.toBeNull();
      const cents = 1200 * Math.log2(result!.frequency / freq);
      expect(Math.abs(cents)).toBeLessThan(2);
    }
  );
});
