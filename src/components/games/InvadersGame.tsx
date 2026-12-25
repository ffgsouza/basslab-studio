import React, { useCallback, useRef, useState } from 'react';
import { BassInput } from '../../games/bassInput';
import { gameSfx } from '../../games/gameSfx';
import {
  createInvaders,
  INVADERS_LEVELS,
  INVADERS_LIVES,
  Invader,
  invadersAccuracy,
  invadersMultiplier,
  InvadersState,
  shootInvaders,
  stepInvaders,
} from '../../games/invaders';
import { getDisplayStringOrder, midiToNoteName, midiToShortName } from '../../music/tuning';
import { Fretboard } from '../Fretboard';
import { GamePhase, GameShell, MinigameProps, stageHeightClass } from './GameShell';
import { CANVAS_FONT, getStageColors, STAGE_BACKGROUND, STAGE_DANGER } from '../stage';
import { useGameLoop } from './useGameLoop';

/** Desenho do inimigo, 11x8. */
const SPRITE = [
  '..#.....#..',
  '#..#...#..#',
  '#.#######.#',
  '###.###.###',
  '###########',
  '.#########.',
  '..#.....#..',
  '.#.......#.',
];

const TOP_PAD = 14;
const BASE_HEIGHT = 46;
/** Som do próprio app (toque na tela) que o microfone não deve contar como nota. */
const TOUCH_MUTE_SEC = 1;

interface Shot {
  x: number;
  y: number;
  color: string;
  text: string;
  age: number;
}

interface Hud {
  score: number;
  combo: number;
  wave: number;
  lives: number;
  accuracy: number;
}

const EMPTY_HUD: Hud = { score: 0, combo: 0, wave: 1, lives: INVADERS_LIVES, accuracy: 0 };

