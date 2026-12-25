/**
 * Avaliação do que foi tocado, usada pelo Simulador, pelo Minigame e pelas Técnicas.
 *
 * A avaliação antiga perguntava "algum quadro na janela tem a altura certa?". Isso aceitava
 * alturas de passagem na troca de nota e a mesma nota ainda soando desde antes. Aqui os
 * quadros viram primeiro notas tocadas (altura estável e um ataque), e só um ataque dentro
 * da janela vale como acerto.
 */
import { judgeTiming, midiMatches, MatchOptions, PitchFrame, TimingVerdict } from './timing';

/** Na troca de nota a janela mistura as duas e passa por alturas que ninguém tocou. */
export const MIN_STEADY_SEC = 0.04;
/** Notas mais curtas que isto não enchem a janela de análise e não são avaliadas. */
export const MIN_JUDGED_SEC = 0.11;
/** Depois do fim da janela, quanto esperar até os quadros da última nota possível existirem. */
export const JUDGE_DELAY_SEC = 0.15;

/** Buraco sem altura que ainda conta como a mesma nota soando. */
const MAX_GAP_SEC = 0.09;
const SAME_PITCH = 0.6;
/** Subida de nível, em relação ao mínimo recente, que indica a corda atacada de novo. */
const REATTACK_RATIO = 1.2;
const FLOOR_SPAN_SEC = 0.12;
/** Depois de um ataque o nível ainda está subindo: não é outro ataque. */
const SETTLE_SEC = 0.09;
/** O som novo entra no nível antes de mudar a altura: só é a mesma nota se ela continuar. */
const REATTACK_HOLD_SEC = 0.055;
const STOLEN_ATTACK_SEC = 0.1;
/** Na troca de nota a altura nova só se firma quando domina a janela. */
const PITCH_CHANGE_LAG_SEC = 0.03;
/** Correção medida entre o meio da subida de nível e o ataque, na mesma referência da altura. */
const LEVEL_LEAD_SEC = 0.005;

/** Nota ouvida: altura estável, com o instante do ataque no relógio do AudioContext. */
export interface PlayedNote {
  time: number;
  end: number;
  exactMidi: number;
  midi: number;
  /**
   * Salto de oitava sem subida de nível. Pode ser uma oitava tocada de leve ou erro típico do
   * detector quando a fundamental decai: só vale se for exatamente a nota esperada.
   */
  octaveJump?: boolean;
}

/**
 * Nível do trecho mais recente da janela. Mede um número inteiro de períodos da nota, senão o
 * valor oscilaria com a própria onda (no Mi grave, ±10%) e pareceria um ataque.
 */
export function recentLevel(window: Float32Array, sampleRate: number, frequency: number): number {
  const period = sampleRate / frequency;
  const n = Math.min(window.length, Math.round(period * Math.ceil(1024 / period)));
  let sum = 0;
  for (let i = window.length - n; i < window.length; i++) sum += window[i] * window[i];
  return Math.sqrt(sum / n);
}

/** Quadros em [from, to], por busca binária: uma gravação longa tem dezenas de milhares. */
export function framesBetween(frames: readonly PitchFrame[], from: number, to: number): PitchFrame[] {
  const firstAt = (time: number, inclusive: boolean) => {
    let lo = 0;
    let hi = frames.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].time < time || (!inclusive && frames[mid].time === time)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return frames.slice(firstAt(from, true), firstAt(to, false));
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}


/** Trechos de altura estável; o que dura menos que MIN_STEADY_SEC é passagem e sai. */
function steadyRuns(frames: readonly PitchFrame[]): PitchFrame[][] {
  const runs: PitchFrame[][] = [];
  let run: PitchFrame[] = [];
  let anchor = 0;
  const close = () => {
    if (run.length >= 3 && run[run.length - 1].time - run[0].time >= MIN_STEADY_SEC - 0.007) runs.push(run);
    run = [];
  };
  for (const f of frames) {
    const last = run[run.length - 1];
    if (last && (f.time - last.time > MAX_GAP_SEC || Math.abs(f.exactMidi - anchor) >= SAME_PITCH)) close();
    run.push(f);
    if (run.length <= 5) anchor = median(run.map((r) => r.exactMidi));
  }
  close();
  return runs;
}

/** Instante em que o nível cruza a metade da subida, procurado em torno da troca de altura. */
function attackFromLevel(frames: readonly PitchFrame[], around: number): number | null {
  const near = framesBetween(frames, around - 0.12, around + 0.06).filter((f) => f.level !== undefined);
  let lowAt = 0;
  let best: [number, number] | null = null;
  let bestRatio = REATTACK_RATIO;
  for (let i = 1; i < near.length; i++) {
    if (near[i].level! < near[lowAt].level!) lowAt = i;
    const ratio = near[i].level! / near[lowAt].level!;
    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = [lowAt, i];
    }
  }
  if (!best) return null;
  const half = (near[best[0]].level! + near[best[1]].level!) / 2;
  const cross = near.slice(best[0]).find((f) => f.level! >= half)!;
  return cross.time + LEVEL_LEAD_SEC;
}

