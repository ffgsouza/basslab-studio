import { BassTuning, FretboardRegion, FretPosition, PlayableSong } from './types';
import { clampMidiToTuning, getAllPositionsForMidi, MAX_FRET } from './tuning';

function regionTargetFret(region: FretboardRegion): number {
  switch (region) {
    case 'low':
      return 2;
    case 'mid':
      return 6;
    case 'high':
      return 11;
  }
}

function assignFinger(fret: number, anchorFret: number): 0 | 1 | 2 | 3 | 4 {
  if (fret === 0) return 0;
  const effectiveAnchor = Math.max(1, anchorFret);
  const offset = fret - effectiveAnchor;
  if (offset <= 0) return 1;
  if (offset === 1) return 2;
  if (offset === 2) return 3;
  return 4;
}

/**
 * Dynamic programming solver that chooses ergonomic left-hand positions
 * across the bass neck, minimizing position shifts while keeping notes in the
 * preferred fretboard region.
 */
export function optimizeBassFingering(
  midiNotes: number[],
  tuning: BassTuning,
  preferredRegion: FretboardRegion = 'low',
  maxFret = MAX_FRET
): FretPosition[] {
  if (midiNotes.length === 0) return [];

  const targetFret = regionTargetFret(preferredRegion);

  // Build candidate positions for each note
  const candidatesPerNote = midiNotes.map((rawMidi) => {
    const midi = clampMidiToTuning(rawMidi, tuning, maxFret);
    const cands = getAllPositionsForMidi(midi, tuning, maxFret);
    if (cands.length > 0) return cands;
    // Fallback to open lowest string if unreachable (should never happen after clamp)
    return [{ stringIndex: 0, fret: 0, midi: tuning.strings[0].midi }];
  });

  const n = candidatesPerNote.length;
  const costs: number[][] = candidatesPerNote.map((cands) => new Array(cands.length).fill(Infinity));
  const backptr: number[][] = candidatesPerNote.map((cands) => new Array(cands.length).fill(0));

  // Initial note cost
  for (let j = 0; j < candidatesPerNote[0].length; j++) {
    const cand = candidatesPerNote[0][j];
    const regionDist = Math.abs(cand.fret - targetFret);
    const openBonus = preferredRegion === 'low' && cand.fret === 0 ? -1.2 : 0;
    const highFretPenalty = cand.fret > 14 ? (cand.fret - 14) * 0.6 : 0;
    costs[0][j] = regionDist * 0.7 + openBonus + highFretPenalty;
  }

  // DP transition
  for (let i = 1; i < n; i++) {
    const prevCands = candidatesPerNote[i - 1];
    const currCands = candidatesPerNote[i];
    for (let j = 0; j < currCands.length; j++) {
      const curr = currCands[j];
      const regionPenalty = Math.abs(curr.fret - targetFret) * 0.25;
      const highFretPenalty = curr.fret > 14 ? (curr.fret - 14) * 0.6 : 0;

      for (let k = 0; k < prevCands.length; k++) {
        const prev = prevCands[k];
        // Open strings don't force hand position as strongly as fretted notes
        const fretDist =
          curr.fret === 0 || prev.fret === 0
            ? Math.abs(curr.fret - prev.fret) * 0.35
            : Math.abs(curr.fret - prev.fret);
        const jumpPenalty = fretDist > 4 ? (fretDist - 4) * 2.4 : 0;
        const stringCrossingCost = Math.abs(curr.stringIndex - prev.stringIndex) * 0.4;
        const sameNoteRepeatBonus =
          curr.midi === prev.midi && curr.stringIndex === prev.stringIndex && curr.fret === prev.fret
            ? -0.8
            : 0;

        const total =
          costs[i - 1][k] +
          fretDist * 1.1 +
          jumpPenalty +
          stringCrossingCost +
          regionPenalty +
          highFretPenalty +
          sameNoteRepeatBonus;

        if (total < costs[i][j]) {
          costs[i][j] = total;
          backptr[i][j] = k;
        }
      }
    }
  }

  // Backtrack best path
  let bestLastIdx = 0;
  for (let j = 1; j < costs[n - 1].length; j++) {
    if (costs[n - 1][j] < costs[n - 1][bestLastIdx]) {
      bestLastIdx = j;
    }
  }

  const chosen: Omit<FretPosition, 'finger'>[] = new Array(n);
  let idx = bestLastIdx;
  for (let i = n - 1; i >= 0; i--) {
    chosen[i] = candidatesPerNote[i][idx];
    idx = backptr[i][idx];
  }

  return assignFingers(chosen);
}

/** Distribui os dedos (1-4) por posições já definidas, com âncora móvel da mão. */
export function assignFingers(chosen: Omit<FretPosition, 'finger'>[]): FretPosition[] {
  let anchorFret = Math.max(1, chosen.find((c) => c.fret > 0)?.fret ?? 1);
  return chosen.map((pos) => {
    if (pos.fret === 0) {
      return { ...pos, finger: 0 };
    }
    if (pos.fret < anchorFret || pos.fret > anchorFret + 3) {
      // Shift hand anchor smoothly
      anchorFret = Math.max(1, pos.fret > anchorFret + 3 ? pos.fret - 2 : pos.fret);
    }
    return {
      ...pos,
      finger: assignFinger(pos.fret, anchorFret),
    };
  });
}

/**
 * Remaps an existing PlayableSong to a newly selected BassTuning (e.g., 5-string -> 4-string or 4-string -> 6-string).
 * Preserves note pitches when playable, octave-clamps out-of-range notes, and recalculates ergonomic fingerings.
 */
export function remapSongToTuning(
  song: PlayableSong,
  tuning: BassTuning,
  preferredRegion: FretboardRegion = 'low'
): PlayableSong {
  if (song.notes.length === 0) {
    return { ...song, stringCount: tuning.stringCount };
  }

  const midis = song.notes.map((n) => clampMidiToTuning(n.midi, tuning));
  const positions = optimizeBassFingering(midis, tuning, preferredRegion);

  return {
    ...song,
    stringCount: tuning.stringCount,
    notes: song.notes.map((note, idx) => {
      const pos = positions[idx];
      // Preserve explicit tab position if it's still valid and exact pitch in the new tuning
      const existingStr = tuning.strings[note.stringIndex];
      if (
        song.source === 'tab' &&
        existingStr &&
        existingStr.midi + note.fret === note.midi &&
        note.fret >= 0 &&
        note.fret <= MAX_FRET
      ) {
        return note;
      }
      return {
        ...note,
        midi: pos.midi,
        stringIndex: pos.stringIndex,
        fret: pos.fret,
        finger: pos.finger,
      };
    }),
  };
}
