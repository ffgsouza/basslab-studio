import { describe, expect, it } from 'vitest';
import { barIndexAt, formatTime, noteIndexAt, parseRegion } from '../region';

describe('trecho da vídeo-aula', () => {
  it('prende o trecho aos limites da música', () => {
    expect(parseRegion(2, 4, 8)).toEqual({ from: 1, to: 4 });
    expect(parseRegion(0, 99, 8)).toEqual({ from: 0, to: 8 });
    expect(parseRegion(5, 2, 8)).toEqual({ from: 4, to: 5 });
    expect(parseRegion(NaN, NaN, 8)).toEqual({ from: 0, to: 1 });
  });

  it('no loop, repete o trecho para a frente; sem loop, só a volta atual', () => {
    const region = { from: 2, to: 4 };
    const slots = [-1, 0, 1, 2, 3, 4];
    expect(slots.map((s) => barIndexAt(s, region, true, 0))).toEqual([null, 2, 3, 2, 3, 2]);
    expect(slots.map((s) => barIndexAt(s, region, false, 1))).toEqual([null, null, null, 2, 3, null]);
  });

  it('acha a nota que está soando sem sair do trecho', () => {
    const notes = [0, 1, 1, 2, 5].map((startBeat) => ({ startBeat }));
    expect(noteIndexAt(notes, 0.5, 0)).toBe(0);
    expect(noteIndexAt(notes, 1, 0)).toBe(2);
    expect(noteIndexAt(notes, 9, 0)).toBe(4);
    expect(noteIndexAt(notes, 4.5, 4)).toBe(-1);
  });

  it('mostra o tempo em minutos e segundos', () => {
    expect(formatTime(75.9)).toBe('1:15');
    expect(formatTime(-1)).toBe('0:00');
  });
});
