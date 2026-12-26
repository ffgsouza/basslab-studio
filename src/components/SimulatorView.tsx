import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clapperboard,
  Gamepad2,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  Square,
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
import {
  answers,
  evaluationWindow,
  isNewAttack,
  JUDGE_DELAY_SEC,
  judgeableDuration,
  judgePlayed,
  NoteJudgement,
} from '../audio/evaluation';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import { MAX_RECORDING_SEC } from '../audio/recorder';
import { describeTimingSummary, formatTimingVerdict, summarizeTiming } from '../audio/timing';
import {
  BeatClock,
  gridIndicesInRange,
  itemsStartingInRange,
  SCHEDULE_AHEAD_SEC,
  splitLoopRange,
  START_DELAY_SEC,
} from '../audio/transport';
import { usePauseForVoice } from '../audio/voiceFocus';
import { getScaleById, mapScaleToFretboard, SCALES_AND_ARPEGGIOS } from '../music/scales';
import { midiToNoteName, midiToPtNoteName, PITCH_CLASS_LABELS } from '../music/tuning';
import { countBars, loopLengthBeats, sliceSongToBars } from '../music/practice';
import { BassTuning, PlayableSong, SongNote } from '../music/types';
import { Take, TakeBuilder } from '../takes/take';
import { DrumLoopControl } from './DrumLoopControl';
import { ContextualAIButton } from './ContextualAIButton';
import { HandFretboard } from './hands/HandFretboard';
import { HelpButton } from './HelpButton';
import { IsolatedInputToggle } from './IsolatedInputToggle';
import { SplitPane } from './layout/SplitPane';
import { SpeedControl } from './SpeedControl';
import { TakeReview } from './TakeReview';

type PracticeMode = 'guided' | 'playalong' | 'free';

const NO_NOTES: SongNote[] = [];

/** Sobra gravada depois da última nota, para o som não acabar cortado. */
const RECORD_TAIL_SEC = 0.6;
/** Depois de o app tocar uma nota sem fone, o microfone ainda a ouve por este tempo. */
const OWN_SOUND_SEC = 1.2;
/** No modo guiado, quanto uma altura precisa durar para ser acusada como nota errada. */
const WRONG_HOLD_SEC = 0.1;

/** Sobrevive à troca de aba, que desmonta o Simulador. */
let lastTake: Take | null = null;

