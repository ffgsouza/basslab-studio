import { describe, expect, it } from 'vitest';
import { countBars, dominantTempo, sliceSongToBars } from '../practice';
import { PlayableSong, SongNote } from '../types';
import { describeTimingSummary, summarizeTiming } from '../../audio/timing';

function makeSong(beats: number[]): PlayableSong {
  const notes: SongNote[] = beats.map((b, i) => ({
    id: `n${i}`,
    midi: 28 + i,
    stringIndex: 0,
    fret: i,
    finger: 1,
    startBeat: b,
    durationBeats: 1,
  }));
  return {
    id: 'demo',
    title: 'Demo',
    source: 'preset',
    bpm: 90,
    timeSignature: [4, 4],
    stringCount: 4,
    notes,
    chords: [
      { symbol: 'E', rootPc: 4, bassPc: 4, quality: 'maj', intervals: [0, 4, 7], startBeat: 0, durationBeats: 8 },
      { symbol: 'A', rootPc: 9, bassPc: 9, quality: 'maj', intervals: [0, 4, 7], startBeat: 8, durationBeats: 8 },
    ],
  };
}

describe('countBars e sliceSongToBars', () => {
  const song = makeSong([0, 2, 4, 6, 8, 10, 12, 15]);

  it('conta compassos pela última nota', () => {
    expect(countBars(song)).toBe(4);
  });

  it('recorta e desloca para a batida 0', () => {
    const part = sliceSongToBars(song, 2, 3);
    expect(part.notes.map((n) => n.startBeat)).toEqual([0, 2, 4, 6]);
    expect(part.notes[0].midi).toBe(30);
    expect(part.id).not.toBe(song.id);
  });

  it('corta acordes que atravessam o trecho', () => {
    const part = sliceSongToBars(song, 2, 3);
    expect(part.chords?.map((c) => [c.symbol, c.startBeat, c.durationBeats])).toEqual([
      ['E', 0, 4],
      ['A', 4, 4],
    ]);
  });

  it('devolve a música original quando o trecho é a música toda', () => {
    expect(sliceSongToBars(song, 1, 4)).toBe(song);
    expect(sliceSongToBars(song, 0, 99)).toBe(song);
  });
});

describe('dominantTempo', () => {
  it('ignora andamento curto de introdução', () => {
    const tempos = [
      { ticks: 0, bpm: 120 },
      { ticks: 480, bpm: 92 },
    ];
    expect(dominantTempo(tempos, 480 * 200)).toBe(92);
  });

  it('usa o fallback sem andamentos', () => {
    expect(dominantTempo([], 1000, 110)).toBe(110);
  });
});

describe('summarizeTiming', () => {
  it('resume tendência e oscilação', () => {
    const s = summarizeTiming([0.06, 0.07, 0.05, 0.02])!;
    expect(s.count).toBe(4);
    expect(s.meanOffsetSec).toBeCloseTo(0.05);
    expect(s.onTimePct).toBe(25);
    expect(describeTimingSummary(s)).toContain('tende a atrasar 50 ms');
  });

  it('null sem dados', () => {
    expect(summarizeTiming([])).toBeNull();
  });
});
