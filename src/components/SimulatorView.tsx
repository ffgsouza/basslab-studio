import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  Timer,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import {
  DRUM_PATTERNS,
  drumMachine,
  DrumPatternId,
  recommendDrumPatternForSong,
} from '../audio/drumMachine';
import { AudioInputState, audioInputManager, isPitchMatch } from '../audio/pitchDetector';
import {
  describeTimingSummary,
  summarizeTiming,
  EVAL_WINDOW_AFTER_SEC,
  EVAL_WINDOW_BEFORE_SEC,
  formatTimingVerdict,
  judgeTiming,
} from '../audio/timing';
import {
  BeatClock,
  gridIndicesInRange,
  itemsStartingInRange,
  SCHEDULE_AHEAD_SEC,
  splitLoopRange,
  START_DELAY_SEC,
} from '../audio/transport';
import { getScaleById, mapScaleToFretboard, SCALES_AND_ARPEGGIOS } from '../music/scales';
import { midiToNoteName, midiToPtNoteName, PITCH_CLASS_LABELS } from '../music/tuning';
import { countBars, loopLengthBeats, sliceSongToBars } from '../music/practice';
import { BassTuning, PlayableSong, SongNote } from '../music/types';
import { DrumLoopControl } from './DrumLoopControl';
import { ContextualAIButton } from './ContextualAIButton';
import { HandFretboard } from './hands/HandFretboard';
import { SpeedControl } from './SpeedControl';

type PracticeMode = 'guided' | 'playalong' | 'free';

const NO_NOTES: SongNote[] = [];

const TRAINER_START_SPEED = 0.7;
const TRAINER_STEP = 0.05;
const TRAINER_TARGET_SPEED = 1.0;

