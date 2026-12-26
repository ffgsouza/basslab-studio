import { MathUtils, Vector3 } from 'three';
import { PluckStep } from '../../music/handPlan';
import { StringCount } from '../../music/types';
import { STRING_Z } from './bassGeometry';
import { FrettingCue, frettingGoal, HandGoal, isSlapPose, pluckingGoal } from './handPlacement';
import { Digit, DIGITS, DigitAngles } from './handRig';

/**
 * Movimento das duas mãos ao longo da música. Cada dedo tem sua própria trilha de
 * posições no tempo, montada a partir das notas: o preparo acontece antes da nota,
 * e o contato cai exatamente nela. Quem desenha só pergunta "onde está cada dedo em t".
 */

export interface PerformedNote {
  /** Segundos desde o início da sequência */
  start: number;
  end: number;
  fretting: FrettingCue;
  /** null = só a mão da escala tem pose (técnica sem ataque desenhado) */
  pluck: PluckStep | null;
  /** Nota no tempo forte: ataque mais amplo */
  accent: boolean;
}

/** Trilha de pontos com passagem contínua: não para em cada ponto nem passa do alvo. */
export class Track {
  private readonly times: number[] = [];
  private readonly values: Vector3[] = [];

  /** Um ponto anterior ao último gravado apaga o que ficou depois dele. */
  add(time: number, value: Vector3): this {
    while (this.times.length > 0 && this.times[this.times.length - 1] > time - 1e-3) {
      this.times.pop();
      this.values.pop();
    }
    this.times.push(time);
    this.values.push(value.clone());
    return this;
  }

  get lastTime(): number {
    return this.times.length > 0 ? this.times[this.times.length - 1] : -Infinity;
  }

  at(time: number): Vector3 {
    const { times, values } = this;
    const n = times.length;
    if (time <= times[0]) return values[0].clone();
    if (time >= times[n - 1]) return values[n - 1].clone();
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= time) lo = mid;
      else hi = mid;
    }
    const h = times[hi] - times[lo];
    const u = (time - times[lo]) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    const out = new Vector3();
    for (const axis of ['x', 'y', 'z'] as const) {
      out[axis] =
        (2 * u3 - 3 * u2 + 1) * values[lo][axis] +
        (u3 - 2 * u2 + u) * h * this.slope(lo, axis) +
        (3 * u2 - 2 * u3) * values[hi][axis] +
        (u3 - u2) * h * this.slope(hi, axis);
    }
    return out;
  }

  /** Inclinação de Fritsch-Carlson: zero nos extremos, para não oscilar além deles. */
  private slope(i: number, axis: 'x' | 'y' | 'z'): number {
    const { times, values } = this;
    if (i === 0 || i === times.length - 1) return 0;
    const h0 = times[i] - times[i - 1];
    const h1 = times[i + 1] - times[i];
    const d0 = (values[i][axis] - values[i - 1][axis]) / h0;
    const d1 = (values[i + 1][axis] - values[i][axis]) / h1;
    if (d0 * d1 <= 0) return 0;
    const w0 = 2 * h1 + h0;
    const w1 = h1 + 2 * h0;
    return (w0 + w1) / (w0 / d0 + w1 / d1);
  }
}

