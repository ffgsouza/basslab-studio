import { CANVAS_FONT } from '../components/stage';
import { GlyphName, GLYPHS } from './glyphs';
import { Score, ScoreBar, ScoreEvent, TICKS } from './score';

/**
 * Desenha a pauta e a tablatura em uma fita que anda sob um cursor parado. O espaçamento é
 * proporcional ao tempo, para o cursor ter velocidade constante. Só o trecho visível é desenhado.
 */

/** Linhas da clave de fá: Lá3 em cima, Sol2 embaixo (altura escrita). */
const TOP_LINE = 26;
const BOTTOM_LINE = 18;
const CLEF_LINE = 24;
const TAB_SPACING = 1.5;
const HEAD_HALF = 0.59;
const STEM_LENGTH = 3.4;
/** Distância entre a barra de compasso e a primeira nota, com lugar para o acidente. */
const BAR_LEAD = 2.1;

export interface ScoreColors {
  paper: string;
  ink: string;
  /** Linhas da pauta e da tablatura. */
  line: string;
  muted: string;
  /** Fundo do compasso que está tocando. */
  highlight: string;
  /** Cursor e nota que está soando. */
  cursor: string;
}

/** Alturas em espaços da pauta, a partir do topo da fita. */
export interface ScoreMetrics {
  staffTop: number;
  tabTop: number;
  tabBottom: number;
  height: number;
  beatWidth: number;
}

export function scoreMetrics(score: Score, stringCount: number): ScoreMetrics {
  // Espaço para linhas suplementares, hastes e cifras acima da pauta
  const above = Math.max(0, (score.highestStep - TOP_LINE) / 2) + 3.6;
  const below = Math.max(1.6, (BOTTOM_LINE - score.lowestStep) / 2 + 0.9);
  const staffTop = above;
  const tabTop = staffTop + 4 + below + 1.6;
  const tabBottom = tabTop + (stringCount - 1) * TAB_SPACING;
  return {
    staffTop,
    tabTop,
    tabBottom,
    height: tabBottom + 2.6,
    beatWidth: Math.max(8, Math.min(14, 3.5 / score.tightestGap)),
  };
}

export interface DrawOptions {
  score: Score;
  metrics: ScoreMetrics;
  stringNames: string[];
  colors: ScoreColors;
  /** Pixels por espaço da pauta. */
  space: number;
  width: number;
  /** Onde fica o cursor, em pixels. */
  cursorX: number;
  /** Posição do cursor em batidas, contadas desde o primeiro compasso da fita. */
  position: number;
  /** Compasso de cada lugar da fita; null = nada ali. No loop, o trecho se repete sem emenda. */
  barAt: (slot: number) => ScoreBar | null;
}

/** Largura da faixa fixa com clave, fórmula de compasso e nomes das cordas, em espaços. */
export const GUTTER = 7.2;

const paths = new Map<GlyphName, Path2D>();
function glyphPath(name: GlyphName): Path2D {
  let path = paths.get(name);
  if (!path) {
    path = new Path2D(GLYPHS[name]);
    paths.set(name, path);
  }
  return path;
}

type Ctx = CanvasRenderingContext2D;

