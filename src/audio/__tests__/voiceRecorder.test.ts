import { describe, expect, it } from 'vitest';
import { loudestLevel } from '../voiceRecorder';

describe('nível da mensagem falada', () => {
  it('acha uma palavra curta no meio do silêncio', () => {
    const samples = new Int16Array(16000);
    samples.fill(3277, 8000, 9600);
    expect(loudestLevel(samples, 16000)).toBeCloseTo(0.1, 2);
  });

  it('silêncio e gravação vazia ficam em zero', () => {
    expect(loudestLevel(new Int16Array(16000), 16000)).toBe(0);
    expect(loudestLevel(new Int16Array(0), 16000)).toBe(0);
  });
});
