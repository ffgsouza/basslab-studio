import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Guitar,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import {
  drumMachine,
  DrumPatternId,
  recommendDrumPatternForSong,
} from '../audio/drumMachine';
import { answers, isNewAttack, JUDGE_DELAY_SEC } from '../audio/evaluation';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import {
  BeatClock,
  gridIndicesInRange,
  SCHEDULE_AHEAD_SEC,
  START_DELAY_SEC,
} from '../audio/transport';
import { ACADEMIC_CURRICULUM } from '../curriculum/academicCurriculum';
import { midiToNoteName, midiToShortName } from '../music/tuning';
import { BassTuning, PlayableSong, SongNote } from '../music/types';
import { DrumLoopControl } from './DrumLoopControl';
import { ContextualAIButton } from './ContextualAIButton';
import { IsolatedInputToggle } from './IsolatedInputToggle';
import { SpeedControl } from './SpeedControl';

interface BassHeroGameProps {
  song: PlayableSong;
  tuning: BassTuning;
  audioState: AudioInputState;
  octaveTolerant: boolean;
  isolatedInput: boolean;
  onChangeIsolatedInput: (value: boolean) => void;
  onSelectSong: (song: PlayableSong) => void;
  onBackToSimulator: () => void;
  onGameFinished?: (songKey: string, songTitle: string, score: number, accuracy: number) => void;
  onAskAI?: (prompt: string) => void;
}

interface NoteState {
  note: SongNote;
  status: 'pending' | 'hit' | 'missed';
}

interface FloatingJudgment {
  text: string;
  color: string;
  createdAt: number;
}

const STAGE_BACKGROUND = '#0a0b0e';
const CANVAS_FONT = '"Figtree Variable", system-ui, sans-serif';

let stageColorsCache: { theme: string | undefined; accent: string; neckTop: string; neckBottom: string } | null = null;

/** Cores do tema ativo para o canvas; relê o CSS só quando o tema muda. */
function getStageColors() {
  const theme = document.documentElement.dataset.theme;
  if (!stageColorsCache || stageColorsCache.theme !== theme) {
    const css = getComputedStyle(document.documentElement);
    const read = (name: string) => css.getPropertyValue(name).trim();
    stageColorsCache = {
      theme,
      accent: read('--accent'),
      neckTop: read('--neck-top'),
      neckBottom: read('--neck-bottom'),
    };
  }
  return stageColorsCache;
}

const LOOKAHEAD_SEC = 2.2;
const PERFECT_WINDOW_SEC = 0.09;
const GOOD_WINDOW_SEC = 0.32;
const KEY_MAP_4 = ['1', '2', '3', '4'];
const KEY_MAP_5 = ['1', '2', '3', '4', '5'];
const KEY_MAP_6 = ['1', '2', '3', '4', '5', '6'];
const ALT_KEYS = ['a', 's', 'd', 'f', 'g', 'h'];

