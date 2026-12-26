import { planFrettingHand, planPluckingHand } from '../../music/handPlan';
import { SongNote } from '../../music/types';
import type { PerformedNote } from '../avatar/handMotion';

/** Sequência inteira para o baixista 3D, que prepara cada dedo antes da nota. */
export function performedNotes(notes: SongNote[], secPerBeat: number): PerformedNote[] {
  const fretting = planFrettingHand(notes);
  const plucking = planPluckingHand(notes);
  return notes.map((n, i) => ({
    start: n.startBeat * secPerBeat,
    end: (n.startBeat + n.durationBeats) * secPerBeat,
    fretting: { step: fretting[i], stringIndex: n.stringIndex, fret: n.fret, ghost: n.technique === 'ghost' },
    pluck: plucking[i],
    accent: Number.isInteger(n.startBeat),
  }));
}
