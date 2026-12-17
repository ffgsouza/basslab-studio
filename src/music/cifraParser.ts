import { optimizeBassFingering } from './fingering';
import { clampMidiToTuning, noteNameToPitchClass } from './tuning';
import {
  BasslineStyle,
  BassTuning,
  ChordQuality,
  FretboardRegion,
  NoteTechnique,
  ParsedChordEvent,
  PlayableSong,
  SongNote,
  SongSection,
} from './types';

export interface CifraSample {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  style: BasslineStyle;
  text: string;
}

export const CIFRA_SAMPLES: CifraSample[] = [
  {
    id: 'pop-rock-g',
    title: 'Pop/Rock Clássico em Sol',
    artist: 'Estudo Harmônico I–V–vi–IV',
    bpm: 112,
    style: 'root-fifth',
    text: `[Intro]
G   D/F#   Em7   C9

[Verso]
G                D/F#
Olha pro braço e sente o pulso entrar
Em7              C9
Cada nota firme faz a banda segurar
Am7              D7
Prepara o retorno pra voltar ao tom

[Refrão]
G                D/F#
Segura o groove na marcação do compasso
Em7              C9
A tônica e a quinta firmam cada passo
Am7      D7      G
Fechei a frase na volta do refrão`,
  },
  {
    id: 'blues-12-a',
    title: 'Blues 12 Compassos em Lá',
    artist: 'Forma Tradicional I7–IV7–V7',
    bpm: 100,
    style: 'walking',
    text: `[Chorus 12 Compassos]
A7   D7   A7   A7
D7   D7   A7   A7
E7   D7   A7   E7`,
  },
  {
    id: 'bossa-c',
    title: 'Bossa Nova ii–V–I em Dó',
    artist: 'Cadência Carioca',
    bpm: 126,
    style: 'brazilian-bossa',
    text: `[Tema A]
Cmaj7   A7(b9)   Dm7   G7(13)
Em7     A7       Dm7   G7
Cmaj7   F7M      Bm7(b5) E7
Am7     D7       Dm7   G7`,
  },
  {
    id: 'funk-em',
    title: 'Groove Funk / Soul em Mi menor',
    artist: 'Vamp Dórico & Subdominante',
    bpm: 98,
    style: 'arpeggio',
    text: `[Groove Principal]
Em7   A7   Em7   A7
Cmaj7 Bm7  Am7   B7`,
  },
];

