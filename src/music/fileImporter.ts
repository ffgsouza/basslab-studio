import { dominantTempo } from './practice';
import { Midi } from '@tonejs/midi';
import { optimizeBassFingering } from './fingering';
import { detectChordsFromMidiTracks } from './midiChordDetector';
import { clampMidiToTuning, MAX_FRET } from './tuning';
import { BassTuning, NoteTechnique, PlayableSong, SongNote } from './types';

export interface ImportedTrackSummary {
  index: number;
  name: string;
  instrumentName: string;
  noteCount: number;
  avgMidi: number;
  isLikelyBass: boolean;
  isPercussion?: boolean;
}

export interface ParsedMusicFile {
  fileName: string;
  format: 'midi' | 'alphatab';
  title: string;
  artist?: string;
  bpm: number;
  tracks: ImportedTrackSummary[];
  recommendedTrackIndex: number;
  buildSongForTrack: (trackIndex: number, tuning: BassTuning) => PlayableSong;
}

function scoreBassTrack(
  name: string,
  program: number | undefined,
  family: string | undefined,
  avgMidi: number,
  noteCount: number,
  isPercussion: boolean,
  stringCount?: number
): number {
  if (isPercussion) return -1000;
  let score = 0;
  if ((program !== undefined && program >= 32 && program <= 39) || (family && /bass/i.test(family))) {
    score += 100;
  }
  if (/bass|baixo|contrabaixo/i.test(name)) {
    score += 70;
  }
  if (program === 43) {
    score += 50;
  }
  if (stringCount !== undefined && (stringCount === 4 || stringCount === 5 || stringCount === 6) && avgMidi < 50) {
    score += 40;
  }
  if (avgMidi >= 22 && avgMidi <= 48) {
    score += 30;
  }
  if (program === 42) {
    score -= 25;
  }
  if (noteCount >= 16) {
    score += 10;
  }
  return score;
}

function isLikelyBassTrack(
  name: string,
  program: number | undefined,
  family: string | undefined,
  avgMidi: number,
  noteCount: number,
  isPercussion: boolean,
  stringCount?: number
): boolean {
  if (isPercussion) return false;
  return scoreBassTrack(name, program, family, avgMidi, noteCount, false, stringCount) >= 70;
}

const PERCUSSION_NAME_PATTERN =
  /(?<![\p{L}\d])(drums?|drum\s*kit|drumkit|percussion|percuss[aã]o|bateria|batera)(?![\p{L}\d])/iu;

export interface PercussionHints {
  name?: string;
  /** Canal MIDI 0-based (9 = canal 10, General MIDI percussion). */
  channel?: number;
  /** Flag de percussão do próprio parser (tonejs instrument.percussion, alphaTab staff.isPercussion). */
  flaggedPercussion?: boolean;
  /** Família GM do tonejs ("drums" no canal 10, "percussive" para GM 112-119). */
  family?: string;
  program?: number;
}

/**
 * Detecta faixa de percussão. Canal 10 e flags do parser têm prioridade; o nome só é usado
 * como último recurso, com borda de palavra, para não marcar "Percussive Organ" (GM #17)
 * e nunca em faixas cujo programa GM é de baixo (32-39).
 */
export function isPercussionTrack(hints: PercussionHints): boolean {
  if (hints.channel === 9) return true;
  if (hints.flaggedPercussion) return true;
  if (hints.family && /^(drums|percussive)$/i.test(hints.family.trim())) return true;
  if (hints.program !== undefined && hints.program >= 32 && hints.program <= 39) return false;
  return PERCUSSION_NAME_PATTERN.test(hints.name ?? '');
}

/**
 * Escolhe a faixa recomendada: maior scoreBassTrack entre as faixas que não são percussão;
 * empate desempata pela média de altura mais grave.
 */
