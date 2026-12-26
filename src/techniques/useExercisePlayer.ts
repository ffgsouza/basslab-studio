import { useCallback, useEffect, useRef, useState } from 'react';
import { bassSynth } from '../audio/bassSynth';
import { drumMachine } from '../audio/drumMachine';
import { evaluationWindow, JUDGE_DELAY_SEC } from '../audio/evaluation';
import { audioInputManager } from '../audio/pitchDetector';
import { describeTimingSummary, summarizeTiming } from '../audio/timing';
import {
  BeatClock,
  gridIndicesInRange,
  itemsStartingInRange,
  SCHEDULE_AHEAD_SEC,
  splitLoopRange,
  START_DELAY_SEC,
} from '../audio/transport';
import { usePauseForVoice } from '../audio/voiceFocus';
import { isJudgeable, judgeNote } from './analysis';
import { BEATS_PER_BAR } from './exercise';
import { ResolvedExercise } from './types';
import { groupIntoVoices, renderVoice, Voice, VoiceSegment, voiceSegments } from './voice';

export type NoteStatus = 'ok' | 'miss' | 'skipped';

export interface PlayerSettings {
  speed: number;
  loop: boolean;
  metronome: boolean;
  drums: boolean;
  guide: boolean;
  /** Avaliar pelo microfone. Silencia guia e bateria, que o próprio microfone captaria. */
  evaluate: boolean;
  octaveTolerant: boolean;
}

export interface LapResult {
  heard: number;
  judged: number;
  skipped: number;
  accuracy: number;
  timing: string | null;
}

/** Contagem de uma volta. As últimas notas são julgadas quando a volta seguinte já começou. */
interface Lap {
  heard: number;
  judged: number;
  skipped: number;
  offsets: number[];
}

const newLap = (): Lap => ({ heard: 0, judged: 0, skipped: 0, offsets: [] });

interface PendingNote {
  lap: Lap;
  index: number;
  midi: number;
  expected: number;
  durSec: number;
}

const CACHE_LIMIT = 160;
const bufferCache = new Map<string, AudioBuffer>();

function voiceBuffer(ctx: AudioContext, segments: VoiceSegment[]): AudioBuffer {
  const cacheKey = `${ctx.sampleRate}:${JSON.stringify(segments)}`;
  const cached = bufferCache.get(cacheKey);
  if (cached) return cached;
  const samples = renderVoice(segments, ctx.sampleRate);
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buffer.getChannelData(0).set(samples);
  if (bufferCache.size >= CACHE_LIMIT) bufferCache.clear();
  bufferCache.set(cacheKey, buffer);
  return buffer;
}

interface PlayingVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

function startVoice(voice: Voice, secPerBeat: number, when: number, active: Set<PlayingVoice>): void {
  const ctx = bassSynth.getContext();
  const source = ctx.createBufferSource();
  source.buffer = voiceBuffer(ctx, voiceSegments(voice, secPerBeat));
  const gain = ctx.createGain();
  source.connect(gain);
  gain.connect(bassSynth.getInputNode());
  const playing = { source, gain };
  active.add(playing);
  source.onended = () => {
    active.delete(playing);
    gain.disconnect();
  };
  source.start(Math.max(when, ctx.currentTime));
}

function silence(active: Set<PlayingVoice>): void {
  const now = bassSynth.getContext().currentTime;
  for (const { source, gain } of active) {
    gain.gain.setTargetAtTime(0, now, 0.01);
    source.stop(now + 0.06);
  }
  active.clear();
}

