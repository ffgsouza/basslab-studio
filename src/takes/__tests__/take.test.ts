import { describe, expect, it } from 'vitest';
import { joinBlocks, toInt16 } from '../../audio/recorder';
import { SongNote } from '../../music/types';
import { encodeWav, outcomeOf, TakeBuilder, waveformPeaks } from '../take';

const SR = 1000;
const note = (midi: number, startBeat: number): SongNote => ({
  id: `${startBeat}`, midi, stringIndex: 0, fret: 0, finger: 0, startBeat, durationBeats: 1,
});
const info = { songTitle: 'Teste', bpm: 120, beatsPerBar: 4, barOffset: 2, latencySec: 0.1, calibrated: true, octaveTolerant: false };
const frames = (midi: number, from: number, to: number) =>
  Array.from({ length: Math.round((to - from) * 60) }, (_, i) => ({ time: from + i / 60, midi, exactMidi: midi, clarity: 1 }));

describe('TakeBuilder', () => {
  it('alinha gravação e referência descontando a latência', () => {
    const b = new TakeBuilder(info);
    b.addClick(10, true); // contagem começa em 10 s no relógio do áudio
    const judge = b.addNote(note(28, 5), 0, 12, 0.5, 0.5);
    judge({ result: 'hit', timing: { offsetSec: 0.08, label: 'atrasado' }, played: { time: 12.18, end: 12.6, exactMidi: 28, midi: 28 } });
    b.addNote(note(30, 6), 0, 12.5, 0.5, null);

    const take = b.build({ samples: new Int16Array(3 * SR), sampleRate: SR, startTime: 9.9 }, frames(28, 12.18, 12.6))!;
    expect(take.clicks[0].time).toBe(0);
    expect(take.notes[0]).toMatchObject({ bar: 4, beat: 2, result: 'hit' });
    expect(take.notes[0].time).toBeCloseTo(2);
    expect(outcomeOf(take.notes[0])).toBe('late');
    // O som da nota aparece na gravação em 12,18 s; na linha do tempo fica 80 ms depois da referência
    expect(take.sounds[0].time).toBeCloseTo(2.08);
    expect(take.audio.offset + (12.18 - 9.9)).toBeCloseTo(2.08);
    expect([take.hits, take.judged, take.notes.length]).toEqual([1, 1, 2]);
  });

  it('sem calibração, desconta o desvio comum e julga de novo', () => {
    const b = new TakeBuilder({ ...info, calibrated: false });
    // O aparelho atrasa 80 ms além do palpite; a terceira nota atrasou mais 130 e tinha sido perdida
    const starts = [0, 1, 2, 3, 4, 5].map((t) => t + 0.18 + (t === 2 ? 0.13 : 0));
    const heard = starts.flatMap((t) => frames(28, t, t + 0.6));
    starts.forEach((_, i) =>
      b.addNote(note(28, i), 0, i, 1, 1)(
        i === 2
          ? { result: 'missed', timing: null, played: null }
          : { result: 'hit', timing: { offsetSec: 0.08, label: 'atrasado' }, played: null }
      )
    );
    const take = b.build({ samples: new Int16Array(10), sampleRate: SR, startTime: 0 }, heard)!;
    expect(take.notes.map(outcomeOf)).toEqual(['ok', 'ok', 'late', 'ok', 'ok', 'ok']);
    expect(take.audio.offset).toBeCloseTo(-0.18);
  });

  it('descarta notas que ficaram sem veredito e gravação sem nota', () => {
    const b = new TakeBuilder(info);
    b.addNote(note(28, 0), 0, 1, 0.5, 0.5);
    expect(b.build({ samples: new Int16Array(10), sampleRate: SR, startTime: 0 }, [])).toBeNull();
  });
});

describe('áudio gravado', () => {
  it('põe cada bloco na posição certa mesmo se um se perder', () => {
    const audio = joinBlocks(
      [
        { start: 2000, samples: toInt16(new Float32Array([1, 1])) },
        { start: 2004, samples: toInt16(new Float32Array([-1, 2])) },
      ],
      SR
    )!;
    expect([...audio.samples]).toEqual([32767, 32767, 0, 0, -32767, 32767]);
    expect(audio.startTime).toBe(2);
    expect(joinBlocks([], SR)).toBeNull();
  });

  it('gera WAV PCM mono de 16 bits', () => {
    const view = new DataView(encodeWav(new Int16Array([1, -2]), 48000));
    expect(view.byteLength).toBe(48);
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(40, true)).toBe(4);
    expect(view.getInt16(46, true)).toBe(-2);
  });

  it('normaliza os picos da onda', () => {
    expect([...waveformPeaks({ samples: new Int16Array([0, 100, -200, 0]), sampleRate: 100, offset: 0 }, 0.02)]).toEqual([0.5, 1]);
  });
});
