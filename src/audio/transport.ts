/**
 * Relógio musical baseado no relógio do AudioContext.
 *
 * O transporte anterior somava o delta de cada requestAnimationFrame (limitado a 50 ms),
 * então o andamento caía sempre que um quadro demorava mais que isso e cada nota podia
 * atrasar até um quadro. Aqui a posição em batidas é derivada de `ctx.currentTime`, e os
 * sons são agendados com antecedência (lookahead) no tempo exato do áudio.
 */

/** Quanto à frente do tempo atual os sons são agendados. */
export const SCHEDULE_AHEAD_SEC = 0.12;
/** Atraso do primeiro evento após o play, para o primeiro agendamento não chegar atrasado. */
export const START_DELAY_SEC = 0.05;

const EPS = 1e-9;

export class BeatClock {
  private anchorTime: number;
  private anchorBeat: number;
  private currentBpm: number;

  constructor(startBeat: number, startTime: number, bpm: number) {
    this.anchorBeat = startBeat;
    this.anchorTime = startTime;
    this.currentBpm = Math.max(1, bpm);
  }

  public get bpm(): number {
    return this.currentBpm;
  }

  public beatAt(time: number): number {
    return this.anchorBeat + ((time - this.anchorTime) * this.currentBpm) / 60;
  }

  public timeAt(beat: number): number {
    return this.anchorTime + ((beat - this.anchorBeat) * 60) / this.currentBpm;
  }

  /**
   * Troca o andamento a partir de `atTime`, mantendo a posição contínua nesse instante.
   * Use como âncora o tempo do último evento já agendado, para não deslocar o que já foi
   * entregue ao AudioContext.
   */
  public setBpm(bpm: number, atTime: number): void {
    const next = Math.max(1, bpm);
    if (Math.abs(next - this.currentBpm) < EPS) return;
    this.anchorBeat = this.beatAt(atTime);
    this.anchorTime = atTime;
    this.currentBpm = next;
  }
}

/** Índices inteiros k com k * stepBeats dentro de [fromBeat, toBeat). */
export function gridIndicesInRange(fromBeat: number, toBeat: number, stepBeats: number): number[] {
  if (!(stepBeats > 0) || toBeat <= fromBeat) return [];
  const out: number[] = [];
  let k = Math.ceil(fromBeat / stepBeats - EPS) + 0; // + 0 normaliza -0
  while (k * stepBeats < toBeat - EPS) {
    out.push(k);
    k++;
  }
  return out;
}

export interface LoopSegment {
  /** Volta do loop (0 = primeira passada). */
  iteration: number;
  /** Início do trecho, em batidas da música (local à volta). */
  from: number;
  /** Fim exclusivo do trecho, em batidas da música (local à volta). */
  to: number;
}

/**
 * Quebra um intervalo de batidas absolutas (que só crescem) em trechos por volta de um
 * loop de `loopBeats`. Com loopBeats <= 0 ou infinito, devolve um único trecho.
 */
export function splitLoopRange(fromAbs: number, toAbs: number, loopBeats: number): LoopSegment[] {
  if (toAbs <= fromAbs) return [];
  if (!(loopBeats > 0) || !Number.isFinite(loopBeats)) {
    return [{ iteration: 0, from: fromAbs, to: toAbs }];
  }
  const segments: LoopSegment[] = [];
  let cursor = fromAbs;
  while (cursor < toAbs - EPS) {
    const iteration = Math.floor(cursor / loopBeats + EPS);
    const iterEnd = (iteration + 1) * loopBeats;
    const segEnd = Math.min(toAbs, iterEnd);
    segments.push({
      iteration,
      from: cursor - iteration * loopBeats,
      to: segEnd - iteration * loopBeats,
    });
    cursor = segEnd;
  }
  return segments;
}

/** Itens cujo `startBeat` cai em [fromBeat, toBeat). */
export function itemsStartingInRange<T extends { startBeat: number }>(
  items: readonly T[],
  fromBeat: number,
  toBeat: number
): Array<{ item: T; index: number }> {
  const out: Array<{ item: T; index: number }> = [];
  for (let i = 0; i < items.length; i++) {
    const b = items[i].startBeat;
    if (b >= fromBeat - EPS && b < toBeat - EPS) out.push({ item: items[i], index: i });
  }
  return out;
}
