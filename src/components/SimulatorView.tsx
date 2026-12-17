import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  FlipVertical,
  Gamepad2,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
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
import { AudioInputState, isPitchMatch } from '../audio/pitchDetector';
import { getScaleById, mapScaleToFretboard, SCALES_AND_ARPEGGIOS } from '../music/scales';
import { midiToNoteName, midiToPtNoteName, PITCH_CLASS_LABELS } from '../music/tuning';
import { BassTuning, PlayableSong } from '../music/types';
import { DrumLoopControl } from './DrumLoopControl';
import { Fretboard } from './Fretboard';
import { SpeedControl } from './SpeedControl';

type PracticeMode = 'guided' | 'playalong' | 'free';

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
}

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  song,
  tuning,
  orientation,
  onToggleOrientation,
  showNoteNames,
  onToggleShowNoteNames,
  audioState,
  octaveTolerant,
  activeLessonMeta,
  onLaunchMinigame,
  onOpenImporter,
  onPracticeCompleted,
  onTelemetryChange,
}) => {
  const [mode, setMode] = useState<PracticeMode>('guided');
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
    'Toque a nota destacada no seu baixo, clique no braço ou aperte Reproduzir.'
  );
  const [hits, setHits] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [finished, setFinished] = useState(false);

  // Live refs so playback never suffers from stale closures & speed changes mid-song seamlessly
  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;
  const loopRef = useRef(loopOn);
  loopRef.current = loopOn;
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
    setAutoPluck(null);
    setDrumPattern(recommendDrumPatternForSong(song));
    playheadBeatRef.current = 0;
    setValidationStatus('idle');
    setFeedbackMsg('Toque a nota destacada no seu baixo, clique no braço ou aperte Reproduzir.');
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
          onPracticeCompleted?.(acc, (hitsRef.current + 1) * 100);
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

  // Automatic beat-based playback scheduler (works in BOTH Guided and Play-Along modes)
  useEffect(() => {
    if (mode === 'free' || !isPlaying || song.notes.length === 0) return;

    const totalBeats = Math.max(
      4,
      song.notes[song.notes.length - 1].startBeat + song.notes[song.notes.length - 1].durationBeats + 0.5
    );

    const startBeat = song.notes[currentIndex]?.startBeat ?? 0;
    playheadBeatRef.current = startBeat;
    let lastTriggeredIdx = currentIndex - 1;
    let lastMetronomeBeat = Math.floor(startBeat) - 1;
    let lastDrumStep = Math.floor(startBeat * 4) - 1;
    let lastFrameMs = performance.now();
    let raf = 0;

    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const curBpm = song.bpm * speedRef.current;
      playheadBeatRef.current += dtSec * (curBpm / 60);
      const currentBeat = playheadBeatRef.current;

      // Metronome click on integer beats
      const intBeat = Math.floor(currentBeat);
      if (metronomeRef.current && intBeat > lastMetronomeBeat) {
        lastMetronomeBeat = intBeat;
        const beatInBar = intBeat % (song.timeSignature[0] || 4);
        bassSynth.playMetronomeClick(beatInBar === 0);
      }

      // 16th-note drum machine loop
      const drumStep = Math.floor(currentBeat * 4);
      if (drumsRef.current && drumStep > lastDrumStep) {
        lastDrumStep = drumStep;
        drumMachine.triggerStep(drumPatternRef.current, drumStep);
      }

      // Trigger notes as playhead crosses startBeat
      for (let i = lastTriggeredIdx + 1; i < song.notes.length; i++) {
        const n = song.notes[i];
        if (n.startBeat <= currentBeat) {
          lastTriggeredIdx = i;
          setCurrentIndex(i);
          setAutoPluck({
            stringIndex: n.stringIndex,
            fret: n.fret,
            midi: n.midi,
            tick: nowMs + i * 0.001,
          });

          if (playBackingRef.current) {
            const durSec = Math.max(0.12, n.durationBeats * (60 / curBpm));
            bassSynth.playNote(n.midi, durSec, 0.8, n.technique ?? 'normal');
          }

          // Live mic feedback while playing along
          const liveAudio = audioStateRef.current;
          if (liveAudio.isListening && liveAudio.pitch) {
            if (isPitchMatch(liveAudio.pitch, n.midi, { octaveTolerant: octaveTolerantRef.current })) {
              setHits((h) => h + 1);
              setValidationStatus('correct');
              setFeedbackMsg(`No tempo! ${midiToNoteName(n.midi)} correta`);
            } else {
              setValidationStatus('idle');
            }
          } else {
            setValidationStatus('idle');
            setFeedbackMsg(
              `Reproduzindo: ${midiToNoteName(n.midi)} (Corda ${tuning.strings[n.stringIndex]?.shortName} • Casa ${n.fret})`
            );
          }
        } else {
          break;
        }
      }

      if (currentBeat >= totalBeats) {
        if (loopRef.current) {
          playheadBeatRef.current = 0;
          lastTriggeredIdx = -1;
          lastMetronomeBeat = -1;
          lastDrumStep = -1;
          setCurrentIndex(0);
        } else {
          setIsPlaying(false);
          setFinished(true);
          const total = Math.max(1, song.notes.length);
          const acc = audioStateRef.current.isListening
            ? Math.round((hitsRef.current / total) * 100)
            : 100;
          onPracticeCompleted?.(acc, hitsRef.current * 100);
          return;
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

    let beatPos = 0;
    let lastStep = -1;
    let lastBeat = -1;
    let lastMs = performance.now();
    let raf = 0;

    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const curBpm = freeBpmRef.current * freeSpeedRef.current;
      beatPos += dtSec * (curBpm / 60);

      const pat = DRUM_PATTERNS[drumPatternRef.current] ?? DRUM_PATTERNS['rock-pop'];
      const beatsInLoop = pat.totalSteps / 4;
      const intBeat = Math.floor(beatPos);
      if (intBeat > lastBeat) {
        lastBeat = intBeat;
        setFreeBeatPulse(intBeat % Math.max(2, Math.round(beatsInLoop)));
      }

      const stepInt = Math.floor(beatPos * 4);
      if (stepInt > lastStep) {
        lastStep = stepInt;
        drumMachine.triggerStep(drumPatternRef.current, stepInt);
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
    setAutoPluck(null);
    playheadBeatRef.current = 0;
    setValidationStatus('idle');
    setFeedbackMsg('Reiniciado! Toque a primeira nota destacada ou aperte Reproduzir.');
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (mode === 'free') return;
    if (finished) {
      setCurrentIndex(0);
      setHits(0);
      setMistakes(0);
      setFinished(false);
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

  return (
    <div className="space-y-4">
      {/* Top Practice Header Card */}
      <div className="rounded-2xl border border-stone-800 bg-stone-900/70 p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                {song.source === 'lesson'
                  ? 'Lição Acadêmica'
                  : song.source === 'cifra'
                    ? 'Cifra Importada'
                    : song.source === 'tab'
                      ? 'Tablatura'
                      : song.source === 'file'
                        ? 'Arquivo MIDI/GP'
                        : 'Estudo'}
              </span>
              <span className="font-mono text-xs text-stone-400">
                {song.notes.length} notas • {effectiveBpm} BPM
                {speedMultiplier !== 1 ? ` (orig. ${song.bpm})` : ''} • {song.timeSignature[0]}/
                {song.timeSignature[1]}
              </span>
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-stone-100">{song.title}</h2>
            {activeLessonMeta ? (
              <p className="text-xs text-stone-400 mt-0.5">{activeLessonMeta.objective}</p>
            ) : (
              song.artist && <p className="text-xs text-stone-400 mt-0.5">{song.artist}</p>
            )}
          </div>

          {/* Mode Tabs & Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-stone-700 bg-stone-950 p-1">
              {(
                [
                  { id: 'guided', label: 'Guiado (Espera Nota)' },
                  { id: 'playalong', label: 'Tempo Real' },
                  { id: 'free', label: 'Livre & Escalas' },
                ] as { id: PracticeMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setMode(m.id);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    mode === m.id
                      ? 'bg-amber-500 text-stone-950 font-semibold'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenImporter}
              className="flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-800 px-3 py-2 text-xs font-medium text-stone-200 hover:bg-stone-700 cursor-pointer"
            >
              <Music2 className="h-3.5 w-3.5 text-amber-400" />
              Trocar / Cifra
            </button>

            <button
              type="button"
              onClick={onLaunchMinigame}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2 text-xs font-bold text-stone-950 shadow-md shadow-amber-500/20 hover:brightness-110 cursor-pointer"
            >
              <Gamepad2 className="h-4 w-4" />
              Jogar no Minigame
            </button>
          </div>
        </div>

        {/* Always-Visible Playback Transport, Speed Control & Live Feedback */}
        {mode !== 'free' && (
          <div className="mt-4 space-y-3 border-t border-stone-800 pt-3">
            {/* Transport + Speed Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-md transition-all cursor-pointer ${
                    isPlaying
                      ? 'bg-amber-400 text-stone-950 hover:bg-amber-300 shadow-amber-500/20'
                      : 'bg-emerald-500 text-stone-950 hover:bg-emerald-400 shadow-emerald-500/20'
                  }`}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlaying ? 'Pausar' : finished ? 'Tocar de Novo' : 'Reproduzir (Auto)'}
                </button>

                <button
                  type="button"
                  onClick={() => setLoopOn((l) => !l)}
                  title="Repetir exercício em loop contínuo"
                  className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                    loopOn
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                      : 'border-stone-700 bg-stone-950 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  Loop
                </button>

                <button
                  type="button"
                  onClick={() => setMetronomeOn((m) => !m)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                    metronomeOn
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-stone-700 bg-stone-950 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Metrônomo
                </button>

                <button
                  type="button"
                  onClick={() => setPlayBackingNote((b) => !b)}
                  className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                    playBackingNote
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                      : 'border-stone-700 bg-stone-950 text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {playBackingNote ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                  Som Guia
                </button>

                {mode === 'guided' && !isPlaying && currentNote && !finished && (
                  <button
                    type="button"
                    onClick={() => bassSynth.playNote(currentNote.midi, 0.8, 0.85, currentNote.technique)}
                    className="flex items-center gap-1 rounded-xl border border-stone-700 bg-stone-800 px-2.5 py-2 text-xs font-medium text-stone-200 hover:bg-stone-700 cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                    Ouvir Nota Alvo
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentIndex((i) => Math.max(0, i - 1));
                  }}
                  title="Nota anterior"
                  className="rounded-xl border border-stone-700 bg-stone-950 p-2 text-stone-300 hover:bg-stone-800 cursor-pointer"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  className="flex items-center gap-1 rounded-xl border border-stone-700 bg-stone-950 px-2.5 py-2 text-xs text-stone-300 hover:bg-stone-800 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reiniciar
                </button>
              </div>

              {/* Unified Playback Speed Control */}
              <SpeedControl
                baseBpm={song.bpm}
                speed={speedMultiplier}
                onChange={setSpeedMultiplier}
                compact
              />
            </div>

            {/* Drum Loop Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <DrumLoopControl
                enabled={drumsOn}
                onToggle={() => setDrumsOn((d) => !d)}
                patternId={drumPattern}
                onChangePattern={setDrumPattern}
                volume={drumVolume}
                onChangeVolume={handleChangeDrumVolume}
              />
              <span className="text-[11px] text-stone-400">
                Ritmo sincronizado automaticamente com o BPM e o Controle de Velocidade.
              </span>
            </div>

            {/* Feedback & Accuracy Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-800/80 bg-stone-950/60 px-3 py-2">
              <div className="flex items-center gap-2.5">
                {validationStatus === 'correct' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : validationStatus === 'wrong' ? (
                  <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                ) : (
                  <Compass className="h-4 w-4 shrink-0 text-amber-400" />
                )}
                <span
                  className={`text-xs sm:text-sm font-medium ${
                    validationStatus === 'correct'
                      ? 'text-emerald-300'
                      : validationStatus === 'wrong'
                        ? 'text-rose-300'
                        : 'text-stone-200'
                  }`}
                >
                  {finished
                    ? `Estudo concluído! Precisão final: ${accuracy}% (${hits} acertos, ${mistakes} erros).`
                    : feedbackMsg}
                </span>
              </div>

              <div className="rounded-lg bg-stone-900 border border-stone-800 px-2.5 py-1 font-mono text-xs">
                <span className="text-emerald-400 font-bold">{hits}</span>
                <span className="text-stone-500"> / </span>
                <span className="text-rose-400">{mistakes} err</span>
                <span className="text-stone-400 ml-2">({accuracy}%)</span>
              </div>
            </div>
          </div>
        )}

        {/* Standalone Drum Looper in Free & Scales Mode */}
        {mode === 'free' && (
          <div className="mt-4 space-y-3 border-t border-stone-800 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFreeJamPlaying((p) => !p)}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shadow-md cursor-pointer ${
                    freeJamPlaying
                      ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                      : 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                  }`}
                >
                  {freeJamPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {freeJamPlaying ? 'Parar Bateria' : 'Tocar Loop de Bateria'}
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

                <label className="flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-xs">
                  <span className="text-stone-400">BPM Base</span>
                  <input
                    type="number"
                    min={50}
                    max={180}
                    value={freeBpm}
                    onChange={(e) =>
                      setFreeBpm(Math.max(50, Math.min(180, Number(e.target.value) || 96)))
                    }
                    className="w-12 bg-transparent font-mono font-bold text-amber-300 outline-none"
                  />
                </label>

                <div className="flex items-center gap-1.5 px-2">
                  {[0, 1, 2, 3].map((dot) => (
                    <span
                      key={dot}
                      className={`h-2.5 w-2.5 rounded-full transition-transform ${
                        freeJamPlaying && freeBeatPulse % 4 === dot
                          ? dot === 0
                            ? 'bg-amber-400 scale-125'
                            : 'bg-emerald-400 scale-110'
                          : 'bg-stone-800'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <SpeedControl
                baseBpm={freeBpm}
                speed={freeSpeed}
                onChange={setFreeSpeed}
                compact
              />
            </div>
            <p className="text-[11px] text-stone-400">
              Escolha uma escala ou arpejo abaixo, solte o loop de bateria e pratique criação de grooves em
              tempo real no braço!
            </p>
          </div>
        )}
      </div>

      {/* Note Sequence Ribbon (for Guided / Play-Along) */}
      {mode !== 'free' && song.notes.length > 0 && (
        <div className="rounded-2xl border border-stone-800 bg-stone-900/50 p-3">
          <div className="mb-2 flex items-center justify-between text-xs text-stone-400">
            <span>
              Sequência de Notas ({Math.min(currentIndex + 1, song.notes.length)} / {song.notes.length})
            </span>
            {currentNote && (
              <span className="font-mono text-amber-300 font-semibold">
                Alvo: {midiToPtNoteName(currentNote.midi)} • Corda{' '}
                {tuning.strings[currentNote.stringIndex]?.shortName} • Casa {currentNote.fret} • Dedo{' '}
                {currentNote.finger === 0 ? 'Solta (0)' : currentNote.finger}
              </span>
            )}
          </div>
          <div ref={ribbonRef} className="flex items-stretch gap-2 overflow-x-auto pb-1.5">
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
                  className={`flex min-w-[74px] shrink-0 flex-col items-center rounded-xl border px-2.5 py-2 text-center transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-amber-400 bg-amber-500/20 shadow-md shadow-amber-500/10 scale-[1.03]'
                      : isPast
                        ? 'border-emerald-500/25 bg-emerald-500/5 opacity-70'
                        : 'border-stone-800 bg-stone-950/80 hover:border-stone-600'
                  }`}
                >
                  <span className="h-4 text-[10px] font-bold text-amber-400 truncate max-w-[68px]">
                    {n.chordLabel ?? ''}
                  </span>
                  <span className="font-mono text-sm font-extrabold text-stone-100">
                    {midiToNoteName(n.midi)}
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] text-stone-400">
                    {strName}:{n.fret}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Bass Fretboard */}
      <Fretboard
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

      {/* Bottom Controls: Fretboard View & Scale/Arpeggio Academic Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-stone-800 bg-stone-900/60 p-4 flex flex-col justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-400">
              Visualização do Braço
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onToggleOrientation}
                className="flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-800 cursor-pointer"
              >
                <FlipVertical className="h-3.5 w-3.5 text-amber-400" />
                {orientation === 'tab' ? 'Visão Tablatura (Agudo ↑)' : 'Visão Músico POV (Grave ↑)'}
              </button>

              <button
                type="button"
                onClick={onToggleShowNoteNames}
                className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-800 cursor-pointer"
              >
                {showNoteNames ? 'Rótulo: Notas (C, D, E)' : 'Rótulo: Casas / Graus'}
              </button>

              <button
                type="button"
                onClick={() => setMaxFret((f) => (f === 15 ? 20 : 15))}
                className="rounded-lg border border-stone-700 bg-stone-950 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-800 cursor-pointer"
              >
                Trastes: 0–{maxFret}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-stone-400 leading-relaxed">
            Dica: Clique em <strong>Reproduzir (Auto)</strong> para o simulador tocar e vibrar as cordas
            no andamento escolhido (ou aperte <kbd className="rounded bg-stone-800 px-1 text-stone-200">Espaço</kbd>).
          </p>
        </div>

        {/* Scale & Arpeggio Explorer */}
        <div className="lg:col-span-2 rounded-2xl border border-stone-800 bg-stone-900/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Explorador Acadêmico de Escalas, Modos &amp; Arpejos
              </h3>
              <p className="text-xs text-stone-400">
                Visualize qualquer escala ou arpejo no braço inteiro para improvisar e estudar
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-stone-200 cursor-pointer">
              <input
                type="checkbox"
                checked={scaleEnabled}
                onChange={(e) => setScaleEnabled(e.target.checked)}
                className="accent-amber-500"
              />
              Mostrar no braço
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-stone-400 mb-1">Tônica (Root)</label>
              <select
                value={scaleRootPc}
                onChange={(e) => {
                  setScaleRootPc(Number(e.target.value));
                  setScaleEnabled(true);
                }}
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
              >
                {PITCH_CLASS_LABELS.map((item) => (
                  <option key={item.pc} value={item.pc}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] text-stone-400 mb-1">Escala / Modo / Arpejo</label>
              <select
                value={scaleId}
                onChange={(e) => {
                  setScaleId(e.target.value);
                  setScaleEnabled(true);
                }}
                className="w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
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
            <div className="mt-3 rounded-xl border border-stone-800 bg-stone-950/75 p-2.5 text-xs text-stone-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>{activeScaleDef.description}</span>
              <span className="shrink-0 font-mono text-[11px] text-amber-300 bg-amber-500/10 px-2 py-1 rounded-md border border-amber-500/20">
                {activeScaleDef.intervalLabels.join(' - ')}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
