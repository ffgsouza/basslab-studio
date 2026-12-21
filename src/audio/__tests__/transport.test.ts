import { describe, expect, it } from 'vitest';
import {
  BeatClock,
  gridIndicesInRange,
  itemsStartingInRange,
  splitLoopRange,
} from '../transport';

describe('BeatClock', () => {
  it('converte tempo do áudio em batidas e de volta', () => {
    const clock = new BeatClock(0, 10, 120);
    expect(clock.beatAt(10)).toBeCloseTo(0);
    expect(clock.beatAt(11)).toBeCloseTo(2);
    expect(clock.timeAt(4)).toBeCloseTo(12);
  });

  it('respeita batida inicial diferente de zero (retomar do meio)', () => {
    const clock = new BeatClock(8, 5, 60);
    expect(clock.beatAt(5)).toBeCloseTo(8);
    expect(clock.beatAt(7)).toBeCloseTo(10);
  });

  it('não acumula deriva: posição depende só do relógio, não de quadros', () => {
    const clock = new BeatClock(0, 0, 100);
    // Equivalente a 10 minutos de reprodução, consultado uma única vez
    expect(clock.beatAt(600)).toBeCloseTo(1000, 6);
  });

  it('troca de andamento mantém a posição contínua no ponto de âncora', () => {
    const clock = new BeatClock(0, 0, 120);
    const before = clock.beatAt(2); // 4 batidas
    clock.setBpm(60, 2);
    expect(clock.beatAt(2)).toBeCloseTo(before);
    expect(clock.beatAt(3)).toBeCloseTo(before + 1);
    expect(clock.timeAt(6)).toBeCloseTo(4);
  });
});

describe('gridIndicesInRange', () => {
  it('lista semínimas no intervalo semiaberto', () => {
    expect(gridIndicesInRange(0, 4, 1)).toEqual([0, 1, 2, 3]);
    expect(gridIndicesInRange(0.5, 3, 1)).toEqual([1, 2]);
  });

  it('lista semicolcheias e lida com contagem negativa', () => {
    expect(gridIndicesInRange(0, 1, 0.25)).toEqual([0, 1, 2, 3]);
    expect(gridIndicesInRange(-2, 0, 1)).toEqual([-2, -1]);
  });

  it('janelas consecutivas não repetem nem pulam eventos', () => {
    const edges = [0, 0.13, 0.5, 0.5, 1.07, 2.6, 4];
    const all: number[] = [];
    for (let i = 0; i < edges.length - 1; i++) {
      all.push(...gridIndicesInRange(edges[i], edges[i + 1], 0.25));
    }
    expect(all).toEqual(Array.from({ length: 16 }, (_, k) => k));
  });

  it('devolve vazio para intervalo vazio ou passo inválido', () => {
    expect(gridIndicesInRange(2, 2, 1)).toEqual([]);
    expect(gridIndicesInRange(0, 2, 0)).toEqual([]);
  });
});

describe('splitLoopRange', () => {
  it('quebra o intervalo na virada do loop', () => {
    expect(splitLoopRange(14, 18, 16)).toEqual([
      { iteration: 0, from: 14, to: 16 },
      { iteration: 1, from: 0, to: 2 },
    ]);
  });

  it('sem loop devolve um único trecho', () => {
    expect(splitLoopRange(3, 5, Infinity)).toEqual([{ iteration: 0, from: 3, to: 5 }]);
  });
});

describe('itemsStartingInRange', () => {
  it('seleciona itens pelo startBeat em [from, to)', () => {
    const notes = [{ startBeat: 0 }, { startBeat: 1 }, { startBeat: 2 }];
    expect(itemsStartingInRange(notes, 1, 2).map((x) => x.index)).toEqual([1]);
    expect(itemsStartingInRange(notes, 0, 3).map((x) => x.index)).toEqual([0, 1, 2]);
  });
});