/** Desenha um símbolo; o contexto já está em espaços de pauta. */
function glyph(ctx: Ctx, name: GlyphName, x: number, y: number): void {
  ctx.translate(x, y);
  ctx.fill(glyphPath(name));
  ctx.translate(-x, -y);
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, width: number): void {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function text(ctx: Ctx, value: string, x: number, y: number, size: number, weight = 600): void {
  ctx.font = `${weight} ${size}px ${CANVAS_FONT}`;
  ctx.fillText(value, x, y);
}

const isGhost = (e: ScoreEvent) => e.notes.every((n) => n.technique === 'ghost');

function headGlyph(e: ScoreEvent, ghost: boolean): GlyphName {
  if (e.base === 1) return ghost ? 'noteXWhole' : 'noteWhole';
  if (e.base === 2) return ghost ? 'noteXHalf' : 'noteHalf';
  return ghost ? 'noteXBlack' : 'noteBlack';
}

/** Haste para cima quando a nota mais distante da linha do meio está abaixo dela. */
function stemUp(events: ScoreEvent[]): boolean {
  const middle = (TOP_LINE + BOTTOM_LINE) / 2;
  let low = Infinity;
  let high = -Infinity;
  for (const e of events) {
    low = Math.min(low, e.notes[0].step);
    high = Math.max(high, e.notes[e.notes.length - 1].step);
  }
  return middle - low > high - middle;
}

const TECHNIQUE_LABEL: Record<string, string> = { slap: 'T', pop: 'P', hammer: 'h', pull: 'p', slide: 'sl.' };

function drawBar(ctx: Ctx, bar: ScoreBar, left: number, songBeat: number, o: DrawOptions): void {
  const { metrics, colors } = o;
  const { staffTop, tabTop, tabBottom, beatWidth } = metrics;
  const xAt = (tick: number) => left + (tick / TICKS) * beatWidth;
  const yAt = (step: number) => staffTop + (TOP_LINE - step) / 2;
  const barWidth = o.score.barBeats * beatWidth;
  const sounding = (e: ScoreEvent) => e.notes.length > 0 && songBeat >= e.soundStart && songBeat < e.soundEnd;

  // Número do compasso, cifras e seções
  ctx.fillStyle = colors.muted;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Primeira nota aguda: o número sobe para não bater no acidente dela
  const opening = bar.events[0].notes;
  const crowded = opening.length > 0 && opening[opening.length - 1].step >= CLEF_LINE;
  text(ctx, String(bar.index + 1), left - BAR_LEAD + 0.2, staffTop - (crowded ? 2.6 : 0.5), 1.15, 500);
  ctx.fillStyle = colors.ink;
  for (const c of bar.chords) text(ctx, c.label, xAt(c.tick) - HEAD_HALF, 1.75, 1.6, 700);
  ctx.fillStyle = colors.muted;
  for (const s of bar.sections) {
    const chord = bar.chords.find((c) => c.tick === s.tick);
    const shift = chord ? ctx.measureText(chord.label).width * 1.7 + 0.8 : 0;
    text(ctx, s.label, xAt(s.tick) - HEAD_HALF + shift, 1.75, 1.2, 600);
  }

  // Direção das hastes: uma só por grupo de barra
  const beamOf = new Map<number, number[]>();
  for (const b of bar.beams) for (const i of b) beamOf.set(i, b);
  const up = bar.events.map((e, i) =>
    e.notes.length === 0 ? true : stemUp((beamOf.get(i) ?? [i]).map((k) => bar.events[k]))
  );
  const stemX = (i: number) => xAt(bar.events[i].tick) + (up[i] ? HEAD_HALF - 0.06 : -HEAD_HALF + 0.06);

  /** Ponta livre da haste sem barra: alcança pelo menos a linha do meio. */
  const looseTip = (i: number) => {
    const { notes, base } = bar.events[i];
    const middle = staffTop + 2;
    const extra = base === 32 ? 0.6 : 0;
    return up[i]
      ? Math.min(yAt(notes[notes.length - 1].step) - STEM_LENGTH - extra, middle)
      : Math.max(yAt(notes[0].step) + STEM_LENGTH + extra, middle);
  };

  const tips = new Map<number, number>();
  for (const beam of bar.beams) {
    const first = beam[0];
    const last = beam[beam.length - 1];
    const dir = up[first] ? -1 : 1;
    const x1 = stemX(first);
    const x2 = stemX(last);
    const slope = Math.max(-1, Math.min(1, looseTip(last) - looseTip(first))) / (x2 - x1);
    // A barra se afasta até a haste mais curta ter tamanho legível
    let y1 = looseTip(first);
    const shortest = beam.some((i) => bar.events[i].base >= 16) ? 3 : 2.6;
    for (const i of beam) {
      const { notes } = bar.events[i];
      const near = yAt((up[i] ? notes[notes.length - 1] : notes[0]).step) + dir * shortest;
      const here = near - slope * (stemX(i) - x1);
      y1 = dir < 0 ? Math.min(y1, here) : Math.max(y1, here);
    }
    const yOn = (x: number) => y1 + slope * (x - x1);
    for (const i of beam) tips.set(i, yOn(stemX(i)));

    ctx.fillStyle = colors.ink;
    const slab = (from: number, to: number, level: number) => {
      const shift = -dir * level * 0.75;
      const thick = -dir * 0.5;
      ctx.beginPath();
      ctx.moveTo(from, yOn(from) + shift);
      ctx.lineTo(to, yOn(to) + shift);
      ctx.lineTo(to, yOn(to) + shift + thick);
      ctx.lineTo(from, yOn(from) + shift + thick);
      ctx.fill();
    };
    slab(x1 - 0.06, x2 + 0.06, 0);
    // Barras secundárias: unem vizinhas; nota isolada recebe um toco
    for (const [level, base] of [[1, 16], [2, 32]] as const) {
      beam.forEach((i, k) => {
        if (bar.events[i].base < base) return;
        const next = beam[k + 1];
        const previous = beam[k - 1];
        const x = stemX(i);
        if (next !== undefined && bar.events[next].base >= base) slab(x - 0.06, stemX(next) + 0.06, level);
        else if (previous === undefined || bar.events[previous].base < base) {
          // O toco aponta para a nota com que completa a batida
          const toRight = previous === undefined || (bar.events[i].tick % 12 === 0 && next !== undefined);
          slab(toRight ? x - 0.06 : x - 1.1, toRight ? x + 1.1 : x + 0.06, level);
        }
      });
    }
  }

  bar.events.forEach((e, i) => {
    const x = xAt(e.tick);
    const color = sounding(e) ? colors.cursor : colors.ink;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    if (e.notes.length === 0) {
      const name = `rest${e.base}` as GlyphName;
      const center = left - BAR_LEAD + barWidth / 2 - 0.56;
      glyph(ctx, name, e.fullBar ? center : x - HEAD_HALF, staffTop + (e.base === 1 ? 1 : 2));
      return;
    }

    const ghost = isGhost(e);
    const high = e.notes[e.notes.length - 1];
    const low = e.notes[0];
    // Linhas suplementares
    ctx.strokeStyle = colors.line;
    const half = (e.base === 1 ? 0.85 : HEAD_HALF) + 0.4;
    for (let s = TOP_LINE + 2; s <= high.step; s += 2) line(ctx, x - half, yAt(s), x + half, yAt(s), 0.16);
    for (let s = BOTTOM_LINE - 2; s >= low.step; s -= 2) line(ctx, x - half, yAt(s), x + half, yAt(s), 0.16);
    ctx.strokeStyle = color;

    e.notes.forEach((n, k) => {
      const y = yAt(n.step);
      const head = headGlyph(e, ghost);
      // Segunda: a cabeça de cima passa para o outro lado da haste
      const clash = k > 0 && n.step - e.notes[k - 1].step === 1 ? HEAD_HALF * 2 - 0.12 : 0;
      glyph(ctx, head, x - (e.base === 1 ? 0.85 : HEAD_HALF) + clash, y);
      if (n.accidental) glyph(ctx, n.accidental, x - HEAD_HALF - (n.accidental === 'natural' ? 0.95 : 1.2), y);
      if (e.dots) {
        ctx.beginPath();
        // Nota na linha: o ponto sobe para o espaço
        ctx.arc(x + HEAD_HALF + 0.55, n.step % 2 === 0 ? y - 0.5 : y, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      if (e.tieToNext && n.technique !== 'ghost') {
        const x1 = x + 0.45;
        const x2 = xAt(e.tick + e.ticks) - 0.45;
        const side = up[i] ? 1 : -1;
        const y0 = y + side * 0.65;
        const bend = side * Math.min(1.1, 0.5 + (x2 - x1) * 0.05);
        ctx.beginPath();
        ctx.moveTo(x1, y0);
        ctx.quadraticCurveTo((x1 + x2) / 2, y0 + bend * 1.6, x2, y0);
        ctx.quadraticCurveTo((x1 + x2) / 2, y0 + bend * 1.25, x1, y0);
        ctx.fill();
      }
    });

    if (e.base > 1) {
      const beamed = tips.get(i);
      const tip = beamed ?? looseTip(i);
      const sx = stemX(i);
      line(ctx, sx, yAt((up[i] ? low : high).step) + (up[i] ? -0.15 : 0.15), sx, tip, 0.12);
      if (beamed === undefined && e.base >= 8) {
        glyph(ctx, `flag${e.base}${up[i] ? 'Up' : 'Down'}` as GlyphName, sx - 0.06, tip);
      }
    }
  });

  // Quiálteras: colchete quando a barra não cobre o grupo inteiro
  ctx.fillStyle = colors.ink;
  ctx.strokeStyle = colors.ink;
  for (const t of bar.tuplets) {
    const beam = beamOf.get(t.from);
    const covered = beam !== undefined && beam[0] === t.from && beam[beam.length - 1] === t.to;
    const members = bar.events.slice(t.from, t.to + 1);
    const x1 = xAt(members[0].tick) - HEAD_HALF;
    const x2 = xAt(members[members.length - 1].tick) + HEAD_HALF;
    const middle = (x1 + x2) / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (covered) {
      const away = up[t.from] ? -0.95 : 0.95;
      const y = ((tips.get(t.from) ?? 0) + (tips.get(t.to) ?? 0)) / 2 + away;
      text(ctx, String(t.number), middle, y, 1.35, 700);
      continue;
    }
    let y = staffTop - 1.1;
    for (let i = t.from; i <= t.to; i++) {
      const e = bar.events[i];
      if (e.notes.length === 0) continue;
      const top = up[i] ? tips.get(i) ?? looseTip(i) : yAt(e.notes[e.notes.length - 1].step) - 0.5;
      y = Math.min(y, top - 0.8);
    }
    line(ctx, x1, y, middle - 0.8, y, 0.12);
    line(ctx, middle + 0.8, y, x2, y, 0.12);
    line(ctx, x1, y, x1, y + 0.6, 0.12);
    line(ctx, x2, y, x2, y + 0.6, 0.12);
    text(ctx, String(t.number), middle, y, 1.35, 700);
  }

  // Tablatura: nota ligada não repete o número
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const e of bar.events) {
    if (e.notes.length === 0 || e.tieFromPrevious) continue;
    const x = xAt(e.tick);
    const now = sounding(e);
    for (const n of e.notes) {
      const y = tabBottom - n.stringIndex * TAB_SPACING;
      const label = n.technique === 'ghost' ? 'x' : String(n.fret);
      const half = label.length > 1 ? 1.05 : 0.62;
      ctx.fillStyle = now ? colors.cursor : colors.paper;
      ctx.beginPath();
      ctx.roundRect(x - half, y - 0.72, half * 2, 1.44, now ? 0.5 : 0);
      ctx.fill();
      ctx.fillStyle = now ? colors.paper : colors.ink;
      text(ctx, label, x, y + 0.08, 1.55, 700);
    }
    const label = TECHNIQUE_LABEL[e.notes[0].technique];
    if (label) {
      ctx.fillStyle = colors.muted;
      text(ctx, label, x, tabBottom + 1.5, 1.2, 600);
    }
  }

  ctx.strokeStyle = colors.ink;
  const edge = left - BAR_LEAD;
  line(ctx, edge, staffTop, edge, staffTop + 4, 0.15);
  line(ctx, edge, tabTop, edge, tabBottom, 0.15);
}

export function drawScore(ctx: Ctx, o: DrawOptions): void {
  const { score, metrics, colors, space, position } = o;
  const { staffTop, tabTop, tabBottom, height, beatWidth } = metrics;
  const width = o.width / space;
  const cursor = o.cursorX / space;
  const barWidth = score.barBeats * beatWidth;
  const leftOf = (slot: number) => cursor + (slot * score.barBeats - position) * beatWidth;

  ctx.save();
  ctx.scale(space, space);
  ctx.fillStyle = colors.paper;
  ctx.fillRect(0, 0, width, height);

  const currentSlot = Math.floor(position / score.barBeats + 1e-6);
  const firstSlot = Math.floor((position - cursor / beatWidth) / score.barBeats);
  const lastSlot = Math.ceil((position + (width - cursor + BAR_LEAD) / beatWidth) / score.barBeats);

  if (o.barAt(currentSlot)) {
    ctx.fillStyle = colors.highlight;
    ctx.fillRect(leftOf(currentSlot) - BAR_LEAD, staffTop - 1.2, barWidth, tabBottom - staffTop + 2.4);
  }

  // As linhas vão do primeiro ao último compasso, sem sobrar depois do fim
  let start = Infinity;
  let end = -Infinity;
  for (let slot = firstSlot; slot <= lastSlot; slot++) {
    if (!o.barAt(slot)) continue;
    start = Math.min(start, leftOf(slot) - BAR_LEAD);
    end = Math.max(end, leftOf(slot + 1) - BAR_LEAD);
  }
  const strings = o.stringNames.length;
  const rules = (from: number, to: number) => {
    ctx.strokeStyle = colors.line;
    for (let i = 0; i < 5; i++) line(ctx, from, staffTop + i, to, staffTop + i, 0.1);
    for (let i = 0; i < strings; i++) line(ctx, from, tabTop + i * TAB_SPACING, to, tabTop + i * TAB_SPACING, 0.1);
  };
  if (end > start) rules(Math.max(0, start), Math.min(width, end));

  // Cursor por baixo das notas, que continuam legíveis quando ele passa
  ctx.strokeStyle = colors.cursor;
  line(ctx, cursor, staffTop - 1.6, cursor, tabBottom + 1.2, 0.26);

  for (let slot = firstSlot; slot <= lastSlot; slot++) {
    const bar = o.barAt(slot);
    if (!bar) continue;
    const inBar = position - slot * score.barBeats;
    const songBeat = inBar >= 0 && inBar < score.barBeats ? bar.index * score.barBeats + inBar : NaN;
    drawBar(ctx, bar, leftOf(slot), songBeat, o);
    if (!o.barAt(slot + 1)) {
      const edge = leftOf(slot + 1) - BAR_LEAD;
      ctx.strokeStyle = colors.ink;
      for (const [top, bottom] of [[staffTop, staffTop + 4], [tabTop, tabBottom]]) {
        line(ctx, edge - 0.7, top, edge - 0.7, bottom, 0.15);
        line(ctx, edge - 0.2, top, edge - 0.2, bottom, 0.45);
      }
    }
  }

  // Faixa fixa: clave, compasso e cordas
  ctx.fillStyle = colors.paper;
  ctx.fillRect(0, 0, GUTTER, height);
  const fade = ctx.createLinearGradient(GUTTER, 0, GUTTER + 1.6, 0);
  fade.addColorStop(0, colors.paper);
  fade.addColorStop(1, `${colors.paper}00`);
  ctx.fillStyle = fade;
  ctx.fillRect(GUTTER, 0, 1.6, height);
  rules(1.6, GUTTER);
  ctx.fillStyle = colors.ink;
  glyph(ctx, 'fClef', 1.9, staffTop + (TOP_LINE - CLEF_LINE) / 2);
  score.timeSignature.forEach((value, row) => {
    const digits = String(value).split('');
    digits.forEach((d, i) => {
      glyph(ctx, `time${d}` as GlyphName, 5.9 - (digits.length * 1.7) / 2 + i * 1.7, staffTop + 1 + row * 2);
    });
  });
  ctx.fillStyle = colors.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  o.stringNames.forEach((name, i) => text(ctx, name, 0.85, tabBottom - i * TAB_SPACING + 0.08, 1.15, 600));
  ctx.fillStyle = colors.ink;
  [...'TAB'].forEach((letter, i) => {
    const pitch = Math.min(1.7, ((strings - 1) * TAB_SPACING) / 3);
    text(ctx, letter, 3, (tabTop + tabBottom) / 2 + (i - 1) * pitch + 0.08, pitch * 1.05, 800);
  });
  ctx.restore();
}
