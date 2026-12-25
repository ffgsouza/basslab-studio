import { NoteTechnique, SongNote } from './types';

/**
 * Planejamento das duas mãos para uma sequência de notas já posicionadas no braço.
 *
 * Mão da escala: escolhe, por programação dinâmica, a posição da mão (casa do
 * indicador), a abertura e o dedo de cada nota. Nas casas graves, onde os
 * trastes são largos, parte do sistema 1-2-4 (três casas, anular apoiando o
 * mínimo) e só abre para uma casa por dedo quando a frase pede quatro casas.
 * Da casa 5 em diante usa uma casa por dedo.
 *
 * Mão do ataque: indicador e médio alternados, polegar no slap, indicador no pop.
 */

export type Finger = 0 | 1 | 2 | 3 | 4;

/** '1-2-4' cobre três casas; '1-2-3-4' cobre quatro, uma por dedo. */
export type HandSpan = '1-2-4' | '1-2-3-4';

export interface HandNote {
  stringIndex: number;
  fret: number;
  startBeat?: number;
  technique?: NoteTechnique;
  /** Dedo já definido (lição ou plano anterior); o planejador o respeita. */
  finger?: Finger;
}

export interface FrettingStep {
  finger: Finger;
  /** Casa em que o indicador fica nesta posição de mão (1 ou mais). */
  position: number;
  span: HandSpan;
  /** A mão muda de posição para chegar a esta nota. */
  shift: boolean;
}

interface HandState {
  position: number;
  span: HandSpan;
  finger: Finger;
  cost: number;
}

/** A partir desta casa, uma casa por dedo não exige abertura extra. */
const ONE_PER_FRET_FROM = 5;
const LOW_STRETCH_COST = 0.4;
const HIGH_124_COST = 0.9;
const OVERRIDE_FINGER_COST = 50;

function spanCost(position: number, span: HandSpan): number {
  if (span === '1-2-3-4') return position < ONE_PER_FRET_FROM ? LOW_STRETCH_COST : 0;
  return position < ONE_PER_FRET_FROM ? 0 : HIGH_124_COST;
}

/** Todas as formas de apertar uma casa: dedo, posição da mão e abertura. */
function statesForFret(note: HandNote): HandState[] {
  const options: Array<[HandSpan, number, Finger, number]> = [
    // [abertura, distância até o indicador, dedo, custo do dedo]
    ['1-2-4', 0, 1, 0],
    ['1-2-4', 1, 2, 0.02],
    ['1-2-4', 2, 4, 0.1],
    ['1-2-4', 2, 3, 0.45],
    ['1-2-3-4', 0, 1, 0],
    ['1-2-3-4', 1, 2, 0.02],
    ['1-2-3-4', 2, 3, 0.06],
    ['1-2-3-4', 3, 4, 0.12],
    // Mínimo recolhido uma casa: tônica, quinta e oitava com 1, 3 e 4
    ['1-2-3-4', 2, 4, 0.3],
  ];
  const states: HandState[] = [];
  for (const [span, offset, finger, fingerCost] of options) {
    const position = note.fret - offset;
    if (position < 1) continue;
    const override = note.finger && note.finger !== finger ? OVERRIDE_FINGER_COST : 0;
    states.push({ position, span, finger, cost: spanCost(position, span) + fingerCost + override });
  }
  return states;
}

function transitionCost(
  prev: HandNote,
  a: HandState,
  note: HandNote,
  b: HandState,
  openBetween: boolean
): number {
  const distance = Math.abs(b.position - a.position);
  const together =
    prev.startBeat !== undefined && note.startBeat !== undefined && note.startBeat === prev.startBeat;
  const sliding =
    note.technique === 'slide' && note.stringIndex === prev.stringIndex && note.fret !== prev.fret;

  let cost = 0;
  if (distance > 0) {
    let shift = 1.2 + distance * 0.5;
    if (openBetween) shift *= 0.5; // a corda solta dá tempo de mudar
    if (sliding && a.finger === b.finger) shift *= 0.1;
    cost += shift;
    if (together) cost += 8;
  } else if (a.span !== b.span) {
    cost += 0.3;
  }

  if (sliding && a.finger !== b.finger) cost += 1.5;

  if (a.finger === b.finger) {
    if (note.fret !== prev.fret) {
      if (!sliding) cost += 1; // saltar com o mesmo dedo
    } else if (note.stringIndex !== prev.stringIndex) {
      cost += 0.6; // rolar o dedo para a outra corda
    }
  } else if (note.fret === prev.fret) {
    if (note.stringIndex === prev.stringIndex) {
      cost += 1.5; // trocar de dedo sem motivo na mesma nota
    } else if (b.finger > a.finger !== note.stringIndex > prev.stringIndex) {
      cost += 0.4; // na mesma casa, o dedo menor fica na corda mais grave
    }
  }
  return cost;
}

