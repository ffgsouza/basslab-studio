import { midiMatches } from '../audio/timing';
import { BassTuning } from '../music/types';

/** Invasores do braço: cada inimigo desce pela raia de uma corda e traz a nota que o destrói. */

export interface InvadersLevel {
  id: string;
  label: string;
  description: string;
  maxFret: number;
  naturalsOnly: boolean;
  /** Mostra a casa junto do nome da nota. */
  showFret: boolean;
  /** Tempo de queda na primeira onda. */
  fallSec: number;
  spawnSec: number;
}

export const INVADERS_LEVELS: InvadersLevel[] = [
  {
    id: 'iniciante',
    label: 'Iniciante',
    description: 'Notas naturais até a casa 5, com a casa indicada.',
    maxFret: 5,
    naturalsOnly: true,
    showFret: true,
    fallSec: 11,
    spawnSec: 3.6,
  },
  {
    id: 'intermediario',
    label: 'Intermediário',
    description: 'Notas naturais até a casa 12, sem indicar a casa.',
    maxFret: 12,
    naturalsOnly: true,
    showFret: false,
    fallSec: 10,
    spawnSec: 3,
  },
  {
    id: 'avancado',
    label: 'Avançado',
    description: 'Todas as notas até a casa 12, com sustenidos.',
    maxFret: 12,
    naturalsOnly: false,
    showFret: false,
    fallSec: 8,
    spawnSec: 2.4,
  },
];

export const INVADERS_LIVES = 3;
const NATURAL_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
const WAVE_BREAK_SEC = 2;
const MIN_FALL_SEC = 3.5;
const MIN_SPAWN_SEC = 1.1;

export interface Invader {
  id: number;
  midi: number;
  stringIndex: number;
  fret: number;
  /** 0 = topo, 1 = chegou à base. */
  progress: number;
}

export interface InvadersState {
  level: InvadersLevel;
  pool: Array<Pick<Invader, 'midi' | 'stringIndex' | 'fret'>>;
  enemies: Invader[];
  wave: number;
  toSpawn: number;
  spawnIn: number;
  nextId: number;
  lastMidi: number | null;
  lives: number;
  score: number;
  combo: number;
  maxCombo: number;
  hits: number;
  wrong: number;
  escaped: number;
  over: boolean;
}

export type InvadersEvent = { type: 'escape'; enemy: Invader } | { type: 'wave'; wave: number } | { type: 'over' };

export type InvadersShot = { type: 'hit'; enemy: Invader; points: number } | { type: 'wrong' } | { type: 'idle' };

export function invadersInWave(wave: number): number {
  return 5 + wave;
}

export function buildInvadersPool(tuning: BassTuning, level: InvadersLevel): InvadersState['pool'] {
  return tuning.strings.flatMap((s) =>
    Array.from({ length: level.maxFret + 1 }, (_, fret) => ({
      midi: s.midi + fret,
      stringIndex: s.index,
      fret,
    })).filter((p) => !level.naturalsOnly || NATURAL_PCS.has(p.midi % 12))
  );
}

export function createInvaders(tuning: BassTuning, level: InvadersLevel): InvadersState {
  return {
    level,
    pool: buildInvadersPool(tuning, level),
    enemies: [],
    wave: 1,
    toSpawn: invadersInWave(1),
    spawnIn: 0.6,
    nextId: 1,
    lastMidi: null,
    lives: INVADERS_LIVES,
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    wrong: 0,
    escaped: 0,
    over: false,
  };
}

function waveSpeed(wave: number): number {
  return Math.pow(0.92, wave - 1);
}

function spawn(state: InvadersState, rng: () => number): void {
  // Sem repetir a classe de nota na tela: com tolerância de oitava, dois "E" seriam ambíguos
  const busy = new Set(state.enemies.map((e) => e.midi % 12));
  if (state.lastMidi !== null) busy.add(state.lastMidi % 12);
  const free = state.pool.filter((p) => !busy.has(p.midi % 12));
  // Prefere raia vazia, para um inimigo não cobrir o rótulo do outro
  const lanes = new Set(state.enemies.map((e) => e.stringIndex));
  const freeLane = free.filter((p) => !lanes.has(p.stringIndex));
  const options = [freeLane, free, state.pool].find((o) => o.length > 0) ?? state.pool;
  const pick = options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
  state.enemies.push({ ...pick, id: state.nextId++, progress: 0 });
  state.lastMidi = pick.midi;
  state.toSpawn--;
}

export function stepInvaders(state: InvadersState, dt: number, rng: () => number = Math.random): InvadersEvent[] {
  if (state.over) return [];
  const events: InvadersEvent[] = [];
  const speed = waveSpeed(state.wave);

  const fall = Math.max(MIN_FALL_SEC, state.level.fallSec * speed);
  for (const e of state.enemies) e.progress += dt / fall;

  for (const e of state.enemies.filter((x) => x.progress >= 1)) {
    state.lives--;
    state.escaped++;
    state.combo = 0;
    events.push({ type: 'escape', enemy: e });
  }
  state.enemies = state.enemies.filter((e) => e.progress < 1);
  if (state.lives <= 0) {
    state.lives = 0;
    state.over = true;
    events.push({ type: 'over' });
    return events;
  }

  state.spawnIn -= dt;
  if (state.toSpawn > 0) {
    // Tela limpa no meio da onda: não faz o jogador esperar o próximo
    const waveStarted = state.toSpawn < invadersInWave(state.wave);
    if (waveStarted && state.enemies.length === 0) state.spawnIn = Math.min(state.spawnIn, 0.6);
    if (state.spawnIn <= 0) {
      spawn(state, rng);
      state.spawnIn = Math.max(MIN_SPAWN_SEC, state.level.spawnSec * speed);
    }
  } else if (state.enemies.length === 0) {
    state.wave++;
    state.toSpawn = invadersInWave(state.wave);
    state.spawnIn = WAVE_BREAK_SEC;
    events.push({ type: 'wave', wave: state.wave });
  }
  return events;
}

export function invadersMultiplier(combo: number): number {
  return Math.min(4, 1 + Math.floor(combo / 5));
}

/** Aplica uma nota tocada. Acerta primeiro a altura exata, depois a oitava (se tolerada). */
export function shootInvaders(state: InvadersState, exactMidi: number, octaveTolerant: boolean): InvadersShot {
  if (state.over || state.enemies.length === 0) return { type: 'idle' };
  const lowestFirst = [...state.enemies].sort((a, b) => b.progress - a.progress);
  const enemy =
    lowestFirst.find((e) => midiMatches(exactMidi, e.midi, { octaveTolerant: false })) ??
    lowestFirst.find((e) => midiMatches(exactMidi, e.midi, { octaveTolerant }));
  if (!enemy) {
    state.wrong++;
    // Perde um degrau do multiplicador, não o combo todo: corda solta raspada também cai aqui
    state.combo = Math.max(0, state.combo - 5);
    return { type: 'wrong' };
  }
  state.enemies = state.enemies.filter((e) => e !== enemy);
  state.combo++;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.hits++;
  const points = Math.round((100 + 50 * (1 - enemy.progress)) * invadersMultiplier(state.combo));
  state.score += points;
  return { type: 'hit', enemy, points };
}

export function invadersAccuracy(s: Pick<InvadersState, 'hits' | 'wrong' | 'escaped'>): number {
  const total = s.hits + s.wrong + s.escaped;
  return total === 0 ? 0 : Math.round((s.hits / total) * 100);
}
