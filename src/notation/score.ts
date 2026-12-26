import { NoteTechnique, PlayableSong, SongNote } from '../music/types';
import { chordKey, EstimatedKey, estimateKey, spellPitch } from './spelling';

/**
 * Transforma a sequência de notas do app em partitura: compassos, figuras, pausas, ligaduras,
 * quiálteras e barras de colcheia. Só dados; o desenho fica em drawScore.ts.
 *
 * As batidas do app são sempre semínimas, inclusive em compasso x/8.
 */

/** Divisões por semínima: comporta fusas (3) e tercinas (8). */
export const TICKS = 24;

export interface ScoreNote {
  midi: number;
  stringIndex: number;
  fret: number;
  technique: NoteTechnique;
  /** Posição diatônica escrita (o baixo se escreve uma oitava acima do que soa). */
  step: number;
  accidental: 'sharp' | 'flat' | 'natural' | null;
}

export interface ScoreEvent {
  /** Posição e duração em ticks, a partir do começo do compasso. */
  tick: number;
  ticks: number;
  /** Figura: 1 semibreve, 2 mínima, 4 semínima, 8 colcheia, 16 semicolcheia, 32 fusa. */
  base: 1 | 2 | 4 | 8 | 16 | 32;
  dots: 0 | 1;
  /** Vazio = pausa. */
  notes: ScoreNote[];
  tieToNext: boolean;
  tieFromPrevious: boolean;
  /** Pausa que enche o compasso: desenhada no centro. */
  fullBar: boolean;
  /** Começo e fim da nota inteira (com as ligadas), em batidas da música. */
  soundStart: number;
  soundEnd: number;
}

export interface TupletSpan {
  from: number;
  to: number;
  number: 3 | 6;
}

export interface ScoreBar {
  index: number;
  events: ScoreEvent[];
  /** Índices dos eventos unidos por barra. */
  beams: number[][];
  tuplets: TupletSpan[];
  chords: { tick: number; label: string }[];
  sections: { tick: number; label: string }[];
}

export interface Score {
  bars: ScoreBar[];
  timeSignature: [number, number];
  /** Semínimas por compasso. */
  barBeats: number;
  /** Menor distância comum entre ataques, em semínimas; define o espaçamento. */
  tightestGap: number;
  /** Nota mais grave e mais aguda da pauta. */
  lowestStep: number;
  highestStep: number;
}

type Grid = 4 | 3 | 6 | 8;

const GRID_PENALTY: [Grid, number][] = [
  [4, 0],
  [3, 0.015],
  [8, 0.03],
  [6, 0.035],
];

/** Subdivisão da semínima que melhor explica os ataques (0 a 1) que caem nela. */
function chooseGrid(offsets: number[]): Grid {
  let best: Grid = 4;
  let bestError = Infinity;
  for (const [grid, penalty] of GRID_PENALTY) {
    const error = offsets.reduce((sum, o) => sum + Math.abs(o - Math.round(o * grid) / grid), 0) / offsets.length + penalty;
    if (error < bestError - 1e-9) {
      best = grid;
      bestError = error;
    }
  }
  return best;
}

const isTriplet = (grid: Grid | undefined) => grid === 3 || grid === 6;

interface Sound {
  start: number;
  end: number;
  notes: SongNote[];
}

