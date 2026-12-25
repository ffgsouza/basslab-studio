import React, { useRef, useState } from 'react';
import { Ear } from 'lucide-react';
import { bassSynth } from '../../audio/bassSynth';
import { audioInputManager } from '../../audio/pitchDetector';
import { BassInput } from '../../games/bassInput';
import {
  answerEcho,
  createEcho,
  ECHO_LEVELS,
  ECHO_LIVES,
  ECHO_NOTE_TIMEOUT_SEC,
  echoAccuracy,
  EchoAnswer,
  EchoNote,
  EchoState,
  growEcho,
  timeoutEcho,
} from '../../games/echo';
import { gameSfx } from '../../games/gameSfx';
import { midiToNoteName, midiToShortName } from '../../music/tuning';
import { Fretboard } from '../Fretboard';
import { GamePhase, GameShell, MinigameProps, stageHeightClass } from './GameShell';
import { CANVAS_FONT, getStageColors, STAGE_BACKGROUND, STAGE_DANGER, STAGE_SUCCESS } from '../stage';
import { useGameLoop } from './useGameLoop';

/** Etapa da rodada: o app toca, o jogador repete, ou pausa curta para mostrar o resultado. */
type Turn = 'listen' | 'repeat' | 'feedback';

/** Cauda da síntese e da sala antes de abrir o microfone. */
const TAIL_SEC = 0.25;
const TOUCH_MUTE_SEC = 1;

interface Hud {
  score: number;
  length: number;
  lives: number;
  accuracy: number;
  bestLength: number;
}

const EMPTY_HUD: Hud = { score: 0, length: 0, lives: ECHO_LIVES, accuracy: 0, bestLength: 0 };

