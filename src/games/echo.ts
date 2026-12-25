import { midiMatches } from '../audio/timing';
import { getAllPositionsForMidi } from '../music/tuning';
import { BassTuning } from '../music/types';

/** Eco: o app toca uma frase, o jogador repete, e a frase ganha uma nota a cada acerto. */

export interface EchoLevel {
  id: string;
  label: string;
  description: string;
  intervals: number[];
  startLength: number;
  /** Mostra todas as notas no braço enquanto a frase toca. Nos demais, só a primeira. */
  showPhrase: boolean;
  noteSec: number;
}

export const ECHO_LEVELS: EchoLevel[] = [
  {
    id: 'iniciante',
    label: 'Iniciante',
    description: 'Pentatônica maior, com as notas acesas no braço.',
    intervals: [0, 2, 4, 7, 9, 12],
    startLength: 2,
    showPhrase: true,
    noteSec: 0.7,
  },
  {
    id: 'intermediario',
    label: 'Intermediário',
    description: 'Escala maior de ouvido. Só a primeira nota aparece.',
    intervals: [0, 2, 4, 5, 7, 9, 11, 12],
    startLength: 2,
    showPhrase: false,
    noteSec: 0.6,
  },
  {
    id: 'avancado',
    label: 'Avançado',
    description: 'Todas as notas de uma oitava. Só a primeira aparece.',
    intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    startLength: 3,
    showPhrase: false,
    noteSec: 0.5,
  },
];

export const ECHO_LIVES = 3;
/** Tempo para tocar cada nota antes de contar como erro. */
export const ECHO_NOTE_TIMEOUT_SEC = 6;

export interface EchoNote {
  midi: number;
  stringIndex: number;
  fret: number;
}

export interface EchoState {
  level: EchoLevel;
  pool: EchoNote[];
  phrase: EchoNote[];
  /** Quantas notas da frase já foram repetidas nesta tentativa. */
  position: number;
  lives: number;
  score: number;
  bestLength: number;
  right: number;
  wrong: number;
  /** Pediu para ouvir de novo ou errou: a rodada vale metade. */
  assisted: boolean;
  over: boolean;
}

export type EchoAnswer =
  | { type: 'advance' }
  | { type: 'complete'; points: number }
  | { type: 'wrong'; expected: EchoNote }
  | { type: 'idle' };

/** Notas do nível em uma só posição da mão, com a tônica na corda E (ou na mais grave). */
export function buildEchoPool(tuning: BassTuning, level: EchoLevel, rootFret: number): EchoNote[] {
  const rootString = tuning.strings.find((s) => s.midi >= 26) ?? tuning.strings[0];
  const root = rootString.midi + rootFret;
  const handCenter = rootFret + 1;
  return level.intervals.map((iv) => {
    const options = getAllPositionsForMidi(root + iv, tuning).filter((p) => p.stringIndex >= rootString.index);
    const best = options.reduce((a, b) =>
      Math.abs(b.fret - handCenter) < Math.abs(a.fret - handCenter) ? b : a
    );
    return { midi: best.midi, stringIndex: best.stringIndex, fret: best.fret };
  });
}

function pickNext(state: EchoState, rng: () => number): EchoNote {
  const last = state.phrase[state.phrase.length - 1];
  // Sem nota repetida em seguida nem salto de oitava: são os casos que o microfone confunde
  const options = state.pool.filter((n) => !last || (n.midi !== last.midi && Math.abs(n.midi - last.midi) !== 12));
  return options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
}

export function createEcho(tuning: BassTuning, level: EchoLevel, rng: () => number = Math.random): EchoState {
  const rootFret = 3 + Math.min(4, Math.floor(rng() * 5));
  const state: EchoState = {
    level,
    pool: buildEchoPool(tuning, level, rootFret),
    phrase: [],
    position: 0,
    lives: ECHO_LIVES,
    score: 0,
    bestLength: 0,
    right: 0,
    wrong: 0,
    assisted: false,
    over: false,
  };
  state.phrase.push(state.pool[0]);
  while (state.phrase.length < level.startLength) state.phrase.push(pickNext(state, rng));
  return state;
}

/** Próxima rodada: a mesma frase com mais uma nota. */
export function growEcho(state: EchoState, rng: () => number = Math.random): void {
  state.phrase.push(pickNext(state, rng));
  state.position = 0;
  state.assisted = false;
}

function failEcho(state: EchoState): EchoAnswer {
  const expected = state.phrase[state.position];
  state.wrong++;
  state.lives--;
  state.position = 0;
  state.assisted = true;
  if (state.lives <= 0) state.over = true;
  return { type: 'wrong', expected };
}

export function answerEcho(state: EchoState, exactMidi: number, octaveTolerant: boolean): EchoAnswer {
  if (state.over || state.position >= state.phrase.length) return { type: 'idle' };
  if (!midiMatches(exactMidi, state.phrase[state.position].midi, { octaveTolerant })) return failEcho(state);
  state.right++;
  state.position++;
  if (state.position < state.phrase.length) return { type: 'advance' };
  state.bestLength = Math.max(state.bestLength, state.phrase.length);
  const points = state.phrase.length * (state.assisted ? 50 : 100);
  state.score += points;
  return { type: 'complete', points };
}

export function timeoutEcho(state: EchoState): EchoAnswer {
  if (state.over) return { type: 'idle' };
  return failEcho(state);
}

export function echoAccuracy(s: Pick<EchoState, 'right' | 'wrong'>): number {
  const total = s.right + s.wrong;
  return total === 0 ? 0 : Math.round((s.right / total) * 100);
}