/** Transforma quadros de altura em notas tocadas, uma por ataque. */
export function segmentNotes(frames: readonly PitchFrame[]): PlayedNote[] {
  const notes: PlayedNote[] = [];
  /** Instante do último ataque repetido na mesma altura. */
  let reattack = -Infinity;
  const add = (time: number, end: number, exactMidi: number) =>
    notes.push({ time, end, exactMidi, midi: Math.round(exactMidi) });

  for (const run of steadyRuns(frames)) {
    const pitch = median(run.map((f) => f.exactMidi));
    const start = run[0].time;
    const prev = notes[notes.length - 1];
    const connected = prev !== undefined && start - prev.end <= MAX_GAP_SEC;

    if (!connected) add(start, start, pitch);
    else if (Math.abs(prev.exactMidi - pitch) >= SAME_PITCH) {
      // Na subida de oitava a altura antiga ainda serve por alguns quadros depois do ataque novo
      const stolen = prev.time === reattack && start - prev.time < STOLEN_ATTACK_SEC ? notes.pop()!.time : null;
      const rise = stolen ?? attackFromLevel(frames, start);
      add(Math.max(prev.time + 1e-3, rise ?? start - PITCH_CHANGE_LAG_SEC), start, pitch);
      if (rise === null && Math.abs(Math.abs(prev.exactMidi - pitch) - 12) < SAME_PITCH) {
        notes[notes.length - 1].octaveJump = true;
      }
    } else {
      // Mesma nota com um buraco curto no meio: só é outra se a corda foi atacada de novo
      const again = attackFromLevel(frames, start);
      if (again !== null && again - prev.time > SETTLE_SEC) add(again, start, pitch);
    }

    // Mesma altura atacada de novo sem parar de soar
    const runEnd = run[run.length - 1].time;
    let floor: { time: number; level: number }[] = [];
    for (const f of run) {
      const note = notes[notes.length - 1];
      note.end = f.time;
      if (f.level === undefined || f.time - note.time < SETTLE_SEC) continue;
      floor = floor.filter((x) => f.time - x.time <= FLOOR_SPAN_SEC);
      const min = Math.min(Infinity, ...floor.map((x) => x.level));
      if (f.level > min * REATTACK_RATIO) {
        if (runEnd - f.time < REATTACK_HOLD_SEC) break;
        reattack = attackFromLevel(frames, f.time) ?? f.time;
        add(reattack, f.time, pitch);
        floor = [];
      } else floor.push({ time: f.time, level: f.level });
    }
  }
  return notes;
}

export interface NoteWindow {
  before: number;
  after: number;
}

/** Janela em torno do tempo esperado, encurtada em notas rápidas para não pegar a vizinha. */
export function evaluationWindow(durSec: number): NoteWindow {
  return { before: Math.min(0.15, durSec * 0.6), after: Math.min(0.2, durSec * 0.8) };
}

export type NoteResult = 'hit' | 'wrong' | 'held' | 'missed';

export interface NoteJudgement {
  /** held = a nota certa já soava desde antes, sem um ataque novo para esta. */
  result: NoteResult;
  timing: TimingVerdict | null;
  /** Nota que respondeu a esta: a certa em hit, a trocada em wrong. */
  played: PlayedNote | null;
}

export interface ExpectedNote {
  midi: number;
  /** Quando deveria soar, no relógio do AudioContext, sem latência. */
  expected: number;
  /** Tempo até a próxima nota. */
  durSec: number;
}

/** A nota tocada é a esperada? */
export function answers(played: PlayedNote, midi: number, opts: MatchOptions): boolean {
  return midiMatches(played.exactMidi, midi, played.octaveJump ? { ...opts, octaveTolerant: false } : opts);
}

/** Ao vivo, o instante de um ataque ainda se ajusta em alguns quadros depois de aparecer. */
const ATTACK_JITTER_SEC = 0.06;

/** É outro ataque, e não o de `previous` relido com o instante mais bem definido? */
export function isNewAttack(played: PlayedNote, previous: number): boolean {
  return played.time > previous + ATTACK_JITTER_SEC;
}

/** Julga uma nota. `after` é o ataque já usado pela nota anterior: um ataque vale uma nota só. */
export function judgePlayed(
  played: readonly PlayedNote[],
  note: ExpectedNote,
  latencySec: number,
  opts: MatchOptions,
  after = -Infinity
): NoteJudgement {
  const window = evaluationWindow(note.durSec);
  const center = note.expected + latencySec;
  const inWindow = played
    .filter((p) => isNewAttack(p, after) && p.time >= center - window.before && p.time <= center + window.after)
    .sort((a, b) => Math.abs(a.time - center) - Math.abs(b.time - center));

  const hit = inWindow.find((p) => answers(p, note.midi, opts));
  if (hit) return { result: 'hit', timing: judgeTiming(hit.time, note.expected, latencySec), played: hit };

  // Mais longe que meia nota, o ataque provavelmente é da vizinha
  const wrong = inWindow.find((p) => !p.octaveJump && Math.abs(p.time - center) <= note.durSec / 2);
  if (wrong) return { result: 'wrong', timing: null, played: wrong };

  const ringing = played.some(
    (p) => p.time < center && p.end > center && midiMatches(p.exactMidi, note.midi, opts)
  );
  return { result: ringing ? 'held' : 'missed', timing: null, played: null };
}

/**
 * Tempo até a próxima nota, ou null quando a captação não consegue avaliar: ghost note,
 * notas simultâneas (o detector ouve uma altura só) e notas curtas demais.
 */
export function judgeableDuration(
  notes: readonly { startBeat: number; durationBeats: number; technique?: string }[],
  index: number,
  secPerBeat: number
): number | null {
  const note = notes[index];
  const next = notes[index + 1];
  const together = (other?: { startBeat: number }) => other && Math.abs(other.startBeat - note.startBeat) < 1e-3;
  if (note.technique === 'ghost' || together(next) || together(notes[index - 1])) return null;
  const beats = next ? next.startBeat - note.startBeat : note.durationBeats;
  const durSec = beats * secPerBeat;
  return durSec >= MIN_JUDGED_SEC ? durSec : null;
}