export function pickRecommendedTrackIndex(
  tracks: ImportedTrackSummary[],
  scores: Map<number, number>
): number {
  const nonPerc = tracks.filter((t) => !t.isPercussion);
  const candidates = nonPerc.length > 0 ? nonPerc : tracks;
  const best = [...candidates].sort((a, b) => {
    const scoreDiff = (scores.get(b.index) ?? -1000) - (scores.get(a.index) ?? -1000);
    if (scoreDiff !== 0) return scoreDiff;
    return a.avgMidi - b.avgMidi;
  })[0];
  return (best ?? tracks[0]).index;
}

export function parseMidiFileBuffer(buffer: ArrayBuffer, fileName: string): ParsedMusicFile {
  const midi = new Midi(buffer);
  const ppq = midi.header.ppq || 480;
  // Andamento predominante (não o primeiro): introduções e "120 padrão" no tick 0 enganam
  const mainTempo = dominantTempo(
    midi.header.tempos.map((t) => ({ ticks: t.ticks, bpm: t.bpm })),
    midi.durationTicks,
    110
  );
  const bpm = Math.max(40, Math.min(240, Math.round(mainTempo)));
  const ts = midi.header.timeSignatures[0]?.timeSignature;
  const timeSignature: [number, number] = ts && ts.length >= 2 ? [ts[0], ts[1]] : [4, 4];

  const tracks: ImportedTrackSummary[] = [];
  const bassScores = new Map<number, number>();

  midi.tracks.forEach((tr, idx) => {
    if (tr.notes.length === 0) return;
    const avgMidi = tr.notes.reduce((sum, n) => sum + n.midi, 0) / tr.notes.length;
    const program = tr.instrument?.number;
    const family = tr.instrument?.family;
    const name = tr.name?.trim() || `Faixa ${idx + 1}`;
    const instrumentName = tr.instrument?.name || `GM #${program ?? 0}`;
    const isPercussion = isPercussionTrack({
      name: tr.name,
      channel: tr.channel,
      flaggedPercussion: tr.instrument?.percussion,
      family,
      program,
    });
    const score = scoreBassTrack(name, program, family, avgMidi, tr.notes.length, isPercussion);
    bassScores.set(idx, score);

    tracks.push({
      index: idx,
      name,
      instrumentName,
      noteCount: tr.notes.length,
      avgMidi,
      isLikelyBass: isLikelyBassTrack(name, program, family, avgMidi, tr.notes.length, isPercussion),
      isPercussion,
    });
  });

  if (tracks.length === 0) {
    throw new Error('O arquivo MIDI não contém faixas com notas válidas.');
  }

  const recommendedTrackIndex = pickRecommendedTrackIndex(tracks, bassScores);

  const title = midi.name?.trim() || fileName.replace(/\.(mid|midi)$/i, '');

  const harmonicTracks = midi.tracks.map((tr) => ({
    isPercussion: isPercussionTrack({
      name: tr.name,
      channel: tr.channel,
      flaggedPercussion: tr.instrument?.percussion,
      family: tr.instrument?.family,
      program: tr.instrument?.number,
    }),
    notes: tr.notes.map((n) => ({
      midi: n.midi,
      startBeat: n.ticks / ppq,
      durationBeats: Math.max(0.125, n.durationTicks / ppq),
    })),
  }));
  const detectedChords = detectChordsFromMidiTracks(harmonicTracks, timeSignature[0]);

  return {
    fileName,
    format: 'midi',
    title,
    bpm,
    tracks,
    recommendedTrackIndex,
    buildSongForTrack: (trackIndex: number, tuning: BassTuning): PlayableSong => {
      const tr = midi.tracks[trackIndex] ?? midi.tracks[recommendedTrackIndex];
      const sorted = [...tr.notes].sort((a, b) => a.ticks - b.ticks);
      const clampedMidis = sorted.map((n) => clampMidiToTuning(n.midi, tuning));
      const positions = optimizeBassFingering(clampedMidis, tuning, 'low');

      let lastLabeledChordIdx = -1;
      const notes: SongNote[] = sorted.map((n, idx) => {
        const pos = positions[idx];
        const startBeat = n.ticks / ppq;
        const chIdx = detectedChords.findIndex(
          (c) => startBeat >= c.startBeat && startBeat < c.startBeat + c.durationBeats
        );
        let chordLabel: string | undefined;
        if (chIdx !== -1 && chIdx !== lastLabeledChordIdx) {
          lastLabeledChordIdx = chIdx;
          chordLabel = detectedChords[chIdx].symbol;
        }
        return {
          id: `midi-${idx}`,
          midi: pos.midi,
          stringIndex: pos.stringIndex,
          fret: pos.fret,
          finger: pos.finger,
          startBeat,
          durationBeats: Math.max(0.125, n.durationTicks / ppq),
          chordLabel,
          technique: 'normal',
        };
      });

      return {
        id: `file-midi-${Date.now()}`,
        title,
        artist: tr.name || 'Arquivo MIDI',
        source: 'file',
        bpm,
        timeSignature,
        stringCount: tuning.stringCount,
        notes,
        chords: detectedChords,
      };
    },
  };
}

