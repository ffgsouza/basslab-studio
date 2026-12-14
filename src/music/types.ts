export type BassConfigId = '4-standard' | '4-drop-d' | '4-eb' | '5-standard' | '6-standard';

export type StringCount = 4 | 5 | 6;

export type NoteTechnique = 'normal' | 'ghost' | 'slap' | 'pop' | 'hammer' | 'pull' | 'slide';

export type FretboardRegion = 'low' | 'mid' | 'high';

export interface BassStringSpec {
  /** 0-based index from lowest-pitched string (e.g., E1 or B0) to highest-pitched string (e.g., G2 or C3) */
  index: number;
  name: string;
  shortName: string;
  midi: number;
  color: string;
  gaugePx: number;
}

export interface BassTuning {
  id: BassConfigId;
  name: string;
  shortLabel: string;
  stringCount: StringCount;
  /** Ordered from lowest-pitched string (index 0) to highest-pitched string (index stringCount - 1) */
  strings: BassStringSpec[];
}

export interface FretPosition {
  /** 0 = lowest-pitched string (B0/E1/D1), stringCount - 1 = highest-pitched string (G2/C3) */
  stringIndex: number;
  fret: number;
  midi: number;
  /** 0 = open string, 1 = index, 2 = middle, 3 = ring, 4 = pinky */
  finger: 0 | 1 | 2 | 3 | 4;
}

export interface ParsedChordEvent {
  symbol: string;
  rootPc: number;
  bassPc: number;
  quality: ChordQuality;
  intervals: number[];
  startBeat: number;
  durationBeats: number;
  lyric?: string;
  section?: string;
}

export type ChordQuality =
  | 'maj'
  | 'min'
  | 'maj7'
  | 'min7'
  | 'dom7'
  | 'm7b5'
  | 'dim'
  | 'aug'
  | 'sus2'
  | 'sus4'
  | '5';

export interface SongNote {
  id: string;
  midi: number;
  /** 0 = lowest-pitched string, stringCount - 1 = highest-pitched string */
  stringIndex: number;
  fret: number;
  finger: 0 | 1 | 2 | 3 | 4;
  startBeat: number;
  durationBeats: number;
  chordLabel?: string;
  lyric?: string;
  technique?: NoteTechnique;
}

export interface SongSection {
  label: string;
  startBeat: number;
}

export interface PlayableSong {
  id: string;
  title: string;
  artist?: string;
  source: 'cifra' | 'tab' | 'file' | 'lesson' | 'preset';
  bpm: number;
  timeSignature: [number, number];
  stringCount: StringCount;
  notes: SongNote[];
  chords?: ParsedChordEvent[];
  sections?: SongSection[];
}

export type BasslineStyle =
  | 'roots'
  | 'root-fifth'
  | 'arpeggio'
  | 'walking'
  | 'brazilian-bossa'
  | 'brazilian-samba';

export interface ScaleDefinition {
  id: string;
  name: string;
  ptName: string;
  category: 'Escalas Fundamentais' | 'Modos Gregos' | 'Pentatônicas & Blues' | 'Menores & Simétricas' | 'Arpejos';
  level: 'Iniciante' | 'Intermediário' | 'Avançado';
  intervals: number[];
  intervalLabels: string[];
  description: string;
}

export interface FretboardScaleNote {
  stringIndex: number;
  fret: number;
  midi: number;
  pitchClass: number;
  intervalSemitones: number;
  intervalLabel: string;
  isRoot: boolean;
}