const CHORD_TOKEN_RE =
  /^([A-G][#b♯♭]?)(maj7|7M|M7|m7b5|m7\(b5\)|ø|dim7?|°|aug|\+|mMaj7|m\(7M\)|m6|m7|m9|m11|m|sus2|sus4|add9|7|6|9|11|13|5)?(\([^)]+\))?(\/([A-G][#b♯♭]?))?$/;

const SECTION_RE = /^\[([^\]]+)\]$/;

function inferQuality(suffixRaw: string, extRaw: string): { quality: ChordQuality; intervals: number[] } {
  const s = (suffixRaw + extRaw).toLowerCase();

  if (s.includes('m7b5') || s.includes('m7(b5)') || s.includes('ø')) {
    return { quality: 'm7b5', intervals: [0, 3, 6, 10] };
  }
  if (s.includes('dim') || s.includes('°')) {
    return { quality: 'dim', intervals: [0, 3, 6, 9] };
  }
  if (s.includes('aug') || s.includes('+')) {
    return { quality: 'aug', intervals: [0, 4, 8] };
  }
  if (s.includes('sus4')) {
    return { quality: 'sus4', intervals: [0, 5, 7] };
  }
  if (s.includes('sus2')) {
    return { quality: 'sus2', intervals: [0, 2, 7] };
  }
  if (s.includes('maj7') || suffixRaw.includes('7M') || suffixRaw.includes('M7') || s.includes('7m')) {
    // Watch out for lowercase 'm7' vs uppercase '7M'
    if (suffixRaw.startsWith('m') && !suffixRaw.includes('7M')) {
      return { quality: 'min7', intervals: [0, 3, 7, 10] };
    }
    return { quality: 'maj7', intervals: [0, 4, 7, 11] };
  }
  if (suffixRaw.startsWith('m7') || suffixRaw.startsWith('m9') || suffixRaw.startsWith('m11')) {
    return { quality: 'min7', intervals: [0, 3, 7, 10] };
  }
  if (suffixRaw === 'm' || suffixRaw === 'm6') {
    return { quality: 'min', intervals: [0, 3, 7] };
  }
  if (suffixRaw === '5') {
    return { quality: '5', intervals: [0, 7] };
  }
  if (s.includes('7') || s.includes('9') || s.includes('11') || s.includes('13')) {
    if (s.includes('add9')) {
      return { quality: 'maj', intervals: [0, 4, 7] };
    }
    return { quality: 'dom7', intervals: [0, 4, 7, 10] };
  }
  return { quality: 'maj', intervals: [0, 4, 7] };
}

export function parseChordToken(token: string): Omit<ParsedChordEvent, 'startBeat' | 'durationBeats'> | null {
  const cleaned = token.replace(/[,;|]+$/g, '').replace(/^[,;|]+/g, '').trim();
  if (!cleaned) return null;
  const m = CHORD_TOKEN_RE.exec(cleaned);
  if (!m) return null;

  const rootStr = m[1];
  const suffix = m[2] ?? '';
  const ext = m[3] ?? '';
  const slashStr = m[5];

  const rootPc = noteNameToPitchClass(rootStr);
  if (rootPc === null) return null;

  const bassPc = slashStr ? (noteNameToPitchClass(slashStr) ?? rootPc) : rootPc;
  const { quality, intervals } = inferQuality(suffix, ext);

  return {
    symbol: cleaned,
    rootPc,
    bassPc,
    quality,
    intervals,
  };
}

export interface ParsedCifraChordPlacement {
  chordIndex: number;
  symbol: string;
  column: number;
  startBeat: number;
  durationBeats: number;
}

export interface ParsedCifraLine {
  id: string;
  type: 'section' | 'chord-lyric' | 'lyric';
  sectionLabel?: string;
  chords?: ParsedCifraChordPlacement[];
  rawChordLine?: string;
  lyricLine?: string;
  startBeat: number;
  endBeat: number;
}

export interface ParsedCifraResult {
  chords: ParsedChordEvent[];
  sections: SongSection[];
  lines: ParsedCifraLine[];
}

export function parseCifraText(text: string, beatsPerChord = 4): ParsedCifraResult {
  const rawLines = text.split(/\r?\n/);
  const chords: ParsedChordEvent[] = [];
  const sections: SongSection[] = [];
  const parsedLines: ParsedCifraLine[] = [];

  let currentBeat = 0;
  let currentSection = '';

  for (let i = 0; i < rawLines.length; i++) {
    const originalLine = rawLines[i];
    const trimmed = originalLine.trim();
    if (!trimmed) continue;

    const sectionMatch = SECTION_RE.exec(trimmed);
    if (sectionMatch) {
      currentSection = sectionMatch[1].trim();
      sections.push({ label: currentSection, startBeat: currentBeat });
      parsedLines.push({
        id: `line-${parsedLines.length}`,
        type: 'section',
        sectionLabel: currentSection,
        startBeat: currentBeat,
        endBeat: currentBeat,
      });
      continue;
    }

    // Tokenize keeping exact character offsets so chord badges align above lyrics
    const tokenMatches: { token: string; column: number }[] = [];
    const tokenRe = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(originalLine)) !== null) {
      tokenMatches.push({ token: m[0], column: m.index });
    }
    if (tokenMatches.length === 0) continue;

    const nonBarTokens = tokenMatches.filter((t) => t.token !== '|' && t.token !== '||');
    if (nonBarTokens.length === 0) continue;

    const parsedTokens = nonBarTokens.map((t) => ({
      ...t,
      parsed: parseChordToken(t.token),
    }));
    const validCount = parsedTokens.filter((p) => p.parsed !== null).length;

    // A chord line must have >= 60% valid chord tokens (prevents treating lyrics like "A casa é..." as chords)
    const isSingleWordChord = nonBarTokens.length === 1 && validCount === 1;
    const isMultiChordLine = nonBarTokens.length >= 2 && validCount / nonBarTokens.length >= 0.6;

    if (!isSingleWordChord && !isMultiChordLine) {
      parsedLines.push({
        id: `line-${parsedLines.length}`,
        type: 'lyric',
        lyricLine: trimmed,
        startBeat: currentBeat,
        endBeat: currentBeat,
      });
      continue;
    }

    // Look ahead for a lyric line right beneath this chord line and consume it so it isn't duplicated
    let lyricLine: string | undefined;
    if (i + 1 < rawLines.length) {
      const nextRaw = rawLines[i + 1].trimEnd();
      const nextTrimmed = nextRaw.trim();
      if (nextTrimmed && !SECTION_RE.test(nextTrimmed)) {
        const nextTokens = nextTrimmed.split(/\s+/).filter((t) => t !== '|' && t !== '||');
        const nextValid = nextTokens.filter((t) => parseChordToken(t) !== null).length;
        if (nextTokens.length > 0 && nextValid / nextTokens.length < 0.6) {
          lyricLine = nextRaw;
          i++;
        }
      }
    }

    const lineStartBeat = currentBeat;
    const linePlacements: ParsedCifraChordPlacement[] = [];

    for (let idx = 0; idx < parsedTokens.length; idx++) {
      const item = parsedTokens[idx];
      if (!item.parsed) continue;
      const chordIndex = chords.length;
      chords.push({
        ...item.parsed,
        startBeat: currentBeat,
        durationBeats: beatsPerChord,
        lyric: idx === 0 ? lyricLine?.trim() : undefined,
        section: currentSection || undefined,
      });
      linePlacements.push({
        chordIndex,
        symbol: item.parsed.symbol,
        column: item.column,
        startBeat: currentBeat,
        durationBeats: beatsPerChord,
      });
      currentBeat += beatsPerChord;
    }

    parsedLines.push({
      id: `line-${parsedLines.length}`,
      type: 'chord-lyric',
      chords: linePlacements,
      rawChordLine: originalLine,
      lyricLine,
      startBeat: lineStartBeat,
      endBeat: currentBeat,
    });
  }

  return { chords, sections, lines: parsedLines };
}

