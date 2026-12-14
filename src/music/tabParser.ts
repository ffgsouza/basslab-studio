import { clampMidiToTuning } from './tuning';
import { BassTuning, NoteTechnique, PlayableSong, SongNote } from './types';

export interface TabSample {
  id: string;
  title: string;
  bpm: number;
  beatsPerColumn: number;
  text: string;
}

export const TAB_SAMPLES: TabSample[] = [
  {
    id: 'funk-groove',
    title: 'Groove Funk em Mi Menor (4 Cordas)',
    bpm: 100,
    beatsPerColumn: 0.5,
    text: `G|----------------|----------------|
D|----5h7-5-------|----5h7-5-------|
A|--7-------7-5---|--7-------7-5---|
E|0-------------7-|0-------------0-|`,
  },
  {
    id: 'walking-rock',
    title: 'Linha de Rock / Boogie em Lá',
    bpm: 120,
    beatsPerColumn: 0.5,
    text: `G|----------------|----------------|
D|----7---7---5---|----7---7---9---|
A|0-0---0---0---7-|0-0---0---0-----|
E|----------------|----------------|`,
  },
];

interface ParsedTabLine {
  stringLabel: string;
  body: string;
}

function resolveStringIndex(label: string, blockLineCount: number, lineIdxInBlock: number, tuning: BassTuning): number {
  const clean = label.trim().toUpperCase().replace(/[0-9]/g, '');
  // Match by string letter from tuning (check highest-to-lowest first for duplicate letters like D2 vs D1)
  for (let i = tuning.strings.length - 1; i >= 0; i--) {
    if (tuning.strings[i].shortName.toUpperCase().startsWith(clean) && clean.length > 0) {
      // If tuning has two D strings (Drop D), distinguish by position in block
      if (clean === 'D' && tuning.id === '4-drop-d') {
        return lineIdxInBlock >= blockLineCount - 1 ? 0 : 2;
      }
      return tuning.strings[i].index;
    }
  }
  // Fallback positional mapping: top line = highest string, bottom line = lowest string
  const reversed = blockLineCount - 1 - lineIdxInBlock;
  return Math.max(0, Math.min(tuning.stringCount - 1, reversed));
}

export interface ParseTabOptions {
  title?: string;
  bpm?: number;
  beatsPerColumn?: number;
  tuning: BassTuning;
}

export function parseAsciiTab(text: string, options: ParseTabOptions): PlayableSong {
  const {
    title = 'Tablatura Importada',
    bpm = 104,
    beatsPerColumn = 0.5,
    tuning,
  } = options;

  const rawLines = text.split(/\r?\n/);
  const blocks: ParsedTabLine[][] = [];
  let currentBlock: ParsedTabLine[] = [];

  const TAB_LINE_RE = /^\s*([A-Ga-g][#b♯♭]?[0-9]?)?\s*\|([0-9\-xXhHpPsS/\\~()|.\s]+)\|?\s*$/;

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (currentBlock.length >= 4) {
        blocks.push(currentBlock);
      }
      currentBlock = [];
      continue;
    }

    const match = TAB_LINE_RE.exec(line);
    if (match && match[2].includes('-')) {
      currentBlock.push({
        stringLabel: match[1] ?? '',
        body: match[2],
      });
    } else if (currentBlock.length >= 4) {
      blocks.push(currentBlock);
      currentBlock = [];
    }
  }
  if (currentBlock.length >= 4) {
    blocks.push(currentBlock);
  }

  const notes: SongNote[] = [];
  let beatOffset = 0;

  for (const block of blocks) {
    const maxLen = Math.max(...block.map((l) => l.body.length));
    let activeColsInBlock = 0;

    for (let lineIdx = 0; lineIdx < block.length; lineIdx++) {
      const line = block[lineIdx];
      const stringIndex = resolveStringIndex(line.stringLabel, block.length, lineIdx, tuning);
      const strSpec = tuning.strings[stringIndex] ?? tuning.strings[0];
      const body = line.body;

      let col = 0;
      let logicalStep = 0;
      while (col < body.length) {
        const ch = body[col];

        if (ch === '|' || ch === ' ') {
          col++;
          continue;
        }

        // Check for fret number (1 or 2 digits) or dead note 'x'/'X'
        if (ch >= '0' && ch <= '9') {
          let numStr = ch;
          if (col + 1 < body.length && body[col + 1] >= '0' && body[col + 1] <= '9') {
            numStr += body[col + 1];
            col++;
          }
          const fret = Math.min(20, parseInt(numStr, 10));
          const prevChar = col - numStr.length >= 0 ? body[col - numStr.length].toLowerCase() : '';
          let technique: NoteTechnique = 'normal';
          if (prevChar === 'h') technique = 'hammer';
          else if (prevChar === 'p') technique = 'pull';
          else if (prevChar === '/' || prevChar === '\\' || prevChar === 's') technique = 'slide';

          const midi = clampMidiToTuning(strSpec.midi + fret, tuning);
          const finger: 0 | 1 | 2 | 3 | 4 =
            fret === 0 ? 0 : ((Math.min(4, Math.max(1, ((fret - 1) % 4) + 1))) as 1 | 2 | 3 | 4);

          notes.push({
            id: `tab-${notes.length}`,
            midi,
            stringIndex: strSpec.index,
            fret,
            finger,
            startBeat: beatOffset + logicalStep * beatsPerColumn,
            durationBeats: beatsPerColumn,
            technique,
          });
          logicalStep++;
        } else if (ch === 'x' || ch === 'X') {
          notes.push({
            id: `tab-${notes.length}`,
            midi: strSpec.midi,
            stringIndex: strSpec.index,
            fret: 0,
            finger: 1,
            startBeat: beatOffset + logicalStep * beatsPerColumn,
            durationBeats: beatsPerColumn * 0.5,
            technique: 'ghost',
          });
          logicalStep++;
        } else {
          // Dash or articulation symbol advances rhythmic grid
          logicalStep++;
        }

        col++;
      }

      if (logicalStep > activeColsInBlock) {
        activeColsInBlock = logicalStep;
      }
    }

    if (activeColsInBlock === 0) activeColsInBlock = maxLen;
    beatOffset += activeColsInBlock * beatsPerColumn;
  }

  notes.sort((a, b) => a.startBeat - b.startBeat || a.stringIndex - b.stringIndex);

  return {
    id: `tab-${Date.now()}`,
    title,
    artist: 'Tablatura ASCII',
    source: 'tab',
    bpm,
    timeSignature: [4, 4],
    stringCount: tuning.stringCount,
    notes,
  };
}
