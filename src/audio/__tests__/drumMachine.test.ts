import { describe, expect, it } from 'vitest';
import {
  DRUM_PATTERN_LIST,
  DRUM_PATTERNS,
  recommendDrumPatternForSong,
} from '../drumMachine';

describe('Drum Machine & Rhythm Loops', () => {
  it('defines 10 valid drum patterns with consistent 16th-note step maps', () => {
    expect(DRUM_PATTERN_LIST).toHaveLength(10);

    for (const pat of DRUM_PATTERN_LIST) {
      expect(pat.totalSteps === 16 || pat.totalSteps === 20).toBe(true);
      const stepIndices = Object.keys(pat.steps).map(Number);
      expect(stepIndices.length).toBeGreaterThan(0);

      for (const idx of stepIndices) {
        expect(idx).toBeGreaterThanOrEqual(0);
        expect(idx).toBeLessThan(pat.totalSteps);
        expect(pat.steps[idx].length).toBeGreaterThan(0);
      }
    }

    expect(DRUM_PATTERNS['odd-5-4'].totalSteps).toBe(20);
  });

  it('recommends matching drum grooves from song title and time signature', () => {
    expect(
      recommendDrumPatternForSong({ title: 'Lição 11: Bossa Nova em Dó', timeSignature: [2, 4] })
    ).toBe('bossa');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 12: Groove de Samba', timeSignature: [2, 4] })
    ).toBe('samba');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 26: Samba-Rock em Mi Menor', timeSignature: [4, 4] })
    ).toBe('samba-rock');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 13: Baião Nordestino', timeSignature: [2, 4] })
    ).toBe('baiao');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 23: Xote & Forró em Lá', timeSignature: [2, 4] })
    ).toBe('baiao');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 22: Reggae One Drop', timeSignature: [4, 4] })
    ).toBe('reggae');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 21: Worship em Sol', timeSignature: [4, 4] })
    ).toBe('worship');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 10: Funk & Slap', timeSignature: [4, 4] })
    ).toBe('funk');
    expect(
      recommendDrumPatternForSong({ title: 'Lição 14: Walking Bass', timeSignature: [4, 4] })
    ).toBe('jazz');
    expect(
      recommendDrumPatternForSong({ title: 'Groove Assimétrico', timeSignature: [5, 4] })
    ).toBe('odd-5-4');
    expect(
      recommendDrumPatternForSong({ title: 'Pop/Rock Clássico', timeSignature: [4, 4] })
    ).toBe('rock-pop');
  });
});