interface HandTracks {
  knuckles: Track;
  direction: Track;
  palm: Track;
  digits: Partial<Record<Digit, Track>>;
  /** Dedos cujo x é medido a partir da mão: na mudança de posição vão todos juntos com ela */
  carried: Digit[];
  /** Trechos com curvatura livre e com o dedo que comanda a mão */
  spans: { from: number; curl: HandGoal['curl']; lead: Digit | null; free: Digit[] }[];
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** O mesmo ponto, com o x contado a partir da mão. */
const fromHand = (tip: Vector3, knuckles: Vector3) => v(tip.x - knuckles.x, tip.y, tip.z);
const FINGERS = [1, 2, 3, 4] as const;

/** Variação pequena e repetível por nota: ninguém toca duas notas idênticas. */
function vary(index: number, salt: number): number {
  const s = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** Tempo disponível até a nota seguinte, com piso para notas simultâneas. */
function gapAfter(notes: PerformedNote[], i: number): number {
  const next = notes[i + 1];
  return next ? Math.max(0.03, next.start - notes[i].start) : Infinity;
}

function turnPalm(goal: HandGoal, degrees: number): Vector3 {
  return goal.palm.clone().applyAxisAngle(goal.direction, (degrees * Math.PI) / 180);
}

/**
 * Dedos que ficam apertados atrás do que toca: subindo na mesma corda e posição,
 * a mão não solta as casas de trás. É também o que evita o ruído ao voltar.
 */
export function plantedFingers(notes: PerformedNote[], i: number): number[] {
  const { step, stringIndex, fret, ghost } = notes[i].fretting;
  if (step.finger === 0 || ghost) return [];
  const planted: number[] = [];
  let lowest = step.finger as number;
  for (let k = i - 1; k >= 0; k--) {
    const prev = notes[k].fretting;
    const together =
      prev.stringIndex === stringIndex && prev.step.position === step.position && !prev.ghost && prev.fret < fret;
    if (!together || prev.step.finger === 0 || prev.step.finger >= lowest) break;
    lowest = prev.step.finger;
    planted.push(lowest);
  }
  // Nas casas largas o anular ajuda o mínimo
  if (step.finger === 4 && step.span === '1-2-4' && !planted.includes(3)) planted.push(3);
  return planted;
}

function buildFretting(notes: PerformedNote[], count: StringCount): HandTracks {
  const tracks: HandTracks = {
    knuckles: new Track(), direction: new Track(), palm: new Track(), spans: [], carried: [2, 3, 4, 5],
    digits: { 1: new Track(), 2: new Track(), 3: new Track(), 4: new Track(), 5: new Track() },
  };
  const planted = notes.map((_, i) => plantedFingers(notes, i));
  const goals = notes.map((n, i) => frettingGoal(count, n.fretting, planted[i]));
  const down = (i: number, finger: number) => notes[i].fretting.step.finger === finger || planted[i].includes(finger);

  notes.forEach((note, i) => {
    const goal = goals[i];
    const finger = note.fretting.step.finger;
    const gap = gapAfter(notes, i);
    // O antebraço gira de leve para o lado do dedo que aperta
    const palm = turnPalm(goal, finger === 0 ? 0 : (finger - 2.5) * 2.6);
    const press = finger > 0 ? v(0, 0.0006, -0.0018) : v(0, 0, 0.001);
    tracks.knuckles.add(note.start, goal.knuckles.clone().add(press));
    tracks.direction.add(note.start, goal.direction);
    tracks.palm.add(note.start, palm);
    tracks.digits[1]!.add(note.start, goal.digits[1]!);
    if (gap > 0.24) tracks.knuckles.add(note.start + 0.14, goal.knuckles);

    for (const f of FINGERS) {
      const track = tracks.digits[(f + 1) as Digit]!;
      const target = fromHand(goal.digits[(f + 1) as Digit]!, goal.knuckles);
      if (down(i, f)) track.add(note.start, target);
      // Quem só acompanha chega depois, cada dedo no seu tempo
      else track.add(note.start + Math.min(gap * 0.5, 0.07 + f * 0.013), target);
    }

    tracks.spans.push({
      from: i === 0 ? -Infinity : note.start - Math.min(0.1, gapAfter(notes, i - 1) * 0.5),
      curl: {}, lead: goal.lead, free: [],
    });

    const next = notes[i + 1];
    if (!next) {
      if (Number.isFinite(note.end) && finger > 0) releaseFinger(tracks, goal, finger, note.end);
      return;
    }

    const after = goals[i + 1];
    const shifting = next.fretting.step.position !== note.fretting.step.position;
    // Quanto mais longe a casa nova, mais cedo a mão sai
    const jump = Math.abs(next.fretting.step.position - note.fretting.step.position);
    const travel = Math.min(shifting ? Math.min(0.34, 0.22 + jump * 0.02) : 0.17, gap * 0.62);
    const leave = next.start - travel;
    tracks.knuckles.add(leave, goal.knuckles);
    tracks.direction.add(leave, goal.direction);
    tracks.palm.add(leave, palm);
    tracks.digits[1]!.add(leave, goal.digits[1]!);
    if (shifting) {
      // A mão descola do braço para escorregar até a nova posição
      const middle = goal.knuckles.clone().lerp(after.knuckles, 0.5).add(v(0, -0.005, 0.004));
      tracks.knuckles.add(next.start - travel * 0.45, middle);
    }

    // Dedo preso na corda enquanto a mão se ajeita: o x dele muda em relação à mão
    const holding = (tip: Vector3, time: number) => {
      const k = MathUtils.smoothstep(time, leave, next.start);
      return fromHand(tip, goal.knuckles.clone().lerp(after.knuckles, k));
    };
    for (const f of FINGERS) {
      const digit = (f + 1) as Digit;
      const track = tracks.digits[digit]!;
      const pressed = goal.digits[digit]!;
      const here = fromHand(pressed, goal.knuckles);
      const there = fromHand(after.digits[digit]!, after.knuckles);
      const isDown = down(i, f);
      const willBeDown = down(i + 1, f);
      const stays = isDown && willBeDown && pressed.distanceTo(after.digits[digit]!) < 1e-4;
      if (stays) {
        track.add(leave, here);
        track.add(next.start - 0.004, holding(pressed, next.start - 0.004));
        continue;
      }
      if (isDown) {
        const sameString = next.fretting.stringIndex === note.fretting.stringIndex;
        // Na mesma corda o dedo só solta quando o outro já segura a nota
        const holds = sameString && !shifting && !willBeDown;
        const until = Math.max(
          note.start + 0.012,
          Math.min(note.end, holds ? next.start - 0.006 : shifting ? leave : next.start - travel * 0.72)
        );
        if (until > leave) track.add(leave, here);
        track.add(until, holding(pressed, until));
        if (holds && note.end >= next.start - 0.02) continue;
        // Descola antes de atravessar para outra casa ou corda
        const lifted = here.clone().lerp(there, 0.35);
        lifted.z = Math.max(here.z, 0) + 0.017;
        lifted.y -= 0.004;
        track.add(Math.min(until + 0.09, next.start - travel * 0.34), lifted);
      } else {
        track.add(leave, here);
      }
      if (willBeDown) {
        // Arma por cima da casa e desce com vontade
        const swing = 1 + 0.18 * vary(i, f);
        const raised = there.clone().add(v(0.0015, -0.007 * swing, 0.021 * swing));
        track.add(next.start - travel * 0.36, raised);
      }
    }
  });
  return tracks;
}

function releaseFinger(tracks: HandTracks, goal: HandGoal, finger: number, end: number) {
  const digit = (finger + 1) as Digit;
  const track = tracks.digits[digit]!;
  const pressed = fromHand(goal.digits[digit]!, goal.knuckles);
  track.add(end, pressed);
  track.add(end + 0.16, pressed.clone().add(v(0, -0.007, 0.014)));
}

const PLUCK_DIGIT = { p: 1, i: 2, m: 3 } as const;

function buildPlucking(notes: PerformedNote[], count: StringCount): HandTracks {
  const tracks: HandTracks = {
    knuckles: new Track(), direction: new Track(), palm: new Track(), spans: [], carried: [],
    digits: { 1: new Track(), 2: new Track(), 3: new Track() },
  };
  const goals = notes.map((n, i) => pluckingGoal(count, n.pluck, notes[i + 1]?.pluck ?? null));
  const slapped = notes.map((n, i) => isSlapPose(n.pluck, notes[i + 1]?.pluck ?? null));

  notes.forEach((note, i) => {
    const goal = goals[i];
    const { pluck, start } = note;
    const before = i > 0 ? gapAfter(notes, i - 1) : Infinity;
    const gap = gapAfter(notes, i);
    const digit = pluck?.finger ? PLUCK_DIGIT[pluck.finger] : null;
    // Ghost e notas fracas gastam menos movimento
    const force = (pluck?.ghost ? 0.72 : note.accent ? 1.12 : 0.96) * (1 + 0.09 * vary(i, 1));
    const lead = Math.min(0.17, before * 0.6);
    const tail = Math.min(0.16, gap * 0.42);
    const hand = (time: number, offset: Vector3, roll: number) => {
      tracks.knuckles.add(time, goal.knuckles.clone().add(offset));
      tracks.direction.add(time, goal.direction);
      tracks.palm.add(time, turnPalm(goal, roll));
    };

    tracks.spans.push({
      from: i === 0 ? -Infinity : start - lead * 0.7,
      curl: goal.curl, lead: digit ?? goal.lead, free: slapped[i] ? [3, 4, 5] : [4, 5],
    });

    if (slapped[i]) {
      const thumb = goal.digits[1]!;
      const hook = goal.digits[2]!;
      if (pluck?.kind === 'slap') {
        // O golpe vem do giro do antebraço, com o polegar de carona, e ricocheteia
        const raise = 0.02 * force * Math.min(1, Math.max(0.6, before / 0.2));
        const strike = v(thumb.x, thumb.y, STRING_Z - 0.0005);
        tracks.digits[1]!.add(start - lead * 0.5, thumb.clone().add(v(0.002, 0.004, raise)));
        tracks.digits[1]!.add(start, strike);
        tracks.digits[1]!.add(start + Math.min(0.016, tail * 0.2), strike);
        tracks.digits[1]!.add(start + tail * 0.75, thumb.clone().add(v(0, 0.002, raise * 0.3)));
        tracks.digits[2]!.add(start - lead * 0.5, hook.clone().add(v(0, -0.002, 0.008)));
        tracks.digits[2]!.add(start + 0.012, hook);
        hand(start - lead * 0.5, v(0, 0.001, 0.007 * force), -15 * force);
        hand(start, v(0, 0, -0.005), 4);
        hand(start + tail, v(0, 0, 0.001), -4);
      } else if (pluck?.kind === 'pop') {
        const snap = 0.021 * force;
        tracks.digits[1]!.add(start - lead * 0.4, thumb);
        tracks.digits[1]!.add(start + 0.07, thumb.clone().add(v(0, 0.002, 0.01)));
        tracks.digits[2]!.add(start - lead * 0.45, hook.clone().add(v(0, -0.004, -0.001)));
        tracks.digits[2]!.add(start - 0.008, hook.clone().add(v(0, 0.001, 0.001)));
        tracks.digits[2]!.add(start + Math.min(0.06, tail * 0.5), hook.clone().add(v(0, 0.007, snap)));
        tracks.digits[2]!.add(start + tail + 0.03, hook.clone().add(v(0, -0.001, 0.008)));
        hand(start - lead * 0.45, v(0, 0, -0.002), 5);
        hand(start + Math.min(0.06, tail * 0.5), v(0, 0.003, 0.009 * force), -12 * force);
        hand(start + tail + 0.03, v(0, 0, 0.001), -3);
      } else {
        tracks.digits[1]!.add(start, thumb);
        tracks.digits[2]!.add(start, hook);
        hand(start, v(0, 0, 0), 0);
      }
      return;
    }

    // Polegar apoiado: só muda de corda quando a frase pede
    tracks.digits[1]!.add(start - lead * 0.25, goal.digits[1]!);

    if (pluck?.kind === 'finger' && (digit === 2 || digit === 3)) {
      const other = digit === 2 ? 3 : 2;
      const track = tracks.digits[digit]!;
      const home = goal.digits[digit]!.clone().add(v(0.0012 * vary(i, 2), 0, 0));
      const lowest = pluck.stringIndex === 0;
      const string = home.y + 0.0065;
      // Abre para trás, encosta, puxa a corda e atravessa até descansar na vizinha
      track.add(start - lead, v(home.x, string - 0.015 * force, 0.0105 * force));
      track.add(start - lead * 0.36, v(home.x, string - 0.0048, 0.0036));
      track.add(start - Math.min(0.012, lead * 0.1), v(home.x, string - 0.0012, 0.0016));
      const through = v(home.x - 0.001, string + (lowest ? 0.0135 : 0.0115), lowest ? 0.0075 : 0.0012);
      track.add(start + Math.min(0.042, tail * 0.4), through);
      track.add(start + tail, through.clone().add(v(0, -0.0008, 0.0012)));
      // Volta solto, por cima da corda, sem esbarrar
      track.add(start + tail + 0.075, v(home.x, string - 0.002, 0.0125));
      track.add(start + tail + 0.17, goal.digits[digit]!.clone().add(v(0, -0.0055, 0.0065)));

      // O dedo que descansa acompanha a mão para a corda nova
      const idle = tracks.digits[other]!;
      const resting = goal.digits[other]!.clone().add(v(0, -0.0055, 0.0065));
      if (idle.lastTime === -Infinity) idle.add(start - lead, resting);
      else if (idle.lastTime < start + 0.03) idle.add(start + 0.06, resting);

      const lean = digit === 2 ? 1 : -1;
      hand(start - lead * 0.36, v(0, -0.0012, 0.0006), 1.6 * lean);
      hand(start + Math.min(0.05, tail * 0.5), v(0, 0.0026 * force, -0.0008), -2.6 * lean * force);
      hand(start + tail + 0.08, v(0, 0, 0), 0);
    } else {
      // Ligado ou slide: a mão do ataque espera, relaxada
      for (const d of [2, 3] as const) {
        if (tracks.digits[d]!.lastTime === -Infinity || !pluck) tracks.digits[d]!.add(start, goal.digits[d]!.clone().add(v(0, -0.005, 0.006)));
      }
      hand(start, v(0, 0, 0.0015), 0);
    }
  });
  return tracks;
}

function sample(tracks: HandTracks, time: number): HandGoal {
  let span = tracks.spans[0];
  let lo = 0;
  let hi = tracks.spans.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (tracks.spans[mid].from <= time) {
      span = tracks.spans[mid];
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const digits: HandGoal['digits'] = {};
  for (const digit of DIGITS) {
    if (tracks.digits[digit] && !span.free.includes(digit)) digits[digit] = tracks.digits[digit].at(time);
  }
  const knuckles = tracks.knuckles.at(time);
  for (const digit of tracks.carried) digits[digit]!.x += knuckles.x;
  return {
    knuckles,
    direction: tracks.direction.at(time).normalize(),
    palm: tracks.palm.at(time).normalize(),
    digits, curl: span.curl, lead: span.lead,
  };
}

/** Quanto o anular e o mínimo seguem o médio: os tendões são ligados. */
const TENDON = { 4: 0.42, 5: 0.24 } as const;

export class Performance {
  private readonly left: HandTracks;
  private readonly right: HandTracks;
  private readonly hasPlucking: boolean;

  constructor(readonly notes: PerformedNote[], private readonly count: StringCount) {
    this.left = buildFretting(notes, count);
    this.right = buildPlucking(notes, count);
    this.hasPlucking = notes.some((n) => n.pluck !== null);
  }

  fretting(time: number): HandGoal {
    if (this.notes.length === 0) return frettingGoal(this.count, null);
    const goal = sample(this.left, time);
    // Mão viva: um dedo no ar nunca fica imóvel
    for (const f of FINGERS) {
      const tip = goal.digits[(f + 1) as Digit]!;
      const air = Math.min(1, Math.max(0, (tip.z - 0.006) / 0.01));
      tip.z += air * 0.0011 * Math.sin(time * 2.3 + f * 1.9);
      tip.y += air * 0.0009 * Math.sin(time * 1.7 + f * 2.6);
    }
    return goal;
  }

  plucking(time: number): HandGoal {
    if (this.notes.length === 0 || !this.hasPlucking) return pluckingGoal(this.count, null, null);
    const goal = sample(this.right, time);
    const middle = goal.digits[3];
    if (middle) {
      const home = goal.knuckles.y;
      // Médio avançando para a corda grave fecha os vizinhos
      const flex = Math.min(1.2, Math.max(-0.6, (middle.y - home + 0.02) / 0.022));
      const follow = (digit: 4 | 5): DigitAngles => {
        const [spread, base, mid] = goal.curl[digit] ?? [0, 0.6, 0.8];
        return [spread, base + TENDON[digit] * 0.5 * flex, mid + TENDON[digit] * 0.7 * flex];
      };
      goal.curl = { ...goal.curl, 4: follow(4), 5: follow(5) };
    }
    return goal;
  }

  /** Instante parado antes do ataque: dedo da escala apertado, dedo do ataque na corda. */
  static readonly ARMED = 0.03;
}