export async function parseAlphaTabBuffer(buffer: ArrayBuffer, fileName: string): Promise<ParsedMusicFile> {
  const alphaTab = await import('@coderline/alphatab');
  const settings = new alphaTab.Settings();
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(buffer), settings);

  const bpm = Math.max(40, Math.min(240, Math.round(score.tempo || 110)));
  const firstMaster = score.masterBars[0];
  const timeSignature: [number, number] = firstMaster
    ? [firstMaster.timeSignatureNumerator || 4, firstMaster.timeSignatureDenominator || 4]
    : [4, 4];

  const tracks: ImportedTrackSummary[] = [];
  const bassScores = new Map<number, number>();

  score.tracks.forEach((tr, idx) => {
    let noteCount = 0;
    let midiSum = 0;
    const staff = tr.staves[0];
    const stringCount = staff?.tuning?.length ?? 0;

    if (staff) {
      for (const bar of staff.bars) {
        for (const voice of bar.voices) {
          for (const beat of voice.beats) {
            if (beat.isRest) continue;
            for (const note of beat.notes) {
              noteCount++;
              midiSum += note.realValue;
            }
          }
        }
      }
    }

    if (noteCount === 0) return;
    const avgMidi = midiSum / noteCount;
    const program = tr.playbackInfo?.program;
    // alphaTab troca espaços por NBSP (U+00A0) nos nomes vindos de MusicXML
    const name = tr.name?.replace(/\u00a0/g, ' ').trim() || `Faixa ${idx + 1}`;
    const isPercussion = isPercussionTrack({
      name,
      channel: tr.playbackInfo?.primaryChannel,
      flaggedPercussion: staff?.isPercussion,
      program,
    });
    bassScores.set(idx, scoreBassTrack(name, program, undefined, avgMidi, noteCount, isPercussion, stringCount));
    tracks.push({
      index: idx,
      name,
      instrumentName: stringCount > 0 ? `${stringCount} cordas (GM #${program ?? 0})` : `GM #${program ?? 0}`,
      noteCount,
      avgMidi,
      isLikelyBass: isLikelyBassTrack(name, program, undefined, avgMidi, noteCount, isPercussion, stringCount),
      isPercussion,
    });
  });

  if (tracks.length === 0) {
    throw new Error('Nenhuma faixa com notas encontrada no arquivo.');
  }

  const recommendedTrackIndex = pickRecommendedTrackIndex(tracks, bassScores);
  const title = score.title?.trim() || fileName.replace(/\.(gp3|gp4|gp5|gpx|gp|xml|musicxml|mxl)$/i, '');
  const artist = score.artist?.trim() || undefined;

  return {
    fileName,
    format: 'alphatab',
    title,
    artist,
    bpm,
    tracks,
    recommendedTrackIndex,
    buildSongForTrack: (trackIndex: number, tuning: BassTuning): PlayableSong => {
      const tr = score.tracks[trackIndex] ?? score.tracks[recommendedTrackIndex];
      const staff = tr.staves[0];
      const trackStringCount = staff?.tuning?.length ?? 0;

      interface RawAlphaNote {
        midi: number;
        startBeat: number;
        durationBeats: number;
        explicitStringIndex?: number;
        explicitFret?: number;
        technique: NoteTechnique;
      }

      const rawNotes: RawAlphaNote[] = [];
      const QUARTER_TICKS = 960;

      for (let barIdx = 0; barIdx < staff.bars.length; barIdx++) {
        const bar = staff.bars[barIdx];
        const master = score.masterBars[barIdx];
        const barStartBeat = master ? master.start / QUARTER_TICKS : barIdx * timeSignature[0];

        const voice = bar.voices[0];
        if (!voice) continue;

        for (const beat of voice.beats) {
          if (beat.isRest || beat.notes.length === 0) continue;
          const startBeat = barStartBeat + beat.playbackStart / QUARTER_TICKS;
          const durationBeats = Math.max(0.125, beat.playbackDuration / QUARTER_TICKS);

          // Pick the primary bass note (lowest pitch if chordal)
          const sortedBeatNotes = [...beat.notes].sort((a, b) => a.realValue - b.realValue);
          const note = sortedBeatNotes[0];
          const midi = clampMidiToTuning(note.realValue, tuning);

          let technique: NoteTechnique = 'normal';
          if (note.isDead) technique = 'ghost';
          else if (beat.slap) technique = 'slap';
          else if (beat.pop) technique = 'pop';
          // A ligadura marca a nota de chegada, que é a que soa sem novo ataque
          else if (note.hammerPullOrigin)
            technique = note.fret >= note.hammerPullOrigin.fret ? 'hammer' : 'pull';
          else if (note.slideOrigin || note.slideInType !== 0) technique = 'slide';

          let explicitStringIndex: number | undefined;
          let explicitFret: number | undefined;

          // alphaTab note.string is 1-based where 1 = highest-pitched string.
          // Convert to our 0-based lowest-pitched string convention when compatible.
          if (
            trackStringCount >= 4 &&
            trackStringCount <= 6 &&
            note.string >= 1 &&
            note.string <= tuning.stringCount &&
            note.fret >= 0 &&
            note.fret <= MAX_FRET
          ) {
            const mappedIdx = note.string - 1;
            const targetStr = tuning.strings[mappedIdx];
            if (targetStr && targetStr.midi + note.fret === midi) {
              explicitStringIndex = mappedIdx;
              explicitFret = note.fret;
            }
          }

          rawNotes.push({
            midi,
            startBeat,
            durationBeats,
            explicitStringIndex,
            explicitFret,
            technique,
          });
        }
      }

      rawNotes.sort((a, b) => a.startBeat - b.startBeat);
      const optimized = optimizeBassFingering(
        rawNotes.map((n) => n.midi),
        tuning,
        'low'
      );

      const notes: SongNote[] = rawNotes.map((raw, idx) => {
        const opt = optimized[idx];
        const stringIndex = raw.explicitStringIndex ?? opt.stringIndex;
        const fret = raw.explicitFret ?? opt.fret;
        const finger: 0 | 1 | 2 | 3 | 4 =
          fret === 0 ? 0 : raw.explicitFret !== undefined ? opt.finger : opt.finger;

        return {
          id: `at-${idx}`,
          midi: opt.midi,
          stringIndex,
          fret,
          finger,
          startBeat: raw.startBeat,
          durationBeats: raw.durationBeats,
          technique: raw.technique,
        };
      });

      return {
        id: `file-at-${Date.now()}`,
        title,
        artist: artist || tr.name,
        source: 'file',
        bpm,
        timeSignature,
        stringCount: tuning.stringCount,
        notes,
      };
    },
  };
}