/** Ataques e durações na grade, sem sobreposição: o baixo é escrito em uma voz só. */
function quantize(notes: readonly SongNote[]): { sounds: Sound[]; grids: Map<number, Grid> } {
  const offsets = new Map<number, number[]>();
  for (const n of notes) {
    // Um fio antes da batida é a própria batida
    const quarter = Math.floor(n.startBeat + 0.04);
    offsets.set(quarter, [...(offsets.get(quarter) ?? []), Math.max(0, n.startBeat - quarter)]);
  }
  const grids = new Map([...offsets].map(([quarter, list]) => [quarter, chooseGrid(list)]));
  const snap = (beat: number) => {
    const quarter = Math.floor(beat + 0.04);
    const step = TICKS / (grids.get(quarter) ?? 4);
    return quarter * TICKS + Math.round(((beat - quarter) * TICKS) / step) * step;
  };

  const byTick = new Map<number, SongNote[]>();
  for (const n of notes) {
    const tick = snap(n.startBeat);
    const chord = byTick.get(tick);
    if (!chord) byTick.set(tick, [n]);
    else if (!chord.some((c) => c.stringIndex === n.stringIndex)) chord.push(n);
  }

  const ticks = [...byTick.keys()].sort((a, b) => a - b);
  const sounds = ticks.map((start, i) => {
    const chord = byTick.get(start)!;
    const longest = chord.reduce((a, b) => (b.durationBeats > a.durationBeats ? b : a));
    const rawEnd = longest.startBeat + longest.durationBeats;
    const next = ticks[i + 1];
    let end = writtenEnd(rawEnd, longest.durationBeats, snap);
    if (next !== undefined) {
      // Respiro curto entre as notas é articulação, não pausa
      const gap = next / TICKS - rawEnd;
      const interval = (next - start) / TICKS;
      if (end > next || gap < 0.2 || gap <= interval * 0.12) end = next;
    }
    if (end <= start) end = Math.min(next ?? Infinity, start + TICKS / (grids.get(Math.floor(start / TICKS)) ?? 4));
    return { start, end, notes: chord };
  });
  return { sounds, grids };
}

/** Notas são tocadas um pouco mais curtas que a figura; aqui a figura é recomposta. */
function writtenEnd(end: number, duration: number, snap: (beat: number) => number): number {
  const snapped = snap(end);
  if (Math.abs(snapped / TICKS - end) < 0.004) return snapped;
  for (const unit of [1, 0.5]) {
    const above = Math.ceil(end / unit) * unit;
    if (above - end <= duration * 0.12) return snap(above);
  }
  return snapped;
}

interface Meter {
  barTicks: number;
  /** Tamanho do grupo de colcheias ligadas por barra, em ticks. */
  group: number;
  compound: boolean;
}

function meterOf([num, den]: [number, number]): Meter {
  const compound = den === 8 && num % 3 === 0 && num > 3;
  return { barTicks: Math.max(6, (num * 4 * TICKS) / den), group: compound || (den === 8 && num === 3) ? 36 : 24, compound };
}

const VALUES: [number, ScoreEvent['base'], 0 | 1][] = [
  [144, 1, 1],
  [96, 1, 0],
  [72, 2, 1],
  [48, 2, 0],
  [36, 4, 1],
  [24, 4, 0],
  [18, 8, 1],
  [12, 8, 0],
  [9, 16, 1],
  [6, 16, 0],
  [3, 32, 0],
];
const TRIPLET_VALUES: [number, ScoreEvent['base'], 0 | 1][] = [
  [16, 4, 0],
  [8, 8, 0],
  [4, 16, 0],
];

/** A figura pode começar aqui sem esconder as batidas do compasso? */
function fits(pos: number, len: number, rest: boolean, { barTicks, compound }: Meter): boolean {
  const end = pos + len;
  if (compound) {
    if (len === 144 || len === 72) return pos % len === 0;
    if (len === 96 || len === 48) return false;
    if (len === 36) return pos % 36 === 0;
    if (Math.floor(pos / 36) !== Math.floor((end - 1) / 36)) return false;
    if (len === 24) return rest ? pos % 36 === 0 : pos % 12 === 0;
    if (len === 18) return !rest && pos % 12 === 0;
    return len === 9 ? !rest && pos % 12 === 0 : pos % len === 0;
  }
  const onBeat = pos % 24 === 0;
  const crossesMiddle = barTicks === 96 && pos < 48 && end > 48;
  if (rest) {
    if (len === 48) return pos % 48 === 0;
    return len <= 24 && len !== 18 && len !== 9 && pos % len === 0;
  }
  if (len === 144) return false;
  if (len === 96) return pos === 0;
  if (len === 72 || len === 48) return onBeat;
  if (len === 36) return pos % 12 === 0 && (!crossesMiddle || pos % 48 === 0);
  if (len === 24) return onBeat || (pos % 12 === 0 && !crossesMiddle);
  // Daqui para baixo a figura não passa da própria batida
  if (Math.floor(pos / 24) !== Math.floor((end - 1) / 24)) return false;
  if (len === 9) return pos % 12 === 0;
  return pos % 6 === 0 || len === 3;
}

