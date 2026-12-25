import React, { useEffect, useRef, useState } from 'react';
import { audioInputManager } from '../../audio/pitchDetector';
import { gameSfx } from '../../games/gameSfx';
import {
  createFlight,
  FLIGHT_LEVELS,
  FLIGHT_MAX_FRET,
  flightAccuracy,
  flightMultiplier,
  FlightSection,
  FlightState,
  foldOctave,
  sectionAt,
  stepFlight,
  tunnelAt,
  upcomingSection,
} from '../../games/pitchFlight';
import { midiToShortName } from '../../music/tuning';
import { GamePhase, GameShell, MinigameProps, stageHeightClass } from './GameShell';
import { CANVAS_FONT, getStageColors, STAGE_BACKGROUND, STAGE_DANGER, STAGE_SUCCESS } from '../stage';
import { useGameLoop } from './useGameLoop';

/** Leitura mais velha que isso conta como silêncio. */
const PITCH_HOLD_SEC = 0.25;
/** Meia janela de análise + suavização da altitude, além da latência calibrada. */
const DETECTION_LAG_SEC = 0.08;
const ALTITUDE_TAU_SEC = 0.04;
/** Semitons visíveis abaixo da corda solta e acima da última casa. */
const VIEW_MARGIN = 1.5;
const AXIS_W = 62;
const TRAIL_SEC = 1.2;

const KIND_LABEL: Record<FlightSection['kind'], string> = {
  hold: 'Sustente',
  slide: 'Slide',
  bend: 'Bend de meio tom',
};

function describeSection(s: FlightSection, stringMidi: number): string {
  const from = `casa ${s.startFret} (${midiToShortName(stringMidi + s.startFret)})`;
  if (s.kind === 'slide') return `Slide: ${from} até casa ${s.endFret} (${midiToShortName(stringMidi + s.endFret)})`;
  return `${KIND_LABEL[s.kind]}: ${from}`;
}

