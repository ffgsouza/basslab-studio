/** Voo do pitch: a altura da nota é a altitude da nave, que atravessa túneis em uma só corda. */

export interface FlightLevel {
  id: string;
  label: string;
  description: string;
  kinds: FlightKind[];
  /** Metade da abertura do túnel, em semitons. */
  halfWidth: number;
  sections: number;
  /** Energia perdida por segundo fora do túnel (de 100). */
  drainPerSec: number;
}

export type FlightKind = 'hold' | 'slide' | 'bend';

export const FLIGHT_LEVELS: FlightLevel[] = [
  {
    id: 'iniciante',
    label: 'Iniciante',
    description: 'Notas longas e sustentadas, túnel largo.',
    kinds: ['hold'],
    halfWidth: 0.9,
    sections: 10,
    drainPerSec: 14,
  },
  {
    id: 'intermediario',
    label: 'Intermediário',
    description: 'Notas longas e slides.',
    kinds: ['hold', 'slide', 'slide'],
    halfWidth: 0.7,
    sections: 12,
    drainPerSec: 18,
  },
  {
    id: 'avancado',
    label: 'Avançado',
    description: 'Slides longos e bends de meio tom.',
    kinds: ['hold', 'slide', 'slide', 'bend', 'bend'],
    halfWidth: 0.5,
    sections: 14,
    drainPerSec: 22,
  },
  {
    id: 'fretless',
    label: 'Fretless',
    description: 'Folga de 30 cents para cada lado: afinação fina, com slides.',
    kinds: ['hold', 'slide'],
    halfWidth: 0.3,
    sections: 12,
    drainPerSec: 18,
  },
];

export const FLIGHT_MAX_FRET = 12;
const LEAD_IN_SEC = 3.5;
const GAP_SEC = 2;
/** Início de cada túnel sem julgamento, para o ataque da nota assentar. */
export const FLIGHT_GRACE_SEC = 0.35;
/** Folga extra no meio de um slide: com trastes ele anda em degraus de meio tom. */
const SLIDE_EXTRA = 0.6;
const REGEN_PER_SEC = 4;

export interface FlightPoint {
  t: number;
  midi: number;
  /** Metade da abertura neste ponto, em semitons. */
  half: number;
}

export interface FlightSection {
  kind: FlightKind;
  start: number;
  end: number;
  startFret: number;
  endFret: number;
  points: FlightPoint[];
}

function int(rng: () => number, min: number, max: number): number {
  return min + Math.min(max - min, Math.floor(rng() * (max - min + 1)));
}

export function buildFlightCourse(
  stringMidi: number,
  level: FlightLevel,
  rng: () => number = Math.random
): FlightSection[] {
  const course: FlightSection[] = [];
  let t = LEAD_IN_SEC;
  let prevFret = -1;
  for (let i = 0; i < level.sections; i++) {
    const kind = level.kinds[int(rng, 0, level.kinds.length - 1)];
    // Bend de meio tom só é confortável longe da pestana
    let fret = kind === 'bend' ? int(rng, 5, 10) : int(rng, 1, FLIGHT_MAX_FRET - 1);
    if (fret === prevFret) fret = fret >= 10 ? fret - 2 : fret + 1;
    let endFret = fret;
    const half = level.halfWidth;
    let points: FlightPoint[];
    const m = stringMidi + fret;
    if (kind === 'slide') {
      const size = int(rng, 2, level.id === 'avancado' ? 6 : 4);
      const up = fret + size <= FLIGHT_MAX_FRET && (fret - size < 1 || rng() < 0.5);
      endFret = up ? fret + size : Math.max(1, fret - size);
      const slideSec = 0.3 * Math.abs(endFret - fret);
      points = [
        { t: 0, midi: m, half },
        { t: 1.1, midi: m, half },
        { t: 1.1 + slideSec / 2, midi: stringMidi + (fret + endFret) / 2, half: half + SLIDE_EXTRA },
        { t: 1.1 + slideSec, midi: stringMidi + endFret, half },
        { t: 2 + slideSec, midi: stringMidi + endFret, half },
      ];
    } else if (kind === 'bend') {
      points = [
        { t: 0, midi: m, half },
        { t: 1, midi: m, half },
        { t: 1.5, midi: m + 1, half },
        { t: 2.2, midi: m + 1, half },
        { t: 2.7, midi: m, half },
        { t: 3.2, midi: m, half },
      ];
    } else {
      points = [
        { t: 0, midi: m, half },
        { t: 2.6, midi: m, half },
      ];
    }
    const start = t;
    points = points.map((p) => ({ ...p, t: p.t + start }));
    const end = points[points.length - 1].t;
    course.push({
      kind,
      start,
      end,
      startFret: fret,
      endFret,
      points,
    });
    prevFret = endFret;
    t = end + GAP_SEC;
  }
  return course;
}