type Figure = Pick<ScoreEvent, 'tick' | 'ticks' | 'base' | 'dots'>;

/** Divide um trecho do compasso em figuras. `gridAt` diz a subdivisão de cada semínima. */
function splitSpan(from: number, to: number, rest: boolean, meter: Meter, gridAt: (tick: number) => Grid | undefined): Figure[] {
  const out: Figure[] = [];
  let pos = from;
  while (pos < to) {
    const quarterEnd = (Math.floor(pos / TICKS) + 1) * TICKS;
    const inTriplet = isTriplet(gridAt(pos)) && (pos % TICKS !== 0 || to < quarterEnd);
    const limit = inTriplet ? Math.min(to, quarterEnd) : to;
    const value = (inTriplet ? TRIPLET_VALUES : VALUES).find(([len]) => {
      const end = pos + len;
      if (end > limit) return false;
      if (inTriplet) return true;
      if (end % TICKS !== 0 && isTriplet(gridAt(end))) return false;
      return fits(pos, len, rest, meter);
    });
    const [ticks, base, dots] = value ?? [limit - pos, 32 as const, 0 as const];
    out.push({ tick: pos, ticks, base, dots });
    pos += ticks;
  }
  return out;
}

function beamGroups(events: ScoreEvent[], { group }: Meter): number[][] {
  const beams: number[][] = [];
  let current: number[] = [];
  let currentGroup = -1;
  const close = () => {
    if (current.length > 1) beams.push(current);
    current = [];
  };
  events.forEach((e, i) => {
    const g = Math.floor(e.tick / group);
    if (g !== currentGroup || e.notes.length === 0 || e.base < 8) close();
    currentGroup = g;
    if (e.notes.length > 0 && e.base >= 8) current.push(i);
  });
  close();
  return beams;
}

function gapBetweenNotes(sounds: Sound[]): number {
  const gaps = sounds.slice(1).map((s, i) => (s.start - sounds[i].start) / TICKS).sort((a, b) => a - b);
  // Uma única virada rápida não deve espaçar a música toda
  return gaps.length > 0 ? gaps[Math.floor(gaps.length * 0.05)] : 1;
}

