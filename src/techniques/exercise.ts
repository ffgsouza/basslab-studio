import { BassTuning, NoteTechnique, PlayableSong } from '../music/types';
import {
  Articulation,
  ExerciseStep,
  Finger,
  ResolvedExercise,
  ResolvedNote,
  StringName,
  TechniqueExercise,
} from './types';

export const BEATS_PER_BAR = 4;

/** Alturas da afinação padrão em que os exercícios foram escritos. */
const STANDARD_MIDI: Record<StringName, number> = { E: 28, A: 33, D: 38, G: 43 };
const ORDER: StringName[] = ['E', 'A', 'D', 'G'];

/**
 * Semitons acima da corda solta que soam em cada nó de harmônico natural.
 * Tocar no nó 1/n da corda isola o n-ésimo harmônico: 12 * log2(n).
 */
const HARMONIC_SEMITONES: Record<number, number> = { 12: 12, 7: 19, 5: 24 };

export function harmonicSemitones(fret: number): number | null {
  return HARMONIC_SEMITONES[fret] ?? null;
}

const GHOSTS: ReadonlySet<Articulation> = new Set(['ghost', 'ghost-slap', 'ghost-pop', 'ghost-left']);
/** Notas que continuam a vibração da anterior, sem novo ataque da mão direita. */
const LEGATO: ReadonlySet<Articulation> = new Set(['hammer', 'pull', 'slide', 'tap']);

export function isGhost(art: Articulation): boolean {
  return GHOSTS.has(art);
}

export function isLegato(art: Articulation): boolean {
  return LEGATO.has(art);
}

/** Índice da corda E no instrumento: 0 no baixo de 4, 1 nos de 5 e 6 (que têm o Si grave). */
function lowStringOffset(tuning: BassTuning): number {
  return tuning.stringCount === 4 ? 0 : 1;
}

/** Em Drop D a corda grave desce um tom: a mesma nota fica duas casas acima. */
export function lowStringFretShift(tuning: BassTuning): number {
  return tuning.id === '4-drop-d' ? 2 : 0;
}

export function resolveExercise(exercise: TechniqueExercise, tuning: BassTuning): ResolvedExercise {
  const offset = lowStringOffset(tuning);
  const shift = lowStringFretShift(tuning);
  const notes: ResolvedNote[] = [];
  let beat = 0;

  exercise.steps.forEach((step: ExerciseStep, i) => {
    if ('rest' in step) {
      beat += step.rest;
      return;
    }
    const stringIndex = ORDER.indexOf(step.string) + offset;
    const open = tuning.strings[stringIndex].midi;
    const fretShift = step.string === 'E' ? shift : 0;
    const fret = step.fret + fretShift;
    const finger: Finger = fretShift > 0 && step.finger === 0 ? 1 : step.finger;
    const semis = step.art === 'harmonic' ? (harmonicSemitones(step.fret) ?? fret) : fret;
    notes.push({
      id: `${exercise.id}-${i}`,
      midi: open + semis,
      stringIndex,
      fret,
      finger,
      startBeat: beat,
      beats: step.beats,
      art: step.art,
      hand: step.hand,
      bendCents: step.bendCents,
    });
    beat += step.beats;
  });

  return {
    id: exercise.id,
    title: exercise.title,
    bpm: exercise.bpm,
    stringCount: tuning.stringCount,
    notes,
    totalBeats: Math.max(1, Math.ceil(beat / BEATS_PER_BAR - 1e-6)) * BEATS_PER_BAR,
  };
}

/** Altura escrita (afinação padrão), usada nos testes do catálogo. */
export function writtenMidi(string: StringName, fret: number): number {
  return STANDARD_MIDI[string] + fret;
}

/** Articulações em que a altura ouvida não é, o tempo todo, a da casa. */
const NOT_FRETTED_PITCH: ReadonlySet<Articulation> = new Set(['harmonic', 'bend', 'vibrato']);

const SONG_TECHNIQUE: Partial<Record<Articulation, NoteTechnique>> = {
  slap: 'slap',
  pop: 'pop',
  hammer: 'hammer',
  pull: 'pull',
  slide: 'slide',
};

/**
 * Converte para o formato do Simulador. Devolve null quando o exercício tem ghost note,
 * harmônico, bend ou vibrato: o modo guiado espera a altura exata da casa em cada nota, e
 * travaria ou acusaria erro onde a técnica está certa.
 */
export function exerciseToSong(exercise: ResolvedExercise, techniqueName: string): PlayableSong | null {
  if (exercise.notes.some((n) => isGhost(n.art) || NOT_FRETTED_PITCH.has(n.art))) return null;
  return {
    id: `tecnica-${exercise.id}`,
    title: `${techniqueName}: ${exercise.title}`,
    artist: 'Técnicas BassLab',
    // 'tab' faz o app manter a corda e a casa escritas, em vez de recalcular a posição
    source: 'tab',
    bpm: exercise.bpm,
    timeSignature: [BEATS_PER_BAR, 4],
    stringCount: exercise.stringCount,
    notes: exercise.notes.map((n) => ({
      id: n.id,
      midi: n.midi,
      stringIndex: n.stringIndex,
      fret: n.fret,
      finger: n.finger,
      startBeat: n.startBeat,
      durationBeats: n.beats * 0.95,
      technique: SONG_TECHNIQUE[n.art] ?? 'normal',
    })),
  };
}