interface SimulatorViewProps {
  song: PlayableSong;
  tuning: BassTuning;
  orientation: 'tab' | 'pov';
  onToggleOrientation: () => void;
  showNoteNames: boolean;
  onToggleShowNoteNames: () => void;
  audioState: AudioInputState;
  octaveTolerant: boolean;
  activeLessonMeta?: {
    title: string;
    objective: string;
    scaleOverlay?: { rootPc: number; scaleId: string };
  } | null;
  onLaunchMinigame: () => void;
  onOpenImporter: () => void;
  onPracticeCompleted?: (accuracy: number, score: number) => void;
  onTelemetryChange?: (t: {
    hits: number;
    mistakes: number;
    accuracy: number;
    currentNoteLabel?: string;
    lastFeedback?: string;
  }) => void;
  onAskAI?: (prompt: string) => void;
}

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  song: fullSong,
  tuning,
  orientation,
  onToggleOrientation: _onToggleOrientation,
  showNoteNames,
  onToggleShowNoteNames: _onToggleShowNoteNames,
  audioState,
  octaveTolerant,
  activeLessonMeta,
  onLaunchMinigame,
  onOpenImporter,
  onPracticeCompleted,
  onTelemetryChange,
  onAskAI,
}) => {
  const [mode, setMode] = useState<PracticeMode>('guided');

  // Trecho por compassos (loop A-B) e treino progressivo de andamento
  const totalBars = useMemo(() => countBars(fullSong), [fullSong]);
  const [barRange, setBarRange] = useState<{ from: number; to: number } | null>(null);
  const [barFromInput, setBarFromInput] = useState(1);
  const [barToInput, setBarToInput] = useState(4);
  useEffect(() => {
    setBarRange(null);
    setBarFromInput(1);
    setBarToInput(Math.min(4, Math.max(1, countBars(fullSong))));
  }, [fullSong]);
  const song = useMemo(
    () => (barRange ? sliceSongToBars(fullSong, barRange.from, barRange.to) : fullSong),
    [fullSong, barRange]
  );
  const practicingSliceRef = useRef(false);
  practicingSliceRef.current = song !== fullSong;
  const [trainerOn, setTrainerOn] = useState(false);
  const [lapCount, setLapCount] = useState(0);
  const [timingSummaryText, setTimingSummaryText] = useState<string | null>(null);
  const [maxFret, setMaxFret] = useState<15 | 20>(15);

  // Scale explorer state
  const [scaleEnabled, setScaleEnabled] = useState<boolean>(Boolean(activeLessonMeta?.scaleOverlay));
  const [scaleRootPc, setScaleRootPc] = useState<number>(activeLessonMeta?.scaleOverlay?.rootPc ?? 0);
  const [scaleId, setScaleId] = useState<string>(activeLessonMeta?.scaleOverlay?.scaleId ?? 'major');

  // Practice runner & playback state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [loopOn, setLoopOn] = useState(false);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [playBackingNote, setPlayBackingNote] = useState(true);
  const [drumsOn, setDrumsOn] = useState(true);
  const [drumPattern, setDrumPattern] = useState<DrumPatternId>(() => recommendDrumPatternForSong(song));
  const [drumVolume, setDrumVolume] = useState(drumMachine.getVolume());

  // Free Jam standalone drum looper state
  const [freeJamPlaying, setFreeJamPlaying] = useState(false);
  const [freeBpm, setFreeBpm] = useState(96);
  const [freeSpeed, setFreeSpeed] = useState(1.0);
  const [freeBeatPulse, setFreeBeatPulse] = useState(0);

  const [autoPluck, setAutoPluck] = useState<{
    stringIndex: number;
    fret: number;
    midi: number;
    tick: number;
  } | null>(null);

  // Validation stats
  const [validationStatus, setValidationStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [feedbackMsg, setFeedbackMsg] = useState<string>(
    'Toque a nota destacada no seu baixo, clique no braço ou aperte o play.'
  );
  const [hits, setHits] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [finished, setFinished] = useState(false);

  // Live refs so playback never suffers from stale closures & speed changes mid-song seamlessly
  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;
  const loopRef = useRef(loopOn);
  loopRef.current = loopOn;
  const trainerRef = useRef(trainerOn);
  trainerRef.current = trainerOn;
  /** Notas não ouvidas na volta atual (treino progressivo só acelera em volta limpa). */
  const lapMissesRef = useRef(0);
  const lapOffsetsStartRef = useRef(0);
  const metronomeRef = useRef(metronomeOn);
  metronomeRef.current = metronomeOn;
  const playBackingRef = useRef(playBackingNote);
  playBackingRef.current = playBackingNote;
  const drumsRef = useRef(drumsOn);
  drumsRef.current = drumsOn;
  const drumPatternRef = useRef(drumPattern);
  drumPatternRef.current = drumPattern;
  const freeBpmRef = useRef(freeBpm);
  freeBpmRef.current = freeBpm;
  const freeSpeedRef = useRef(freeSpeed);
  freeSpeedRef.current = freeSpeed;
  const audioStateRef = useRef(audioState);
  audioStateRef.current = audioState;
  const octaveTolerantRef = useRef(octaveTolerant);
  octaveTolerantRef.current = octaveTolerant;
  const hitsRef = useRef(hits);
  hitsRef.current = hits;
  const mistakesRef = useRef(mistakes);
  mistakesRef.current = mistakes;

  const playheadBeatRef = useRef(0);
  /** Desvios de tempo (s) das notas acertadas no modo acompanhar. */
  const timingOffsetsRef = useRef<number[]>([]);
  const lastAcceptedAtRef = useRef(0);
  const lastWrongMidiRef = useRef<number | null>(null);
  const lastWrongAtRef = useRef(0);
  const ribbonRef = useRef<HTMLDivElement | null>(null);

  const effectiveBpm = Math.round(song.bpm * speedMultiplier);

  // Sync song changes
  useEffect(() => {
    setCurrentIndex(0);
    setIsPlaying(false);
    setHits(0);
    setMistakes(0);
    setFinished(false);
    timingOffsetsRef.current = [];
    lapOffsetsStartRef.current = 0;
    lapMissesRef.current = 0;
    setLapCount(0);
    setTimingSummaryText(null);
    setAutoPluck(null);
    setDrumPattern(recommendDrumPatternForSong(song));
    playheadBeatRef.current = 0;
    setValidationStatus('idle');
    setFeedbackMsg('Toque a nota destacada no seu baixo, clique no braço ou aperte o play.');
  }, [song]);

  // Stop free jam loop if leaving free mode
  useEffect(() => {
    if (mode !== 'free' && freeJamPlaying) {
      setFreeJamPlaying(false);
    }
  }, [mode, freeJamPlaying]);

  const handleChangeDrumVolume = useCallback((vol: number) => {
    setDrumVolume(vol);
    drumMachine.setVolume(vol);
  }, []);

  // Sync lesson scale overlay when switching lessons
  useEffect(() => {
    if (activeLessonMeta?.scaleOverlay) {
      setScaleEnabled(true);
      setScaleRootPc(activeLessonMeta.scaleOverlay.rootPc);
      setScaleId(activeLessonMeta.scaleOverlay.scaleId);
    }
  }, [activeLessonMeta]);

  const activeScaleDef = useMemo(() => getScaleById(scaleId), [scaleId]);

  const scaleNotes = useMemo(() => {
    if (!scaleEnabled || !activeScaleDef) return [];
    return mapScaleToFretboard(scaleRootPc, activeScaleDef, tuning, maxFret);
  }, [scaleEnabled, activeScaleDef, scaleRootPc, tuning, maxFret]);

  const currentNote = mode !== 'free' ? song.notes[currentIndex] ?? null : null;
  const nextNote = mode !== 'free' ? song.notes[currentIndex + 1] ?? null : null;

  const advanceNote = useCallback(
    (wasCorrect: boolean) => {
      if (wasCorrect) {
        setHits((h) => h + 1);
      }
      setCurrentIndex((prev) => {
        const next = prev + 1;
        if (next >= song.notes.length) {
          setFinished(true);
          setIsPlaying(false);
          const totalAttempts = hitsRef.current + (wasCorrect ? 1 : 0) + mistakesRef.current;
          const acc =
            totalAttempts > 0
              ? Math.round(((hitsRef.current + (wasCorrect ? 1 : 0)) / totalAttempts) * 100)
              : 100;
          if (!practicingSliceRef.current) onPracticeCompleted?.(acc, (hitsRef.current + 1) * 100);
          return prev;
        }
        return next;
      });
    },
    [song.notes.length, onPracticeCompleted]
  );

  // Auto-scroll note ribbon
  useEffect(() => {
    const container = ribbonRef.current;
    if (!container) return;
    const activeEl = container.querySelector(`[data-note-idx="${currentIndex}"]`) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [currentIndex]);

  // Guided mode (paused): listen to real bass audio pitch and wait for matching note
  useEffect(() => {
    if (mode !== 'guided' || isPlaying || finished || !currentNote || !audioState.isListening) return;
    const pitch = audioState.pitch;
    if (!pitch) return;

    const now = performance.now();
    if (now - lastAcceptedAtRef.current < 340) return;

    if (isPitchMatch(pitch, currentNote.midi, { octaveTolerant })) {
      lastAcceptedAtRef.current = now;
      lastWrongMidiRef.current = null;
      setValidationStatus('correct');
      setFeedbackMsg(
        `Certo! ${midiToNoteName(currentNote.midi)} reconhecida (${pitch.frequency.toFixed(1)} Hz)`
      );
      const timer = setTimeout(() => {
        setValidationStatus('idle');
        advanceNote(true);
      }, 170);
      return () => clearTimeout(timer);
    } else if (pitch.clarity > 0.72) {
      if (lastWrongMidiRef.current !== pitch.midi || now - lastWrongAtRef.current > 900) {
        lastWrongMidiRef.current = pitch.midi;
        lastWrongAtRef.current = now;
        setMistakes((m) => m + 1);
      }
      setValidationStatus('wrong');
      setFeedbackMsg(
        `Nota errada: você tocou ${pitch.noteName} (${pitch.frequency.toFixed(0)} Hz), esperado ${midiToNoteName(currentNote.midi)} (Corda ${tuning.strings[currentNote.stringIndex]?.shortName} • Casa ${currentNote.fret})`
      );
    }
  }, [
    audioState.pitch,
    audioState.isListening,
    mode,
    isPlaying,
    finished,
    currentNote,
    octaveTolerant,
    advanceNote,
    tuning,
  ]);

  // Fim de cada volta do loop: resumo de tempo da volta e treino progressivo
  const handleLapCompleted = useCallback(() => {
    setLapCount((n) => n + 1);
    const lapOffsets = timingOffsetsRef.current.slice(lapOffsetsStartRef.current);
    lapOffsetsStartRef.current = timingOffsetsRef.current.length;
    const summary = summarizeTiming(lapOffsets);
    if (summary) setTimingSummaryText(`Última volta: ${describeTimingSummary(summary)}`);
    if (trainerRef.current && lapMissesRef.current === 0) {
      setSpeedMultiplier((s) => Math.min(TRAINER_TARGET_SPEED, Math.round((s + TRAINER_STEP) * 100) / 100));
    }
    lapMissesRef.current = 0;
  }, []);

  // Transporte no relógio do AudioContext com agendamento antecipado (Guiado e Acompanhar)
  useEffect(() => {
    if (mode === 'free' || !isPlaying || song.notes.length === 0) return;

    const totalBeats = loopLengthBeats(song);
    const tsNum = song.timeSignature[0] || 4;

    const ctx = bassSynth.getContext();
    let clock = new BeatClock(0, 0, song.bpm * speedRef.current);
    let segmentStartBeat = 0;
    // Batidas absolutas (crescem através das voltas do loop)
    let scheduledUntil = 0;
    let uiIteration = 0;
    let lastTriggeredIdx = -1;
    let lastWrittenBeat = Number.NaN;
    let raf = 0;
    // Notas aguardando avaliação pelo microfone (tempo esperado no relógio do áudio)
    let pendingEvals: Array<{ midi: number; expected: number }> = [];

    const restartAt = (beat: number) => {
      clock = new BeatClock(beat, ctx.currentTime + START_DELAY_SEC, song.bpm * speedRef.current);
      segmentStartBeat = beat;
      scheduledUntil = beat;
      uiIteration = 0;
      const firstIdx = song.notes.findIndex((n) => n.startBeat >= beat);
      lastTriggeredIdx = (firstIdx === -1 ? song.notes.length : firstIdx) - 1;
      pendingEvals = [];
      playheadBeatRef.current = beat;
      lastWrittenBeat = beat;
    };

    restartAt(song.notes[currentIndex]?.startBeat ?? 0);

    const scheduleAudio = (now: number) => {
      const horizon = clock.beatAt(now + SCHEDULE_AHEAD_SEC);
      const cap = loopRef.current ? Infinity : (uiIteration + 1) * totalBeats;
      const to = Math.min(horizon, cap);
      if (to <= scheduledUntil) return;
      const secPerBeat = 60 / clock.bpm;

      for (const seg of splitLoopRange(scheduledUntil, to, totalBeats)) {
        const base = seg.iteration * totalBeats;
        if (metronomeRef.current) {
          for (const b of gridIndicesInRange(seg.from, seg.to, 1)) {
            bassSynth.playMetronomeClick(((b % tsNum) + tsNum) % tsNum === 0, clock.timeAt(base + b));
          }
        }
        if (drumsRef.current) {
          for (const step of gridIndicesInRange(seg.from, seg.to, 0.25)) {
            drumMachine.triggerStep(drumPatternRef.current, step, clock.timeAt(base + step * 0.25));
          }
        }
        if (playBackingRef.current) {
          for (const { item: n } of itemsStartingInRange(song.notes, seg.from, seg.to)) {
            bassSynth.playNoteAtTime(
              n.midi,
              clock.timeAt(base + n.startBeat),
              Math.max(0.12, n.durationBeats * secPerBeat),
              0.8,
              n.technique ?? 'normal'
            );
          }
        }
      }
      scheduledUntil = to;
    };

    const tick = (nowMs: number) => {
      // Clique numa nota da fita durante a reprodução
      if (playheadBeatRef.current !== lastWrittenBeat) {
        restartAt(playheadBeatRef.current);
      }

      const now = ctx.currentTime;

      // Mudança de velocidade vale a partir do que ainda não foi agendado
      const targetBpm = song.bpm * speedRef.current;
      if (targetBpm !== clock.bpm) {
        clock.setBpm(targetBpm, Math.max(now, clock.timeAt(scheduledUntil)));
      }

      scheduleAudio(now);

      const absBeat = Math.max(segmentStartBeat, clock.beatAt(now));

      if (!loopRef.current && absBeat >= (uiIteration + 1) * totalBeats) {
        setIsPlaying(false);
        setFinished(true);
        const total = Math.max(1, song.notes.length);
        const acc = audioStateRef.current.isListening
          ? Math.round((hitsRef.current / total) * 100)
          : 100;
        const summary = summarizeTiming(timingOffsetsRef.current);
        setTimingSummaryText(summary ? describeTimingSummary(summary) : null);
        // Praticar só um trecho não conta como concluir a lição
        if (!practicingSliceRef.current) onPracticeCompleted?.(acc, hitsRef.current * 100);
        return;
      }

      const iteration = Math.floor(absBeat / totalBeats);
      if (iteration > uiIteration) {
        uiIteration = iteration;
        lastTriggeredIdx = -1;
        setCurrentIndex(0);
        handleLapCompleted();
      }

      const currentBeat = absBeat - uiIteration * totalBeats;
      playheadBeatRef.current = currentBeat;
      lastWrittenBeat = currentBeat;

      // Atualiza a UI quando a nota de fato soa
      for (let i = lastTriggeredIdx + 1; i < song.notes.length; i++) {
        const n = song.notes[i];
        if (n.startBeat > currentBeat) break;
        lastTriggeredIdx = i;
        setCurrentIndex(i);
        setAutoPluck({
          stringIndex: n.stringIndex,
          fret: n.fret,
          midi: n.midi,
          tick: nowMs + i * 0.001,
        });

        if (audioStateRef.current.isListening) {
          // Avalia depois, numa janela em torno do tempo esperado + latência calibrada
          pendingEvals.push({ midi: n.midi, expected: clock.timeAt(uiIteration * totalBeats + n.startBeat) });
        } else {
          setValidationStatus('idle');
          setFeedbackMsg(
            `Reproduzindo: ${midiToNoteName(n.midi)} (Corda ${tuning.strings[n.stringIndex]?.shortName} • Casa ${n.fret})`
          );
        }
      }

      // Avaliação com compensação de latência
      if (pendingEvals.length > 0) {
        const latency = audioInputManager.getLatencySec();
        while (pendingEvals.length > 0 && now >= pendingEvals[0].expected + latency + EVAL_WINDOW_AFTER_SEC) {
          const ev = pendingEvals.shift()!;
          const center = ev.expected + latency;
          const match = audioInputManager.findMatch(ev.midi, center - EVAL_WINDOW_BEFORE_SEC, center + EVAL_WINDOW_AFTER_SEC, {
            octaveTolerant: octaveTolerantRef.current,
          });
          if (match) {
            const verdict = judgeTiming(match.time, ev.expected, latency);
            timingOffsetsRef.current.push(verdict.offsetSec);
            setHits((h) => h + 1);
            setValidationStatus('correct');
            setFeedbackMsg(`${midiToNoteName(ev.midi)} certa, ${formatTimingVerdict(verdict)}`);
          } else {
            lapMissesRef.current += 1;
            setValidationStatus('wrong');
            setFeedbackMsg(`Não ouvi ${midiToNoteName(ev.midi)} no tempo`);
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // Intentionally excludes speedMultiplier/loopOn/metronomeOn/playBackingNote (read via refs for live updates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isPlaying, song, tuning, onPracticeCompleted]);

  // Standalone Drum Looper for Free & Scales Jam Mode
  useEffect(() => {
    if (mode !== 'free' || !freeJamPlaying) return;

    const ctx = bassSynth.getContext();
    const clock = new BeatClock(0, ctx.currentTime + START_DELAY_SEC, freeBpmRef.current * freeSpeedRef.current);
    let scheduledUntil = 0;
    let lastBeat = -1;
    let raf = 0;

    const tick = () => {
      const now = ctx.currentTime;
      const targetBpm = freeBpmRef.current * freeSpeedRef.current;
      if (targetBpm !== clock.bpm) {
        clock.setBpm(targetBpm, Math.max(now, clock.timeAt(scheduledUntil)));
      }

      const horizon = clock.beatAt(now + SCHEDULE_AHEAD_SEC);
      if (horizon > scheduledUntil) {
        for (const step of gridIndicesInRange(scheduledUntil, horizon, 0.25)) {
          drumMachine.triggerStep(drumPatternRef.current, step, clock.timeAt(step * 0.25));
        }
        scheduledUntil = horizon;
      }

      const pat = DRUM_PATTERNS[drumPatternRef.current] ?? DRUM_PATTERNS['rock-pop'];
      const beatsInLoop = pat.totalSteps / 4;
      const intBeat = Math.floor(Math.max(0, clock.beatAt(now)));
      if (intBeat > lastBeat) {
        lastBeat = intBeat;
        setFreeBeatPulse(intBeat % Math.max(2, Math.round(beatsInLoop)));
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, freeJamPlaying]);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setCurrentIndex(0);
    setHits(0);
    setMistakes(0);
    setFinished(false);
    timingOffsetsRef.current = [];
    lapOffsetsStartRef.current = 0;
    lapMissesRef.current = 0;
    setLapCount(0);
    setTimingSummaryText(null);
    setAutoPluck(null);
    playheadBeatRef.current = 0;
    setValidationStatus('idle');
    setFeedbackMsg('Reiniciado! Toque a primeira nota destacada ou aperte o play.');
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (mode === 'free') return;
    if (finished) {
      setCurrentIndex(0);
      setHits(0);
      setMistakes(0);
      setFinished(false);
      timingOffsetsRef.current = [];
      lapOffsetsStartRef.current = 0;
      lapMissesRef.current = 0;
      setLapCount(0);
      setTimingSummaryText(null);
      playheadBeatRef.current = 0;
      setValidationStatus('idle');
      setIsPlaying(true);
      return;
    }
    setIsPlaying((p) => !p);
  }, [mode, finished]);

  // Spacebar toggles play/pause in Simulator
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === ' ' && mode !== 'free') {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handleTogglePlay]);

  const handleFretClick = (stringIndex: number, fret: number, midi: number) => {
    if (mode !== 'guided' || isPlaying || !currentNote || finished) return;

    if (midi === currentNote.midi && stringIndex === currentNote.stringIndex && fret === currentNote.fret) {
      setValidationStatus('correct');
      setFeedbackMsg(`Certo! ${midiToNoteName(midi)} na posição correta.`);
      setTimeout(() => {
        setValidationStatus('idle');
        advanceNote(true);
      }, 150);
    } else if (midi === currentNote.midi) {
      setValidationStatus('correct');
      setFeedbackMsg(
        `Nota certa (${midiToNoteName(midi)}), dica: tente também na Corda ${tuning.strings[currentNote.stringIndex]?.shortName} Casa ${currentNote.fret}.`
      );
      setTimeout(() => {
        setValidationStatus('idle');
        advanceNote(true);
      }, 180);
    } else {
      setMistakes((m) => m + 1);
      setValidationStatus('wrong');
      setFeedbackMsg(
        `Você clicou em ${midiToNoteName(midi)}. O alvo é ${midiToNoteName(currentNote.midi)} (Corda ${tuning.strings[currentNote.stringIndex]?.shortName}, Casa ${currentNote.fret}).`
      );
    }
  };

  const accuracy =
    hits + mistakes > 0 ? Math.round((hits / (hits + mistakes)) * 100) : 100;

  useEffect(() => {
    if (!onTelemetryChange) return;
    const noteLabel = currentNote
      ? `${midiToNoteName(currentNote.midi)} (Corda ${tuning.strings[currentNote.stringIndex]?.shortName} • Casa ${currentNote.fret})`
      : undefined;
    onTelemetryChange({
      hits,
      mistakes,
      accuracy,
      currentNoteLabel: noteLabel,
      lastFeedback: feedbackMsg,
    });
  }, [hits, mistakes, accuracy, currentNote, tuning, feedbackMsg, onTelemetryChange]);

  const controlClass = (on: boolean) =>
    `flex items-center justify-center gap-1.5 px-3 text-[13px] font-semibold ${
      on ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
    }`;

  const playbackControls = (
    <>
      <button
        type="button"
        onClick={() => setLoopOn((l) => !l)}
        aria-pressed={loopOn}
        title="Repetir exercício em loop contínuo"
        className={controlClass(loopOn)}
      >
        <Repeat className="h-4 w-4" />
        Loop
      </button>
      <button
        type="button"
        onClick={() => setMetronomeOn((m) => !m)}
        aria-pressed={metronomeOn}
        className={controlClass(metronomeOn)}
      >
        <Timer className="h-4 w-4" />
        Metrônomo
      </button>
      <button
        type="button"
        onClick={() => setPlayBackingNote((b) => !b)}
        aria-pressed={playBackingNote}
        className={controlClass(playBackingNote)}
      >
        {playBackingNote ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        Som guia
      </button>
      <div className="sm:ml-auto">
        <SpeedControl baseBpm={song.bpm} speed={speedMultiplier} onChange={setSpeedMultiplier} compact />
      </div>
    </>
  );

  const progressPct =
    song.notes.length > 0
      ? ((finished ? song.notes.length : Math.min(currentIndex, song.notes.length)) / song.notes.length) * 100
      : 0;

  return (
    <div className="space-y-3">
      {/* Cabeçalho do estudo */}
      <div className="flex flex-col gap-3 px-1 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold sm:text-2xl">{song.title}</h2>
          <p className="num mt-0.5 text-[13px] desk-muted">
            {song.source !== 'lesson' && song.artist ? `${song.artist} · ` : ''}
            {effectiveBpm} BPM{speedMultiplier !== 1 ? ` (original ${song.bpm})` : ''} · {song.timeSignature[0]}/
            {song.timeSignature[1]} · {song.notes.length} notas
          </p>
          {activeLessonMeta && (
            <p className="mt-1 max-w-[70ch] text-[13px] desk-muted">{activeLessonMeta.objective}</p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="desk-segment" role="group" aria-label="Modo de estudo">
            {(
              [
                { id: 'guided', label: 'Guiado' },
                { id: 'playalong', label: 'Tempo real' },
                { id: 'free', label: 'Livre' },
              ] as { id: PracticeMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mode === m.id}
                onClick={() => {
                  setIsPlaying(false);
                  setMode(m.id);
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenImporter}
            title="Abrir cifra, tablatura ou arquivo"
            aria-label="Abrir cifra, tablatura ou arquivo"
            className="desk-btn flex items-center justify-center"
          >
            <Music2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLaunchMinigame}
            title="Tocar esta música no Minigame"
            aria-label="Tocar esta música no Minigame"
            className="desk-btn flex items-center justify-center"
          >
            <Gamepad2 className="h-4 w-4" />
          </button>
          {onAskAI && (
            <ContextualAIButton
              onClick={() =>
                onAskAI(
                  `Estou praticando "${song.title}" (${song.bpm} BPM, ${tuning.shortLabel}) no Simulador com ${accuracy}% de precisão (${hits} acertos, ${mistakes} erros). ${
                    currentNote
                      ? `A nota atual é ${midiToPtNoteName(currentNote.midi)} na corda ${tuning.strings[currentNote.stringIndex]?.shortName} casa ${currentNote.fret}.`
                      : ''
                  } Me dê uma dica objetiva de técnica e digitação.`
                )
              }
              title="Perguntar ao Professor IA sobre este exercício"
            />
          )}
        </div>
      </div>

      {/* Braço do instrumento: o centro da tela */}
      <HandFretboard
        notes={mode === 'free' ? NO_NOTES : song.notes}
        currentIndex={currentIndex}
        isPlaying={isPlaying}
        secPerBeat={60 / (song.bpm * speedMultiplier)}
        tuning={tuning}
        orientation={orientation}
        showNoteNames={showNoteNames}
        maxFret={maxFret}
        scaleNotes={scaleNotes}
        targetPosition={
          currentNote && !finished
            ? {
                stringIndex: currentNote.stringIndex,
                fret: currentNote.fret,
                finger: currentNote.finger,
                technique: currentNote.technique,
              }
            : null
        }
        nextPosition={
          nextNote && !finished
            ? {
                stringIndex: nextNote.stringIndex,
                fret: nextNote.fret,
                finger: nextNote.finger,
              }
            : null
        }
        detectedMidi={audioState.pitch?.midi ?? null}
        validationStatus={validationStatus}
        externalPluck={autoPluck}
        onFretClick={handleFretClick}
      />

      {/* Note Sequence Ribbon (for Guided / Play-Along) */}
      {mode !== 'free' && song.notes.length > 0 && (
        <div className="desk-card p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs desk-muted">
            <span>
              Sequência de Notas ({Math.min(currentIndex + 1, song.notes.length)} / {song.notes.length})
            </span>
            {currentNote && (
              <span className="num font-semibold" style={{ color: 'var(--accent)' }}>
                Alvo: {midiToPtNoteName(currentNote.midi)} • Corda{' '}
                {tuning.strings[currentNote.stringIndex]?.shortName} • Casa {currentNote.fret} • Dedo{' '}
                {currentNote.finger === 0 ? 'Solta (0)' : currentNote.finger}
              </span>
            )}
          </div>
          <div ref={ribbonRef} className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
            {song.notes.map((n, idx) => {
              const isCurrent = idx === currentIndex && !finished;
              const isPast = idx < currentIndex || finished;
              const strName = tuning.strings[n.stringIndex]?.shortName ?? '?';
              return (
                <button
                  key={n.id}
                  type="button"
                  data-note-idx={idx}
                  onClick={() => {
                    setCurrentIndex(idx);
                    playheadBeatRef.current = n.startBeat;
                    setFinished(false);
                    setValidationStatus('idle');
                    bassSynth.playNote(n.midi, 0.65, 0.85, n.technique);
                    setAutoPluck({
                      stringIndex: n.stringIndex,
                      fret: n.fret,
                      midi: n.midi,
                      tick: performance.now(),
                    });
                  }}
                  className="flex min-w-[66px] shrink-0 flex-col items-center rounded-md border px-2 py-1.5 text-center transition-colors"
                  style={
                    isCurrent
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                        }
                      : isPast
                        ? {
                            backgroundColor: 'var(--success-soft)',
                            borderColor: 'var(--success)',
                            opacity: 0.78,
                          }
                        : {
                            backgroundColor: 'var(--surface-2)',
                            borderColor: 'var(--border)',
                          }
                  }
                >
                  <span
                    className="h-3.5 text-[12px] font-semibold truncate max-w-[60px]"
                    style={{ color: 'var(--accent)' }}
                  >
                    {n.chordLabel ?? ''}
                  </span>
                  <span className="num text-xs font-bold">{midiToNoteName(n.midi)}</span>
                  <span className="num text-[12px] desk-muted">
                    {strName}:{n.fret}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode !== 'free' && (
        <>
          <div className="desk-card flex flex-wrap items-center gap-2 p-3 sm:hidden">{playbackControls}</div>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {/* Trecho por compassos + treino progressivo */}
            <div className="desk-card p-4">
              <h3 className="mb-2.5 text-[14px] font-semibold">Praticar um trecho</h3>
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <span className="desk-muted">Trecho:</span>
                <label className="desk-muted" htmlFor="bar-from">compasso</label>
                <input
                  id="bar-from"
                  type="number"
                  min={1}
                  max={totalBars}
                  value={barFromInput}
                  onChange={(e) => setBarFromInput(Number(e.target.value) || 1)}
                  className="desk-input w-14 px-1.5 py-1"
                />
                <label className="desk-muted" htmlFor="bar-to">a</label>
                <input
                  id="bar-to"
                  type="number"
                  min={1}
                  max={totalBars}
                  value={barToInput}
                  onChange={(e) => setBarToInput(Number(e.target.value) || 1)}
                  className="desk-input w-14 px-1.5 py-1"
                />
                <span className="desk-dim">de {totalBars}</span>
                <button
                  type="button"
                  className="desk-btn px-2.5 py-1"
                  onClick={() => {
                    const from = Math.max(1, Math.min(barFromInput, totalBars));
                    const to = Math.max(from, Math.min(barToInput, totalBars));
                    setIsPlaying(false);
                    setBarRange({ from, to });
                    setLoopOn(true);
                  }}
                >
                  Praticar trecho
                </button>
                {barRange && (
                  <button
                    type="button"
                    className="desk-btn px-2.5 py-1 desk-muted"
                    onClick={() => {
                      setIsPlaying(false);
                      setBarRange(null);
                    }}
                  >
                    Música inteira
                  </button>
                )}
                <button
                  type="button"
                  title="Começa em 70% e sobe 5% a cada volta sem erro, até 100%"
                  className={`px-2.5 py-1 font-medium ${trainerOn ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'}`}
                  onClick={() => {
                    if (!trainerOn) {
                      setSpeedMultiplier(TRAINER_START_SPEED);
                      setLoopOn(true);
                    }
                    setTrainerOn((t) => !t);
                  }}
                >
                  Treino progressivo{trainerOn ? ` · ${Math.round(speedMultiplier * 100)}%` : ''}
                </button>
                {lapCount > 0 && <span className="desk-dim">Volta {lapCount + 1}</span>}
              </div>
              {timingSummaryText && (
                <p className="mt-2.5 text-[13px] desk-muted">Tempo: {timingSummaryText}</p>
              )}
            </div>

            <div className="desk-card p-4">
              <h3 className="mb-2.5 text-[14px] font-semibold">Bateria de apoio</h3>
              <DrumLoopControl
                enabled={drumsOn}
                onToggle={() => setDrumsOn((d) => !d)}
                patternId={drumPattern}
                onChangePattern={setDrumPattern}
                volume={drumVolume}
                onChangeVolume={handleChangeDrumVolume}
              />
              <p className="mt-2 text-[12px] desk-dim">Segue o BPM e a velocidade escolhidos no player.</p>
            </div>
          </div>
        </>
      )}

      {/* Scale & Arpeggio Explorer (decluttered; orientation/notes live in Ribbon) */}
      <div className="desk-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div>
            <h3 className="text-xs font-semibold">Explorador de Escalas, Modos &amp; Arpejos</h3>
            <p className="text-[12px] desk-muted">
              Sobrepõe notas da escala ou arpejo diretamente no braço do instrumento.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMaxFret((f) => (f === 15 ? 20 : 15))}
              className="desk-btn px-2.5 py-1 text-xs font-medium"
            >
              Trastes: 0–{maxFret}
            </button>

            <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={scaleEnabled}
                onChange={(e) => setScaleEnabled(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              Mostrar no braço
            </label>

            {onAskAI && activeScaleDef && (
              <ContextualAIButton
                onClick={() =>
                  onAskAI(
                    `Explique como usar a escala/arpejo "${activeScaleDef.ptName}" em ${PITCH_CLASS_LABELS.find((p) => p.pc === scaleRootPc)?.label ?? 'C'} (${activeScaleDef.intervalLabels.join(' - ')}) para criar linhas de contrabaixo e improvisar.`
                  )
                }
                title="Perguntar ao Professor IA sobre esta escala"
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[12px] desk-muted mb-1">Tônica (Root)</label>
            <select
              value={scaleRootPc}
              onChange={(e) => {
                setScaleRootPc(Number(e.target.value));
                setScaleEnabled(true);
              }}
              className="desk-input w-full px-2.5 py-1.5 text-xs"
            >
              {PITCH_CLASS_LABELS.map((item) => (
                <option key={item.pc} value={item.pc}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[12px] desk-muted mb-1">Escala / Modo / Arpejo</label>
            <select
              value={scaleId}
              onChange={(e) => {
                setScaleId(e.target.value);
                setScaleEnabled(true);
              }}
              className="desk-input w-full px-2.5 py-1.5 text-xs"
            >
              {SCALES_AND_ARPEGGIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.level}] {s.ptName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeScaleDef && (
          <div className="desk-card-muted mt-2.5 p-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="desk-muted">{activeScaleDef.description}</span>
            <span
              className="desk-card shrink-0 num text-[12px] px-2 py-0.5"
              style={{ color: 'var(--accent)' }}
            >
              {activeScaleDef.intervalLabels.join(' - ')}
            </span>
          </div>
        )}
      </div>

      {/* Player fixo no rodapé da área de estudo */}
      {mode !== 'free' ? (
        <div className="player-dock sticky bottom-0 z-30 overflow-hidden">
          <div className="h-1" style={{ backgroundColor: 'var(--border)' }}>
            <div className="h-full" style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }} />
          </div>
          <div className="space-y-2.5 p-3">
            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <button
                type="button"
                onClick={handleReset}
                title="Reiniciar"
                aria-label="Reiniciar"
                className="desk-btn flex items-center justify-center desk-muted"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentIndex((i) => Math.max(0, i - 1));
                }}
                title="Nota anterior"
                aria-label="Nota anterior"
                className="desk-btn flex items-center justify-center desk-muted"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                title={isPlaying ? 'Pausar' : finished ? 'Tocar de novo' : 'Reproduzir'}
                aria-label={isPlaying ? 'Pausar' : finished ? 'Tocar de novo' : 'Reproduzir'}
                className="play-btn"
              >
                {isPlaying ? (
                  <Pause className="h-6 w-6" fill="currentColor" strokeWidth={0} />
                ) : (
                  <Play className="ml-0.5 h-6 w-6" fill="currentColor" />
                )}
              </button>
              {mode === 'guided' && !isPlaying && currentNote && !finished && (
                <button
                  type="button"
                  onClick={() => bassSynth.playNote(currentNote.midi, 0.8, 0.85, currentNote.technique)}
                  title="Ouvir a nota alvo"
                  aria-label="Ouvir a nota alvo"
                  className="desk-btn flex items-center justify-center desk-muted"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              )}

              <div className="order-last flex min-w-0 basis-full items-center gap-2 px-1 sm:order-none sm:flex-1 sm:basis-0 sm:px-2" aria-live="polite">
                {validationStatus === 'correct' ? (
                  <CheckCircle2 className="hidden h-5 w-5 shrink-0 sm:block" style={{ color: 'var(--success)' }} />
                ) : validationStatus === 'wrong' ? (
                  <XCircle className="hidden h-5 w-5 shrink-0 sm:block" style={{ color: 'var(--danger)' }} />
                ) : null}
                <span
                  className="line-clamp-2 text-[13px] font-medium leading-snug"
                  style={
                    validationStatus === 'correct'
                      ? { color: 'var(--success)' }
                      : validationStatus === 'wrong'
                        ? { color: 'var(--danger)' }
                        : undefined
                  }
                >
                  {finished
                    ? `Estudo concluído! Precisão final: ${accuracy}% (${hits} acertos, ${mistakes} erros).`
                    : feedbackMsg}
                </span>
              </div>

              <div className="num ml-auto shrink-0 text-right leading-tight">
                <p className="text-lg font-bold">{accuracy}%</p>
                <p className="text-[12px] desk-muted">
                  {hits} certas, {mistakes} erros
                </p>
              </div>
            </div>
            <div className="hidden flex-wrap items-center gap-2 sm:flex">{playbackControls}</div>
          </div>
        </div>
      ) : (
        <div className="player-dock z-30 flex flex-wrap items-center gap-3 p-3 sm:sticky sm:bottom-0">
          <button
            type="button"
            onClick={() => setFreeJamPlaying((p) => !p)}
            title={freeJamPlaying ? 'Parar bateria' : 'Tocar bateria'}
            aria-label={freeJamPlaying ? 'Parar bateria' : 'Tocar bateria'}
            className="play-btn"
          >
            {freeJamPlaying ? (
              <Pause className="h-6 w-6" fill="currentColor" strokeWidth={0} />
            ) : (
              <Play className="ml-0.5 h-6 w-6" fill="currentColor" />
            )}
          </button>
          <DrumLoopControl
            enabled
            onToggle={() => setFreeJamPlaying((p) => !p)}
            patternId={drumPattern}
            onChangePattern={(id) => {
              setDrumPattern(id);
              setFreeBpm(DRUM_PATTERNS[id].defaultBpm);
            }}
            volume={drumVolume}
            onChangeVolume={handleChangeDrumVolume}
          />

          <label className="desk-card-muted flex items-center gap-1.5 px-2.5 py-1 text-xs">
            <span className="desk-muted">BPM</span>
            <input
              type="number"
              min={50}
              max={180}
              value={freeBpm}
              onChange={(e) =>
                setFreeBpm(Math.max(50, Math.min(180, Number(e.target.value) || 96)))
              }
              className="w-12 bg-transparent num font-semibold outline-none"
              style={{ color: 'var(--accent)' }}
            />
          </label>

          <div className="flex items-center gap-1.5 px-1">
            {[0, 1, 2, 3].map((dot) => (
              <span
                key={dot}
                className="h-2.5 w-2.5 rounded-full transition-transform"
                style={{
                  backgroundColor:
                    freeJamPlaying && freeBeatPulse % 4 === dot
                      ? dot === 0
                        ? 'var(--accent)'
                        : 'var(--success)'
                      : 'var(--border)',
                  transform:
                    freeJamPlaying && freeBeatPulse % 4 === dot ? 'scale(1.2)' : 'scale(1)',
                }}
              />
            ))}
          </div>
          <SpeedControl baseBpm={freeBpm} speed={freeSpeed} onChange={setFreeSpeed} compact />
        </div>
      )}
    </div>
  );
};
