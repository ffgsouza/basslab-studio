import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bassSynth } from '../../audio/bassSynth';
import { drumMachine, DrumPatternId } from '../../audio/drumMachine';
import {
  BeatClock,
  gridIndicesInRange,
  itemsStartingInRange,
  SCHEDULE_AHEAD_SEC,
  splitLoopRange,
  START_DELAY_SEC,
} from '../../audio/transport';
import { usePauseForVoice } from '../../audio/voiceFocus';
import { PlayableSong } from '../../music/types';
import { noteIndexAt, Region } from './region';

export interface LessonSettings {
  speed: number;
  loop: boolean;
  metronome: boolean;
  bass: boolean;
  drums: boolean;
  drumPattern: DrumPatternId;
}

interface CurrentNote {
  index: number;
  /** Instante do ataque; null = mãos armadas, sem tocar. */
  tick: number | null;
}

/**
 * Toca a música para a vídeo-aula. A posição é contada em batidas desde o começo do trecho e
 * só cresce durante o loop, para a partitura seguir em frente sem emenda.
 */
export function useLessonPlayer(song: PlayableSong, barBeats: number, region: Region, settings: LessonSettings) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [current, setCurrent] = useState<CurrentNote>({ index: 0, tick: null });
  /** Batida da contagem de entrada (1, 2, 3...); null = música correndo. */
  const [count, setCount] = useState<number | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const positionRef = useRef(0);
  /** Volta atual do trecho. */
  const lapRef = useRef(0);
  const finishedRef = useRef(false);
  const listeners = useRef(new Set<() => void>());
  const notify = useCallback(() => listeners.current.forEach((l) => l()), []);

  const offset = region.from * barBeats;
  const length = (region.to - region.from) * barBeats;
  const pause = useCallback(() => setIsPlaying(false), []);
  usePauseForVoice(pause);

  const showNoteAt = useCallback(
    (position: number) => {
      const index = noteIndexAt(song.notes, offset + position - lapRef.current * length, offset);
      const upcoming = song.notes.findIndex((n) => n.startBeat >= offset);
      setCurrent({ index: Math.max(0, index >= 0 ? index : upcoming), tick: null });
    },
    [song, offset, length]
  );

  // Música ou trecho novo começa do início, parado
  useEffect(() => {
    setIsPlaying(false);
    positionRef.current = 0;
    lapRef.current = 0;
    finishedRef.current = false;
    showNoteAt(0);
    notify();
  }, [showNoteAt, notify]);

  useEffect(() => {
    if (!isPlaying) return;
    const ctx = bassSynth.getContext();
    const [numerator, denominator] = song.timeSignature;
    const clickBeats = 4 / denominator;
    const notes = song.notes.filter((n) => n.startBeat >= offset - 1e-6 && n.startBeat < offset + length - 1e-6);

    let clock: BeatClock;
    let startsAt = 0;
    let counting = 0;
    let scheduledUntil = 0;
    let lastWritten = 0;
    let shown = '';
    let shownCount: number | null = null;
    let raf = 0;

    const startFrom = (position: number, countIn: number) => {
      clock = new BeatClock(position - countIn, ctx.currentTime + START_DELAY_SEC, song.bpm * settingsRef.current.speed);
      startsAt = position;
      counting = countIn;
      lapRef.current = Math.floor(position / length + 1e-9);
      positionRef.current = position;
      lastWritten = position;
      scheduledUntil = position - countIn;
      shown = '';
      showNoteAt(position);
    };

    const schedule = (now: number) => {
      const s = settingsRef.current;
      const to = Math.min(clock.beatAt(now + SCHEDULE_AHEAD_SEC), s.loop ? Infinity : (lapRef.current + 1) * length);
      if (to <= scheduledUntil) return;
      const secPerBeat = 60 / clock.bpm;
      const click = (k: number, base: number) =>
        bassSynth.playMetronomeClick(((k % numerator) + numerator) % numerator === 0, clock.timeAt(base + k * clickBeats));

      for (const k of gridIndicesInRange(scheduledUntil, Math.min(to, startsAt), clickBeats)) click(k, 0);
      for (const part of splitLoopRange(Math.max(scheduledUntil, startsAt), to, length)) {
        const base = part.iteration * length;
        if (s.metronome) for (const k of gridIndicesInRange(part.from, part.to, clickBeats)) click(k, base);
        if (s.drums) {
          for (const step of gridIndicesInRange(part.from, part.to, 0.25)) {
            drumMachine.triggerStep(s.drumPattern, step, clock.timeAt(base + step * 0.25));
          }
        }
        if (s.bass) {
          for (const { item: n } of itemsStartingInRange(notes, offset + part.from, offset + part.to)) {
            bassSynth.playNoteAtTime(
              n.midi,
              clock.timeAt(base + n.startBeat - offset),
              Math.max(0.12, Math.min(n.durationBeats, offset + length - n.startBeat) * secPerBeat),
              0.8,
              n.technique ?? 'normal'
            );
          }
        }
      }
      scheduledUntil = to;
    };

    // Um compasso de contagem, para quem vai tocar junto entrar no tempo
    startFrom(finishedRef.current ? 0 : positionRef.current, barBeats);
    finishedRef.current = false;

    const tick = () => {
      if (positionRef.current !== lastWritten) startFrom(positionRef.current, 0);
      const now = ctx.currentTime;
      const bpm = song.bpm * settingsRef.current.speed;
      if (bpm !== clock.bpm) clock.setBpm(bpm, Math.max(now, clock.timeAt(scheduledUntil)));

      schedule(now);

      const position = clock.beatAt(now);
      if (settingsRef.current.loop) lapRef.current = Math.floor(Math.max(position, startsAt) / length + 1e-9);
      const lapEnd = (lapRef.current + 1) * length;
      if (position >= lapEnd) {
        finishedRef.current = true;
        positionRef.current = lapEnd;
        setIsPlaying(false);
        return;
      }

      const waiting = position < startsAt;
      const nextCount = waiting && counting > 0 ? Math.floor((position - startsAt + counting) / clickBeats) + 1 : null;
      if (nextCount !== shownCount) {
        shownCount = nextCount;
        setCount(nextCount === null ? null : Math.max(1, nextCount));
      }

      if (!waiting) {
        const index = noteIndexAt(song.notes, offset + position - lapRef.current * length, offset);
        const key = `${lapRef.current}:${index}`;
        if (index >= 0 && key !== shown) {
          shown = key;
          setCurrent({ index, tick: performance.now() });
        }
      }

      positionRef.current = position;
      lastWritten = position;
      notify();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setCount(null);
      // Pausar durante a contagem volta ao ponto de onde a música sairia
      positionRef.current = Math.max(positionRef.current, startsAt);
      setCurrent((c) => ({ ...c, tick: null }));
      notify();
    };
  }, [isPlaying, song, offset, length, barBeats, showNoteAt, notify]);

  return useMemo(
    () => ({
      isPlaying,
      current,
      count,
      length,
      pause,
      toggle: () => setIsPlaying((p) => !p),
      getPosition: () => positionRef.current,
      getLap: () => lapRef.current,
      /** Posição em batidas desde o começo do trecho. */
      seek: (position: number) => {
        positionRef.current = Math.max(0, position);
        finishedRef.current = false;
        if (!isPlaying) {
          lapRef.current = Math.floor(positionRef.current / length + 1e-9);
          showNoteAt(positionRef.current);
          notify();
        }
      },
      /** Avisa a cada quadro em que a posição muda. */
      subscribe: (listener: () => void) => {
        listeners.current.add(listener);
        return () => {
          listeners.current.delete(listener);
        };
      },
    }),
    [isPlaying, current, count, length, pause, showNoteAt, notify]
  );
}

export type LessonPlayer = ReturnType<typeof useLessonPlayer>;
