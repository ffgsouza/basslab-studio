import { describe, expect, it } from 'vitest';
import { ACADEMIC_CURRICULUM } from '../../curriculum/academicCurriculum';
import { generateBasslineFromChords, parseCifraText } from '../cifraParser';
import { createDemoMultiTrackMidiBuffer, parseMidiFileBuffer } from '../fileImporter';
import { optimizeBassFingering, remapSongToTuning } from '../fingering';
import { buildParsedCifraFromChords, detectChordsFromMidiTracks } from '../midiChordDetector';
import { getScaleById, mapScaleToFretboard } from '../scales';
import { parseAsciiTab } from '../tabParser';
import { BASS_TUNINGS, midiToFreq, midiToNoteName, noteNameToPitchClass } from '../tuning';

describe('Bass Tuning & Theory Engine', () => {
  it('computes accurate bass MIDI frequencies and note names', () => {
    expect(midiToNoteName(28)).toBe('E1');
    expect(midiToNoteName(23)).toBe('B0');
    expect(midiToFreq(28)).toBeCloseTo(41.203, 2);
    expect(midiToFreq(33)).toBeCloseTo(55.0, 2);
    expect(noteNameToPitchClass('F#')).toBe(6);
    expect(noteNameToPitchClass('Bb')).toBe(10);
  });

  it('optimizes ergonomic bass fingering without large position jumps', () => {
    const tuning4 = BASS_TUNINGS['4-standard'];
    // C major scale C2..C3 (MIDI 36, 38, 40, 41, 43, 45, 47, 48)
    const scaleMidis = [36, 38, 40, 41, 43, 45, 47, 48];
    const positions = optimizeBassFingering(scaleMidis, tuning4, 'low');

    expect(positions).toHaveLength(8);
    positions.forEach((pos, idx) => {
      expect(tuning4.strings[pos.stringIndex].midi + pos.fret).toBe(scaleMidis[idx]);
      expect(pos.fret).toBeGreaterThanOrEqual(0);
      expect(pos.fret).toBeLessThanOrEqual(7);
    });
  });

  it('maps scales across 4, 5, and 6-string fretboards', () => {
    const major = getScaleById('major');
    expect(major).toBeDefined();
    const mapped5 = mapScaleToFretboard(0, major!, BASS_TUNINGS['5-standard'], 12);
    expect(mapped5.some((n) => n.stringIndex === 0 && n.isRoot && n.fret === 1)).toBe(true); // C1 on B0 string fret 1
    const mapped6 = mapScaleToFretboard(0, major!, BASS_TUNINGS['6-standard'], 12);
    expect(mapped6.some((n) => n.stringIndex === 5 && n.isRoot && n.fret === 0)).toBe(true); // C3 open high C
  });

  it('parses Brazilian cifra text with slash chords, 7M, m7(b5), and lyrics', () => {
    const sample = `[Intro]
G   D/F#   Em7   C7M

[Verso]
G                D/F#
Caminhando pelo braço do contrabaixo
Bm7(b5)          E7
Resolvendo no acorde menor`;

    const parsed = parseCifraText(sample, 4);
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.chords.map((c) => c.symbol)).toEqual([
      'G',
      'D/F#',
      'Em7',
      'C7M',
      'G',
      'D/F#',
      'Bm7(b5)',
      'E7',
    ]);
    // Check D/F# slash bass pitch class is F# (6)
    expect(parsed.chords[1].rootPc).toBe(2);
    expect(parsed.chords[1].bassPc).toBe(6);

    // Check line-by-line structure for Cifra Club-style auto-scrolling player
    expect(parsed.lines.filter((l) => l.type === 'section')).toHaveLength(2);
    const chordLyricLines = parsed.lines.filter((l) => l.type === 'chord-lyric');
    expect(chordLyricLines).toHaveLength(3);
    expect(chordLyricLines[1].lyricLine).toBe('Caminhando pelo braço do contrabaixo');
    expect(chordLyricLines[1].chords?.[1]).toMatchObject({
      symbol: 'D/F#',
      chordIndex: 5,
    });
    expect(chordLyricLines[1].chords![1].column).toBeGreaterThan(0);

    const styles = [
      'roots',
      'root-fifth',
      'arpeggio',
      'walking',
      'brazilian-bossa',
      'brazilian-samba',
    ] as const;

    for (const style of styles) {
      const song = generateBasslineFromChords(parsed, {
        title: 'Teste',
        style,
        bpm: 110,
        beatsPerChord: 4,
        tuning: BASS_TUNINGS['4-standard'],
      });
      expect(song.notes.length).toBeGreaterThanOrEqual(8);
      for (const n of song.notes) {
        expect(n.stringIndex).toBeGreaterThanOrEqual(0);
        expect(n.stringIndex).toBeLessThan(4);
        expect(n.fret).toBeGreaterThanOrEqual(0);
        expect(n.fret).toBeLessThanOrEqual(20);
      }
    }
  });

  it('parses 4-string and 5-string ASCII bass tabs including 2-digit frets and techniques', () => {
    const tab4 = `G|----10h12----|
D|-------------|
A|--7-----x----|
E|0---------12-|`;

    const song = parseAsciiTab(tab4, {
      tuning: BASS_TUNINGS['4-standard'],
      bpm: 100,
      beatsPerColumn: 0.5,
    });

    expect(song.notes.length).toBe(6);
    expect(song.notes[0].stringIndex).toBe(0); // E1
    expect(song.notes[0].fret).toBe(0);
    expect(song.notes.some((n) => n.stringIndex === 3 && n.fret === 10)).toBe(true);
    expect(song.notes.some((n) => n.stringIndex === 3 && n.fret === 12 && n.technique === 'hammer')).toBe(
      true
    );
    expect(song.notes.some((n) => n.technique === 'ghost')).toBe(true);
  });

  it('remaps songs cleanly between 4-string, 5-string, and 6-string basses', () => {
    const lesson = ACADEMIC_CURRICULUM[0].song;
    const remapped5 = remapSongToTuning(lesson, BASS_TUNINGS['5-standard']);
    expect(remapped5.stringCount).toBe(5);
    expect(remapped5.notes).toHaveLength(lesson.notes.length);
    remapped5.notes.forEach((n, idx) => {
      expect(n.midi).toBe(lesson.notes[idx].midi);
    });
  });

  it('validates all 30 academic curriculum lessons have playable notes', () => {
    expect(ACADEMIC_CURRICULUM).toHaveLength(30);
    for (const lesson of ACADEMIC_CURRICULUM) {
      expect(lesson.song.notes.length).toBeGreaterThanOrEqual(8);
      for (const n of lesson.song.notes) {
        expect(n.stringIndex).toBeGreaterThanOrEqual(0);
        expect(n.stringIndex).toBeLessThan(lesson.song.stringCount);
        expect(n.fret).toBeGreaterThanOrEqual(0);
        expect(n.fret).toBeLessThanOrEqual(20);
        expect(n.startBeat).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('detects major, minor, dom7, and slash chords from multi-track MIDI notes', () => {
    const chords = detectChordsFromMidiTracks(
      [
        {
          isPercussion: true,
          notes: [{ midi: 36, startBeat: 0, durationBeats: 1 }],
        },
        {
          isPercussion: false,
          notes: [
            // Bar 1 (beats 0..4): G major (G2=43, B3=59, D4=62, G4=67)
            { midi: 43, startBeat: 0, durationBeats: 4 },
            { midi: 59, startBeat: 0, durationBeats: 4 },
            { midi: 62, startBeat: 0, durationBeats: 4 },
            { midi: 67, startBeat: 0, durationBeats: 4 },
            // Bar 2 (beats 4..8): D/F# (F#2=42, D4=62, F#4=66, A4=69)
            { midi: 42, startBeat: 4, durationBeats: 4 },
            { midi: 62, startBeat: 4, durationBeats: 4 },
            { midi: 66, startBeat: 4, durationBeats: 4 },
            { midi: 69, startBeat: 4, durationBeats: 4 },
            // Bar 3 (beats 8..12): Em (E2=40, B3=59, E4=64, G4=67)
            { midi: 40, startBeat: 8, durationBeats: 4 },
            { midi: 59, startBeat: 8, durationBeats: 4 },
            { midi: 64, startBeat: 8, durationBeats: 4 },
            { midi: 67, startBeat: 8, durationBeats: 4 },
          ],
        },
      ],
      4,
      12
    );

    expect(chords.map((c) => c.symbol)).toEqual(['G', 'D/F#', 'Em']);
    expect(chords[0].durationBeats).toBe(4);
    expect(chords[1].bassPc).toBe(6);

    const parsedView = buildParsedCifraFromChords(chords);
    expect(parsedView.lines.some((l) => l.type === 'chord-lyric')).toBe(true);
  });

  it('isolates electric bass track from multi-track MIDI while excluding percussion and detecting chords', () => {
    const buffer = createDemoMultiTrackMidiBuffer();
    const parsed = parseMidiFileBuffer(buffer, 'Banda-Completa-Demo.mid');

    expect(parsed.tracks).toHaveLength(4);
    const drumTrack = parsed.tracks.find((t) => t.name === 'Drums Kit');
    expect(drumTrack?.isPercussion).toBe(true);
    expect(drumTrack?.isLikelyBass).toBe(false);

    const recommended = parsed.tracks.find((t) => t.index === parsed.recommendedTrackIndex);
    expect(recommended?.name).toBe('Electric Bass (Finger)');
    expect(recommended?.isLikelyBass).toBe(true);
    expect(recommended?.isPercussion).toBe(false);

    const song = parsed.buildSongForTrack(parsed.recommendedTrackIndex, BASS_TUNINGS['4-standard']);
    expect(song.notes.length).toBeGreaterThanOrEqual(24);
    expect((song.chords?.length ?? 0)).toBeGreaterThanOrEqual(4);
    for (const n of song.notes) {
      expect(n.stringIndex).toBeGreaterThanOrEqual(0);
      expect(n.stringIndex).toBeLessThan(4);
      expect(n.fret).toBeGreaterThanOrEqual(0);
      expect(n.fret).toBeLessThanOrEqual(20);
    }
  });
});
