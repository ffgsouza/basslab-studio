/**
 * O que dá para medir com a captação do app: altura e instante. O detector analisa janelas de
 * 85 ms com passa-baixa em 380 Hz, então timbre (slap, pop, palheta, abafamento) e ataques sem
 * altura definida (ghost notes) ficam fora, e aqui eles não recebem nota.
 */
import { ANALYSIS_WINDOW } from '../audio/pitchDetector';
import { findPitchMatch, judgeTiming, midiMatches, MatchOptions, PitchFrame, TimingVerdict } from '../audio/timing';
import { midiToFreq } from '../music/tuning';
import { isGhost } from './exercise';
import { ResolvedNote } from './types';

/** Notas mais curtas que isto não enchem a janela de análise e não são avaliadas. */
export const MIN_JUDGED_SEC = 0.11;
/** Com menos tempo que isto da mesma altura antes, a nota nova é distinguível da anterior. */
const SUSTAIN_GAP_SEC = 0.05;

export function isJudgeable(note: ResolvedNote, secPerBeat: number): boolean {
  return !isGhost(note.art) && note.beats * secPerBeat >= MIN_JUDGED_SEC;
}

export interface NoteWindow {
  before: number;
  after: number;
}

/** Janela em torno do tempo esperado, encurtada em notas rápidas para não pegar a vizinha. */
export function evaluationWindow(beats: number, secPerBeat: number): NoteWindow {
  const dur = beats * secPerBeat;
  return { before: Math.min(0.15, dur * 0.6), after: Math.min(0.2, dur * 0.8) };
}

/** Na troca de nota a janela mistura as duas e passa por alturas que ninguém tocou. */
const MIN_STEADY_SEC = 0.04;

/** Primeiro quadro na janela a partir do qual a altura se mantém por MIN_STEADY_SEC. */
function findSteadyMatch(
  frames: readonly PitchFrame[],
  midi: number,
  from: number,
  to: number,
  opts: MatchOptions
): PitchFrame | null {
  let start: PitchFrame | null = null;
  let last = 0;
  for (const f of frames) {
    if (f.time < from) continue;
    if (!midiMatches(f.exactMidi, midi, opts) || (start && f.time - last > SUSTAIN_GAP_SEC)) start = null;
    if (!start && f.time > to) return null;
    if (!start && midiMatches(f.exactMidi, midi, opts)) start = f;
    last = f.time;
    if (start && f.time - start.time >= MIN_STEADY_SEC) return start;
  }
  return null;
}

export interface NoteVerdict {
  heard: boolean;
  /** null quando a mesma altura já soava antes: o instante do ataque não é observável. */
  timing: TimingVerdict | null;
}

