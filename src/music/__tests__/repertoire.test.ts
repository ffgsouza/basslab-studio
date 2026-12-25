import { describe, expect, it } from 'vitest';
import { remapSongToTuning } from '../fingering';
import { countBars, loopLengthBeats } from '../practice';
import {
  buildRepertoireSong,
  REPERTOIRE,
  REPERTOIRE_CATEGORIES,
  searchRepertoire,
} from '../repertoire';
import { BASS_TUNINGS, midiToShortName } from '../tuning';

const byId = (id: string) => REPERTOIRE.find((i) => i.id === id)!;

/** Classes de altura da primeira passada, para conferir a digitação contra os nomes das notas. */
function firstPass(id: string): string {
  const item = byId(id);
  const song = buildRepertoireSong(item);
  const n = song.notes.length / (item.repeat ?? 1);
  return song.notes.slice(0, n).map((x) => midiToShortName(x.midi)).join(' ');
}

describe('Repertório', () => {
  it('tem ids e títulos únicos e itens em todas as categorias', () => {
    expect(new Set(REPERTOIRE.map((i) => i.id)).size).toBe(REPERTOIRE.length);
    expect(new Set(REPERTOIRE.map((i) => i.title)).size).toBe(REPERTOIRE.length);
    for (const c of REPERTOIRE_CATEGORIES) {
      expect(REPERTOIRE.some((i) => i.category === c)).toBe(true);
    }
  });

  it.each(REPERTOIRE.map((i) => [i.id, i] as const))('%s: posições, compassos e repetição', (_id, item) => {
    expect([item.tab, item.melody, item.harmony].filter(Boolean)).toHaveLength(1);
    const song = buildRepertoireSong(item);
    const beatsPerBar = song.timeSignature[0];

    song.notes.forEach((n, i) => {
      expect(BASS_TUNINGS['4-standard'].strings[n.stringIndex].midi + n.fret).toBe(n.midi);
      expect(n.fret).toBeLessThanOrEqual(20);
      const next = song.notes[i + 1];
      if (next) expect(next.startBeat).toBeGreaterThanOrEqual(n.startBeat + n.durationBeats);
    });

    // Cada passada fecha em compassos inteiros, senão a repetição desloca o tempo forte
    const repeat = item.repeat ?? 1;
    if (repeat > 1) {
      const passLength = song.notes[song.notes.length / repeat].startBeat - song.notes[0].startBeat;
      expect(passLength % beatsPerBar).toBe(0);
    }
    expect(loopLengthBeats(song)).toBe(countBars(song) * beatsPerBar);
  });

  it('melodias escritas por extenso fecham no fim do compasso', () => {
    for (const item of REPERTOIRE.filter((i) => i.melody)) {
      const beats = item.melody!.trim().split(/\s+/).reduce((sum, t) => sum + Number(t.split('/')[1]), 0);
      expect(beats % (item.timeSignature?.[0] ?? 4), item.id).toBe(0);
    }
  });

  it('confere as notas dos riffs principais', () => {
    expect(firstPass('billie-jean')).toBe('F# C# E F# E C# B C#');
    expect(firstPass('seven-nation-army')).toBe('E E G E D C B');
    expect(firstPass('under-pressure')).toBe('D D D D D D A');
    expect(firstPass('money')).toBe('B B F# B F# A B D');
    expect(firstPass('smoke-on-the-water')).toBe('G A# C G A# C# C G A# C A# G');
    expect(firstPass('day-tripper')).toBe('E G G# B E D B F# B D E');
    expect(firstPass('oh-pretty-woman')).toBe('E E G# B D E E G# B D F# E D');
    expect(firstPass('iron-man')).toBe('B D D E E G F# G F# G F# D D E E');
    expect(firstPass('crazy-train')).toBe('F# F# C# F# D F# C# F# B A G# A B A G# E');
    expect(firstPass('peter-gunn')).toBe('E E F# E G E A G#');
    expect(firstPass('missao-impossivel')).toBe('G G A# C G G F F#');
    expect(firstPass('rei-da-montanha')).toBe('B C# D E F# D F# F C# F E C E B C# D E F# D F# B A F# D F# A');
  });

  it('músicas protegidas não trazem melodia completa', () => {
    const publicDomain = ['Natal', 'Clássicos & Tradicionais'];
    for (const item of REPERTOIRE.filter((i) => i.kind === 'melodia')) {
      expect(publicDomain).toContain(item.category);
    }
  });

  it('preserva a digitação em 4 cordas e a altura em 5 e 6 cordas', () => {
    const song = buildRepertoireSong(byId('seven-nation-army'));
    expect(remapSongToTuning(song, BASS_TUNINGS['4-standard']).notes).toEqual(song.notes);
    for (const id of ['5-standard', '6-standard'] as const) {
      const mapped = remapSongToTuning(song, BASS_TUNINGS[id]);
      expect(mapped.notes.map((n) => n.midi)).toEqual(song.notes.map((n) => n.midi));
    }
  });

  it('o loop conta a pausa final do compasso', () => {
    // A última nota de Under Pressure acaba na batida 3; a volta precisa durar o compasso inteiro
    expect(loopLengthBeats(buildRepertoireSong(byId('under-pressure')))).toBe(16);
  });

  it('busca por artista, título sem acento e categoria', () => {
    expect(searchRepertoire('michael jackson').length).toBeGreaterThanOrEqual(3);
    expect(searchRepertoire('missao').map((i) => i.id)).toEqual(['missao-impossivel']);
    expect(searchRepertoire('natal').length).toBeGreaterThanOrEqual(15);
    expect(searchRepertoire('  ')).toHaveLength(REPERTOIRE.length);
  });
});
