import { describe, expect, it } from 'vitest';
import { BASS_TUNINGS } from '../../music/tuning';
import {
  answerEcho,
  buildEchoPool,
  createEcho,
  ECHO_LEVELS,
  ECHO_LIVES,
  echoAccuracy,
  growEcho,
  timeoutEcho,
} from '../echo';
import {
  buildInvadersPool,
  createInvaders,
  INVADERS_LEVELS,
  INVADERS_LIVES,
  invadersInWave,
  shootInvaders,
  stepInvaders,
} from '../invaders';
import {
  buildFlightCourse,
  createFlight,
  FLIGHT_LEVELS,
  FLIGHT_MAX_FRET,
  foldOctave,
  stepFlight,
  tunnelAt,
  sectionAt,
} from '../pitchFlight';

const tunings = Object.values(BASS_TUNINGS);

/** Gerador determinístico para os testes. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Invasores do braço', () => {
  it('sorteia só notas do nível, na corda e casa certas, em todas as afinações', () => {
    for (const tuning of tunings) {
      for (const level of INVADERS_LEVELS) {
        for (const p of buildInvadersPool(tuning, level)) {
          expect(p.midi).toBe(tuning.strings[p.stringIndex].midi + p.fret);
          expect(p.fret).toBeLessThanOrEqual(level.maxFret);
          if (level.naturalsOnly) expect([0, 2, 4, 5, 7, 9, 11]).toContain(p.midi % 12);
        }
      }
    }
  });

  it('quem acerta tudo passa de onda sem perder vida, e nunca há duas notas iguais na tela', () => {
    const g = createInvaders(BASS_TUNINGS['5-standard'], INVADERS_LEVELS[2]);
    const rng = seeded(7);
    let t = 0;
    while (g.wave < 4 && t < 600) {
      stepInvaders(g, 0.05, rng);
      t += 0.05;
      const pcs = g.enemies.map((e) => e.midi % 12);
      expect(new Set(pcs).size).toBe(pcs.length);
      const low = g.enemies.find((e) => e.progress > 0.4);
      if (low) expect(shootInvaders(g, low.midi + 0.2, false).type).toBe('hit');
    }
    expect(g.wave).toBe(4);
    expect(g.lives).toBe(INVADERS_LIVES);
    expect(g.hits).toBe(invadersInWave(1) + invadersInWave(2) + invadersInWave(3));
  });

  it('sem tocar, três invasores encerram o jogo', () => {
    const g = createInvaders(BASS_TUNINGS['4-standard'], INVADERS_LEVELS[0]);
    for (let i = 0; i < 2000 && !g.over; i++) stepInvaders(g, 0.05, seeded(i + 1));
    expect(g.over).toBe(true);
    expect(g.escaped).toBe(INVADERS_LIVES);
  });

  it('nota errada não destrói nada; oitava só vale com a tolerância ligada', () => {
    const g = createInvaders(BASS_TUNINGS['4-standard'], INVADERS_LEVELS[0]);
    g.enemies = [{ id: 1, midi: 28, stringIndex: 0, fret: 0, progress: 0.5 }];
    expect(shootInvaders(g, 30, true).type).toBe('wrong');
    expect(shootInvaders(g, 40, false).type).toBe('wrong');
    expect(shootInvaders(g, 40, true).type).toBe('hit');
    expect(shootInvaders(g, 40, true).type).toBe('idle');
  });
});

describe('Eco', () => {
  it('monta a escala numa posição tocável até a casa 12, em todas as afinações', () => {
    for (const tuning of tunings) {
      for (const level of ECHO_LEVELS) {
        for (let rootFret = 3; rootFret <= 7; rootFret++) {
          const pool = buildEchoPool(tuning, level, rootFret);
          expect(pool.map((n) => n.midi - pool[0].midi)).toEqual(level.intervals);
          for (const n of pool) {
            expect(n.midi).toBe(tuning.strings[n.stringIndex].midi + n.fret);
            expect(Math.abs(n.fret - rootFret)).toBeLessThanOrEqual(4);
          }
        }
      }
    }
  });

  it('frase certa pontua e cresce uma nota, mantendo o começo', () => {
    const rng = seeded(3);
    const g = createEcho(BASS_TUNINGS['4-standard'], ECHO_LEVELS[0], rng);
    for (let round = 0; round < 10; round++) {
      const before = [...g.phrase];
      const results = before.map((n) => answerEcho(g, n.midi, false).type);
      expect(results[results.length - 1]).toBe('complete');
      growEcho(g, rng);
      expect(g.phrase.slice(0, -1)).toEqual(before);
    }
    for (let i = 1; i < g.phrase.length; i++) expect(g.phrase[i].midi).not.toBe(g.phrase[i - 1].midi);
    expect(echoAccuracy(g)).toBe(100);
  });

  it('erro volta ao começo da frase, tira vida e reduz os pontos da rodada', () => {
    const g = createEcho(BASS_TUNINGS['6-standard'], ECHO_LEVELS[1], seeded(5));
    answerEcho(g, g.phrase[0].midi, false);
    const wrong = answerEcho(g, g.phrase[1].midi + 1, false);
    expect(wrong).toEqual({ type: 'wrong', expected: g.phrase[1] });
    expect(g.position).toBe(0);
    expect(g.lives).toBe(ECHO_LIVES - 1);
    const last = g.phrase.map((n) => answerEcho(g, n.midi, false)).pop();
    expect(last).toEqual({ type: 'complete', points: g.phrase.length * 50 });
    timeoutEcho(g);
    timeoutEcho(g);
    expect(g.over).toBe(true);
  });
});

describe('Voo do pitch', () => {
  it('gera túneis contínuos dentro das casas 1 a 12', () => {
    for (const level of FLIGHT_LEVELS) {
      for (let seed = 1; seed <= 40; seed++) {
        const course = buildFlightCourse(33, level, seeded(seed * 991));
        expect(course).toHaveLength(level.sections);
        course.forEach((s, i) => {
          if (i > 0) expect(s.start).toBeGreaterThan(course[i - 1].end + 1);
          expect(s.end).toBe(s.points[s.points.length - 1].t);
          for (const p of s.points) {
            expect(p.midi).toBeGreaterThanOrEqual(34);
            expect(p.midi).toBeLessThanOrEqual(33 + FLIGHT_MAX_FRET);
          }
          if (s.kind === 'slide') expect(s.endFret).not.toBe(s.startFret);
        });
      }
    }
  });

  /** Joga o voo inteiro com uma função que diz a altura tocada em cada instante. */
  const fly = (levelIdx: number, lag: number, play: (center: number) => number | null) => {
    const g = createFlight(33, FLIGHT_LEVELS[levelIdx], seeded(11));
    for (let i = 0; i < 20000 && !g.over; i++) {
      const t = g.time + 1 / 60 - lag;
      const s = sectionAt(g.course, t);
      stepFlight(g, 1 / 60, s ? play(tunnelAt(s, t).midi) : null, lag);
    }
    return g;
  };

  it('voo perfeito completa com precisão total, com e sem latência', () => {
    for (const lag of [0, 0.18]) {
      const g = fly(2, lag, (c) => c);
      expect(g.finished).toBe(true);
      expect(g.insideSec).toBeCloseTo(g.judgedSec);
    }
  });

  it('slide em degraus de meio tom, como num baixo com trastes, fica dentro do túnel', () => {
    const g = fly(1, 0, (c) => Math.round(c));
    expect(g.finished).toBe(true);
    expect(g.insideSec / g.judgedSec).toBeGreaterThan(0.97);
  });

  it('silêncio ou meio tom fora derruba a nave; fretless recusa 40 cents de erro', () => {
    expect(fly(1, 0, () => null).finished).toBe(false);
    expect(fly(0, 0, (c) => c + 1).finished).toBe(false);
    expect(fly(3, 0, (c) => c + 0.4).finished).toBe(false);
    expect(fly(3, 0, (c) => c + 0.2).finished).toBe(true);
  });

  it('corrige a oitava só nas graves e com tolerância ligada', () => {
    expect(foldOctave(47.1, 35, true)).toBeCloseTo(35.1);
    expect(foldOctave(47.1, 35, false)).toBeCloseTo(47.1);
    expect(foldOctave(57, 45, true)).toBe(57);
  });
});