export const BassHeroGame: React.FC<BassHeroGameProps> = ({
  song,
  tuning,
  audioState,
  octaveTolerant,
  isolatedInput,
  onChangeIsolatedInput,
  onSelectSong,
  onBackToSimulator,
  onGameFinished,
  onAskAI,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [guideSynthOn, setGuideSynthOn] = useState(true);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [drumsOn, setDrumsOn] = useState(true);
  const [drumPattern, setDrumPattern] = useState<DrumPatternId>(() => recommendDrumPatternForSong(song));
  const [autoDemo, setAutoDemo] = useState(false);

  // HUD state
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [hitsCount, setHitsCount] = useState(0);
  const [missesCount, setMissesCount] = useState(0);
  const [judgment, setJudgment] = useState<FloatingJudgment | null>(null);
  const [pressedLanes, setPressedLanes] = useState<Record<number, number>>({});

  // Mutable beat-based simulation refs (allows live speed changes without restarting!)
  const countInBeats = song.timeSignature[0] || 4;
  const songBeatRef = useRef<number>(-countInBeats);
  const noteStatesRef = useRef<NoteState[]>([]);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const hitsRef = useRef(0);
  const missesRef = useRef(0);
  const isolatedInputRef = useRef(isolatedInput);
  isolatedInputRef.current = isolatedInput;

  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;
  const guideSynthRef = useRef(guideSynthOn);
  guideSynthRef.current = guideSynthOn;
  const metronomeRef = useRef(metronomeOn);
  metronomeRef.current = metronomeOn;
  const drumsRef = useRef(drumsOn);
  drumsRef.current = drumsOn;
  const drumPatternRef = useRef(drumPattern);
  drumPatternRef.current = drumPattern;
  const autoDemoRef = useRef(autoDemo);
  autoDemoRef.current = autoDemo;
  const octaveTolerantRef = useRef(octaveTolerant);
  octaveTolerantRef.current = octaveTolerant;
  const audioStateRef = useRef(audioState);
  audioStateRef.current = audioState;
  const pressedLanesRef = useRef(pressedLanes);
  pressedLanesRef.current = pressedLanes;

  const keyLabels = useMemo(() => {
    if (tuning.stringCount === 4) return KEY_MAP_4;
    if (tuning.stringCount === 5) return KEY_MAP_5;
    return KEY_MAP_6;
  }, [tuning.stringCount]);

  const rebuildNotes = useCallback(() => {
    noteStatesRef.current = song.notes.map((note) => ({
      note,
      status: 'pending',
    }));
  }, [song]);

  const resetGame = useCallback(
    (autoStart = false) => {
      rebuildNotes();
      const leadBeats = song.timeSignature[0] || 4;
      songBeatRef.current = -leadBeats;
      scoreRef.current = 0;
      comboRef.current = 0;
      maxComboRef.current = 0;
      hitsRef.current = 0;
      missesRef.current = 0;
      setScore(0);
      setCombo(0);
      setMaxCombo(0);
      setHitsCount(0);
      setMissesCount(0);
      setJudgment(null);
      setIsFinished(false);
      setIsPlaying(autoStart);
    },
    [rebuildNotes, song.timeSignature]
  );

  useEffect(() => {
    setDrumPattern(recommendDrumPatternForSong(song));
    resetGame(false);
  }, [song, tuning, resetGame]);

  const registerHit = useCallback((ns: NoteState, deltaSec: number) => {
    ns.status = 'hit';
    const isPerfect = Math.abs(deltaSec) <= PERFECT_WINDOW_SEC;
    comboRef.current += 1;
    if (comboRef.current > maxComboRef.current) {
      maxComboRef.current = comboRef.current;
    }
    const mult = Math.min(4, 1 + Math.floor(comboRef.current / 8));
    const pts = (isPerfect ? 100 : 60) * mult;
    scoreRef.current += pts;
    hitsRef.current += 1;

    setScore(scoreRef.current);
    setCombo(comboRef.current);
    setMaxCombo(maxComboRef.current);
    setHitsCount(hitsRef.current);
    setJudgment({
      text: isPerfect ? `PERFEITO! +${pts}` : `BOM! +${pts}`,
      color: isPerfect ? '#45d99a' : '#f7d046',
      createdAt: performance.now(),
    });
  }, []);

  const registerMiss = useCallback((ns: NoteState) => {
    ns.status = 'missed';
    comboRef.current = 0;
    missesRef.current += 1;
    setCombo(0);
    setMissesCount(missesRef.current);
    setJudgment({
      text: 'ERROU',
      color: '#ff7b7b',
      createdAt: performance.now(),
    });
  }, []);

  // Triggered when user clicks/taps a string pad or presses key 1..6 / A..H
  const triggerLaneInput = useCallback(
    (stringIndex: number) => {
      setPressedLanes((prev) => ({ ...prev, [stringIndex]: performance.now() }));
      const secPerBeat = 60 / (song.bpm * speedRef.current);
      const curBeat = songBeatRef.current;

      // Find nearest pending note on this string within hit window
      let candidate: NoteState | null = null;
      let candidateDeltaSec = 0;
      let bestAbsDelta = Infinity;
      for (const ns of noteStatesRef.current) {
        if (ns.status !== 'pending' || ns.note.stringIndex !== stringIndex) continue;
        const deltaSec = (ns.note.startBeat - curBeat) * secPerBeat;
        const absDelta = Math.abs(deltaSec);
        if (absDelta <= GOOD_WINDOW_SEC && absDelta < bestAbsDelta) {
          bestAbsDelta = absDelta;
          candidateDeltaSec = deltaSec;
          candidate = ns;
        }
      }

      if (candidate) {
        bassSynth.playNote(candidate.note.midi, 0.5, 0.9, candidate.note.technique);
        if (isPlaying) {
          registerHit(candidate, candidateDeltaSec);
        }
      } else {
        const strSpec = tuning.strings[stringIndex];
        if (strSpec) {
          bassSynth.playNote(strSpec.midi, 0.35, 0.6, 'normal');
        }
      }
    },
    [isPlaying, registerHit, song.bpm, tuning]
  );

  // Keyboard listener (1-6 or A/S/D/F/G/H + Space for play/pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === ' ') {
        e.preventDefault();
        if (isFinished) {
          resetGame(true);
        } else {
          setIsPlaying((p) => !p);
        }
        return;
      }
      const numIdx = keyLabels.indexOf(key);
      if (numIdx !== -1) {
        e.preventDefault();
        triggerLaneInput(numIdx);
        return;
      }
      const altIdx = ALT_KEYS.indexOf(key);
      if (altIdx !== -1 && altIdx < tuning.stringCount) {
        e.preventDefault();
        triggerLaneInput(altIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyLabels, tuning.stringCount, triggerLaneInput, isFinished, resetGame]);

  // Main 60fps Canvas Loop + Beat-Based Audio Pitch Matching + Metronome
  useEffect(() => {
    let rafId = 0;
    const audioCtx = isPlaying ? bassSynth.getContext() : null;
    let clock: BeatClock | null = null;
    let clockStartBeat = 0;
    let scheduledUntil = 0;
    /** Último ataque já usado: cada um acerta uma nota só. */
    let usedAttack = audioCtx?.currentTime ?? 0;

    const renderFrame = (nowMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const effectiveBpm = song.bpm * speedRef.current;
      const secPerBeat = 60 / effectiveBpm;

      // Transporte no relógio do AudioContext, com sons agendados à frente
      if (isPlaying && audioCtx) {
        const now = audioCtx.currentTime;
        if (!clock) {
          clockStartBeat = songBeatRef.current;
          clock = new BeatClock(clockStartBeat, now + START_DELAY_SEC, effectiveBpm);
          scheduledUntil = clockStartBeat;
        }
        if (effectiveBpm !== clock.bpm) {
          clock.setBpm(effectiveBpm, Math.max(now, clock.timeAt(scheduledUntil)));
        }

        const states = noteStatesRef.current;
        const lastState = states[states.length - 1];
        const songEndBeat = lastState
          ? lastState.note.startBeat + Math.max(2, lastState.note.durationBeats + 1)
          : 4;

        const horizon = Math.min(songEndBeat, clock.beatAt(now + SCHEDULE_AHEAD_SEC));
        if (horizon > scheduledUntil) {
          const tsNum = song.timeSignature[0] || 4;
          // Sem fone, guia e bateria entrariam no microfone e contariam como notas tocadas
          const quiet = audioStateRef.current.isListening && !isolatedInputRef.current && !autoDemoRef.current;
          // Metronome clicks on integer beats (including count-in)
          if (metronomeRef.current) {
            for (const b of gridIndicesInRange(scheduledUntil, horizon, 1)) {
              bassSynth.playMetronomeClick(((b % tsNum) + tsNum) % tsNum === 0, clock.timeAt(b));
            }
          }
          // 16th-note drum loop once music starts (beat >= 0)
          if (drumsRef.current && !quiet) {
            for (const step of gridIndicesInRange(Math.max(0, scheduledUntil), horizon, 0.25)) {
              drumMachine.triggerStep(drumPatternRef.current, step, clock.timeAt(step * 0.25));
            }
          }
          // Guide synth at exact note onset
          if (guideSynthRef.current && !quiet) {
            const beatSec = 60 / clock.bpm;
            for (const ns of states) {
              const b = ns.note.startBeat;
              if (b < scheduledUntil || b >= horizon) continue;
              bassSynth.playNoteAtTime(
                ns.note.midi,
                clock.timeAt(b),
                Math.max(0.14, ns.note.durationBeats * beatSec),
                0.75,
                ns.note.technique
              );
            }
          }
          scheduledUntil = horizon;
        }

        songBeatRef.current = Math.max(clockStartBeat, clock.beatAt(now));
        const currentBeat = songBeatRef.current;

        const missRefBeat =
          audioStateRef.current.isListening && !autoDemoRef.current
            ? clock.beatAt(now - audioInputManager.getLatencySec() - JUDGE_DELAY_SEC)
            : currentBeat;

        // Auto-Demo + Miss detection
        for (let i = 0; i < states.length; i++) {
          const ns = states[i];

          // Auto-demo mode hits every note cleanly
          if (autoDemoRef.current && ns.status === 'pending' && currentBeat >= ns.note.startBeat) {
            setPressedLanes((prev) => ({ ...prev, [ns.note.stringIndex]: nowMs }));
            registerHit(ns, 0);
          }

          // Mark missed if passed beyond GOOD_WINDOW_SEC
          // Com microfone, espera a latência antes de dar a nota como perdida
          const elapsedPastNoteSec = (missRefBeat - ns.note.startBeat) * secPerBeat;
          if (ns.status === 'pending' && elapsedPastNoteSec > GOOD_WINDOW_SEC) {
            registerMiss(ns);
          }
        }

        // Áudio real: cada ataque novo, com altura estável, acerta a nota pendente mais próxima
        if (!autoDemoRef.current && audioStateRef.current.isListening) {
          const latency = audioInputManager.getLatencySec();
          for (const played of audioInputManager.getPlayedNotes(now - 0.8)) {
            if (!isNewAttack(played, usedAttack) || played.time < now - 0.8) continue;
            let target: NoteState | null = null;
            let targetDelta = 0;
            for (const ns of states) {
              const deltaSec = clock.timeAt(ns.note.startBeat) + latency - played.time;
              if (deltaSec > GOOD_WINDOW_SEC) break;
              if (ns.status !== 'pending' || deltaSec < -GOOD_WINDOW_SEC) continue;
              if (target && Math.abs(deltaSec) >= Math.abs(targetDelta)) continue;
              if (!answers(played, ns.note.midi, { octaveTolerant: octaveTolerantRef.current })) continue;
              target = ns;
              targetDelta = deltaSec;
            }
            if (!target) continue;
            usedAttack = played.time;
            const lane = target.note.stringIndex;
            setPressedLanes((prev) => ({ ...prev, [lane]: nowMs }));
            registerHit(target, targetDelta);
          }
        }

        // Check song completion
        if (currentBeat >= songEndBeat) {
          setIsPlaying(false);
          setIsFinished(true);
          const total = Math.max(1, hitsRef.current + missesRef.current);
          const acc = Math.round((hitsRef.current / total) * 100);
          onGameFinished?.(song.id, song.title, scoreRef.current, acc);
        }
      }

      // ================= DRAW HIGHWAY =================
      // Desenha na resolução real da tela (nítido no tablet), em coordenadas CSS
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const colors = getStageColors();
      ctx.clearRect(0, 0, w, h);

      ctx.fillStyle = STAGE_BACKGROUND;
      ctx.fillRect(0, 0, w, h);

      const nStrings = tuning.stringCount;
      const topWidth = w * 0.44;
      const botWidth = w * 0.9;
      const topY = 26;
      const hitY = h - 64;
      const hitYNorm = (hitY - topY) / (h - topY);

      const projectX = (laneFraction: number, yNorm: number) => {
        const curWidth = topWidth + (botWidth - topWidth) * yNorm;
        const left = (w - curWidth) / 2;
        return left + laneFraction * curWidth;
      };

      // Draw neck trapezoid
      ctx.beginPath();
      ctx.moveTo((w - topWidth) / 2, topY);
      ctx.lineTo((w + topWidth) / 2, topY);
      ctx.lineTo((w + botWidth) / 2, h);
      ctx.lineTo((w - botWidth) / 2, h);
      ctx.closePath();
      const neckGrad = ctx.createLinearGradient(0, topY, 0, h);
      neckGrad.addColorStop(0, colors.neckBottom);
      neckGrad.addColorStop(1, colors.neckTop);
      ctx.fillStyle = neckGrad;
      ctx.fill();

      // Draw scrolling beat grid lines
      const curBeat = songBeatRef.current;
      const beatsVisible = LOOKAHEAD_SEC / secPerBeat;
      const minBeat = Math.floor(curBeat);
      const maxBeat = Math.ceil(curBeat + beatsVisible);
      const tsNum = song.timeSignature[0] || 4;

      for (let b = minBeat; b <= maxBeat; b++) {
        const timeUntilHitSec = (b - curBeat) * secPerBeat;
        const yNorm = 1 - timeUntilHitSec / LOOKAHEAD_SEC;
        if (yNorm < 0 || yNorm > 1.05) continue;
        const y = topY + (hitY - topY) * yNorm;
        const isBarLine = ((b % tsNum) + tsNum) % tsNum === 0;
        ctx.beginPath();
        ctx.moveTo(projectX(0, yNorm * hitYNorm), y);
        ctx.lineTo(projectX(1, yNorm * hitYNorm), y);
        ctx.strokeStyle = isBarLine ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = isBarLine ? 2 : 1;
        ctx.stroke();
      }

      // Draw string lanes
      for (let s = 0; s < nStrings; s++) {
        const frac = (s + 0.5) / nStrings;
        const strSpec = tuning.strings[s];
        ctx.beginPath();
        ctx.moveTo(projectX(frac, 0), topY);
        ctx.lineTo(projectX(frac, 1.08), h);
        ctx.strokeStyle = strSpec.color + '88';
        ctx.lineWidth = Math.max(1.5, strSpec.gaugePx * 0.75);
        ctx.stroke();
      }

      // Draw Hit Line
      ctx.beginPath();
      ctx.moveTo(projectX(0, hitYNorm), hitY);
      ctx.lineTo(projectX(1, hitYNorm), hitY);
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Draw target receptor circles at hitY
      const curPressed = pressedLanesRef.current;
      for (let s = 0; s < nStrings; s++) {
        const frac = (s + 0.5) / nStrings;
        const cx = projectX(frac, hitYNorm);
        const strSpec = tuning.strings[s];
        const recentlyPressed = nowMs - (curPressed[s] ?? 0) < 160;

        ctx.beginPath();
        ctx.arc(cx, hitY, recentlyPressed ? 24 : 20, 0, Math.PI * 2);
        ctx.fillStyle = recentlyPressed ? strSpec.color : 'rgba(10, 11, 14, 0.9)';
        ctx.fill();
        ctx.strokeStyle = strSpec.color;
        ctx.lineWidth = recentlyPressed ? 4 : 2.5;
        ctx.stroke();

        ctx.fillStyle = recentlyPressed ? '#0a0b0e' : '#ffffff';
        ctx.font = `bold 12px ${CANVAS_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(strSpec.shortName, cx, hitY);
      }

      // Draw incoming note gems (back-to-front so closer gems draw on top)
      const visibleNotes = noteStatesRef.current.filter((ns) => {
        if (ns.status === 'hit') return false;
        const dtSec = (ns.note.startBeat - curBeat) * secPerBeat;
        return dtSec <= LOOKAHEAD_SEC && dtSec >= -0.35;
      });

      visibleNotes.sort((a, b) => b.note.startBeat - a.note.startBeat);

      for (const ns of visibleNotes) {
        const dtSec = (ns.note.startBeat - curBeat) * secPerBeat;
        const yNorm = 1 - dtSec / LOOKAHEAD_SEC;
        if (yNorm < -0.05 || yNorm > 1.12) continue;

        const y = topY + (hitY - topY) * yNorm;
        const laneFrac = (ns.note.stringIndex + 0.5) / nStrings;
        const x = projectX(laneFrac, yNorm * hitYNorm);
        const strSpec = tuning.strings[ns.note.stringIndex] ?? tuning.strings[0];
        const scale = 0.52 + 0.55 * Math.max(0, yNorm);
        const radius = 19 * scale;

        // Sustain tail if duration > 0.6 beats
        if (ns.note.durationBeats > 0.6) {
          const dtTailSec = (ns.note.startBeat + ns.note.durationBeats * 0.7 - curBeat) * secPerBeat;
          const yTailNorm = Math.max(0, 1 - dtTailSec / LOOKAHEAD_SEC);
          const yTail = topY + (hitY - topY) * yTailNorm;
          const xTail = projectX(laneFrac, yTailNorm * hitYNorm);
          if (yTail < y) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(xTail, yTail);
            ctx.strokeStyle = ns.status === 'missed' ? '#7f1d1d' : strSpec.color + 'aa';
            ctx.lineWidth = Math.max(4, radius * 0.45);
            ctx.lineCap = 'round';
            ctx.stroke();
          }
        }

        // Halo da corda, cresce ao se aproximar da linha de acerto
        if (ns.status !== 'missed') {
          ctx.beginPath();
          ctx.arc(x, y, radius * 1.45, 0, Math.PI * 2);
          ctx.fillStyle = strSpec.color + '33';
          ctx.fill();
        }

        // Gem circle
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = ns.status === 'missed' ? '#5b5f68' : strSpec.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Fret number inside gem
        ctx.fillStyle = '#0a0b0e';
        ctx.font = `900 ${Math.round(14 * scale)}px ${CANVAS_FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          ns.note.technique === 'ghost' ? 'X' : String(ns.note.fret),
          x,
          y + 0.5
        );

        // Chord label or note name beside gem
        if (ns.note.chordLabel && yNorm > 0.25) {
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold 12px ${CANVAS_FONT}`;
          ctx.textAlign = 'left';
          ctx.fillText(ns.note.chordLabel, x + radius + 8, y);
        }
        if (yNorm > 0.45) {
          ctx.fillStyle = 'rgba(245,245,244,0.85)';
          ctx.font = `bold 10px ${CANVAS_FONT}`;
          ctx.textAlign = 'right';
          ctx.fillText(midiToShortName(ns.note.midi), x - radius - 6, y);
        }
      }

      // Musical beat count-in banner before beat 0
      if (isPlaying && curBeat < 0) {
        const beatsLeft = Math.ceil(Math.abs(curBeat));
        ctx.fillStyle = colors.accent;
        ctx.font = `900 72px ${CANVAS_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(String(beatsLeft), w / 2, h * 0.42);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, song, tuning, registerHit, registerMiss, onGameFinished]);

  const totalAttempts = hitsCount + missesCount;
  const accuracy = totalAttempts > 0 ? Math.round((hitsCount / totalAttempts) * 100) : 100;
  const multiplier = Math.min(4, 1 + Math.floor(combo / 8));
  const stars = accuracy >= 90 ? 3 : accuracy >= 75 ? 2 : 1;

  return (
    <div className="space-y-3">
      {/* Top Game Controls Bar */}
      <div className="desk-card p-3.5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div className="min-w-0">
              <span
                className="text-[12px] font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                Bass Hero Minigame
              </span>
              <h2 className="text-base sm:text-lg font-semibold">{song.title}</h2>
            </div>

            <select
              aria-label="Escolher música ou lição para o minigame"
              value={song.source === 'lesson' ? song.id : 'custom'}
              onChange={(e) => {
                const found = ACADEMIC_CURRICULUM.find((l) => l.id === e.target.value);
                if (found) onSelectSong(found.song);
              }}
              className="desk-input max-w-full px-2.5 py-1.5 text-xs"
            >
              {song.source !== 'lesson' && (
                <option value="custom">Música Atual ({song.title})</option>
              )}
              {ACADEMIC_CURRICULUM.map((l) => (
                <option key={l.id} value={l.id}>
                  Lição {l.number}: {l.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (isFinished) {
                  resetGame(true);
                } else {
                  setIsPlaying((p) => !p);
                }
              }}
              className="desk-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isPlaying ? 'Pausar' : isFinished ? 'Jogar Novamente' : 'Iniciar'}
            </button>

            <button
              type="button"
              onClick={() => resetGame(false)}
              className="desk-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar
            </button>

            <button
              type="button"
              onClick={() => setGuideSynthOn((g) => !g)}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium ${
                guideSynthOn ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
              }`}
            >
              {guideSynthOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              Som Guia
            </button>

            <button
              type="button"
              onClick={() => setMetronomeOn((m) => !m)}
              className={`px-2.5 py-1.5 text-xs font-medium ${
                metronomeOn ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
              }`}
            >
              Metrônomo
            </button>

            <button
              type="button"
              onClick={() => setAutoDemo((d) => !d)}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium ${
                autoDemo ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              Demo Auto
            </button>

            <button
              type="button"
              onClick={onBackToSimulator}
              className="desk-btn flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium"
            >
              <Guitar className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              Ver no Braço
            </button>

            {onAskAI && (
              <ContextualAIButton
                onClick={() =>
                  onAskAI(
                    `Estou jogando "${song.title}" no Bass Hero em ${Math.round(speedMultiplier * 100)}% da velocidade (${accuracy}% de precisão, combo ${combo}x). Me dê dicas para melhorar o tempo e a coordenação neste groove.`
                  )
                }
                title="Pedir dicas ao Professor IA sobre esta música"
              />
            )}
          </div>
        </div>

        {/* Dedicated Live Speed & Drum Loop Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t desk-border-subtle pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SpeedControl
              baseBpm={song.bpm}
              speed={speedMultiplier}
              onChange={setSpeedMultiplier}
              compact
            />
            {audioState.isListening && <IsolatedInputToggle isolated={isolatedInput} onChange={onChangeIsolatedInput} />}
            <DrumLoopControl
              enabled={drumsOn}
              onToggle={() => setDrumsOn((d) => !d)}
              patternId={drumPattern}
              onChangePattern={setDrumPattern}
              compact
            />
          </div>
        </div>
      </div>

      {/* Main Game Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Highway Canvas (Kept as high-contrast dark hardware surface) */}
        <div className="lg:col-span-9 relative self-start overflow-hidden rounded-2xl bg-[#0a0b0e]">
          {/* Top HUD Overlay */}
          <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-[#0a0b0e]/80 px-3 py-1.5">
                <span className="block text-[12px] text-stone-400">Pontuação</span>
                <span className="num text-2xl font-bold text-white">{score}</span>
              </div>
              <div className="rounded-lg bg-[#0a0b0e]/80 px-3 py-1.5">
                <span className="block text-[12px] text-stone-400">Combo</span>
                <span className="num text-2xl font-bold text-white">
                  {combo}x <span className="hidden text-xs text-stone-400 sm:inline">({multiplier}x pts)</span>
                </span>
              </div>
              <div className="rounded-lg bg-[#0a0b0e]/80 px-3 py-1.5">
                <span className="block text-[12px] text-stone-400">Precisão</span>
                <span className="num text-2xl font-bold text-white">{accuracy}%</span>
              </div>
            </div>

            {/* Live Mic Pitch Badge */}
            <div className="rounded-lg bg-[#0a0b0e]/80 hidden px-3 py-1.5 text-right sm:block">
              <span className="flex items-center justify-end gap-1 text-[12px] text-stone-400">
                <Mic className="h-3 w-3 text-emerald-400" />
                {audioState.isListening ? 'Baixo Real Ativo' : 'Teclado / Touch'}
              </span>
              <span className="num text-sm font-bold text-stone-100">
                {audioState.pitch
                  ? `${audioState.pitch.noteName} (${audioState.pitch.frequency.toFixed(0)}Hz)`
                  : '---'}
              </span>
            </div>
          </div>

          {/* Judgment Popup */}
          {judgment && performance.now() - judgment.createdAt < 750 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-44 z-20 flex justify-center">
              <span
                className="rounded-full bg-stone-950/85 px-4 py-1 num text-base font-bold"
                style={{ color: judgment.color }}
              >
                {judgment.text}
              </span>
            </div>
          )}

          <canvas
            ref={canvasRef}
            className="block h-[clamp(320px,calc(100dvh-400px),600px)] w-full"
          />

          {/* Interactive Touch / Click String Pads below highway */}
          <div
            className="grid gap-2 p-2"
            style={{ gridTemplateColumns: `repeat(${tuning.stringCount}, minmax(0, 1fr))` }}
          >
            {tuning.strings.map((str, idx) => (
              <button
                key={str.index}
                type="button"
                onPointerDown={() => triggerLaneInput(idx)}
                className="flex items-center justify-center gap-2 rounded-lg bg-white/8 py-3.5 num text-sm font-bold text-stone-100 active:scale-95 transition-transform cursor-pointer hover:bg-white/14"
                style={{ borderBottom: `4px solid ${str.color}` }}
              >
                <span style={{ color: str.color }}>{str.name}</span>
                <span className="hidden text-[12px] font-medium text-stone-400 sm:inline">
                  Tecla {keyLabels[idx]}
                </span>
              </button>
            ))}
          </div>

          {/* End-of-Song Summary Modal */}
          {isFinished && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
              <div className="desk-card w-full max-w-md p-6 text-center ">
                <Award className="mx-auto h-11 w-11 mb-2" style={{ color: 'var(--accent)' }} />
                <h3 className="text-lg font-bold">Música Concluída!</h3>
                <p className="text-xs desk-muted mt-1">{song.title}</p>

                <div className="my-4 flex justify-center gap-2">
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      className={`h-7 w-7 ${
                        s <= stars ? 'fill-[var(--accent)] text-[var(--accent)]' : 'desk-dim'
                      }`}
                    />
                  ))}
                </div>

                <div className="desk-card-muted grid grid-cols-3 gap-2 p-3 text-xs num mb-4">
                  <div>
                    <span className="block desk-dim">Pontos</span>
                    <span className="text-base font-bold" style={{ color: 'var(--accent)' }}>
                      {score}
                    </span>
                  </div>
                  <div>
                    <span className="block desk-dim">Precisão</span>
                    <span className="text-base font-bold" style={{ color: 'var(--success)' }}>
                      {accuracy}%
                    </span>
                  </div>
                  <div>
                    <span className="block desk-dim">Max Combo</span>
                    <span className="text-base font-bold">{maxCombo}x</span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => resetGame(true)}
                    className="desk-btn-primary flex-1 py-2 text-xs font-semibold"
                  >
                    Tocar Novamente
                  </button>
                  <button
                    type="button"
                    onClick={onBackToSimulator}
                    className="desk-btn flex-1 py-2 text-xs font-medium"
                  >
                    Voltar ao Simulador
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Side Guide Panel */}
        <div className="lg:col-span-3 desk-card p-3.5 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div>
              <h3
                className="text-xs font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                Como Jogar
              </h3>
              <ul className="mt-2 space-y-2 text-xs desk-muted leading-relaxed">
                <li>
                  <strong style={{ color: 'var(--text)' }}>1. Contrabaixo Real:</strong> Clique em{' '}
                  <em>Ligar mic</em> no topo. Quando a bolinha cruzar a linha de acerto, toque a casa
                  indicada no seu baixo.
                </li>
                <li>
                  <strong style={{ color: 'var(--text)' }}>2. Sem o baixo por perto?</strong> Use as teclas{' '}
                  <code className="desk-card-muted px-1 font-mono" style={{ color: 'var(--accent)' }}>
                    {keyLabels.join(' ')}
                  </code>{' '}
                  (ou <code className="desk-card-muted px-1 font-mono">A S D F</code>) ou toque nos
                  botões abaixo da pista.
                </li>
                <li>
                  <strong style={{ color: 'var(--text)' }}>3. Controle de Velocidade:</strong> Reduza para 50% ou
                  75% e use <em>Demo Auto</em> para estudar o groove antes de acelerar para 100%.
                </li>
              </ul>
            </div>

            <div className="desk-card-muted p-2.5">
              <span className="text-[12px] font-semibold desk-muted block mb-1.5">
                Próximas Notas
              </span>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {song.notes.slice(0, 10).map((n, i) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between text-xs num border-b desk-border-subtle pb-1"
                  >
                    <span className="desk-dim">#{i + 1}</span>
                    <span className="font-semibold">{midiToNoteName(n.midi)}</span>
                    <span style={{ color: 'var(--accent)' }}>
                      {tuning.strings[n.stringIndex]?.shortName} : Casa {n.fret}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="desk-card-muted p-2.5 text-[12px] desk-muted">
            Atalho: pressione <kbd className="desk-card px-1.5 py-0.5 num">Espaço</kbd> para
            pausar ou iniciar.
          </div>
        </div>
      </div>
    </div>
  );
};
