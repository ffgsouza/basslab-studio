import React, { useEffect, useMemo, useRef } from 'react';
import { drawScore, GUTTER, ScoreColors, ScoreMetrics } from '../../notation/drawScore';
import { Score } from '../../notation/score';
import { BassTuning } from '../../music/types';
import { getStageColors } from '../stage';
import { barIndexAt, Region } from './region';
import { LessonPlayer } from './useLessonPlayer';

const PAPER = '#fbfaf6';
const TAP_PX = 6;

/** O destaque do tema, escurecido até ter leitura sobre o papel. */
export function inkOnPaper(hex: string): string {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  if (channels.some(Number.isNaN)) return '#b34a00';
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  let rgb = channels;
  while (luminance(rgb) > 0.165) rgb = rgb.map((c) => c * 0.94);
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

function paperColors(): ScoreColors {
  const { accent } = getStageColors();
  return {
    paper: PAPER,
    ink: '#17181c',
    line: '#85878f',
    muted: '#5c5f68',
    highlight: `${accent.length === 7 ? accent : '#ff9142'}3d`,
    cursor: inkOnPaper(accent),
  };
}

interface ScoreStripProps {
  score: Score;
  metrics: ScoreMetrics;
  tuning: BassTuning;
  region: Region;
  loop: boolean;
  player: LessonPlayer;
  width: number;
  /** Pixels por espaço da pauta. */
  space: number;
}

/** Pauta e tablatura rolando sob o cursor. Toque pula para o ponto; arrastar percorre a música. */
export const ScoreStrip: React.FC<ScoreStripProps> = ({ score, metrics, tuning, region, loop, player, width, space }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const height = Math.round(metrics.height * space);
  const cursorX = Math.max((GUTTER + 5) * space, width * 0.32);
  const stringNames = useMemo(() => tuning.strings.map((s) => s.shortName), [tuning]);
  const pixelsPerBeat = metrics.beatWidth * space;
  const { subscribe, getPosition, getLap } = player;

  // Sem lista de dependências: tema, tamanho e trecho mudam por fora e o desenho é barato
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || width === 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const draw = () => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const lap = getLap();
      drawScore(ctx, {
        score,
        metrics,
        stringNames,
        colors: paperColors(),
        space,
        width,
        cursorX,
        position: getPosition(),
        barAt: (slot) => {
          const index = barIndexAt(slot, region, loop, lap);
          return index === null ? null : score.bars[index] ?? null;
        },
      });
    };
    draw();
    return subscribe(draw);
  });

  const drag = useRef<{ x: number; position: number; moved: boolean } | null>(null);
  const clamp = (position: number) => {
    const start = loop ? 0 : getLap() * player.length;
    return Math.max(start, loop ? position : Math.min(position, start + player.length - 0.01));
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Partitura e tablatura da música, com cursor na nota atual"
      className="block w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
      style={{ height }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, position: getPosition(), moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (!d.moved && Math.abs(e.clientX - d.x) < TAP_PX) return;
        if (!d.moved) {
          d.moved = true;
          player.pause();
          d.position = getPosition();
        }
        player.seek(clamp(d.position - (e.clientX - d.x) / pixelsPerBeat));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (!d || d.moved) return;
        const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
        // O toque vale para a batida mais próxima
        const beat = Math.round((getPosition() + (x - cursorX) / pixelsPerBeat) * 2) / 2;
        if (x > GUTTER * space) player.seek(clamp(beat));
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    />
  );
};
