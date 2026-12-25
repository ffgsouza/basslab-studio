/**
 * Utilitários de tempo para avaliar a execução com compensação de latência.
 *
 * Todos os tempos estão no relógio do AudioContext (segundos). O microfone e a síntese
 * usam o mesmo contexto, então "quando a nota deveria soar" e "quando o pitch foi
 * detectado" são comparáveis. A diferença constante entre os dois (saída de áudio +
 * entrada + janela de análise) é a latência, que o usuário calibra.
 */

export interface PitchFrame {
  /** Tempo estimado do som no relógio do AudioContext (já descontada meia janela). */
  time: number;
  midi: number;
  exactMidi: number;
  clarity: number;
  /** Nível do quadro. Serve para perceber a mesma nota tocada de novo. */
  rms?: number;
}

export interface OnsetEvent {
  time: number;
  midi: number;
}

/** Latência padrão antes de calibrar (saída + entrada + detecção). */
export const DEFAULT_LATENCY_SEC = 0.1;
/** Janela de avaliação em torno do tempo esperado (já compensado). */
export const EVAL_WINDOW_BEFORE_SEC = 0.15;
export const EVAL_WINDOW_AFTER_SEC = 0.2;
/** Até aqui a nota conta como "no tempo" no feedback. */
export const ON_TIME_TOLERANCE_SEC = 0.045;

export interface MatchOptions {
  octaveTolerant: boolean;
  centsTolerance?: number;
}

export function midiMatches(exactMidi: number, targetMidi: number, opts: MatchOptions): boolean {
  const tol = (opts.centsTolerance ?? 48) / 100;
  if (Math.abs(exactMidi - targetMidi) <= tol) return true;
  if (opts.octaveTolerant && targetMidi <= 40) {
    return (
      Math.abs(exactMidi - (targetMidi + 12)) <= tol || Math.abs(exactMidi - (targetMidi - 12)) <= tol
    );
  }
  return false;
}

/** Primeiro quadro do histórico em [from, to] que bate com a nota alvo. */
export function findPitchMatch(
  history: readonly PitchFrame[],
  targetMidi: number,
  from: number,
  to: number,
  opts: MatchOptions
): PitchFrame | null {
  for (const f of history) {
    if (f.time < from) continue;
    if (f.time > to) break;
    if (midiMatches(f.exactMidi, targetMidi, opts)) return f;
  }
  return null;
}

/**
 * Detecta início de nota: quadro com pitch depois de silêncio, ou troca de nota
 * (mais de meio tom) em relação ao quadro anterior com pitch.
 */
export function isOnset(prev: PitchFrame | null, current: PitchFrame | null, maxGapSec = 0.09): boolean {
  if (!current) return false;
  if (!prev) return true;
  if (current.time - prev.time > maxGapSec) return true;
  return Math.abs(current.exactMidi - prev.exactMidi) >= 0.6;
}

export interface TimingVerdict {
  /** Positivo = atrasado, negativo = adiantado, em segundos. */
  offsetSec: number;
  label: 'no-tempo' | 'adiantado' | 'atrasado';
}

export function judgeTiming(matchTime: number, expectedTime: number, latencySec: number): TimingVerdict {
  const offsetSec = matchTime - latencySec - expectedTime;
  if (Math.abs(offsetSec) <= ON_TIME_TOLERANCE_SEC) return { offsetSec, label: 'no-tempo' };
  return { offsetSec, label: offsetSec < 0 ? 'adiantado' : 'atrasado' };
}

export function formatTimingVerdict(v: TimingVerdict): string {
  const ms = Math.round(Math.abs(v.offsetSec) * 1000);
  if (v.label === 'no-tempo') return 'no tempo';
  return `${v.label} ${ms} ms`;
}

export interface CalibrationResult {
  latencySec: number;
  matched: number;
  spreadSec: number;
}

/**
 * Calcula a latência a partir dos cliques esperados e dos inícios de nota detectados.
 * Para cada clique pega o início mais próximo depois dele (até maxLagSec) e usa a mediana.
 * Devolve null se menos de minMatches cliques tiverem resposta.
 */
export function computeLatencyCalibration(
  expectedTimes: readonly number[],
  onsetTimes: readonly number[],
  { maxLagSec = 0.45, minLagSec = -0.1, minMatches = 4 } = {}
): CalibrationResult | null {
  const lags: number[] = [];
  const sorted = [...onsetTimes].sort((a, b) => a - b);
  const used = new Set<number>();
  for (const exp of expectedTimes) {
    let bestIdx = -1;
    for (let i = 0; i < sorted.length; i++) {
      if (used.has(i)) continue;
      const lag = sorted[i] - exp;
      if (lag < minLagSec) continue;
      if (lag > maxLagSec) break;
      bestIdx = i;
      break;
    }
    if (bestIdx >= 0) {
      used.add(bestIdx);
      lags.push(sorted[bestIdx] - exp);
    }
  }
  if (lags.length < minMatches) return null;
  lags.sort((a, b) => a - b);
  const median = lags[Math.floor(lags.length / 2)];
  const spread = lags[Math.floor(lags.length * 0.75)] - lags[Math.floor(lags.length * 0.25)];
  return { latencySec: Math.max(0, median), matched: lags.length, spreadSec: spread };
}

/** Desvio em cents de uma frequência em relação a uma nota MIDI, com A4 configurável. */
export function centsFromMidi(frequency: number, targetMidi: number, a4Hz = 440): number {
  const exact = 69 + 12 * Math.log2(frequency / a4Hz);
  return (exact - targetMidi) * 100;
}

export function exactMidiFromFrequency(frequency: number, a4Hz = 440): number {
  return 69 + 12 * Math.log2(frequency / a4Hz);
}

export interface TimingSummary {
  count: number;
  /** Média dos desvios (s): positivo = tende a atrasar. */
  meanOffsetSec: number;
  /** Desvio padrão (s): quanto o tempo oscila. */
  stdDevSec: number;
  onTimePct: number;
}

export function summarizeTiming(offsets: readonly number[]): TimingSummary | null {
  if (offsets.length === 0) return null;
  const mean = offsets.reduce((a, b) => a + b, 0) / offsets.length;
  const variance = offsets.reduce((a, b) => a + (b - mean) ** 2, 0) / offsets.length;
  const onTime = offsets.filter((o) => Math.abs(o) <= ON_TIME_TOLERANCE_SEC).length;
  return {
    count: offsets.length,
    meanOffsetSec: mean,
    stdDevSec: Math.sqrt(variance),
    onTimePct: Math.round((onTime / offsets.length) * 100),
  };
}

export function describeTimingSummary(s: TimingSummary): string {
  const meanMs = Math.round(s.meanOffsetSec * 1000);
  const tendency =
    Math.abs(meanMs) <= 15 ? 'sem tendência' : meanMs > 0 ? `tende a atrasar ${meanMs} ms` : `tende a adiantar ${-meanMs} ms`;
  return `${s.onTimePct}% no tempo em ${s.count} notas, ${tendency}, oscilação de ${Math.round(s.stdDevSec * 1000)} ms`;
}