export const InvadersGame: React.FC<MinigameProps> = ({
  tuning,
  orientation,
  showNoteNames,
  audioState,
  octaveTolerant,
  scores,
  onFinished,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<InvadersState | null>(null);
  const inputRef = useRef<BassInput | null>(null);
  const shotsRef = useRef<Shot[]>([]);
  const messageRef = useRef<{ text: string; color: string; age: number } | null>(null);
  const sizeRef = useRef({ w: 1, h: 1 });

  const [levelId, setLevelId] = useState(INVADERS_LEVELS[0].id);
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [hud, setHud] = useState<Hud>(EMPTY_HUD);

  const level = INVADERS_LEVELS.find((l) => l.id === levelId) ?? INVADERS_LEVELS[0];
  const scoreKey = `minigame:invasores:${level.id}`;

  const syncHud = useCallback((g: InvadersState) => {
    setHud({
      score: g.score,
      combo: g.combo,
      wave: g.wave,
      lives: g.lives,
      accuracy: invadersAccuracy(g),
    });
  }, []);

  const handleStart = () => {
    gameRef.current = createInvaders(tuning, level);
    inputRef.current ??= new BassInput();
    inputRef.current.arm();
    shotsRef.current = [];
    messageRef.current = { text: 'Onda 1', color: getStageColors().accent, age: 0 };
    setHud(EMPTY_HUD);
    setPhase('playing');
  };

  const handleTogglePause = () => {
    if (phase === 'paused') inputRef.current?.arm();
    setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p));
  };

  const laneOrder = getDisplayStringOrder(tuning, 'pov');

  const enemyPosition = (e: Invader, w: number, h: number) => ({
    x: ((laneOrder.indexOf(e.stringIndex) + 0.5) * w) / tuning.stringCount,
    y: TOP_PAD + 26 + e.progress * (h - BASE_HEIGHT - TOP_PAD - 60),
  });

  const playMidi = (exactMidi: number) => {
    const g = gameRef.current;
    if (!g || phase !== 'playing') return;
    const shot = shootInvaders(g, exactMidi, octaveTolerant);
    if (shot.type === 'idle') return;
    if (shot.type === 'hit') {
      const pos = enemyPosition(shot.enemy, sizeRef.current.w, sizeRef.current.h);
      shotsRef.current.push({
        ...pos,
        color: tuning.strings[shot.enemy.stringIndex].color,
        text: `+${shot.points}`,
        age: 0,
      });
      gameSfx.hit();
    } else {
      messageRef.current = { text: `${midiToNoteName(exactMidi)} não está na tela`, color: STAGE_DANGER, age: 0 };
    }
    syncHud(g);
  };

  useGameLoop(canvasRef, (ctx, w, h, dt) => {
    sizeRef.current = { w, h };
    const g = gameRef.current;

    if (g && phase === 'playing') {
      for (const note of inputRef.current?.poll() ?? []) playMidi(note.exactMidi);
      const events = stepInvaders(g, dt);
      for (const ev of events) {
        if (ev.type === 'escape') {
          gameSfx.fail();
          messageRef.current = {
            text: `Passou: ${midiToShortName(ev.enemy.midi)} na corda ${tuning.strings[ev.enemy.stringIndex].name}, casa ${ev.enemy.fret}`,
            color: STAGE_DANGER,
            age: 0,
          };
        } else if (ev.type === 'wave') {
          gameSfx.success();
          messageRef.current = { text: `Onda ${ev.wave}`, color: getStageColors().accent, age: 0 };
        } else {
          setPhase('over');
          onFinished(scoreKey, `Invasores do braço (${level.label})`, g.score, invadersAccuracy(g));
        }
      }
      if (events.length > 0) syncHud(g);
    }

    // ---------- Cenário ----------
    ctx.fillStyle = STAGE_BACKGROUND;
    ctx.fillRect(0, 0, w, h);
    const laneW = w / tuning.stringCount;
    const baseY = h - BASE_HEIGHT;
    laneOrder.forEach((stringIndex, i) => {
      const s = tuning.strings[stringIndex];
      const x = (i + 0.5) * laneW;
      if (i % 2 === 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.025)';
        ctx.fillRect(i * laneW, 0, laneW, h);
      }
      ctx.fillStyle = 'rgba(214,211,209,0.28)';
      ctx.fillRect(x - s.gaugePx / 2, 0, s.gaugePx, baseY);
      ctx.fillStyle = '#17191e';
      ctx.fillRect(i * laneW, baseY, laneW, BASE_HEIGHT);
      ctx.fillStyle = s.color;
      ctx.fillRect(i * laneW + 6, baseY, laneW - 12, 4);
      ctx.font = `800 16px ${CANVAS_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Corda ${s.name}`, x, baseY + 26);
    });

    // ---------- Inimigos ----------
    for (const e of g?.enemies ?? []) {
      const { x, y } = enemyPosition(e, w, h);
      const color = tuning.strings[e.stringIndex].color;
      const px = Math.max(2, Math.min(4, laneW / 40));
      ctx.fillStyle = color;
      SPRITE.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++) {
          if (row[rx] === '#') ctx.fillRect(x + (rx - 5.5) * px, y - 26 + ry * px, px + 0.5, px + 0.5);
        }
      });
      const label = midiToShortName(e.midi);
      const hint = g?.level.showFret ? (e.fret === 0 ? 'solta' : `casa ${e.fret}`) : '';
      const boxW = Math.min(laneW - 8, 78);
      const boxH = hint ? 44 : 32;
      ctx.beginPath();
      ctx.roundRect(x - boxW / 2, y + 10, boxW, boxH, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = e.progress > 0.75 ? '#e11d48' : color;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = STAGE_BACKGROUND;
      ctx.font = `900 21px ${CANVAS_FONT}`;
      ctx.fillText(label, x, y + 27);
      if (hint) {
        ctx.font = `600 12px ${CANVAS_FONT}`;
        ctx.fillText(hint, x, y + 44);
      }
    }

    // ---------- Tiros ----------
    shotsRef.current = shotsRef.current.filter((s) => s.age < 0.7);
    for (const s of shotsRef.current) {
      const k = s.age / 0.7;
      if (s.age < 0.15) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 6 * (1 - s.age / 0.15) + 1;
        ctx.beginPath();
        ctx.moveTo(s.x, baseY);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = s.color;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 12 + k * 46;
        ctx.fillRect(s.x + Math.cos(a) * r - 3, s.y + Math.sin(a) * r - 3, 6, 6);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 18px ${CANVAS_FONT}`;
      ctx.fillText(s.text, s.x, s.y - k * 26);
      ctx.globalAlpha = 1;
      s.age += dt;
    }

    const msg = messageRef.current;
    if (msg && msg.age < 1.6) {
      ctx.globalAlpha = Math.min(1, (1.6 - msg.age) * 2);
      ctx.font = `800 18px ${CANVAS_FONT}`;
      const tw = ctx.measureText(msg.text).width + 28;
      ctx.fillStyle = 'rgba(10,11,14,0.88)';
      ctx.beginPath();
      ctx.roundRect(w / 2 - tw / 2, baseY - 46, tw, 34, 10);
      ctx.fill();
      ctx.fillStyle = msg.color;
      ctx.fillText(msg.text, w / 2, baseY - 28);
      ctx.globalAlpha = 1;
      msg.age += dt;
    }
  });

  return (
    <GameShell
      name="Invasores do braço"
      tagline="Toque a nota de cada invasor antes que ele chegue à base."
      levels={INVADERS_LEVELS}
      levelId={levelId}
      onChangeLevel={(id) => {
        setLevelId(id);
        setPhase('ready');
      }}
      phase={phase}
      onStart={handleStart}
      onTogglePause={handleTogglePause}
      audioState={audioState}
      bestScore={scores[scoreKey]?.bestScore}
      hud={[
        { label: 'Pontos', value: String(hud.score) },
        { label: 'Combo', value: `${hud.combo} (${invadersMultiplier(hud.combo)}x)` },
        { label: 'Onda', value: String(hud.wave) },
      ]}
      lives={{ left: hud.lives, total: INVADERS_LIVES }}
      howTo={[
        'Cada raia é uma corda do baixo. Ache a nota do invasor nessa corda e toque.',
        'O microfone reconhece a altura da nota, não a corda em que ela foi tocada.',
        'Três invasores na base encerram o jogo. As ondas ficam mais rápidas.',
      ]}
      touchHint="Sem o baixo, toque nas casas do braço abaixo da arena."
      result={{
        title: 'A base caiu',
        score: hud.score,
        accuracy: hud.accuracy,
        detail: `Você chegou à onda ${hud.wave}.`,
      }}
      footer={
        <Fretboard
          tuning={tuning}
          orientation={orientation}
          showNoteNames={showNoteNames}
          maxFret={12}
          detectedMidi={audioState.pitch?.midi ?? null}
          onFretClick={(_s, _f, midi) => {
            inputRef.current?.suppress(TOUCH_MUTE_SEC);
            playMidi(midi);
          }}
        />
      }
    >
      <canvas ref={canvasRef} className={`block w-full ${stageHeightClass(phase, !audioState.isListening)}`} />
    </GameShell>
  );
};