export function judgeNote(
  frames: readonly PitchFrame[],
  midi: number,
  expected: number,
  latencySec: number,
  window: NoteWindow,
  opts: MatchOptions
): NoteVerdict {
  const center = expected + latencySec;
  const from = center - window.before;
  const match = findSteadyMatch(frames, midi, from, center + window.after, opts);
  if (!match) return { heard: false, timing: null };
  const alreadySounding = findPitchMatch(frames, midi, match.time - SUSTAIN_GAP_SEC, match.time - 1e-6, opts);
  if (alreadySounding || match.time - from < 0.02) return { heard: true, timing: null };
  return { heard: true, timing: judgeTiming(match.time, expected, latencySec) };
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Último trecho contínuo de som: quadros sem buraco maior que maxGapSec. */
export function lastSustainedRun(frames: readonly PitchFrame[], maxGapSec = 0.12): PitchFrame[] {
  let start = frames.length - 1;
  while (start > 0 && frames[start].time - frames[start - 1].time <= maxGapSec) {
    // Salto de mais de 1,5 semitom entre quadros é outra nota (ou erro de oitava), não bend
    if (Math.abs(frames[start].exactMidi - frames[start - 1].exactMidi) > 1.5) break;
    start--;
  }
  return frames.slice(Math.max(0, start));
}

export interface BendMeasure {
  /** Altura inicial medida: a referência é a própria nota, não a afinação teórica. */
  baseMidi: number;
  /** Desvio máximo sustentado, em cents. */
  peakCents: number;
}

export function measureBend(frames: readonly PitchFrame[]): BendMeasure | null {
  const run = lastSustainedRun(frames);
  if (run.length < 10 || run[run.length - 1].time - run[0].time < 0.3) return null;
  const t0 = run[0].time;
  // Os primeiros quadros ainda misturam o ataque com a nota
  const head = run.filter((f) => f.time - t0 >= 0.03 && f.time - t0 <= 0.13);
  if (head.length < 3) return null;
  const baseMidi = median(head.map((f) => f.exactMidi));
  const cents = run.filter((f) => f.time - t0 > 0.13).map((f) => (f.exactMidi - baseMidi) * 100);
  if (cents.length < 5) return null;
  // Média dos 3 valores perto do topo, para um quadro solto não definir o pico
  const sorted = [...cents].sort((a, b) => b - a);
  const from = Math.min(2, sorted.length - 3);
  return { baseMidi, peakCents: (sorted[from] + sorted[from + 1] + sorted[from + 2]) / 3 };
}

export interface VibratoMeasure {
  rateHz: number;
  /** Excursão total (do ponto mais grave ao mais agudo), já corrigida pela janela. */
  depthCents: number;
  /** Variação relativa entre os ciclos: 0 = perfeitamente regular. */
  irregularity: number;
}

const MIN_VIBRATO_CENTS = 8;

/**
 * Mede velocidade e profundidade do vibrato no trecho contínuo mais recente. A janela de
 * análise faz a média da altura em ~85 ms e achata a oscilação; a profundidade é corrigida
 * pelo ganho dessa média, sin(πfT)/(πfT). É uma estimativa, não uma medida de laboratório.
 */
export function measureVibrato(
  frames: readonly PitchFrame[],
  windowSec = ANALYSIS_WINDOW / 48000
): VibratoMeasure | null {
  const run = lastSustainedRun(frames);
  if (run.length < 20) return null;
  const end = run[run.length - 1].time;
  const recent = run.filter((f) => f.time >= Math.max(run[0].time + 0.1, end - 2));
  if (recent.length < 20 || recent[recent.length - 1].time - recent[0].time < 0.6) return null;

  const values = recent.map((f) => f.exactMidi * 100);
  const mid = median(values);
  const sorted = [...values].sort((a, b) => a - b);
  const swing = sorted[Math.floor(sorted.length * 0.95)] - sorted[Math.floor(sorted.length * 0.05)];
  if (swing < MIN_VIBRATO_CENTS) return null;

  // Cruzamentos subindo pelo centro, com histerese para ruído não contar como ciclo
  const hysteresis = swing * 0.2;
  const crossings: number[] = [];
  let armed = false;
  for (let i = 1; i < recent.length; i++) {
    if (values[i] < mid - hysteresis) armed = true;
    if (armed && values[i - 1] < mid && values[i] >= mid) {
      const x = (mid - values[i - 1]) / (values[i] - values[i - 1]);
      crossings.push(recent[i - 1].time + x * (recent[i].time - recent[i - 1].time));
      armed = false;
    }
  }
  if (crossings.length < 3) return null;
  const periods = crossings.slice(1).map((c, i) => c - crossings[i]);
  const period = periods.reduce((a, b) => a + b, 0) / periods.length;
  const rateHz = 1 / period;
  if (rateHz < 1.5 || rateHz > 9) return null;
  const spread = Math.sqrt(periods.reduce((a, p) => a + (p - period) ** 2, 0) / periods.length);

  // O YIN compara a janela com ela mesma deslocada de um período: sobra a janela menos o período
  const periodSec = 1 / midiToFreq(mid / 100);
  const x = Math.PI * rateHz * Math.max(0.02, windowSec - periodSec);
  const attenuation = Math.max(0.4, Math.sin(x) / x);
  // Entre os percentis 5 e 95 uma senoide mostra 98,8% da excursão
  return { rateHz, depthCents: swing / 0.988 / attenuation, irregularity: spread / period };
}