export function buildScore(song: PlayableSong): Score {
  const meter = meterOf(song.timeSignature);
  const { barTicks } = meter;
  const { sounds, grids } = quantize(song.notes);
  const key = estimateKey(song.notes);
  // Cifra com acidente manda na grafia: sobre Gb7 a nota é Solb, não Fá#
  const chordSpans = (song.chords?.length ? song.chords : song.notes.flatMap((n) =>
    n.chordLabel ? [{ symbol: n.chordLabel, startBeat: n.startBeat }] : []
  )).map((c) => ({ start: c.startBeat, key: chordKey(c.symbol) }));
  const keyAt = (beat: number): EstimatedKey => {
    let found: EstimatedKey | null = null;
    for (const c of chordSpans) {
      if (c.start > beat + 0.04) break;
      found = c.key;
    }
    return found ?? key;
  };
  const lastEnd = sounds.reduce((max, s) => Math.max(max, s.end), 0);
  const count = Math.max(1, Math.ceil(lastEnd / barTicks));
  let lowestStep = Infinity;
  let highestStep = -Infinity;

  const bars: ScoreBar[] = Array.from({ length: count }, (_, index) => {
    const barStart = index * barTicks;
    const barEnd = barStart + barTicks;
    const gridAt = (tick: number) => {
      // Só há grade própria quando a semínima do compasso coincide com a da música
      return (barStart + tick) % TICKS === tick % TICKS ? grids.get(Math.floor((barStart + tick) / TICKS)) : undefined;
    };
    const events: ScoreEvent[] = [];
    const altered = new Map<number, number>();

    const addRest = (from: number, to: number) => {
      const fullBar = from === 0 && to === barTicks;
      const figures: Figure[] = fullBar
        ? [{ tick: 0, ticks: barTicks, base: 1, dots: 0 }]
        : splitSpan(from, to, true, meter, gridAt);
      for (const f of figures) {
        events.push({ ...f, notes: [], tieToNext: false, tieFromPrevious: false, fullBar, soundStart: 0, soundEnd: 0 });
      }
    };

    let cursor = 0;
    for (const sound of sounds) {
      if (sound.end <= barStart) continue;
      if (sound.start >= barEnd) break;
      const from = Math.max(0, sound.start - barStart);
      const to = Math.min(barTicks, sound.end - barStart);
      if (from > cursor) addRest(cursor, from);
      cursor = to;
      const figures = splitSpan(from, to, false, meter, gridAt);
      const noteKey = keyAt(sound.notes[0].startBeat);
      figures.forEach((f, i) => {
        const tieFromPrevious = i > 0 || sound.start < barStart;
        const notes = sound.notes
          .map((n): ScoreNote => {
            const { step, alter } = spellPitch(n.midi + 12, noteKey);
            lowestStep = Math.min(lowestStep, step);
            highestStep = Math.max(highestStep, step);
            let accidental: ScoreNote['accidental'] = null;
            if (!tieFromPrevious && (altered.get(step) ?? 0) !== alter) {
              accidental = alter > 0 ? 'sharp' : alter < 0 ? 'flat' : 'natural';
              altered.set(step, alter);
            }
            return {
              midi: n.midi,
              stringIndex: n.stringIndex,
              fret: n.fret,
              technique: n.technique ?? 'normal',
              step,
              accidental,
            };
          })
          .sort((a, b) => a.step - b.step);
        events.push({
          ...f,
          notes,
          tieFromPrevious,
          tieToNext: i < figures.length - 1 || sound.end > barEnd,
          fullBar: false,
          soundStart: sound.start / TICKS,
          soundEnd: sound.end / TICKS,
        });
      });
    }
    if (cursor < barTicks) addRest(cursor, barTicks);

    const tuplets: TupletSpan[] = [];
    for (let q = 0; q < barTicks; q += TICKS) {
      const inside = events.map((e, i) => ({ e, i })).filter(({ e }) => e.tick >= q && e.tick < q + TICKS);
      if (inside.length < 2 || !isTriplet(gridAt(q))) continue;
      const number = inside.some(({ e }) => e.ticks % 8 !== 0) ? 6 : 3;
      tuplets.push({ from: inside[0].i, to: inside[inside.length - 1].i, number });
    }

    return { index, events, beams: beamGroups(events, meter), tuplets, chords: [], sections: [] };
  });

  const place = (beat: number, label: string, list: 'chords' | 'sections') => {
    const tick = Math.max(0, Math.round(beat * TICKS));
    bars[Math.floor(tick / barTicks)]?.[list].push({ tick: tick % barTicks, label });
  };
  if (song.chords && song.chords.length > 0) {
    let previous = '';
    for (const c of song.chords) {
      if (c.symbol !== previous) place(c.startBeat, c.symbol, 'chords');
      previous = c.symbol;
    }
  } else {
    let previous: string | undefined;
    for (const n of song.notes) {
      if (n.chordLabel && n.chordLabel !== previous) place(n.startBeat, n.chordLabel, 'chords');
      previous = n.chordLabel ?? previous;
    }
  }
  for (const s of song.sections ?? []) place(s.startBeat, s.label, 'sections');

  return {
    bars,
    timeSignature: song.timeSignature,
    barBeats: barTicks / TICKS,
    tightestGap: gapBetweenNotes(sounds),
    lowestStep: Number.isFinite(lowestStep) ? lowestStep : 18,
    highestStep: Number.isFinite(highestStep) ? highestStep : 26,
  };
}
