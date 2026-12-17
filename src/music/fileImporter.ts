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

function isLikelyBassTrack(name: string, program: number | undefined, avgMidi: number, stringCount?: number): boolean {
  if (/bass|baixo|contrabaixo/i.test(name)) return true;
  if (program !== undefined && program >= 32 && program <= 39) return true;
  if (stringCount !== undefined && (stringCount === 4 || stringCount === 5 || stringCount === 6) && avgMidi < 50) {
    return true;
  }
  return avgMidi > 18 && avgMidi < 50;
}

function parseMidiFileBuffer(buffer: ArrayBuffer, fileName: string): ParsedMusicFile {
  const midi = new Midi(buffer);
  const ppq = midi.header.ppq || 480;
  const firstTempo = midi.header.tempos[0]?.bpm ?? 110;
  const bpm = Math.max(40, Math.min(240, Math.round(firstTempo)));
  const ts = midi.header.timeSignatures[0]?.timeSignature;
  const timeSignature: [number, number] = ts && ts.length >= 2 ? [ts[0], ts[1]] : [4, 4];

  const tracks: ImportedTrackSummary[] = [];
  midi.tracks.forEach((tr, idx) => {
    if (tr.notes.length === 0) return;
    const avgMidi = tr.notes.reduce((sum, n) => sum + n.midi, 0) / tr.notes.length;
    const program = tr.instrument?.number;
    const name = tr.name?.trim() || `Faixa ${idx + 1}`;
    const instrumentName = tr.instrument?.name || `GM #${program ?? 0}`;
    tracks.push({
      index: idx,
      name,
      instrumentName,
      noteCount: tr.notes.length,
      avgMidi,
      isLikelyBass: isLikelyBassTrack(name, program, avgMidi),
    });
  });

  if (tracks.length === 0) {
    throw new Error('O arquivo MIDI não contém faixas com notas válidas.');
  }

  // Pick best bass track
  const likelyBass = tracks.find((t) => t.isLikelyBass);
  const lowestAvg = [...tracks].sort((a, b) => a.avgMidi - b.avgMidi)[0];
  const recommendedTrackIndex = (likelyBass ?? lowestAvg).index;

  const title = midi.name?.trim() || fileName.replace(/\.(mid|midi)$/i, '');

  const harmonicTracks = midi.tracks.map((tr) => ({
    isPercussion:
      tr.channel === 9 || /drum|perc/i.test(tr.instrument?.family ?? '') || /drum|perc/i.test(tr.name ?? ''),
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

async function parseAlphaTabBuffer(buffer: ArrayBuffer, fileName: string): Promise<ParsedMusicFile> {
  const alphaTab = await import('@coderline/alphatab');
  const settings = new alphaTab.Settings();
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(buffer), settings);

  const bpm = Math.max(40, Math.min(240, Math.round(score.tempo || 110)));
  const firstMaster = score.masterBars[0];
  const timeSignature: [number, number] = firstMaster
    ? [firstMaster.timeSignatureNumerator || 4, firstMaster.timeSignatureDenominator || 4]
    : [4, 4];

  const tracks: ImportedTrackSummary[] = [];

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
    const name = tr.name?.trim() || `Faixa ${idx + 1}`;
    tracks.push({
      index: idx,
      name,
      instrumentName: stringCount > 0 ? `${stringCount} cordas (GM #${program ?? 0})` : `GM #${program ?? 0}`,
      noteCount,
      avgMidi,
      isLikelyBass: isLikelyBassTrack(name, program, avgMidi, stringCount),
    });
  });

  if (tracks.length === 0) {
    throw new Error('Nenhuma faixa com notas encontrada no arquivo.');
  }

  const likelyBass = tracks.find((t) => t.isLikelyBass);
  const lowestAvg = [...tracks].sort((a, b) => a.avgMidi - b.avgMidi)[0];
  const recommendedTrackIndex = (likelyBass ?? lowestAvg).index;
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
          else if (note.isHammerPullOrigin || note.hammerPullDestination) technique = 'hammer';
          else if (note.slideInType !== 0 || note.slideOutType !== 0) technique = 'slide';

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
        `Não foi possível ler o arquivo MIDI "${file.name}": ${err instanceof Error ? err.message : String(err)}`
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
        `Não foi possível importar "${file.name}". Verifique se o arquivo Guitar Pro ou MusicXML é válido. (${err instanceof Error ? err.message : String(err)})`
      );
    }
  }

  throw new Error(
    `Formato não suportado para "${file.name}". Use arquivos .mid, .midi, .xml, .musicxml, .mxl, .gp, .gp3, .gp4, .gp5 ou .gpx.`
  );
}