export function useExercisePlayer(
  exercise: ResolvedExercise,
  settings: PlayerSettings,
  callbacks: { onBeat: (beat: number | null) => void; onLap: (result: LapResult) => void }
) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [statuses, setStatuses] = useState<Record<number, NoteStatus>>({});
  const [lastResult, setLastResult] = useState<LapResult | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  const activeRef = useRef(new Set<PlayingVoice>());
  usePauseForVoice(() => setIsPlaying(false));

  useEffect(() => {
    setIsPlaying(false);
    setCurrentIndex(-1);
    setStatuses({});
    setLastResult(null);
    callbacksRef.current.onBeat(null);
  }, [exercise]);

  // Ligar ou desligar a avaliação no meio de uma volta daria um resultado parcial
  useEffect(() => {
    setIsPlaying(false);
    setStatuses({});
    setLastResult(null);
  }, [settings.evaluate]);

  useEffect(() => {
    if (!isPlaying) return;
    const active = activeRef.current;
    const ctx = bassSynth.getContext();
    const { notes, totalBeats } = exercise;
    const voices = groupIntoVoices(notes);
    const evaluate = settingsRef.current.evaluate;

    // Um compasso de contagem antes da primeira nota (batidas negativas)
    const clock = new BeatClock(-BEATS_PER_BAR, ctx.currentTime + START_DELAY_SEC, exercise.bpm * settingsRef.current.speed);
    let scheduledUntil = -BEATS_PER_BAR;
    let iteration = 0;
    let lastIndex = -1;
    let raf = 0;
    let pending: PendingNote[] = [];
    let lap = newLap();
    let ending = false;

    setStatuses({});
    setLastResult(null);
    setCurrentIndex(-1);

    const click = (beat: number, base: number) =>
      bassSynth.playMetronomeClick(((beat % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR === 0, clock.timeAt(base + beat));

    const schedule = (now: number) => {
      const s = settingsRef.current;
      const cap = s.loop && !ending ? Infinity : (iteration + 1) * totalBeats;
      const to = Math.min(clock.beatAt(now + SCHEDULE_AHEAD_SEC), cap);
      if (to <= scheduledUntil) return;
      const secPerBeat = 60 / clock.bpm;
      for (const b of gridIndicesInRange(scheduledUntil, Math.min(0, to), 1)) click(b, 0);
      for (const part of splitLoopRange(Math.max(0, scheduledUntil), to, totalBeats)) {
        const base = part.iteration * totalBeats;
        if (s.metronome) for (const b of gridIndicesInRange(part.from, part.to, 1)) click(b, base);
        if (s.drums && !evaluate) {
          for (const step of gridIndicesInRange(part.from, part.to, 0.25)) {
            drumMachine.triggerStep('rock-pop', step, clock.timeAt(base + step * 0.25));
          }
        }
        if (s.guide && !evaluate) {
          for (const { item } of itemsStartingInRange(voices, part.from, part.to)) {
            startVoice(item, secPerBeat, clock.timeAt(base + item.startBeat), active);
          }
        }
      }
      scheduledUntil = to;
    };

    const judgePending = (now: number) => {
      const latency = audioInputManager.getLatencySec();
      const done: Record<number, NoteStatus> = {};
      pending = pending.filter((p) => {
        if (now < p.expected + latency + evaluationWindow(p.durSec).after + JUDGE_DELAY_SEC) return true;
        const frames = audioInputManager.getPitchFrames(p.expected + latency - 1.2, now);
        const verdict = judgeNote(frames, p.midi, p.expected, p.durSec, latency, {
          octaveTolerant: settingsRef.current.octaveTolerant,
        });
        p.lap.judged++;
        if (verdict.heard) p.lap.heard++;
        if (verdict.timing) p.lap.offsets.push(verdict.timing.offsetSec);
        if (p.lap === lap) done[p.index] = verdict.heard ? 'ok' : 'miss';
        return false;
      });
      if (Object.keys(done).length > 0) setStatuses((prev) => ({ ...prev, ...done }));
    };

    const reportLap = (l: Lap) => {
      if (!evaluate) return;
      const summary = summarizeTiming(l.offsets);
      const result: LapResult = {
        heard: l.heard,
        judged: l.judged,
        skipped: l.skipped,
        accuracy: l.judged > 0 ? Math.round((l.heard / l.judged) * 100) : 0,
        timing: summary ? describeTimingSummary(summary) : null,
      };
      setLastResult(result);
      callbacksRef.current.onLap(result);
    };

    let closedLap: Lap | null = null;

    const tick = () => {
      const now = ctx.currentTime;
      const targetBpm = exercise.bpm * settingsRef.current.speed;
      if (targetBpm !== clock.bpm) clock.setBpm(targetBpm, Math.max(now, clock.timeAt(scheduledUntil)));
      schedule(now);

      const absBeat = clock.beatAt(now);
      const secPerBeat = 60 / clock.bpm;
      judgePending(now);

      if (!ending && absBeat >= (iteration + 1) * totalBeats) {
        closedLap = lap;
        if (settingsRef.current.loop) {
          iteration++;
          lastIndex = -1;
          lap = newLap();
          setStatuses({});
        } else {
          ending = true;
        }
      }
      if (closedLap && !pending.some((p) => p.lap === closedLap)) {
        reportLap(closedLap);
        closedLap = null;
        if (ending) {
          setIsPlaying(false);
          return;
        }
      }

      const beat = absBeat - iteration * totalBeats;
      callbacksRef.current.onBeat(Math.min(beat, totalBeats));
      if (!ending) {
        const reached: Record<number, NoteStatus> = {};
        for (let i = lastIndex + 1; i < notes.length && notes[i].startBeat <= beat; i++) {
          lastIndex = i;
          setCurrentIndex(i);
          if (!evaluate) continue;
          if (isJudgeable(notes[i], secPerBeat)) {
            pending.push({
              lap,
              index: i,
              midi: notes[i].midi,
              expected: clock.timeAt(iteration * totalBeats + notes[i].startBeat),
              durSec: notes[i].beats * secPerBeat,
            });
          } else {
            lap.skipped++;
            reached[i] = 'skipped';
          }
        }
        if (Object.keys(reached).length > 0) setStatuses((prev) => ({ ...prev, ...reached }));
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      silence(active);
      setCurrentIndex(-1);
      callbacksRef.current.onBeat(null);
    };
  }, [isPlaying, exercise]);

  /** Toca só a nota clicada, com as notas ligadas a ela. */
  const previewNote = useCallback(
    (index: number) => {
      const voice = groupIntoVoices(exercise.notes).find((v) => v.notes.includes(exercise.notes[index]));
      if (!voice) return;
      const secPerBeat = 60 / (exercise.bpm * settingsRef.current.speed);
      startVoice(voice, secPerBeat, bassSynth.getContext().currentTime + 0.01, activeRef.current);
    },
    [exercise]
  );

  return { isPlaying, setIsPlaying, currentIndex, statuses, lastResult, previewNote };
}
