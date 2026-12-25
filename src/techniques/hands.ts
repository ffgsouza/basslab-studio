import { HandNote, planPluckingHand, PluckKind, PluckStep } from '../music/handPlan';
import { isGhost } from './exercise';
import { Articulation, ResolvedNote } from './types';

export interface ExerciseHandNote extends HandNote {
  startBeat: number;
  durationBeats: number;
}

export interface ExerciseHands {
  notes: ExerciseHandNote[];
  /** null quando não há pose desenhada para o ataque (palheta e palm mute). */
  plucking: PluckStep[] | null;
}

const PLUCK_KIND: Record<Articulation, PluckKind | null> = {
  finger: 'finger',
  bend: 'finger',
  vibrato: 'finger',
  ghost: 'finger',
  harmonic: 'finger',
  slap: 'slap',
  'ghost-slap': 'slap',
  pop: 'pop',
  'ghost-pop': 'pop',
  hammer: 'legato',
  pull: 'legato',
  slide: 'legato',
  'ghost-left': 'legato',
  pick: null,
  'palm-mute': null,
  tap: null,
};

/**
 * Leva o dedilhado escrito no exercício para as mãos animadas. Devolve null no tapping: a mão
 * da escala apareceria na casa que é tocada pela mão direita.
 */
export function exerciseHands(notes: readonly ResolvedNote[]): ExerciseHands | null {
  if (notes.some((n) => n.art === 'tap')) return null;

  const handNotes: ExerciseHandNote[] = notes.map((n) => ({
    stringIndex: n.stringIndex,
    fret: n.fret,
    finger: n.finger,
    startBeat: n.startBeat,
    durationBeats: n.beats,
    // Para a mão da escala, 'ghost' é "encostar sem apertar", o mesmo gesto do harmônico
    technique: isGhost(n.art) || n.art === 'harmonic' ? 'ghost' : n.art === 'slide' ? 'slide' : 'normal',
  }));

  const rest = planPluckingHand(handNotes);
  const steps = notes.map((n, i): PluckStep | null => {
    const kind = PLUCK_KIND[n.art];
    if (kind === null) return null;
    const finger = kind === 'legato' ? null : kind === 'slap' ? 'p' : n.hand === 'm' ? 'm' : 'i';
    return { ...rest[i], kind, finger, ghost: isGhost(n.art) };
  });
  const complete = steps.every((s): s is PluckStep => s !== null);
  return { notes: handNotes, plucking: complete ? (steps as PluckStep[]) : null };
}
