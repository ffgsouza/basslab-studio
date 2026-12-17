import { ParsedCifraLine, ParsedCifraResult } from './cifraParser';
import { midiToShortName } from './tuning';
import { ChordQuality, ParsedChordEvent } from './types';

export interface MidiTrackNoteInput {
  isPercussion: boolean;
  notes: { midi: number; startBeat: number; durationBeats: number }[];
}

interface ChordTemplate {
  quality: ChordQuality;
  suffix: string;
  intervals: number[];
}

const CHORD_TEMPLATES: ChordTemplate[] = [
  { quality: 'maj', suffix: '', intervals: [0, 4, 7] },
  { quality: 'min', suffix: 'm', intervals: [0, 3, 7] },
  { quality: 'dom7', suffix: '7', intervals: [0, 4, 7, 10] },
  { quality: 'maj7', suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { quality: 'min7', suffix: 'm7', intervals: [0, 3, 7, 10] },
  { quality: 'm7b5', suffix: 'm7(b5)', intervals: [0, 3, 6, 10] },
  { quality: 'dim', suffix: 'dim', intervals: [0, 3, 6, 9] },
  { quality: 'sus4', suffix: 'sus4', intervals: [0, 5, 7] },
  { quality: '5', suffix: '5', intervals: [0, 7] },
];

const PC_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/**
 * Analyzes all melodic/harmonic MIDI tracks across rhythmic windows and infers
 * chord symbols (including slash bass chords when bass differs from chord root).
 */
export function detectChordsFromMidiTracks(
  tracks: MidiTrackNoteInput[],
  beatsPerBar = 4,
  totalBeats = 0
): ParsedChordEvent[] {
  const harmonicNotes = tracks
    .filter((t) => !t.isPercussion)
    .flatMap((t) => t.notes);

  if (harmonicNotes.length === 0) return [];

  const maxNoteBeat = harmonicNotes.reduce(
    (max, n) => Math.max(max, n.startBeat + Math.max(0.25, n.durationBeats)),
    totalBeats
  );
  const windowBeats = beatsPerBar >= 4 ? 2 : Math.max(1, beatsPerBar);
  const rawEvents: ParsedChordEvent[] = [];

  for (let wStart = 0; wStart < maxNoteBeat; wStart += windowBeats) {
    const wEnd = wStart + windowBeats;
    const chroma = new Array<number>(12).fill(0);
    let lowestMidi = Infinity;
    let totalEnergy = 0;

    for (const n of harmonicNotes) {
      const nEnd = n.startBeat + Math.max(0.25, n.durationBeats);
      const overlap = Math.min(wEnd, nEnd) - Math.max(wStart, n.startBeat);
      if (overlap <= 0) continue;

      const pc = ((n.midi % 12) + 12) % 12;
      chroma[pc] += overlap;
      totalEnergy += overlap;
      if (n.midi < lowestMidi) {
        lowestMidi = n.midi;
      }
    }

    if (totalEnergy <= 0 || !Number.isFinite(lowestMidi)) continue;

    const bassPc = ((lowestMidi % 12) + 12) % 12;
    let bestScore = -Infinity;
    let bestRootPc = bassPc;
    let bestTemplate = CHORD_TEMPLATES[0];

    for (let rootPc = 0; rootPc < 12; rootPc++) {
      for (const tmpl of CHORD_TEMPLATES) {
        const toneSet = new Set(tmpl.intervals.map((iv) => (rootPc + iv) % 12));
        let inChordWeight = 0;
        let outChordWeight = 0;

        for (let pc = 0; pc < 12; pc++) {
          if (toneSet.has(pc)) {
            inChordWeight += chroma[pc];
          } else {
            outChordWeight += chroma[pc];
          }
        }

        // Coverage: ensure major/minor triads aren't beaten by 7th chords unless 7th actually sounds
        const presentTones = tmpl.intervals.filter(
          (iv) => chroma[(rootPc + iv) % 12] > totalEnergy * 0.08
        ).length;
        const coverageBonus = (presentTones / tmpl.intervals.length) * totalEnergy * 0.45;
        const rootOnBassBonus = rootPc === bassPc ? totalEnergy * 0.35 : 0;
        const triadSimplicityBonus = tmpl.intervals.length === 3 ? totalEnergy * 0.08 : 0;
        const powerChordPenalty = tmpl.quality === '5' ? -totalEnergy * 0.12 : 0;

        const score =
          inChordWeight -
          outChordWeight * 0.9 +
          coverageBonus +
          rootOnBassBonus +
          triadSimplicityBonus +
          powerChordPenalty;

        if (score > bestScore) {
          bestScore = score;
          bestRootPc = rootPc;
          bestTemplate = tmpl;
        }
      }
    }

    const rootName = PC_NAMES_SHARP[bestRootPc];
    const chordTonePcs = new Set(bestTemplate.intervals.map((iv) => (bestRootPc + iv) % 12));
    const slashSuffix =
      bassPc !== bestRootPc && chordTonePcs.has(bassPc) ? `/${midiToShortName(lowestMidi)}` : '';
    const symbol = `${rootName}${bestTemplate.suffix}${slashSuffix}`;

    rawEvents.push({
      symbol,
      rootPc: bestRootPc,
      bassPc: chordTonePcs.has(bassPc) ? bassPc : bestRootPc,
      quality: bestTemplate.quality,
      intervals: bestTemplate.intervals,
      startBeat: wStart,
      durationBeats: windowBeats,
    });
  }

  // Merge consecutive identical chords
  const merged: ParsedChordEvent[] = [];
  for (const ev of rawEvents) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      prev.symbol === ev.symbol &&
      Math.abs(prev.startBeat + prev.durationBeats - ev.startBeat) < 0.01
    ) {
      prev.durationBeats += ev.durationBeats;
    } else {
      merged.push({ ...ev });
    }
  }

  return merged;
}

/**
 * Converts a chord event list (e.g., detected from MIDI) into a line-by-line
 * ParsedCifraResult so CifraLivePlayer can display & auto-scroll chords cleanly.
 */
export function buildParsedCifraFromChords(
  chords: ParsedChordEvent[],
  chordsPerLine = 4
): ParsedCifraResult {
  const lines: ParsedCifraLine[] = [];
  if (chords.length === 0) {
    return { chords: [], sections: [], lines: [] };
  }

  lines.push({
    id: 'midi-sec-0',
    type: 'section',
    sectionLabel: 'Cifras Detectadas do MIDI',
    startBeat: chords[0].startBeat,
    endBeat: chords[0].startBeat,
  });

  for (let i = 0; i < chords.length; i += chordsPerLine) {
    const slice = chords.slice(i, i + chordsPerLine);
    let col = 0;
    const placements = slice.map((ch, idx) => {
      const placement = {
        chordIndex: i + idx,
        symbol: ch.symbol,
        column: col,
        startBeat: ch.startBeat,
        durationBeats: ch.durationBeats,
      };
      col += Math.max(8, ch.symbol.length + 4);
      return placement;
    });

    lines.push({
      id: `midi-line-${i}`,
      type: 'chord-lyric',
      chords: placements,
      startBeat: slice[0].startBeat,
      endBeat: slice[slice.length - 1].startBeat + slice[slice.length - 1].durationBeats,
    });
  }

  return {
    chords,
    sections: [{ label: 'Cifras Detectadas do MIDI', startBeat: chords[0].startBeat }],
    lines,
  };
}