export function planFrettingHand(notes: HandNote[]): FrettingStep[] {
  const fretted = notes.map((n, i) => ({ n, i })).filter(({ n }) => n.fret > 0);
  if (fretted.length === 0) {
    return notes.map(() => ({ finger: 0, position: 1, span: '1-2-4', shift: false }));
  }

  const layers = fretted.map(({ n }) => statesForFret(n));
  const costs: number[][] = [layers[0].map((s) => s.cost)];
  const back: number[][] = [layers[0].map(() => 0)];

  for (let k = 1; k < layers.length; k++) {
    const prev = fretted[k - 1];
    const cur = fretted[k];
    const openBetween = cur.i - prev.i > 1;
    costs.push([]);
    back.push([]);
    layers[k].forEach((state, j) => {
      let best = Infinity;
      let bestFrom = 0;
      layers[k - 1].forEach((from, f) => {
        const total = costs[k - 1][f] + transitionCost(prev.n, from, cur.n, state, openBetween);
        if (total < best - 1e-9) {
          best = total;
          bestFrom = f;
        }
      });
      costs[k][j] = best + state.cost;
      back[k][j] = bestFrom;
    });
  }

  const last = layers.length - 1;
  let idx = costs[last].reduce((best, c, j) => (c < costs[last][best] - 1e-9 ? j : best), 0);
  const chosen: HandState[] = new Array(layers.length);
  for (let k = last; k >= 0; k--) {
    chosen[k] = layers[k][idx];
    idx = back[k][idx];
  }

  // Sem mudar de posição a abertura fica estável: vale a maior que o trecho pede
  for (let start = 0; start < chosen.length; ) {
    let end = start;
    while (end + 1 < chosen.length && chosen[end + 1].position === chosen[start].position) end++;
    const run = chosen.slice(start, end + 1);
    const span = run.some((s) => s.span === '1-2-3-4') ? '1-2-3-4' : '1-2-4';
    run.forEach((s, r) => (chosen[start + r] = { ...s, span }));
    start = end + 1;
  }

  // Na corda solta a mão já vai para a posição da próxima nota presa
  const steps: FrettingStep[] = [];
  let k = 0;
  let previousPosition = chosen[0].position;
  for (const note of notes) {
    const state = chosen[Math.min(k, last)];
    steps.push({
      finger: note.fret > 0 ? state.finger : 0,
      position: state.position,
      span: state.span,
      shift: state.position !== previousPosition,
    });
    previousPosition = state.position;
    if (note.fret > 0) k++;
  }
  return steps;
}

/** Casa sobre a qual cada dedo (1 a 4) descansa numa posição de mão. */
export function restingFret(position: number, span: HandSpan, finger: 1 | 2 | 3 | 4): number {
  if (span === '1-2-3-4') return position + finger - 1;
  return position + Math.min(finger - 1, 2);
}

export type PluckKind = 'finger' | 'slap' | 'pop' | 'legato';

export interface PluckStep {
  kind: PluckKind;
  /** p = polegar, i = indicador, m = médio; null quando só a mão da escala soa a nota. */
  finger: 'p' | 'i' | 'm' | null;
  stringIndex: number;
  ghost: boolean;
  /** Corda em que o polegar descansa; null = apoiado no captador. */
  thumbRest: number | null;
}

/** Depois de uma pausa deste tamanho (em tempos), a alternância recomeça no indicador. */
const ALTERNATION_RESET_BEATS = 2;

export function planPluckingHand(notes: HandNote[]): PluckStep[] {
  let next: 'i' | 'm' = 'i';
  return notes.map((note, i) => {
    const prev = notes[i - 1];
    const following = notes[i + 1];
    const { stringIndex } = note;
    const ghost = note.technique === 'ghost';
    // O polegar desce para as cordas graves e abafa quando se tocam as agudas
    const thumbRest = stringIndex < 2 ? null : Math.max(0, stringIndex - 3);
    const base = { stringIndex, ghost, thumbRest };

    const isSlapping = (n?: HandNote) => n?.technique === 'slap' || n?.technique === 'pop';
    if (note.technique === 'pop') return { ...base, kind: 'pop', finger: 'i' };
    if (note.technique === 'slap' || (ghost && (isSlapping(prev) || isSlapping(following)))) {
      return { ...base, kind: 'slap', finger: 'p' };
    }

    const isLegato =
      (note.technique === 'hammer' || note.technique === 'pull' || note.technique === 'slide') &&
      prev !== undefined &&
      prev.stringIndex === stringIndex &&
      prev.fret !== note.fret;
    if (isLegato) return { ...base, kind: 'legato', finger: null };

    if (
      prev?.startBeat !== undefined &&
      note.startBeat !== undefined &&
      note.startBeat - prev.startBeat >= ALTERNATION_RESET_BEATS
    ) {
      next = 'i';
    }
    const finger = next;
    next = finger === 'i' ? 'm' : 'i';
    return { ...base, kind: 'finger', finger };
  });
}

/** Reaplica os dedos às notas, respeitando os que vierem em `keep`. */
export function withPlannedFingers(notes: SongNote[], keep: (note: SongNote, index: number) => boolean): SongNote[] {
  const steps = planFrettingHand(
    notes.map((n, i) => ({ ...n, finger: keep(n, i) && n.fret > 0 ? n.finger : undefined }))
  );
  return notes.map((n, i) => (n.finger === steps[i].finger ? n : { ...n, finger: steps[i].finger }));
}
