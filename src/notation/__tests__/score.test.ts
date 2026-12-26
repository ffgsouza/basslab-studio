import { describe, expect, it } from 'vitest';
import { ACADEMIC_CURRICULUM } from '../../curriculum/academicCurriculum';
import { buildRepertoireSong, REPERTOIRE } from '../../music/repertoire';
import { PlayableSong, SongNote } from '../../music/types';
import { buildScore, ScoreBar, TICKS } from '../score';
import { spellPitch } from '../spelling';

/** [começo, duração, altura] */
function song(notes: [number, number, number?][], timeSignature: [number, number] = [4, 4]): PlayableSong {
  return {
    id: 't',
    title: 't',
    source: 'tab',
    bpm: 100,
    timeSignature,
    stringCount: 4,
    notes: notes.map(([startBeat, durationBeats, midi = 33], i): SongNote => ({
      id: String(i),
      midi,
      stringIndex: 1,
      fret: midi - 33,
      finger: 0,
      startBeat,
      durationBeats,
    })),
  };
}

/** "4" = semínima, "8." = colcheia pontuada, "r8" = pausa, "~" = ligada à próxima. */
const figures = (bar: ScoreBar) =>
  bar.events
    .map((e) => `${e.notes.length === 0 ? 'r' : ''}${e.base}${e.dots ? '.' : ''}${e.tieToNext ? '~' : ''}`)
    .join(' ');

describe('figuras rítmicas', () => {
  it('recompõe a figura das notas tocadas um pouco mais curtas', () => {
    const score = buildScore(song([[0, 1.84], [2, 0.92], [3, 0.46], [3.5, 0.46]]));
    expect(figures(score.bars[0])).toBe('2 4 8 8');
    expect(score.bars[0].beams).toEqual([[2, 3]]);
  });

  it('escreve a pausa que existe e não a que é só articulação', () => {
    expect(figures(buildScore(song([[0, 0.5], [1, 0.46], [1.5, 0.46], [3, 0.92]])).bars[0])).toBe('8 r8 8 8 r4 4');
    expect(figures(buildScore(song([[0, 2.76]])).bars[0])).toBe('2. r4');
  });

  it('síncope que atravessa o meio do compasso sai ligada', () => {
    expect(figures(buildScore(song([[0, 1.5], [1.5, 1], [2.5, 1.5]])).bars[0])).toBe('4. 8~ 8 4.');
  });

  it('nota que passa do compasso fica ligada, sem repetir o acidente', () => {
    const { bars } = buildScore(song([[3, 2, 34], [5, 3, 34]]));
    expect(figures(bars[0])).toBe('r2 r4 4~');
    expect(figures(bars[1])).toBe('4 2.');
    expect(bars[0].events[2].notes[0].accidental).not.toBeNull();
    expect(bars[1].events[0].notes[0].accidental).toBeNull();
    expect(bars[1].events[1].notes[0].accidental).not.toBeNull();
  });

  it('reconhece tercinas e semicolcheias, mesmo tocadas com folga', () => {
    const { bars } = buildScore(
      song([[0, 0.3], [0.34, 0.3], [0.66, 0.3], [1.01, 0.2], [1.26, 0.2], [1.49, 0.2], [1.76, 0.2], [2, 2]])
    );
    expect(figures(bars[0])).toBe('8 8 8 16 16 16 16 2');
    expect(bars[0].tuplets).toEqual([{ from: 0, to: 2, number: 3 }]);
  });

  it('suingue: semínima e colcheia de tercina', () => {
    const { bars } = buildScore(song([[0, 0.62], [2 / 3, 0.3], [1, 3]]));
    expect(figures(bars[0])).toBe('4 8 2.');
    expect(bars[0].tuplets).toHaveLength(1);
  });

  it('6/8 tem três semínimas de duração e agrupa de três em três colcheias', () => {
    const score = buildScore(song([[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 1.5], [3, 3]], [6, 8]));
    expect(score.barBeats).toBe(3);
    expect(figures(score.bars[0])).toBe('8 8 8 4.');
    expect(score.bars[0].beams).toEqual([[0, 1, 2]]);
    expect(figures(score.bars[1])).toBe('2.');
  });

  it('compasso vazio leva pausa inteira', () => {
    const { bars } = buildScore(song([[0, 4], [8, 4]]));
    expect(bars[1].events).toMatchObject([{ base: 1, fullBar: true, notes: [] }]);
  });
});

describe('alturas', () => {
  const cMajor = { fifths: 0, minor: false };
  it('escreve o baixo uma oitava acima, com a grafia da tonalidade', () => {
    expect(spellPitch(40, cMajor)).toEqual({ step: 2 * 7 + 2, alter: 0 });
    expect(spellPitch(46, { fifths: -1, minor: false })).toEqual({ step: 2 * 7 + 6, alter: -1 });
    expect(spellPitch(44, { fifths: 0, minor: true })).toEqual({ step: 2 * 7 + 4, alter: 1 });
    // Fá bemol e Si sustenido trocam de oitava com a letra
    expect(spellPitch(48, { fifths: 4, minor: true })).toEqual({ step: 2 * 7 + 6, alter: 1 });
    expect(buildScore(song([[0, 4, 28]])).lowestStep).toBe(2 * 7 + 2);
  });

  it('a grafia acompanha a cifra com acidente', () => {
    const s = song([[0, 4, 41], [4, 2, 30], [6, 2, 37], [8, 4, 41]]);
    s.notes[0].chordLabel = 'F7M';
    s.notes[1].chordLabel = 'Gb7';
    s.notes[3].chordLabel = 'F7M';
    const { bars } = buildScore(s);
    expect(bars[1].events.map((e) => [e.notes[0].step % 7, e.notes[0].accidental])).toEqual([[4, 'flat'], [1, 'flat']]);
    s.notes[1].chordLabel = 'F#7';
    expect(buildScore(s).bars[1].events.map((e) => e.notes[0].accidental)).toEqual(['sharp', 'sharp']);
  });

  it('bequadro anula o acidente dentro do mesmo compasso', () => {
    // Sol maior com uma passagem cromática
    const { bars } = buildScore(
      song([[0, 1, 42], [1, 1, 41], [2, 1, 42], [3, 1, 42], [4, 4, 43], [8, 4, 38], [12, 4, 43], [16, 4, 35]])
    );
    expect(bars[0].events.map((e) => e.notes[0].accidental)).toEqual(['sharp', 'natural', 'sharp', null]);
  });
});

describe('todas as músicas e lições', () => {
  const songs = [...REPERTOIRE.map(buildRepertoireSong), ...ACADEMIC_CURRICULUM.map((l) => l.song)];
  it.each(songs.map((s) => [s.title, s] as const))('%s: compassos fecham e nenhuma nota some', (_, s) => {
    const { bars, barBeats } = buildScore(s);
    let attacks = 0;
    for (const bar of bars) {
      let tick = 0;
      for (const e of bar.events) {
        expect(e.tick).toBe(tick);
        tick += e.ticks;
        if (e.notes.length > 0 && !e.tieFromPrevious) attacks += e.notes.length;
        const tuplet = bar.tuplets.some((t) => bar.events.indexOf(e) >= t.from && bar.events.indexOf(e) <= t.to);
        const plain = e.fullBar ? e.ticks : (96 / e.base) * (e.dots ? 1.5 : 1);
        expect(e.ticks).toBeCloseTo(tuplet ? (plain * 2) / 3 : plain);
      }
      expect(tick).toBe(barBeats * TICKS);
    }
    expect(attacks).toBe(s.notes.length);
  });
});