export const EchoGame: React.FC<MinigameProps> = ({
  tuning,
  orientation,
  showNoteNames,
  audioState,
  octaveTolerant,
  scores,
  onFinished,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<EchoState | null>(null);
  const inputRef = useRef<BassInput | null>(null);
  const turnRef = useRef<Turn>('listen');
  /** Segundos desde o começo da etapa (parado na pausa). */
  const clockRef = useRef(0);
  const playedRef = useRef(0);
  const afterFeedbackRef = useRef<'replay' | 'grow'>('replay');
  const messageRef = useRef({ text: '', color: '#ffffff' });
  const pulseRef = useRef<{ index: number; color: string; age: number } | null>(null);

  const [levelId, setLevelId] = useState(ECHO_LEVELS[0].id);
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [turn, setTurn] = useState<Turn>('listen');
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);
  const [lit, setLit] = useState<EchoNote | null>(null);

  const level = ECHO_LEVELS.find((l) => l.id === levelId) ?? ECHO_LEVELS[0];
  const scoreKey = `minigame:eco:${level.id}`;

  const syncHud = (g: EchoState) =>
    setHud({
      score: g.score,
      length: g.phrase.length,
      lives: g.lives,
      accuracy: echoAccuracy(g),
      bestLength: g.bestLength,
    });

  const enterTurn = (next: Turn) => {
    turnRef.current = next;
    clockRef.current = 0;
    playedRef.current = 0;
    setTurn(next);
  };

  const beginListen = () => {
    messageRef.current = { text: 'Ouça a frase', color: getStageColors().accent };
    enterTurn('listen');
  };

  const handleStart = () => {
    gameRef.current = createEcho(tuning, level);
    inputRef.current ??= new BassInput({ stableSec: 0.07, minFrames: 4 });
    pulseRef.current = null;
    syncHud(gameRef.current);
    setLit(null);
    setPhase('playing');
    beginListen();
  };

  const handleTogglePause = () => {
    if (phase === 'paused' && turnRef.current === 'listen') {
      // Recomeça a frase: metade dela não serve de referência
      enterTurn('listen');
    }
    if (phase === 'paused') inputRef.current?.arm();
    setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p));
  };

  const handleReplay = () => {
    const g = gameRef.current;
    if (!g || phase !== 'playing' || turnRef.current !== 'repeat') return;
    g.assisted = true;
    g.position = 0;
    beginListen();
  };

  const applyAnswer = (g: EchoState, answer: EchoAnswer, played: number | null) => {
    if (answer.type === 'idle') return;
    if (answer.type === 'advance') {
      pulseRef.current = { index: g.position - 1, color: STAGE_SUCCESS, age: 0 };
      clockRef.current = 0;
      syncHud(g);
      return;
    }
    if (answer.type === 'complete') {
      gameSfx.success();
      messageRef.current = { text: `Certo! +${answer.points}`, color: STAGE_SUCCESS };
      afterFeedbackRef.current = 'grow';
    } else {
      gameSfx.fail();
      const expected = `${midiToNoteName(answer.expected.midi)} (corda ${tuning.strings[answer.expected.stringIndex].name}, casa ${answer.expected.fret})`;
      messageRef.current = {
        text: played === null ? `Tempo esgotado. Era ${expected}` : `Você tocou ${midiToNoteName(played)}. Era ${expected}`,
        color: STAGE_DANGER,
      };
      setLit(answer.expected);
      afterFeedbackRef.current = 'replay';
    }
    syncHud(g);
    if (g.over) {
      setPhase('over');
      onFinished(scoreKey, `Eco (${level.label})`, g.score, echoAccuracy(g));
      return;
    }
    enterTurn('feedback');
  };

  const playMidi = (exactMidi: number) => {
    const g = gameRef.current;
    if (!g || phase !== 'playing' || turnRef.current !== 'repeat') return;
    applyAnswer(g, answerEcho(g, exactMidi, octaveTolerant), exactMidi);
  };

  const step = (g: EchoState, dt: number) => {
    clockRef.current += dt;
    if (turnRef.current === 'listen') {
      const idx = playedRef.current;
      const { noteSec } = g.level;
      const startDelay = 0.5;
      if (idx < g.phrase.length && clockRef.current >= startDelay + idx * noteSec) {
        const note = g.phrase[idx];
        bassSynth.playNote(note.midi, noteSec * 0.8, 0.9);
        pulseRef.current = { index: idx, color: getStageColors().accent, age: 0 };
        setLit(g.level.showPhrase || idx === 0 ? note : null);
        playedRef.current++;
      } else if (
        idx >= g.phrase.length &&
        clockRef.current >= startDelay + g.phrase.length * noteSec + TAIL_SEC + audioInputManager.getLatencySec()
      ) {
        inputRef.current?.arm();
        messageRef.current = { text: 'Sua vez: repita', color: '#ffffff' };
        setLit(g.level.showPhrase ? null : g.phrase[0]);
        enterTurn('repeat');
      }
    } else if (turnRef.current === 'repeat') {
      for (const note of inputRef.current?.poll() ?? []) {
        if (turnRef.current === 'repeat') playMidi(note.exactMidi);
      }
      if (turnRef.current === 'repeat' && clockRef.current > ECHO_NOTE_TIMEOUT_SEC) {
        applyAnswer(g, timeoutEcho(g), null);
      }
    } else if (clockRef.current > (afterFeedbackRef.current === 'grow' ? 1 : 2.4)) {
      setLit(null);
      if (afterFeedbackRef.current === 'grow') {
        growEcho(g);
        syncHud(g);
      }
      beginListen();
    }
  };

  useGameLoop(canvasRef, (ctx, w, h, dt) => {
    const g = gameRef.current;
    if (g && phase === 'playing') step(g, dt);

    ctx.fillStyle = STAGE_BACKGROUND;
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!g) return;

    const current = turnRef.current;
    const pulse = pulseRef.current;
    if (pulse) pulse.age += dt;

    ctx.fillStyle = messageRef.current.color;
    const fontPx = Math.max(15, Math.min(24, w / 32));
    ctx.font = `800 ${fontPx}px ${CANVAS_FONT}`;
    ctx.fillText(messageRef.current.text, w / 2, 34, w - 24);

    // Uma bolha por nota da frase, em linhas de até 8
    const perRow = Math.min(8, Math.max(4, g.phrase.length));
    const rows = Math.ceil(g.phrase.length / perRow);
    const cell = Math.min((w - 32) / perRow, (h - 110) / rows, 120);
    const r = cell * 0.36;
    g.phrase.forEach((note, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, g.phrase.length - row * perRow);
      const x = w / 2 + ((i % perRow) - (inRow - 1) / 2) * cell;
      const y = 62 + (h - 110) / 2 + (row - (rows - 1) / 2) * cell;
      const done = current === 'repeat' && i < g.position;
      const revealed = done || i === 0 || g.level.showPhrase || (current === 'feedback' && afterFeedbackRef.current === 'grow');
      const pulsing = pulse && pulse.index === i && pulse.age < 0.45;
      const color = done ? STAGE_SUCCESS : pulsing ? pulse.color : '#2a2e36';
      if (pulsing) {
        ctx.beginPath();
        ctx.arc(x, y, r + 14 * (pulse.age / 0.45), 0, Math.PI * 2);
        ctx.strokeStyle = pulse.color;
        ctx.globalAlpha = 1 - pulse.age / 0.45;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (current === 'repeat' && i === g.position) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.fillStyle = done || pulsing ? STAGE_BACKGROUND : '#ffffff';
      ctx.font = `900 ${Math.round(r * 0.75)}px ${CANVAS_FONT}`;
      ctx.fillText(revealed ? midiToShortName(note.midi) : '?', x, y + 1);
    });

    if (current === 'repeat') {
      const left = Math.max(0, 1 - clockRef.current / ECHO_NOTE_TIMEOUT_SEC);
      ctx.fillStyle = '#24272e';
      ctx.fillRect(16, h - 18, w - 32, 6);
      ctx.fillStyle = left < 0.3 ? STAGE_DANGER : '#ffffff';
      ctx.fillRect(16, h - 18, (w - 32) * left, 6);
    }
  });

  return (
    <GameShell
      name="Eco"
      tagline="Ouça a frase e repita no baixo. A cada acerto ela ganha uma nota."
      levels={ECHO_LEVELS}
      levelId={levelId}
      onChangeLevel={(id) => {
        setLevelId(id);
        setPhase('ready');
      }}
      extraControls={
        phase === 'playing' && (
          <button
            type="button"
            onClick={handleReplay}
            disabled={turn !== 'repeat'}
            title="A rodada passa a valer metade dos pontos"
            className="desk-btn flex items-center gap-1.5 px-3 py-2 text-xs font-medium disabled:opacity-50"
          >
            <Ear className="h-3.5 w-3.5" />
            Ouvir de novo
          </button>
        )
      }
      phase={phase}
      onStart={handleStart}
      onTogglePause={handleTogglePause}
      audioState={audioState}
      bestScore={scores[scoreKey]?.bestScore}
      hud={[
        { label: 'Pontos', value: String(hud.score) },
        { label: 'Notas na frase', value: String(hud.length) },
      ]}
      lives={{ left: hud.lives, total: ECHO_LIVES }}
      howTo={[
        'Espere a frase terminar. O microfone só abre na sua vez.',
        `O ritmo é livre: há ${ECHO_NOTE_TIMEOUT_SEC} segundos para cada nota.`,
        'Errou, perde uma vida e ouve a mesma frase outra vez.',
      ]}
      touchHint="Sem o baixo, toque nas casas do braço abaixo da tela."
      result={{
        title: 'Fim do eco',
        score: hud.score,
        accuracy: hud.accuracy,
        detail:
          hud.bestLength > 0 ? `Maior frase repetida: ${hud.bestLength} notas.` : 'Nenhuma frase completa desta vez.',
      }}
      footer={
        <Fretboard
          tuning={tuning}
          orientation={orientation}
          showNoteNames={showNoteNames}
          maxFret={12}
          targetPosition={lit}
          detectedMidi={phase === 'playing' && turn === 'repeat' ? (audioState.pitch?.midi ?? null) : null}
          onFretClick={(_s, _f, midi) => {
            inputRef.current?.suppress(TOUCH_MUTE_SEC);
            playMidi(midi);
          }}
        />
      }
    >
      <canvas ref={canvasRef} className={`block w-full ${stageHeightClass(phase, true)}`} />
    </GameShell>
  );
};
