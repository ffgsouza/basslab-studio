/**
 * Uma tomada: o áudio gravado, as notas que deveriam soar e o veredito de cada uma.
 * Todos os tempos são em segundos na linha do tempo da música (0 = início da contagem), já
 * com a latência descontada, então a gravação e a referência se comparam direto.
 */
import { judgePlayed, NoteJudgement, NoteResult, PlayedNote, segmentNotes } from '../audio/evaluation';
import { RecordedAudio } from '../audio/recorder';
import { ON_TIME_TOLERANCE_SEC, PitchFrame, summarizeTiming, TimingSummary } from '../audio/timing';
import { NoteTechnique, SongNote } from '../music/types';

export interface TakeNote {
  midi: number;
  technique?: NoteTechnique;
  time: number;
  durSec: number;
  /** Volta do loop (0 = primeira), compasso e tempo, contados a partir de 1. */
  lap: number;
  bar: number;
  beat: number;
  /** skipped = a captação não consegue avaliar (ghost, acorde, nota curta demais). */
  result: NoteResult | 'skipped';
  offsetSec: number | null;
  playedMidi: number | null;
}

export interface TakeSound {
  time: number;
  end: number;
  midi: number;
}

export interface TakeMeta {
  id: string;
  songTitle: string;
  createdAt: string;
  bpm: number;
  durationSec: number;
  hits: number;
  judged: number;
  calibrated: boolean;
}

export interface Take extends TakeMeta {
  notes: TakeNote[];
  sounds: TakeSound[];
  clicks: { time: number; accent: boolean }[];
  audio: { samples: Int16Array; sampleRate: number; /** Tempo da primeira amostra. */ offset: number };
}

export type NoteOutcome = 'ok' | 'early' | 'late' | 'wrong' | 'held' | 'missed' | 'skipped';

export function outcomeOf(note: TakeNote): NoteOutcome {
  if (note.result !== 'hit') return note.result;
  if (note.offsetSec === null || Math.abs(note.offsetSec) <= ON_TIME_TOLERANCE_SEC) return 'ok';
  return note.offsetSec < 0 ? 'early' : 'late';
}

export function timingOf(take: Take): TimingSummary | null {
  return summarizeTiming(take.notes.flatMap((n) => (n.offsetSec === null ? [] : [n.offsetSec])));
}

export interface TakeInfo {
  songTitle: string;
  bpm: number;
  beatsPerBar: number;
  /** Compassos antes do trecho praticado. */
  barOffset: number;
  latencySec: number;
  calibrated: boolean;
  octaveTolerant: boolean;
}

const MIN_NOTES_TO_ALIGN = 4;

function commonOffset(notes: readonly TakeNote[]): number {
  const offsets = notes.flatMap((n) => (n.offsetSec === null ? [] : [n.offsetSec])).sort((a, b) => a - b);
  return offsets.length < MIN_NOTES_TO_ALIGN ? 0 : offsets[Math.floor(offsets.length / 2)];
}

function applyJudgement(note: TakeNote, j: NoteJudgement): void {
  note.result = j.result;
  note.offsetSec = j.timing?.offsetSec ?? null;
  note.playedMidi = j.played?.midi ?? null;
}

/** Acompanha uma execução ao vivo e monta a tomada no fim. Recebe tempos do AudioContext. */
export class TakeBuilder {
  private readonly notes: TakeNote[] = [];
  private readonly clicks: Take['clicks'] = [];
  /** Tempo até a próxima nota, das que têm avaliação. */
  private readonly judgedDur = new Map<TakeNote, number>();
  private zero: number | null = null;

  constructor(private readonly info: TakeInfo) {}

  public addClick(time: number, accent: boolean): void {
    this.zero ??= time;
    this.clicks.push({ time, accent });
  }

  /** Devolve a função que grava o veredito quando ele sair. */
  public addNote(note: SongNote, lap: number, time: number, durSec: number, judgedDurSec: number | null): (j: NoteJudgement) => void {
    this.zero ??= time;
    const { beatsPerBar, barOffset } = this.info;
    const entry: TakeNote = {
      midi: note.midi,
      technique: note.technique,
      time,
      durSec,
      lap,
      bar: barOffset + Math.floor(note.startBeat / beatsPerBar + 1e-6) + 1,
      beat: (note.startBeat % beatsPerBar) + 1,
      result: 'skipped',
      offsetSec: null,
      playedMidi: null,
    };
    if (judgedDurSec === null) this.notes.push(entry);
    else this.judgedDur.set(entry, judgedDurSec);
    return (j) => {
      applyJudgement(entry, j);
      this.notes.push(entry);
    };
  }

  /**
   * Sem calibração a latência é um palpite, e o desvio comum a todas as notas é do aparelho.
   * Julga de novo com ele descontado, senão uma nota adiantada de verdade cairia fora da janela.
   */
  private realign(played: readonly PlayedNote[]): number {
    const drift = this.info.calibrated ? 0 : commonOffset(this.notes);
    if (drift === 0) return this.info.latencySec;
    const latency = this.info.latencySec + drift;
    let used = -Infinity;
    for (const n of this.notes) {
      const durSec = this.judgedDur.get(n);
      if (durSec === undefined) continue;
      const j = judgePlayed(played, { midi: n.midi, expected: n.time, durSec }, latency, this.info, used);
      if (j.result === 'hit') used = j.played!.time;
      applyJudgement(n, j);
    }
    return latency;
  }

  /** null quando nenhuma nota chegou a ser tocada ou julgada. */
  public build(audio: RecordedAudio, frames: readonly PitchFrame[], now = new Date()): Take | null {
    if (this.notes.length === 0 || this.zero === null) return null;
    const zero = this.zero;
    const played = segmentNotes(frames);
    const heardZero = zero + this.realign(played);
    const notes = this.notes.map((n) => ({ ...n, time: n.time - zero })).sort((a, b) => a.time - b.time);
    const judged = notes.filter((n) => n.result !== 'skipped');
    const offset = audio.startTime - heardZero;
    return {
      id: `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      songTitle: this.info.songTitle,
      createdAt: now.toISOString(),
      bpm: this.info.bpm,
      durationSec: offset + audio.samples.length / audio.sampleRate,
      hits: judged.filter((n) => n.result === 'hit').length,
      judged: judged.length,
      calibrated: this.info.calibrated,
      notes,
      sounds: played.map((s) => ({ time: s.time - heardZero, end: s.end - heardZero, midi: s.midi })),
      clicks: this.clicks.map((c) => ({ ...c, time: c.time - zero })),
      audio: { samples: audio.samples, sampleRate: audio.sampleRate, offset },
    };
  }
}

/** Maior valor absoluto em cada fatia de `bucketSec`, de 0 a 1, para desenhar a onda. */
export function waveformPeaks(audio: Take['audio'], bucketSec: number): Float32Array {
  const size = Math.max(1, Math.round(bucketSec * audio.sampleRate));
  const peaks = new Float32Array(Math.ceil(audio.samples.length / size));
  let top = 0;
  for (let i = 0; i < audio.samples.length; i++) {
    const v = Math.abs(audio.samples[i]);
    const b = Math.floor(i / size);
    if (v > peaks[b]) peaks[b] = v;
    if (v > top) top = v;
  }
  if (top > 0) for (let b = 0; b < peaks.length; b++) peaks[b] /= top;
  return peaks;
}

export function encodeWav(samples: Int16Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
  return buffer;
}