function pitchClassToLowBassMidi(pc: number, tuning: BassTuning): number {
  const minMidi = tuning.strings[0].midi;
  // Target E1 (28) to E2 (40) sweet spot for roots
  let midi = 24 + pc; // C1..B1
  while (midi < minMidi) midi += 12;
  if (midi - minMidi > 14) midi -= 12;
  return clampMidiToTuning(midi, tuning);
}

interface RawGeneratedNote {
  midi: number;
  startBeat: number;
  durationBeats: number;
  chordLabel: string;
  lyric?: string;
  technique?: NoteTechnique;
}

export interface GenerateBasslineOptions {
  title?: string;
  artist?: string;
  style: BasslineStyle;
  bpm: number;
  beatsPerChord: number;
  tuning: BassTuning;
  region?: FretboardRegion;
}

export function generateBasslineFromChords(
  parsed: ParsedCifraResult,
  options: GenerateBasslineOptions
): PlayableSong {
  const {
    title = 'Cifra Importada',
    artist = 'Arranjo Automático',
    style,
    bpm,
    tuning,
    region = 'low',
  } = options;

  const rawNotes: RawGeneratedNote[] = [];
  const chords = parsed.chords;

  for (let i = 0; i < chords.length; i++) {
    const ch = chords[i];
    const nextCh = chords[i + 1];
    const bassMidi = pitchClassToLowBassMidi(ch.bassPc, tuning);
    const rootMidi = pitchClassToLowBassMidi(ch.rootPc, tuning);
    const thirdInterval = ch.intervals[1] ?? 4;
    const fifthInterval = ch.intervals[2] ?? 7;
    const seventhInterval = ch.intervals[3] ?? 12;
    const thirdMidi = clampMidiToTuning(rootMidi + thirdInterval, tuning);
    const fifthMidi = clampMidiToTuning(rootMidi + fifthInterval, tuning);
    const seventhMidi = clampMidiToTuning(rootMidi + seventhInterval, tuning);
    const octaveMidi = clampMidiToTuning(bassMidi + 12, tuning);

    const dur = ch.durationBeats;
    const s = ch.startBeat;
    const lyric = ch.lyric;

    if (style === 'roots') {
      if (dur >= 4) {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: 2, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: bassMidi, startBeat: s + 2, durationBeats: 2, chordLabel: ch.symbol });
      } else {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: dur, chordLabel: ch.symbol, lyric });
      }
    } else if (style === 'root-fifth') {
      if (dur >= 4) {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: 1.5, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: fifthMidi, startBeat: s + 2, durationBeats: 1, chordLabel: ch.symbol });
        rawNotes.push({ midi: bassMidi, startBeat: s + 3, durationBeats: 1, chordLabel: ch.symbol });
      } else {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: dur / 2, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: fifthMidi, startBeat: s + dur / 2, durationBeats: dur / 2, chordLabel: ch.symbol });
      }
    } else if (style === 'arpeggio') {
      if (dur >= 4) {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: 1, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: thirdMidi, startBeat: s + 1, durationBeats: 1, chordLabel: ch.symbol });
        rawNotes.push({ midi: fifthMidi, startBeat: s + 2, durationBeats: 1, chordLabel: ch.symbol });
        rawNotes.push({ midi: seventhMidi, startBeat: s + 3, durationBeats: 1, chordLabel: ch.symbol });
      } else {
        const step = dur / 3;
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: step, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: thirdMidi, startBeat: s + step, durationBeats: step, chordLabel: ch.symbol });
        rawNotes.push({ midi: fifthMidi, startBeat: s + step * 2, durationBeats: step, chordLabel: ch.symbol });
      }
    } else if (style === 'walking') {
      const nextTargetMidi = nextCh ? pitchClassToLowBassMidi(nextCh.bassPc, tuning) : bassMidi;
      // Approach note a half-step below or above next root
      const approachMidi = clampMidiToTuning(
        nextTargetMidi > fifthMidi ? nextTargetMidi - 1 : nextTargetMidi + 1,
        tuning
      );

      if (dur >= 4) {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: 0.95, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: thirdMidi, startBeat: s + 1, durationBeats: 0.95, chordLabel: ch.symbol });
        rawNotes.push({ midi: fifthMidi, startBeat: s + 2, durationBeats: 0.95, chordLabel: ch.symbol });
        rawNotes.push({ midi: approachMidi, startBeat: s + 3, durationBeats: 0.95, chordLabel: ch.symbol });
      } else {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: dur * 0.5, chordLabel: ch.symbol, lyric });
        rawNotes.push({
          midi: approachMidi,
          startBeat: s + dur * 0.5,
          durationBeats: dur * 0.5,
          chordLabel: ch.symbol,
        });
      }
    } else if (style === 'brazilian-bossa') {
      // Classic Bossa Nova two-feel with dotted quarter + eighth anticipation
      if (dur >= 4) {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: 1.5, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: fifthMidi, startBeat: s + 1.5, durationBeats: 0.5, chordLabel: ch.symbol });
        rawNotes.push({ midi: bassMidi, startBeat: s + 2, durationBeats: 1.5, chordLabel: ch.symbol });
        rawNotes.push({ midi: fifthMidi, startBeat: s + 3.5, durationBeats: 0.5, chordLabel: ch.symbol });
      } else {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: dur * 0.75, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: fifthMidi, startBeat: s + dur * 0.75, durationBeats: dur * 0.25, chordLabel: ch.symbol });
      }
    } else if (style === 'brazilian-samba') {
      // Samba surdo/syncopated groove with ghost note pickup
      if (dur >= 4) {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: 1.25, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: fifthMidi, startBeat: s + 1.5, durationBeats: 0.5, chordLabel: ch.symbol });
        rawNotes.push({ midi: octaveMidi, startBeat: s + 2, durationBeats: 0.75, chordLabel: ch.symbol });
        rawNotes.push({
          midi: bassMidi,
          startBeat: s + 2.75,
          durationBeats: 0.25,
          chordLabel: ch.symbol,
          technique: 'ghost',
        });
        rawNotes.push({ midi: fifthMidi, startBeat: s + 3, durationBeats: 0.9, chordLabel: ch.symbol });
      } else {
        rawNotes.push({ midi: bassMidi, startBeat: s, durationBeats: dur * 0.6, chordLabel: ch.symbol, lyric });
        rawNotes.push({ midi: fifthMidi, startBeat: s + dur * 0.6, durationBeats: dur * 0.4, chordLabel: ch.symbol });
      }
    }
  }

  const positions = optimizeBassFingering(
    rawNotes.map((n) => n.midi),
    tuning,
    region
  );

  const notes: SongNote[] = rawNotes.map((raw, idx) => {
    const pos = positions[idx];
    return {
      id: `cifra-${idx}`,
      midi: pos.midi,
      stringIndex: pos.stringIndex,
      fret: pos.fret,
      finger: pos.finger,
      startBeat: raw.startBeat,
      durationBeats: raw.durationBeats,
      chordLabel: raw.chordLabel,
      lyric: raw.lyric,
      technique: raw.technique ?? 'normal',
    };
  });

  return {
    id: `cifra-${Date.now()}`,
    title,
    artist,
    source: 'cifra',
    bpm,
    timeSignature: style === 'brazilian-bossa' || style === 'brazilian-samba' ? [2, 4] : [4, 4],
    stringCount: tuning.stringCount,
    notes,
    chords,
    sections: parsed.sections,
  };
}