export const PitchFlightGame: React.FC<MinigameProps> = ({
  tuning,
  audioState,
  octaveTolerant,
  scores,
  onFinished,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<FlightState | null>(null);
  const altitudeRef = useRef<number | null>(null);
  const trailRef = useRef<Array<{ t: number; midi: number; inside: boolean | null }>>([]);
  const pointerMidiRef = useRef<number | null>(null);
  const keysRef = useRef({ up: false, down: false });
  const keyMidiRef = useRef<number | null>(null);
  const viewRef = useRef({ lo: 0, hi: 1, h: 1 });
  const hudAtRef = useRef(0);
  const micGameRef = useRef(false);

  const [levelId, setLevelId] = useState(FLIGHT_LEVELS[0].id);
  // Corda A (ou a equivalente meio tom abaixo) como padrão
  const [stringIndex, setStringIndex] = useState(() =>
    Math.max(
      0,
      tuning.strings.findIndex((s) => s.midi >= 32)
    )
  );
  const [phase, setPhase] = useState<GamePhase>('ready');
  const [hud, setHud] = useState({ score: 0, energy: 100, accuracy: 0, mult: 1, finished: false });

  const level = FLIGHT_LEVELS.find((l) => l.id === levelId) ?? FLIGHT_LEVELS[0];
  const string = tuning.strings[stringIndex];
  const scoreKey = `minigame:voo:${level.id}`;
  const lo = string.midi - VIEW_MARGIN;
  const hi = string.midi + FLIGHT_MAX_FRET + VIEW_MARGIN;

  const isActive = phase === 'playing' || phase === 'paused';
  useEffect(() => {
    if (!isActive) return;
    const set = (down: boolean) => (e: KeyboardEvent) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      keysRef.current[e.key === 'ArrowUp' ? 'up' : 'down'] = down;
    };
    const onDown = set(true);
    const onUp = set(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [isActive]);

  const handleStart = () => {
    gameRef.current = createFlight(string.midi, level);
    altitudeRef.current = null;
    trailRef.current = [];
    pointerMidiRef.current = null;
    keyMidiRef.current = null;
    // Lido do gerenciador: o microfone pode ter acabado de ligar neste mesmo clique
    micGameRef.current = audioInputManager.getState().isListening;
    setHud({ score: 0, energy: 100, accuracy: 0, mult: 1, finished: false });
    setPhase('playing');
  };

  const handleTogglePause = () =>
    setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p));

  /** Altura pedida pelo dedo, pelas setas ou pelo baixo, nesta ordem. null = silêncio. */
  const readTarget = (g: FlightState, dt: number, lag: number): number | null => {
    if (pointerMidiRef.current !== null) return pointerMidiRef.current;
    const { up, down } = keysRef.current;
    if (up || down) {
      const from = keyMidiRef.current ?? altitudeRef.current ?? (lo + hi) / 2;
      keyMidiRef.current = Math.max(lo, Math.min(hi, from + (up ? 1 : -1) * 7 * dt));
    }
    const now = audioInputManager.getContextTime();
    const frames = audioInputManager.getFramesSince(now - PITCH_HOLD_SEC);
    if (frames.length === 0) return keyMidiRef.current;
    keyMidiRef.current = null;
    // Mediana de 3 quadros descarta o salto isolado do ataque
    const recent = frames
      .slice(-3)
      .map((f) => f.exactMidi)
      .sort((a, b) => a - b);
    const t = g.time - lag;
    const section = upcomingSection(g.course, t);
    const reference = section ? tunnelAt(section, t).midi : (altitudeRef.current ?? string.midi);
    return foldOctave(recent[Math.floor(recent.length / 2)], reference, octaveTolerant);
  };

  const setPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const view = viewRef.current;
    const k = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
    pointerMidiRef.current = view.lo + k * (view.hi - view.lo);
  };

  useGameLoop(canvasRef, (ctx, w, h, dt) => {
    viewRef.current = { lo, hi, h };
    const g = gameRef.current;
    const lag = micGameRef.current
      ? Math.min(0.4, audioInputManager.getLatencySec() + DETECTION_LAG_SEC)
      : 0;

    if (g && phase === 'playing') {
      const target = readTarget(g, dt, lag);
      if (target === null) {
        altitudeRef.current = null;
      } else {
        const cur = altitudeRef.current;
        altitudeRef.current = cur === null ? target : cur + (target - cur) * (1 - Math.exp(-dt / ALTITUDE_TAU_SEC));
      }
      const wasInside = g.inside;
      stepFlight(g, dt, altitudeRef.current, lag);
      if (wasInside === true && g.inside === false) gameSfx.fail();
      const t = g.time - lag;
      if (altitudeRef.current !== null) {
        trailRef.current.push({ t, midi: altitudeRef.current, inside: g.inside });
      }
      while (trailRef.current.length > 0 && trailRef.current[0].t < t - TRAIL_SEC) trailRef.current.shift();

      hudAtRef.current += dt;
      if (hudAtRef.current > 0.1 || g.over) {
        hudAtRef.current = 0;
        setHud({
          score: Math.round(g.score),
          energy: Math.ceil(g.energy),
          accuracy: flightAccuracy(g),
          mult: flightMultiplier(g.streakSec),
          finished: g.finished,
        });
      }
      if (g.over) {
        if (g.finished) gameSfx.success();
        setPhase('over');
        onFinished(scoreKey, `Voo do pitch (${level.label})`, Math.round(g.score), flightAccuracy(g));
      }
    }

    // ---------- Cenário: o eixo vertical é o braço da corda escolhida ----------
    const yOf = (midi: number) => h - ((midi - lo) / (hi - lo)) * h;
    ctx.fillStyle = STAGE_BACKGROUND;
    ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = 'middle';
    for (let fret = 0; fret <= FLIGHT_MAX_FRET; fret++) {
      const y = yOf(string.midi + fret);
      const marked = [0, 3, 5, 7, 9, 12].includes(fret);
      ctx.fillStyle = marked ? 'rgba(231,229,228,0.16)' : 'rgba(231,229,228,0.06)';
      ctx.fillRect(AXIS_W, y - 0.5, w - AXIS_W, 1);
    }

    const time = g?.time ?? 0;
    const t = time - lag;
    const shipX = AXIS_W + (w - AXIS_W) * 0.24;
    const pxPerSec = Math.max(80, (w - shipX) / 5);
    const xOf = (time2: number) => shipX + (time2 - t) * pxPerSec;

    // ---------- Túneis ----------
    ctx.save();
    ctx.beginPath();
    ctx.rect(AXIS_W, 0, w - AXIS_W, h);
    ctx.clip();
    for (const s of g?.course ?? []) {
      if (xOf(s.end) < AXIS_W || xOf(s.start) > w) continue;
      const live = s === sectionAt(g?.course ?? [], t);
      ctx.beginPath();
      s.points.forEach((p, i) => ctx[i === 0 ? 'moveTo' : 'lineTo'](xOf(p.t), yOf(p.midi + p.half)));
      [...s.points].reverse().forEach((p) => ctx.lineTo(xOf(p.t), yOf(p.midi - p.half)));
      ctx.closePath();
      ctx.fillStyle = live && g?.inside === false ? 'rgba(255,123,123,0.22)' : `${string.color}33`;
      ctx.fill();
      ctx.strokeStyle = live && g?.inside === false ? STAGE_DANGER : string.color;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.beginPath();
      s.points.forEach((p, i) => ctx[i === 0 ? 'moveTo' : 'lineTo'](xOf(p.t), yOf(p.midi)));
      ctx.strokeStyle = 'rgba(250,250,249,0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.font = `800 15px ${CANVAS_FONT}`;
      const first = s.points[0];
      const labelY = yOf(first.midi + first.half) - 12;
      ctx.fillText(
        s.kind === 'slide' ? `casa ${s.startFret} → ${s.endFret}` : s.kind === 'bend' ? `casa ${s.startFret}, bend` : `casa ${s.startFret}`,
        xOf(s.start) + 4,
        labelY < 12 ? yOf(first.midi - first.half) + 14 : labelY
      );
    }

    // Linha do "toque agora": adiantada pela latência em relação à nave
    if (lag > 0) {
      const px = xOf(time);
      ctx.strokeStyle = getStageColors().accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
      ctx.fillStyle = getStageColors().accent;
      ctx.font = `700 11px ${CANVAS_FONT}`;
      ctx.fillText('toque aqui', px + 6, h - 10);
    }

    // ---------- Rastro e nave ----------
    for (const p of trailRef.current) {
      ctx.globalAlpha = Math.max(0, 1 - (t - p.t) / TRAIL_SEC) * 0.8;
      ctx.fillStyle = p.inside === false ? STAGE_DANGER : p.inside ? STAGE_SUCCESS : '#8b919d';
      ctx.fillRect(xOf(p.t) - 2, yOf(p.midi) - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    const altitude = altitudeRef.current;
    if (g && altitude !== null) {
      const y = Math.max(8, Math.min(h - 8, yOf(altitude)));
      ctx.fillStyle = g.inside === false ? STAGE_DANGER : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(shipX + 18, y);
      ctx.lineTo(shipX - 12, y - 11);
      ctx.lineTo(shipX - 5, y);
      ctx.lineTo(shipX - 12, y + 11);
      ctx.closePath();
      ctx.fill();
    } else if (g && phase === 'playing') {
      ctx.fillStyle = '#8b919d';
      ctx.textAlign = 'center';
      ctx.font = `700 13px ${CANVAS_FONT}`;
      ctx.fillText('sem som', shipX, h / 2);
    }
    ctx.restore();

    // ---------- Eixo: casas ----------
    ctx.fillStyle = '#17191e';
    ctx.fillRect(0, 0, AXIS_W, h);
    ctx.textAlign = 'left';
    for (let fret = 0; fret <= FLIGHT_MAX_FRET; fret++) {
      const marked = [0, 3, 5, 7, 9, 12].includes(fret);
      ctx.fillStyle = marked ? '#ffffff' : '#8b919d';
      ctx.font = `${marked ? 800 : 500} 12px ${CANVAS_FONT}`;
      ctx.fillText(`${String(fret).padStart(2, ' ')} ${midiToShortName(string.midi + fret)}`, 10, yOf(string.midi + fret));
    }

    const next = g && phase === 'playing' ? upcomingSection(g.course, t) : null;
    if (next) {
      const text = describeSection(next, string.midi);
      ctx.font = `800 16px ${CANVAS_FONT}`;
      ctx.textAlign = 'right';
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(10,11,14,0.85)';
      ctx.beginPath();
      ctx.roundRect(w - tw - 34, 10, tw + 24, 30, 8);
      ctx.fill();
      ctx.fillStyle = getStageColors().accent;
      ctx.fillText(text, w - 22, 26);
    }
  });

  return (
    <GameShell
      name="Voo do pitch"
      tagline="A altura da nota pilota a nave. Fique dentro do túnel com notas longas, slides e bends."
      levels={FLIGHT_LEVELS}
      levelId={levelId}
      onChangeLevel={(id) => {
        setLevelId(id);
        setPhase('ready');
      }}
      extraControls={
        <select
          aria-label="Corda do voo"
          value={stringIndex}
          disabled={isActive}
          onChange={(e) => {
            setStringIndex(Number(e.target.value));
            setPhase('ready');
          }}
          className="desk-input px-2.5 py-2 text-xs disabled:opacity-50"
        >
          {tuning.strings.map((s) => (
            <option key={s.index} value={s.index}>
              Corda {s.name}
            </option>
          ))}
        </select>
      }
      phase={phase}
      onStart={handleStart}
      onTogglePause={handleTogglePause}
      audioState={audioState}
      bestScore={scores[scoreKey]?.bestScore}
      hud={[
        { label: 'Pontos', value: String(hud.score) },
        { label: 'Bônus', value: `${hud.mult}x` },
        { label: 'Energia', value: `${hud.energy}%`, warn: hud.energy <= 35 },
        { label: 'No túnel', value: `${hud.accuracy}%` },
      ]}
      howTo={[
        `O voo inteiro é na corda ${string.name}. A escala à esquerda mostra as casas.`,
        'Toque quando a entrada do túnel chegar à linha "toque aqui" e deixe a nota soar até o fim.',
        'Fora do túnel ou em silêncio dentro dele, a energia cai. Zerou, acabou.',
      ]}
      touchHint="Sem o baixo, arraste o dedo para cima e para baixo na tela, ou use as setas do teclado."
      result={{
        title: hud.finished ? 'Voo completo' : 'Sem energia',
        score: hud.score,
        accuracy: hud.accuracy,
        detail: hud.finished
          ? `Você atravessou os ${level.sections} túneis.`
          : 'A nave ficou tempo demais fora do túnel.',
      }}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setPointer(e);
        }}
        onPointerMove={(e) => {
          if (pointerMidiRef.current !== null) setPointer(e);
        }}
        onPointerUp={() => {
          pointerMidiRef.current = null;
        }}
        onPointerCancel={() => {
          pointerMidiRef.current = null;
        }}
        className={`block w-full touch-none ${stageHeightClass(phase, false)}`}
      />
    </GameShell>
  );
};