export async function parseImportedMusicFile(file: File): Promise<ParsedMusicFile> {
  const lower = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
    try {
      return parseMidiFileBuffer(buffer, file.name);
    } catch (err) {
      throw new Error(
        `Não foi possível ler o arquivo MIDI "${file.name}": ${err instanceof Error ? err.message : String(err)}`,
        { cause: err }
      );
    }
  }

  if (
    lower.endsWith('.gp') ||
    lower.endsWith('.gp3') ||
    lower.endsWith('.gp4') ||
    lower.endsWith('.gp5') ||
    lower.endsWith('.gpx') ||
    lower.endsWith('.xml') ||
    lower.endsWith('.musicxml') ||
    lower.endsWith('.mxl')
  ) {
    try {
      return await parseAlphaTabBuffer(buffer, file.name);
    } catch (err) {
      throw new Error(
        `Não foi possível importar "${file.name}". Verifique se o arquivo Guitar Pro ou MusicXML é válido. (${err instanceof Error ? err.message : String(err)})`,
        { cause: err }
      );
    }
  }

  throw new Error(
    `Formato não suportado para "${file.name}". Use arquivos .mid, .midi, .xml, .musicxml, .mxl, .gp, .gp3, .gp4, .gp5 ou .gpx.`
  );
}

/**
 * Generates an original, royalty-free 4-track MIDI buffer (G -> Em -> C -> D at 96 BPM)
 * for instant multi-track bass-isolation testing:
 * Track 0: Drums (channel 9, placed before bass intentionally to validate percussion rejection)
 * Track 1: Electric Piano (chords)
 * Track 2: Acoustic Guitar (arpeggio)
 * Track 3: Electric Bass (Finger) (GM #33, 24 grooving bass notes)
 */