/** Centro e meia abertura do túnel no instante `t`. */
export function tunnelAt(section: FlightSection, t: number): { midi: number; half: number } {
  const pts = section.points;
  if (t <= pts[0].t) return pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i].t) {
      const a = pts[i - 1];
      const b = pts[i];
      const k = (t - a.t) / (b.t - a.t);
      return { midi: a.midi + (b.midi - a.midi) * k, half: a.half + (b.half - a.half) * k };
    }
  }
  return pts[pts.length - 1];
}

export function sectionAt(course: readonly FlightSection[], t: number): FlightSection | null {
  return course.find((s) => t >= s.start && t <= s.end) ?? null;
}

/** Túnel atual ou o próximo, para mostrar o que vem aí. */
export function upcomingSection(course: readonly FlightSection[], t: number): FlightSection | null {
  return course.find((s) => t <= s.end) ?? null;
}

/**
 * Corrige o erro de oitava do detector nas notas graves, trazendo a leitura para a oitava mais
 * próxima da referência. Mesmo limite (E2 para baixo) da tolerância usada no resto do app.
 */
export function foldOctave(exactMidi: number, reference: number, octaveTolerant: boolean): number {
  if (!octaveTolerant || reference > 40) return exactMidi;
  return [exactMidi, exactMidi - 12, exactMidi + 12].reduce((a, b) =>
    Math.abs(b - reference) < Math.abs(a - reference) ? b : a
  );
}

export interface FlightState {
  level: FlightLevel;
  course: FlightSection[];
  time: number;
  energy: number;
  insideSec: number;
  judgedSec: number;
  score: number;
  /** Tempo seguido dentro do túnel, que aumenta o multiplicador. */
  streakSec: number;
  inside: boolean | null;
  over: boolean;
  finished: boolean;
}

export function createFlight(stringMidi: number, level: FlightLevel, rng?: () => number): FlightState {
  return {
    level,
    course: buildFlightCourse(stringMidi, level, rng),
    time: 0,
    energy: 100,
    insideSec: 0,
    judgedSec: 0,
    score: 0,
    streakSec: 0,
    inside: null,
    over: false,
    finished: false,
  };
}

export function flightMultiplier(streakSec: number): number {
  return Math.min(4, 1 + Math.floor(streakSec / 4));
}

/**
 * Avança o voo. `altitude` é a altura tocada (null = silêncio) e corresponde ao trecho de
 * `lagSec` atrás, porque o microfone entrega o som com atraso.
 */
export function stepFlight(state: FlightState, dt: number, altitude: number | null, lagSec: number): void {
  if (state.over) return;
  state.time += dt;
  const t = state.time - lagSec;
  const section = sectionAt(state.course, t);
  state.inside = null;

  if (section && t - section.start >= FLIGHT_GRACE_SEC) {
    state.judgedSec += dt;
    const tunnel = tunnelAt(section, t);
    state.inside = altitude !== null && Math.abs(altitude - tunnel.midi) <= tunnel.half;
    if (state.inside) {
      state.insideSec += dt;
      state.streakSec += dt;
      state.score += dt * 100 * flightMultiplier(state.streakSec);
      state.energy = Math.min(100, state.energy + REGEN_PER_SEC * dt);
    } else {
      state.streakSec = 0;
      state.energy -= state.level.drainPerSec * dt;
    }
  }

  if (state.energy <= 0) {
    state.energy = 0;
    state.over = true;
  } else if (t > state.course[state.course.length - 1].end + 0.5) {
    state.over = true;
    state.finished = true;
  }
}

export function flightAccuracy(s: Pick<FlightState, 'insideSec' | 'judgedSec'>): number {
  return s.judgedSec === 0 ? 0 : Math.round((s.insideSec / s.judgedSec) * 100);
}
