import { StringCount } from '../music/types';

/** Cordas comuns a todos os baixos do app. Nas afinações de 5 e 6 cordas elas mudam de índice. */
export type StringName = 'E' | 'A' | 'D' | 'G';

/** Como a nota é produzida. Define o som, o símbolo na tablatura e o que o microfone avalia. */
export type Articulation =
  | 'finger'
  | 'pick'
  | 'palm-mute'
  | 'slap'
  | 'pop'
  | 'ghost'
  | 'ghost-slap'
  | 'ghost-pop'
  | 'ghost-left'
  | 'hammer'
  | 'pull'
  | 'slide'
  | 'bend'
  | 'vibrato'
  | 'tap'
  | 'harmonic';

export type Finger = 0 | 1 | 2 | 3 | 4;

export interface TechniqueStep {
  string: StringName;
  fret: number;
  /** Dedo da mão esquerda (0 = corda solta). */
  finger: Finger;
  /** Duração em batidas. */
  beats: number;
  art: Articulation;
  /** Mão que toca: i, m, a, p (polegar) ou ↓ ↑ para palheta. Vazio quando só a esquerda age. */
  hand?: string;
  /** Altura do bend, em cents. */
  bendCents?: number;
}

export interface RestStep {
  rest: number;
}

export type ExerciseStep = TechniqueStep | RestStep;

export interface TechniqueExercise {
  id: string;
  title: string;
  goal: string;
  bpm: number;
  /** Andamento em que vale a pena parar de acelerar e trocar de exercício. */
  targetBpm: number;
  steps: ExerciseStep[];
}

export type MicLevel = 'altura-tempo' | 'medidor' | 'parcial';

export interface MicCapability {
  level: MicLevel;
  measures: string;
  cannot: string;
}

export type TechniqueGroup = 'Mão direita' | 'Mão esquerda' | 'Duas mãos';

export interface Technique {
  id: string;
  name: string;
  aka?: string;
  group: TechniqueGroup;
  summary: string;
  symbol: string;
  rightHand: string[];
  leftHand: string[];
  sound: string;
  mistakes: string[];
  mic: MicCapability;
  /** Mostra o medidor de bend ou de vibrato na página. */
  meter?: 'bend' | 'vibrato';
  exercises: TechniqueExercise[];
}

/** Nota já posicionada na afinação atual. */
export interface ResolvedNote {
  id: string;
  /** Altura que soa. Em harmônicos naturais não é a da casa pressionada. */
  midi: number;
  stringIndex: number;
  fret: number;
  finger: Finger;
  startBeat: number;
  beats: number;
  art: Articulation;
  hand?: string;
  bendCents?: number;
}

export interface ResolvedExercise {
  id: string;
  title: string;
  bpm: number;
  stringCount: StringCount;
  notes: ResolvedNote[];
  /** Sempre compassos inteiros de 4/4. */
  totalBeats: number;
}