export function createDemoMultiTrackMidiBuffer(): ArrayBuffer {
  const midi = new Midi();
  midi.header.setTempo(96);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] });
  const bpm = 96;
  const beatSec = 60 / bpm;

  // Track 0: Drums (channel 9) — placed intentionally BEFORE bass
  const drums = midi.addTrack();
  drums.name = 'Drums Kit';
  drums.channel = 9;
  drums.instrument.number = 0;
  for (let bar = 0; bar < 4; bar++) {
    const barBeat = bar * 4;
    // Kick on 1 and 3, snare on 2 and 4, closed hi-hat on 8ths
    drums.addNote({ midi: 36, time: (barBeat + 0) * beatSec, duration: 0.25 * beatSec, velocity: 0.9 });
    drums.addNote({ midi: 36, time: (barBeat + 2) * beatSec, duration: 0.25 * beatSec, velocity: 0.85 });
    drums.addNote({ midi: 36, time: (barBeat + 2.5) * beatSec, duration: 0.25 * beatSec, velocity: 0.75 });
    drums.addNote({ midi: 38, time: (barBeat + 1) * beatSec, duration: 0.25 * beatSec, velocity: 0.85 });
    drums.addNote({ midi: 38, time: (barBeat + 3) * beatSec, duration: 0.25 * beatSec, velocity: 0.85 });
    for (let step = 0; step < 8; step++) {
      drums.addNote({
        midi: 42,
        time: (barBeat + step * 0.5) * beatSec,
        duration: 0.2 * beatSec,
        velocity: step % 2 === 0 ? 0.65 : 0.45,
      });
    }
  }

  // Track 1: Electric Piano (chords: G, Em, C, D)
  const piano = midi.addTrack();
  piano.name = 'Electric Piano';
  piano.channel = 0;
  piano.instrument.number = 4;
  const chordBars: number[][] = [
    [55, 59, 62, 67], // G major
    [52, 55, 59, 64], // Em
    [48, 52, 55, 60], // C major
    [50, 54, 57, 62], // D major
  ];
  chordBars.forEach((notes, bar) => {
    const start = bar * 4 * beatSec;
    notes.forEach((m) => {
      piano.addNote({ midi: m, time: start, duration: 3.8 * beatSec, velocity: 0.55 });
    });
  });

  // Track 2: Acoustic Guitar (arpeggios)
  const guitar = midi.addTrack();
  guitar.name = 'Acoustic Guitar';
  guitar.channel = 2;
  guitar.instrument.number = 25;
  const arpBars: number[][] = [
    [55, 59, 62, 59, 55, 62, 67, 62],
    [52, 55, 59, 55, 52, 59, 64, 59],
    [48, 52, 55, 52, 48, 55, 60, 55],
    [50, 54, 57, 54, 50, 57, 62, 57],
  ];
  arpBars.forEach((pattern, bar) => {
    pattern.forEach((m, step) => {
      guitar.addNote({
        midi: m,
        time: (bar * 4 + step * 0.5) * beatSec,
        duration: 0.45 * beatSec,
        velocity: 0.5,
      });
    });
  });

  // Track 3: Electric Bass (Finger) — 24 grooving notes (4 compassos x 6)
  const bass = midi.addTrack();
  bass.name = 'Electric Bass (Finger)';
  bass.channel = 1;
  bass.instrument.number = 33;
  const bassPattern: { bar: number; beat: number; midi: number; dur: number }[] = [
    // Bar 0: G (G1=31, B1=35, D2=38, E2=40)
    { bar: 0, beat: 0, midi: 31, dur: 0.9 },
    { bar: 0, beat: 1, midi: 31, dur: 0.45 },
    { bar: 0, beat: 1.5, midi: 35, dur: 0.45 },
    { bar: 0, beat: 2, midi: 38, dur: 0.9 },
    { bar: 0, beat: 3, midi: 35, dur: 0.45 },
    { bar: 0, beat: 3.5, midi: 33, dur: 0.45 },
    // Bar 1: Em (E1=28, G1=31, B1=35)
    { bar: 1, beat: 0, midi: 28, dur: 0.9 },
    { bar: 1, beat: 1, midi: 28, dur: 0.45 },
    { bar: 1, beat: 1.5, midi: 31, dur: 0.45 },
    { bar: 1, beat: 2, midi: 35, dur: 0.9 },
    { bar: 1, beat: 3, midi: 33, dur: 0.45 },
    { bar: 1, beat: 3.5, midi: 35, dur: 0.45 },
    // Bar 2: C (C2=36, E2=40, G1=31)
    { bar: 2, beat: 0, midi: 36, dur: 0.9 },
    { bar: 2, beat: 1, midi: 36, dur: 0.45 },
    { bar: 2, beat: 1.5, midi: 31, dur: 0.45 },
    { bar: 2, beat: 2, midi: 40, dur: 0.9 },
    { bar: 2, beat: 3, midi: 38, dur: 0.45 },
    { bar: 2, beat: 3.5, midi: 36, dur: 0.45 },
    // Bar 3: D (D2=38, F#2=42, A1=33)
    { bar: 3, beat: 0, midi: 38, dur: 0.9 },
    { bar: 3, beat: 1, midi: 38, dur: 0.45 },
    { bar: 3, beat: 1.5, midi: 33, dur: 0.45 },
    { bar: 3, beat: 2, midi: 42, dur: 0.9 },
    { bar: 3, beat: 3, midi: 40, dur: 0.45 },
    { bar: 3, beat: 3.5, midi: 38, dur: 0.45 },
  ];

  bassPattern.forEach((n) => {
    bass.addNote({
      midi: n.midi,
      time: (n.bar * 4 + n.beat) * beatSec,
      duration: n.dur * beatSec,
      velocity: 0.9,
    });
  });

  const bytes = midi.toArray();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