function describeJudgement(midi: number, j: NoteJudgement): string {
  const name = midiToNoteName(midi);
  switch (j.result) {
    case 'hit':
      return `${name} certa${j.timing ? `, ${formatTimingVerdict(j.timing)}` : ''}`;
    case 'wrong':
      return `Era ${name}, você tocou ${midiToNoteName(j.played!.midi)}`;
    case 'held':
      return `${name} já soava: faltou atacar de novo`;
    case 'missed':
      return `Não ouvi ${name} no tempo`;
  }
}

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
  /** Fone ou cabo: o microfone não ouve o que o app toca. */
  isolatedInput: boolean;
  onChangeIsolatedInput: (value: boolean) => void;
  latencyCalibrated: boolean;
  activeLessonMeta?: {
    title: string;
    objective: string;
    scaleOverlay?: { rootPc: number; scaleId: string };
  } | null;
  onLaunchMinigame: () => void;
  onOpenVideoLesson: () => void;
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
  isolatedInput,
  onChangeIsolatedInput,
  latencyCalibrated,
  activeLessonMeta,
  onLaunchMinigame,
  onOpenVideoLesson,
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
  /** Modo guiado: só ataques depois deste instante (relógio do áudio) contam. */
  const listenFromRef = useRef(0);
  const advancingRef = useRef(false);

  const isolatedInputRef = useRef(isolatedInput);
  isolatedInputRef.current = isolatedInput;
  /** Gravação em andamento; o efeito do transporte a encerra ao parar. */
  const builderRef = useRef<TakeBuilder | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [take, setTakeState] = useState<Take | null>(() => lastTake);
  const setTake = useCallback((t: Take | null) => {
    lastTake = t;
    setTakeState(t);
  }, []);
  const reviewListeningRef = useRef(false);
  const reviewRef = useRef<HTMLDivElement | null>(null);

  const ignoreOwnSound = useCallback((sec = OWN_SOUND_SEC) => {
    if (!isolatedInputRef.current) listenFromRef.current = bassSynth.getContext().currentTime + sec;
  }, []);
  const handleReviewListening = useCallback(
    (listening: boolean) => {
      reviewListeningRef.current = listening;
      ignoreOwnSound();
    },
    [ignoreOwnSound]
  );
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
      // Só a fita anda: scrollIntoView rolaria também a tela e tiraria o braço de vista
      const strip = container.getBoundingClientRect();
      const note = activeEl.getBoundingClientRect();
      const offset = note.left + note.width / 2 - (strip.left + strip.width / 2);
      container.scrollBy({ left: offset, behavior: 'smooth' });
    }
  }, [currentIndex]);

  // Guiado, parado: espera um ataque novo da nota certa, com altura estável
  useEffect(() => {
    if (mode !== 'guided' || isPlaying || finished || !currentNote || !audioState.isListening) return;
    if (advancingRef.current || reviewListeningRef.current) return;
    const now = audioInputManager.getContextTime();
    // Só o último segundo: antes disso o começo do trecho lido pareceria um ataque
    const played = audioInputManager
      .getPlayedNotes(now - 1)
      .find((n) => n.time > now - 1 && isNewAttack(n, listenFromRef.current));
    if (!played) return;
    const correct = answers(played, currentNote.midi, { octaveTolerant });
    // O ataque pode começar com um harmônico: espera firmar antes de acusar erro
    if (!correct && played.end - played.time < WRONG_HOLD_SEC && now - played.end < 0.2) return;
    listenFromRef.current = played.time;

    if (correct) {
      setValidationStatus('correct');
      setFeedbackMsg(`Certo! ${midiToNoteName(currentNote.midi)} reconhecida`);
      advancingRef.current = true;
      window.setTimeout(() => {
        advancingRef.current = false;
        setValidationStatus('idle');
        advanceNote(true);
      }, 170);
    } else if (!played.octaveJump) {
      setMistakes((m) => m + 1);
      setValidationStatus('wrong');
      setFeedbackMsg(
        `Nota errada: você tocou ${midiToNoteName(played.midi)}, esperado ${midiToNoteName(currentNote.midi)} (Corda ${tuning.strings[currentNote.stringIndex]?.shortName} • Casa ${currentNote.fret})`
      );
    }
  }, [
    audioState,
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

  const finishRecording = useCallback(
    async (builder: TakeBuilder) => {
      if (builderRef.current === builder) builderRef.current = null;
      setIsRecording(false);
      const result = await audioInputManager.stopRecording();
      const next = result && builder.build(result.audio, result.frames);
      if (!next) {
        setFeedbackMsg('Gravação curta demais para comparar. Toque ao menos uma nota do exercício.');
        return;
      }
      setTake(next);
      // Sem calibração o fim da gravação julga de novo: o placar mostra o mesmo resultado
      setHits(next.hits);
      setMistakes(next.judged - next.hits);
      requestAnimationFrame(() => reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    },
    [setTake]
  );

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
    let pendingEvals: Array<{
      midi: number;
      expected: number;
      durSec: number;
      iteration: number;
      record: ((j: NoteJudgement) => void) | null;
    }> = [];
    /** Último ataque já usado como resposta: ele não vale para a nota seguinte. */
    let usedAttack = -Infinity;
    /** Volta encerrada que ainda espera o veredito das últimas notas. */
    let closingLap: number | null = null;
    /** A música acabou; falta julgar as últimas notas e gravar a sobra. */
    let endingAt: number | null = null;
    const recordingStart = ctx.currentTime;
    const builder = builderRef.current;

    const restartAt = (beat: number, countIn = 0) => {
      clock = new BeatClock(beat - countIn, ctx.currentTime + START_DELAY_SEC, song.bpm * speedRef.current);
      segmentStartBeat = beat;
      scheduledUntil = beat - countIn;
      endingAt = null;
      closingLap = null;
      uiIteration = 0;
      const firstIdx = song.notes.findIndex((n) => n.startBeat >= beat);
      lastTriggeredIdx = (firstIdx === -1 ? song.notes.length : firstIdx) - 1;
      pendingEvals = [];
      playheadBeatRef.current = beat;
      lastWrittenBeat = beat;
    };

    // Quem toca junto precisa de um compasso de contagem para entrar no tempo da primeira nota
    const listeningAtStart = audioStateRef.current.isListening;
    restartAt(song.notes[currentIndex]?.startBeat ?? 0, listeningAtStart ? tsNum : 0);
    if (listeningAtStart) {
      setValidationStatus('idle');
      setFeedbackMsg('Contagem de um compasso. Entre junto na primeira nota.');
    }

    const click = (beat: number, time: number) => {
      const accent = ((beat % tsNum) + tsNum) % tsNum === 0;
      bassSynth.playMetronomeClick(accent, time);
      builder?.addClick(time, accent);
    };

    const scheduleAudio = (now: number) => {
      const horizon = clock.beatAt(now + SCHEDULE_AHEAD_SEC);
      const cap = loopRef.current ? Infinity : (uiIteration + 1) * totalBeats;
      const to = Math.min(horizon, cap);
      if (to <= scheduledUntil) return;
      const secPerBeat = 60 / clock.bpm;
      // Sem fone, guia e bateria entrariam no microfone e contariam como notas suas
      const quiet = audioStateRef.current.isListening && !isolatedInputRef.current;

      for (const b of gridIndicesInRange(scheduledUntil, Math.min(to, segmentStartBeat), 1)) click(b, clock.timeAt(b));

      for (const seg of splitLoopRange(Math.max(scheduledUntil, segmentStartBeat), to, totalBeats)) {
        const base = seg.iteration * totalBeats;
        if (metronomeRef.current) {
          for (const b of gridIndicesInRange(seg.from, seg.to, 1)) {
            click(b, clock.timeAt(base + b));
          }
        }
        if (drumsRef.current && !quiet) {
          for (const step of gridIndicesInRange(seg.from, seg.to, 0.25)) {
            drumMachine.triggerStep(drumPatternRef.current, step, clock.timeAt(base + step * 0.25));
          }
        }
        if (playBackingRef.current && !quiet) {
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

      const inCountIn = clock.beatAt(now) < segmentStartBeat;
      const absBeat = Math.max(segmentStartBeat, clock.beatAt(now));

      if (endingAt === null && !loopRef.current && absBeat >= (uiIteration + 1) * totalBeats) endingAt = now;
      if (endingAt !== null && pendingEvals.length === 0 && now >= endingAt + (builder ? RECORD_TAIL_SEC : 0)) {
        setIsPlaying(false);
        setFinished(true);
        // Começar no meio da música não dá 100% com meia dúzia de notas: o total é o da música
        const secPerBeat = 60 / clock.bpm;
        const judgeable = song.notes.filter((_, i) => judgeableDuration(song.notes, i, secPerBeat) !== null).length;
        const total = Math.max(1, judgeable, hitsRef.current + mistakesRef.current);
        const acc = audioStateRef.current.isListening
          ? Math.round((hitsRef.current / total) * 100)
          : 100;
        const summary = summarizeTiming(timingOffsetsRef.current);
        setTimingSummaryText(summary ? describeTimingSummary(summary) : null);
        // Praticar só um trecho não conta como concluir a lição
        if (!practicingSliceRef.current) onPracticeCompleted?.(acc, hitsRef.current * 100);
        return;
      }

      if (builder && clock.beatAt(now) > segmentStartBeat && now - recordingStart > MAX_RECORDING_SEC) {
        setIsPlaying(false);
        setFeedbackMsg('Gravação encerrada: chegou ao limite de 10 minutos.');
        return;
      }

      const iteration = Math.floor(absBeat / totalBeats);
      if (endingAt === null && iteration > uiIteration) {
        closingLap = uiIteration;
        uiIteration = iteration;
        lastTriggeredIdx = -1;
        setCurrentIndex(0);
      }

      const currentBeat = Math.min(totalBeats, absBeat - uiIteration * totalBeats);
      playheadBeatRef.current = currentBeat;
      lastWrittenBeat = currentBeat;

      // Atualiza a UI quando a nota de fato soa
      for (let i = lastTriggeredIdx + 1; !inCountIn && i < song.notes.length; i++) {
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
          const expected = clock.timeAt(uiIteration * totalBeats + n.startBeat);
          const secPerBeat = 60 / clock.bpm;
          const durSec = judgeableDuration(song.notes, i, secPerBeat);
          const record =
            builder?.addNote(n, uiIteration, expected, n.durationBeats * secPerBeat, durSec) ?? null;
          if (durSec !== null) pendingEvals.push({ midi: n.midi, expected, durSec, iteration: uiIteration, record });
        } else {
          setValidationStatus('idle');
          setFeedbackMsg(
            `Reproduzindo: ${midiToNoteName(n.midi)} (Corda ${tuning.strings[n.stringIndex]?.shortName} • Casa ${n.fret})`
          );
        }
      }

      // Avaliação com compensação de latência
      const closeLap = () => {
        if (closingLap === null || pendingEvals.some((p) => p.iteration <= closingLap!)) return;
        closingLap = null;
        handleLapCompleted();
      };
      const latency = audioInputManager.getLatencySec();
      while (
        pendingEvals.length > 0 &&
        now >= pendingEvals[0].expected + latency + evaluationWindow(pendingEvals[0].durSec).after + JUDGE_DELAY_SEC
      ) {
        const ev = pendingEvals.shift()!;
        const judgement = judgePlayed(
          audioInputManager.getPlayedNotes(ev.expected + latency - 0.5),
          ev,
          latency,
          { octaveTolerant: octaveTolerantRef.current },
          usedAttack
        );
        ev.record?.(judgement);
        if (judgement.result === 'hit') {
          usedAttack = judgement.played!.time;
          timingOffsetsRef.current.push(judgement.timing!.offsetSec);
          setHits((h) => h + 1);
          setValidationStatus('correct');
        } else {
          lapMissesRef.current += 1;
          setMistakes((m) => m + 1);
          setValidationStatus('wrong');
        }
        setFeedbackMsg(describeJudgement(ev.midi, judgement));
        closeLap();
      }
      closeLap();

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ignoreOwnSound();
      if (builder) void finishRecording(builder);
    };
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

  /** Grava uma passada do começo (da música ou do trecho); parar ou chegar ao fim encerra. */
  const handleRecord = useCallback(async () => {
    if (builderRef.current) {
      setIsPlaying(false);
      return;
    }
    if (isRecording || mode === 'free') return;
    setIsRecording(true);
    handleReset();
    try {
      if (!audioInputManager.getState().isListening) await audioInputManager.start();
      const input = audioInputManager.getState();
      if (!input.isListening) throw new Error(input.error ?? 'Entrada de áudio indisponível.');
      await audioInputManager.startRecording();
      builderRef.current = new TakeBuilder({
        songTitle: song.title,
        bpm: Math.round(song.bpm * speedRef.current),
        beatsPerBar: song.timeSignature[0] || 4,
        barOffset: barRange && song !== fullSong ? barRange.from - 1 : 0,
        latencySec: audioInputManager.getLatencySec(),
        calibrated: latencyCalibrated,
        octaveTolerant: octaveTolerantRef.current,
      });
      audioStateRef.current = input;
      setIsPlaying(true);
    } catch (err) {
      setIsRecording(false);
      setValidationStatus('wrong');
      setFeedbackMsg(err instanceof Error ? err.message : 'Não consegui iniciar a gravação.');
    }
  }, [isRecording, mode, handleReset, song, fullSong, barRange, latencyCalibrated]);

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

  usePauseForVoice(() => {
    setIsPlaying(false);
    setFreeJamPlaying(false);
  });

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

  const showIsolatedToggle = audioState.isListening && (drumsOn || playBackingNote);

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
      <div className="flex flex-col gap-3 px-1 @3xl:flex-row @3xl:items-center @3xl:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="truncate text-xl font-bold sm:text-2xl">{song.title}</h2>
            {activeLessonMeta && (
              <HelpButton title="Objetivo da lição">
                <p>{activeLessonMeta.objective}</p>
              </HelpButton>
            )}
          </div>
          <p className="num mt-0.5 text-[13px] desk-muted">
            {song.source !== 'lesson' && song.artist ? `${song.artist} · ` : ''}
            {effectiveBpm} BPM{speedMultiplier !== 1 ? ` (original ${song.bpm})` : ''} · {song.timeSignature[0]}/
            {song.timeSignature[1]} · {song.notes.length} notas
          </p>
        </div>

        <div className="flex flex-wrap @3xl:shrink-0 items-center gap-2">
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
            onClick={onOpenVideoLesson}
            title="Ver como vídeo-aula, com partitura"
            aria-label="Ver como vídeo-aula, com partitura"
            className="desk-btn flex items-center justify-center"
          >
            <Clapperboard className="h-4 w-4" />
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
              about="este exercício"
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
                    ignoreOwnSound();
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

      <div ref={reviewRef} className="scroll-mt-2">
        <TakeReview take={take} busy={isPlaying} onChangeTake={setTake} onListeningChange={handleReviewListening} />
      </div>

      {mode !== 'free' && (
        <>
          <div className="desk-card flex flex-wrap items-center gap-2 p-3 sm:hidden">
            {playbackControls}
            {showIsolatedToggle && <IsolatedInputToggle isolated={isolatedInput} onChange={onChangeIsolatedInput} />}
          </div>

          {/* Trecho por compassos + treino progressivo | bateria */}
          <SplitPane
            id="simulator-practice"
            label="Divisor entre o trecho e a bateria"
            defaultRatio={0.5}
            minFirst={300}
            minSecond={280}
            first={
              <div className="desk-card h-full p-4">
                <div className="mb-2 flex items-center gap-1">
                  <h3 className="text-[14px] font-semibold">Praticar um trecho</h3>
                  <HelpButton title="Praticar um trecho">
                    <p>
                      Escolha o primeiro e o último compasso e toque em <strong>Praticar trecho</strong>. Só essa parte
                      toca, em loop.
                    </p>
                    <h3>Treino progressivo</h3>
                    <p>Começa em 70% da velocidade e sobe 5% a cada volta sem erro, até 100%.</p>
                  </HelpButton>
                </div>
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
            }
            second={
              <div className="desk-card h-full p-4">
                <div className="mb-2 flex items-center gap-1">
                  <h3 className="text-[14px] font-semibold">Bateria de apoio</h3>
                  <HelpButton title="Bateria de apoio">
                    <p>A bateria segue o BPM e a velocidade escolhidos no player.</p>
                  </HelpButton>
                </div>
                <DrumLoopControl
                  enabled={drumsOn}
                  onToggle={() => setDrumsOn((d) => !d)}
                  patternId={drumPattern}
                  onChangePattern={setDrumPattern}
                  volume={drumVolume}
                  onChangeVolume={handleChangeDrumVolume}
                />
              </div>
            }
          />
        </>
      )}

      {/* Scale & Arpeggio Explorer (decluttered; orientation/notes live in Ribbon) */}
      <div className="desk-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1">
            <h3 className="text-[14px] font-semibold">Explorador de Escalas, Modos &amp; Arpejos</h3>
            <HelpButton title="Explorador de escalas, modos e arpejos">
              <p>Sobrepõe as notas da escala ou do arpejo no braço do instrumento.</p>
              {activeScaleDef && (
                <>
                  <h3>{activeScaleDef.ptName}</h3>
                  <p>{activeScaleDef.description}</p>
                </>
              )}
            </HelpButton>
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
                about="esta escala"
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
          <p className="mt-2.5 text-[13px] desk-muted">
            Intervalos:{' '}
            <span className="num font-semibold" style={{ color: 'var(--accent)' }}>
              {activeScaleDef.intervalLabels.join(' - ')}
            </span>
          </p>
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
              <button
                type="button"
                onClick={() => void handleRecord()}
                disabled={isPlaying && !isRecording}
                aria-pressed={isRecording}
                title={isRecording ? 'Parar gravação' : 'Gravar do começo e comparar com a referência'}
                className="desk-btn flex items-center justify-center gap-1.5 px-3 text-[13px] font-semibold disabled:opacity-40"
                style={isRecording ? { backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' } : undefined}
              >
                {isRecording ? (
                  <Square className="h-3.5 w-3.5" fill="currentColor" />
                ) : (
                  <Circle className="h-3.5 w-3.5" fill="currentColor" style={{ color: 'var(--danger)' }} />
                )}
                {isRecording ? 'Gravando' : 'Gravar'}
              </button>
              {mode === 'guided' && !isPlaying && currentNote && !finished && (
                <button
                  type="button"
                  onClick={() => {
                    ignoreOwnSound();
                    bassSynth.playNote(currentNote.midi, 0.8, 0.85, currentNote.technique);
                  }}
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
            {showIsolatedToggle && (
              <div className="hidden sm:block">
                <IsolatedInputToggle isolated={isolatedInput} onChange={onChangeIsolatedInput} />
              </div>
            )}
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
