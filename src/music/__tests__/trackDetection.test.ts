import { Midi } from '@tonejs/midi';
import { describe, expect, it } from 'vitest';
import { isPercussionTrack, parseAlphaTabBuffer, parseMidiFileBuffer } from '../fileImporter';
import { BASS_TUNINGS } from '../tuning';

interface XmlPart {
  id: string;
  name: string;
  channel: number; // 1-based, como no MusicXML
  program: number; // 1-based, como no MusicXML
  notes: [string, number][];
  percussion?: boolean;
}

function buildMusicXml(parts: XmlPart[]): ArrayBuffer {
  const partList = parts
    .map(
      (p) =>
        `<score-part id="${p.id}"><part-name>${p.name}</part-name>` +
        `<score-instrument id="${p.id}-I1"><instrument-name>${p.name}</instrument-name></score-instrument>` +
        `<midi-instrument id="${p.id}-I1"><midi-channel>${p.channel}</midi-channel><midi-program>${p.program}</midi-program></midi-instrument>` +
        `</score-part>`
    )
    .join('');
  const body = parts
    .map((p) => {
      const clef = p.percussion ? '<sign>percussion</sign>' : '<sign>F</sign><line>4</line>';
      const notes = p.notes
        .map(([step, octave]) =>
          p.percussion
            ? `<note><unpitched><display-step>${step}</display-step><display-octave>${octave}</display-octave></unpitched><duration>1</duration><instrument id="${p.id}-I1"/><type>quarter</type></note>`
            : `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>1</duration><type>quarter</type></note>`
        )
        .join('');
      return (
        `<part id="${p.id}"><measure number="1"><attributes><divisions>1</divisions>` +
        `<time><beats>4</beats><beat-type>4</beat-type></time><clef>${clef}</clef></attributes>${notes}</measure></part>`
      );
    })
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><part-list>${partList}</part-list>${body}</score-partwise>`;
  return new TextEncoder().encode(xml).buffer as ArrayBuffer;
}

const DRUMS: XmlPart = {
  id: 'P1',
  name: 'Kit',
  channel: 10,
  program: 1,
  percussion: true,
  notes: [['F', 2], ['F', 2], ['F', 2], ['F', 2]],
};
const PERCUSSIVE_ORGAN: XmlPart = {
  id: 'P2',
  name: 'Percussive Organ',
  channel: 1,
  program: 18, // GM #17 (1-based no MusicXML)
  notes: [['C', 4], ['E', 4], ['G', 4], ['C', 5]],
};

describe('isPercussionTrack', () => {
  it('prioriza canal 10 e flags do parser', () => {
    expect(isPercussionTrack({ name: 'Piano', channel: 9 })).toBe(true);
    expect(isPercussionTrack({ name: 'Faixa 1', flaggedPercussion: true })).toBe(true);
    expect(isPercussionTrack({ name: 'Steel Drums', family: 'percussive', program: 114 })).toBe(true);
  });

  it('não marca "Percussive Organ" nem outros nomes que só contêm "perc"', () => {
    expect(isPercussionTrack({ name: 'Percussive Organ', channel: 0, family: 'organ', program: 17 })).toBe(false);
    expect(isPercussionTrack({ name: 'Percussive Organ' })).toBe(false);
    expect(isPercussionTrack({ name: 'Drumroll Pad Percussive', program: 89 })).toBe(false);
  });

  it('usa o nome como último recurso, com borda de palavra', () => {
    expect(isPercussionTrack({ name: 'Drums', channel: 0, program: 0 })).toBe(true);
    expect(isPercussionTrack({ name: 'Drum Kit' })).toBe(true);
    expect(isPercussionTrack({ name: 'Bateria' })).toBe(true);
    expect(isPercussionTrack({ name: 'Percussão' })).toBe(true);
    expect(isPercussionTrack({ name: 'Percussion 2' })).toBe(true);
  });

  it('não usa o nome em faixa com programa GM de baixo (32-39)', () => {
    expect(isPercussionTrack({ name: 'Drum & Bass line', channel: 1, program: 33 })).toBe(false);
  });
});

describe('Importação MIDI: percussão por nome', () => {
  it('mantém "Percussive Organ" como faixa melódica e na detecção de acordes', () => {
    const midi = new Midi();
    midi.header.setTempo(120);
    const beat = 0.5;
    const organ = midi.addTrack();
    organ.name = 'Percussive Organ';
    organ.channel = 0;
    organ.instrument.number = 17;
    // G maior e C maior, um compasso cada, só no órgão
    [[55, 59, 62], [48, 52, 55]].forEach((chord, bar) =>
      chord.forEach((m) => organ.addNote({ midi: m, time: bar * 4 * beat, duration: 3.9 * beat }))
    );
    const bass = midi.addTrack();
    bass.name = 'Bass';
    bass.channel = 1;
    bass.instrument.number = 33;
    for (let i = 0; i < 8; i++) {
      bass.addNote({ midi: i < 4 ? 43 : 36, time: i * beat, duration: 0.9 * beat });
    }
    const bytes = midi.toArray();
    const parsed = parseMidiFileBuffer(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      'organ.mid'
    );

    const organTrack = parsed.tracks.find((t) => t.name === 'Percussive Organ');
    expect(organTrack?.isPercussion).toBe(false);
    expect(parsed.tracks[parsed.recommendedTrackIndex].name).toBe('Bass');

    const song = parsed.buildSongForTrack(parsed.recommendedTrackIndex, BASS_TUNINGS['4-standard']);
    expect(song.chords?.map((c) => c.symbol)).toEqual(['G', 'C']);
  });
});

describe('Importação alphaTab (Guitar Pro / MusicXML)', () => {
  it('nunca recomenda a bateria, mesmo sem faixa de baixo e com a bateria mais grave', async () => {
    const parsed = await parseAlphaTabBuffer(
      buildMusicXml([
        DRUMS,
        PERCUSSIVE_ORGAN,
        { id: 'P3', name: 'Guitar', channel: 2, program: 26, notes: [['E', 3], ['G', 3], ['B', 3], ['E', 4]] },
      ]),
      'sem-baixo.musicxml'
    );
    const drums = parsed.tracks.find((t) => t.name === 'Kit');
    expect(drums?.isPercussion).toBe(true);
    expect(parsed.tracks.find((t) => t.name === 'Percussive Organ')?.isPercussion).toBe(false);
    expect(parsed.recommendedTrackIndex).not.toBe(drums?.index);
    expect(parsed.tracks[parsed.recommendedTrackIndex].name).toBe('Guitar');
  });

  it('usa scoreBassTrack: prefere o programa GM de baixo a uma faixa com "bass" só no nome', async () => {
    const parsed = await parseAlphaTabBuffer(
      buildMusicXml([
        DRUMS,
        // Nome com "Bass" mas é um sintetizador agudo: passa no limite antigo só pelo nome
        { id: 'P2', name: 'Bass Synth Lead', channel: 1, program: 82, notes: [['C', 5], ['E', 5], ['G', 5], ['C', 6]] },
        { id: 'P3', name: 'Fretless', channel: 2, program: 36, notes: [['E', 2], ['A', 2], ['D', 2], ['G', 2]] },
      ]),
      'dois-candidatos.musicxml'
    );
    expect(parsed.tracks[parsed.recommendedTrackIndex].name).toBe('Fretless');
  });
});

describe('Ligaduras do arquivo (alphaTab)', () => {
  it('marca a nota de chegada do hammer-on e do pull-off, não a de origem', async () => {
    const note = (step: string, fret: number, notations: string) =>
      `<note><pitch><step>${step}</step><octave>2</octave></pitch><duration>1</duration><type>quarter</type>` +
      `<notations><technical><string>3</string><fret>${fret}</fret>${notations}</technical></notations></note>`;
    const staffTuning = ['E1', 'A1', 'D2', 'G2']
      .map((n, i) => `<staff-tuning line="${i + 1}"><tuning-step>${n[0]}</tuning-step><tuning-octave>${n[1]}</tuning-octave></staff-tuning>`)
      .join('');
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><part-list><score-part id="P1">' +
      '<part-name>Bass</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes>' +
      '<divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef>' +
      `<staff-details><staff-lines>4</staff-lines>${staffTuning}</staff-details></attributes>` +
      note('C', 3, '<hammer-on type="start">H</hammer-on>') +
      note('D', 5, '<hammer-on type="stop"/><pull-off type="start">P</pull-off>') +
      note('C', 3, '<pull-off type="stop"/>') +
      note('C', 3, '') +
      '</measure></part></score-partwise>';
    const parsed = await parseAlphaTabBuffer(new TextEncoder().encode(xml).buffer as ArrayBuffer, 'ligado.musicxml');
    const song = parsed.buildSongForTrack(0, BASS_TUNINGS['4-standard']);
    expect(song.notes.map((n) => n.technique)).toEqual(['normal', 'hammer', 'pull', 'normal']);
  });
});
