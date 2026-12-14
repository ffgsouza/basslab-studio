import { BassConfigId, BassTuning, FretPosition } from './types';

export const MAX_FRET = 20;

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const SOLFEGE_NAMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];

/**
 * Standard bass tunings.
 * CONVENTION: `strings` is ALWAYS ordered from lowest-pitched string (index 0)
 * to highest-pitched string (index stringCount - 1).
 */
export const BASS_TUNINGS: Record<BassConfigId, BassTuning> = {
  '4-standard': {
    id: '4-standard',
    name: '4 Cordas Padrão (E-A-D-G)',
    shortLabel: '4c Padrão',
    stringCount: 4,
    strings: [
      { index: 0, name: 'E1', shortName: 'E', midi: 28, color: '#ef4444', gaugePx: 4.5 },
      { index: 1, name: 'A1', shortName: 'A', midi: 33, color: '#f59e0b', gaugePx: 3.7 },
      { index: 2, name: 'D2', shortName: 'D', midi: 38, color: '#38bdf8', gaugePx: 2.9 },
      { index: 3, name: 'G2', shortName: 'G', midi: 43, color: '#10b981', gaugePx: 2.2 },
    ],
  },
  '4-drop-d': {
    id: '4-drop-d',
    name: '4 Cordas Drop D (D-A-D-G)',
    shortLabel: '4c Drop D',
    stringCount: 4,
    strings: [
      { index: 0, name: 'D1', shortName: 'D', midi: 26, color: '#ef4444', gaugePx: 4.7 },
      { index: 1, name: 'A1', shortName: 'A', midi: 33, color: '#f59e0b', gaugePx: 3.7 },
      { index: 2, name: 'D2', shortName: 'D', midi: 38, color: '#38bdf8', gaugePx: 2.9 },
      { index: 3, name: 'G2', shortName: 'G', midi: 43, color: '#10b981', gaugePx: 2.2 },
    ],
  },
  '4-eb': {
    id: '4-eb',
    name: '4 Cordas Meio-Tom Abaixo (Eb-Ab-Db-Gb)',
    shortLabel: '4c Eb',
    stringCount: 4,
    strings: [
      { index: 0, name: 'Eb1', shortName: 'Eb', midi: 27, color: '#ef4444', gaugePx: 4.5 },
      { index: 1, name: 'Ab1', shortName: 'Ab', midi: 32, color: '#f59e0b', gaugePx: 3.7 },
      { index: 2, name: 'Db2', shortName: 'Db', midi: 37, color: '#38bdf8', gaugePx: 2.9 },
      { index: 3, name: 'Gb2', shortName: 'Gb', midi: 42, color: '#10b981', gaugePx: 2.2 },
    ],
  },
  '5-standard': {
    id: '5-standard',
    name: '5 Cordas Padrão (B-E-A-D-G)',
    shortLabel: '5c Padrão',
    stringCount: 5,
    strings: [
      { index: 0, name: 'B0', shortName: 'B', midi: 23, color: '#a855f7', gaugePx: 5.3 },
      { index: 1, name: 'E1', shortName: 'E', midi: 28, color: '#ef4444', gaugePx: 4.5 },
      { index: 2, name: 'A1', shortName: 'A', midi: 33, color: '#f59e0b', gaugePx: 3.7 },
      { index: 3, name: 'D2', shortName: 'D', midi: 38, color: '#38bdf8', gaugePx: 2.9 },
      { index: 4, name: 'G2', shortName: 'G', midi: 43, color: '#10b981', gaugePx: 2.2 },
    ],
  },
  '6-standard': {
    id: '6-standard',
    name: '6 Cordas Padrão (B-E-A-D-G-C)',
    shortLabel: '6c Padrão',
    stringCount: 6,
    strings: [
      { index: 0, name: 'B0', shortName: 'B', midi: 23, color: '#a855f7', gaugePx: 5.3 },
      { index: 1, name: 'E1', shortName: 'E', midi: 28, color: '#ef4444', gaugePx: 4.5 },
      { index: 2, name: 'A1', shortName: 'A', midi: 33, color: '#f59e0b', gaugePx: 3.7 },
      { index: 3, name: 'D2', shortName: 'D', midi: 38, color: '#38bdf8', gaugePx: 2.9 },
      { index: 4, name: 'G2', shortName: 'G', midi: 43, color: '#10b981', gaugePx: 2.2 },
      { index: 5, name: 'C3', shortName: 'C', midi: 48, color: '#f43f5e', gaugePx: 1.8 },
    ],
  },
};

export const PITCH_CLASS_LABELS = [
  { pc: 0, label: 'C (Dó)' },
  { pc: 1, label: 'C# / Db' },
  { pc: 2, label: 'D (Ré)' },
  { pc: 3, label: 'D# / Eb' },
  { pc: 4, label: 'E (Mi)' },
  { pc: 5, label: 'F (Fá)' },
  { pc: 6, label: 'F# / Gb' },
  { pc: 7, label: 'G (Sol)' },
  { pc: 8, label: 'G# / Ab' },
  { pc: 9, label: 'A (Lá)' },
  { pc: 10, label: 'A# / Bb' },
  { pc: 11, label: 'B (Si)' },
];

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToNoteName(midi: number, preferFlats = false): string {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const names = preferFlats ? FLAT_NAMES : SHARP_NAMES;
  return `${names[pc]}${octave}`;
}

export function midiToShortName(midi: number, preferFlats = false): string {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return preferFlats ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
}

export function midiToPtNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${SHARP_NAMES[pc]}${octave} (${SOLFEGE_NAMES[pc]})`;
}

export function noteNameToPitchClass(name: string): number | null {
  const cleaned = name.trim();
  const match = /^([A-Ga-g])([#b♯♭]?)/.exec(cleaned);
  if (!match) return null;
  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const baseMap: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };
  let pc = baseMap[letter];
  if (accidental === '#' || accidental === '♯') pc += 1;
  else if (accidental === 'b' || accidental === '♭') pc -= 1;
  return ((pc % 12) + 12) % 12;
}

export function getAllPositionsForMidi(
  midi: number,
  tuning: BassTuning,
  maxFret = MAX_FRET
): Omit<FretPosition, 'finger'>[] {
  const positions: Omit<FretPosition, 'finger'>[] = [];
  for (const str of tuning.strings) {
    const fret = midi - str.midi;
    if (fret >= 0 && fret <= maxFret) {
      positions.push({
        stringIndex: str.index,
        fret,
        midi,
      });
    }
  }
  return positions;
}

/**
 * Returns string indices ordered from top of visual display to bottom.
 * - 'tab': highest-pitched string on top (like standard tablature), lowest on bottom.
 * - 'pov': lowest-pitched string on top (closest to player's eyes when looking down at bass).
 */
export function getDisplayStringOrder(tuning: BassTuning, orientation: 'tab' | 'pov'): number[] {
  const indices = tuning.strings.map((s) => s.index);
  return orientation === 'tab' ? [...indices].reverse() : indices;
}

/**
 * Clamps a MIDI pitch into the playable range of the given tuning by shifting octaves.
 */
export function clampMidiToTuning(midi: number, tuning: BassTuning, maxFret = MAX_FRET): number {
  const minMidi = tuning.strings[0].midi;
  const maxMidi = tuning.strings[tuning.strings.length - 1].midi + maxFret;
  let adjusted = midi;
  while (adjusted < minMidi) adjusted += 12;
  while (adjusted > maxMidi) adjusted -= 12;
  return adjusted;
}
