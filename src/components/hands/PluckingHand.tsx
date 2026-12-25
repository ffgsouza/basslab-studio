import React, { useEffect, useId, useMemo, useState } from 'react';
import { PluckStep } from '../../music/handPlan';
import { getDisplayStringOrder } from '../../music/tuning';
import { BassTuning } from '../../music/types';
import { fingerShape, Point } from './fingerShape';
import { FingerPaint, HandDefs, SKIN } from './HandPaint';
import { useGlide } from './useGlide';

const WIDTH = 360;
const ROW = 24;
const PAD_FAR = 26;
const PAD_HAND = 92;
/** O slap bate no fim do braço, antes do captador. */
const SLAP_SHIFT = -58;
const STROKE_MS = 240;
const GLIDE_TAU_MS = 30;

interface PluckingHandProps {
  tuning: BassTuning;
  orientation: 'tab' | 'pov';
  /** Ataque atual; null = mão em repouso */
  step: PluckStep | null;
  next?: PluckStep | null;
  /** Muda a cada ataque; dispara o movimento. null = parado na posição de preparo */
  tick: number | null;
  className?: string;
}

/** Tempo decorrido (0 a 1) desde o último ataque. */
function useStroke(tick: number | null): number {
  const [progress, setProgress] = useState(1);
  useEffect(() => {
    if (tick === null || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setProgress(1);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const run = (now: number) => {
      const p = Math.min(1, Math.max(0, now - start) / STROKE_MS);
      setProgress(p);
      if (p < 1) raf = requestAnimationFrame(run);
    };
    setProgress(0);
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [tick]);
  return progress;
}

/**
 * Mão do ataque sobre as cordas: indicador (i) e médio (m) em toque apoiado,
 * polegar (p) no slap e indicador no pop. Desenhada com o lado da corda grave
 * embaixo e espelhada na vertical quando a corda grave está em cima.
 */
export const PluckingHand: React.FC<PluckingHandProps> = ({
  tuning,
  orientation,
  step,
  next = null,
  tick,
  className,
}) => {
  const paintId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const progress = useStroke(tick);
  const flipped = orientation === 'pov';
  const count = tuning.stringCount;
  const height = PAD_FAR + count * ROW + PAD_HAND;

  // Coordenadas sempre com a corda grave embaixo; `screenY` espelha para o POV
  const stringY = (index: number) => PAD_FAR + (count - 1 - index) * ROW + ROW / 2;
  const screenY = (y: number) => (flipped ? height - y : y);

  const kind = step?.kind ?? 'finger';
  const slapPose =
    kind === 'slap' || kind === 'pop' || (kind === 'legato' && (next?.kind === 'slap' || next?.kind === 'pop'));
  const struck = tick !== null;
  const y = stringY(step?.stringIndex ?? 0);
  const nextY = next ? stringY(next.stringIndex) : y;
  const boardEnd = PAD_FAR + count * ROW;

  // --- Toque com os dedos: quem atacou termina apoiado na corda mais grave ---
  const fingerTip = (finger: 'i' | 'm'): number => {
    if (step?.finger === finger && kind === 'finger') return struck ? y + ROW * 0.72 : y - ROW * 0.12;
    if (next?.finger === finger && next.kind === 'finger') return nextY - ROW * 0.12;
    return y - ROW * 0.12;
  };
  const thumbRestY = step && step.thumbRest !== null ? stringY(step.thumbRest) - 2 : boardEnd + 7;
  const [iY, mY, tY, slapY, popY] = useGlide(
    [fingerTip('i'), fingerTip('m'), thumbRestY, kind === 'pop' ? stringY(0) : y, kind === 'pop' ? y : stringY(count - 1)],
    GLIDE_TAU_MS
  );

  // --- Slap: o polegar bate e volta na hora; pop: o indicador puxa a corda ---
  const recoil = Math.min(1, progress / 0.55);
  const slapLift = kind === 'slap' && struck ? recoil * 15 : 15;
  const popPull = kind === 'pop' && struck ? Math.sin(Math.PI * progress) * 16 : 0;

  const shapes = useMemo(() => {
    const dx = slapPose ? SLAP_SHIFT : 0;
    const flip = (p: Point): Point => ({ x: p.x + dx, y: flipped ? height - p.y : p.y });
    const draw = (base: Point, bend: Point, tip: Point, w: number) =>
      fingerShape(flip(base), flip(bend), flip(tip), w, w * 0.78);
    const base = boardEnd + 50;
    if (slapPose) {
      const lift = slapLift;
      return {
        i: draw({ x: 238, y: base - 4 }, { x: 236, y: popY + 26 }, { x: 214, y: popY - 5 + popPull }, 24),
        m: draw({ x: 262, y: base }, { x: 266, y: base - 34 }, { x: 246, y: base - 22 }, 24),
        p: draw({ x: 226, y: base + 6 }, { x: 178, y: slapY + 22 - lift * 0.4 }, { x: 134, y: slapY - lift }, 29),
        curled: [
          draw({ x: 284, y: base + 5 }, { x: 288, y: base - 26 }, { x: 268, y: base - 14 }, 23),
          draw({ x: 304, y: base + 12 }, { x: 306, y: base - 14 }, { x: 288, y: base - 4 }, 20),
        ],
      };
    }
    return {
      i: draw({ x: 214, y: base - 2 }, { x: 208, y: (base + iY) / 2 - 12 }, { x: 196, y: iY }, 24),
      m: draw({ x: 240, y: base - 6 }, { x: 236, y: (base + mY) / 2 - 14 }, { x: 224, y: mY }, 25),
      p: draw({ x: 204, y: base + 18 }, { x: 160, y: base + 2 }, { x: 148, y: tY }, 28),
      curled: [
        draw({ x: 264, y: base - 1 }, { x: 266, y: base - 32 }, { x: 252, y: base - 26 }, 24),
        draw({ x: 285, y: base + 8 }, { x: 288, y: base - 18 }, { x: 274, y: base - 14 }, 20),
      ],
    };
  }, [slapPose, flipped, height, boardEnd, iY, mY, tY, slapY, popY, slapLift, popPull]);

  // Dorso da mão com uma saliência por articulação, cobrindo a base dos dedos
  const k = boardEnd + 50;
  const knuckles: Array<[number, number]> = slapPose
    ? [[238, k - 4], [262, k], [284, k + 5], [304, k + 12]]
    : [[214, k - 2], [240, k - 6], [264, k - 1], [285, k + 8]];
  const pt = (x: number, py: number) => `${x + (slapPose ? SLAP_SHIFT : 0)} ${screenY(py)}`;
  const palm =
    `M${pt(knuckles[0][0] - 10, height + 4)}Q${pt(knuckles[0][0] - 24, k + 26)} ${pt(knuckles[0][0] - 13, knuckles[0][1] + 2)}` +
    knuckles.map(([x, py]) => `Q${pt(x, py - 14)} ${pt(x + 12, py + 2)}`).join('') +
    `Q${pt(knuckles[3][0] + 26, k + 26)} ${pt(knuckles[3][0] + 34, height + 4)}Z`;

  const vibrating = struck && progress < 1 ? step?.stringIndex : undefined;
  const wobble = Math.sin(progress * Math.PI * 10) * 2.4 * (1 - progress);

  const digit = (id: 'p' | 'i' | 'm') => (
    <FingerPaint
      key={id}
      shape={shapes[id]}
      paintId={paintId}
      label={id}
      active={step?.finger === id && struck}
      upcoming={struck ? next?.finger === id : step?.finger === id}
    />
  );
  const top = (a: number, b: number) => Math.min(screenY(a), screenY(b));

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${height}`}
      className={className}
      role="img"
      aria-label="Mão do ataque sobre as cordas"
    >
      <HandDefs id={paintId} />
      {/* Corpo, fim do braço, captador e ponte */}
      <rect width={WIDTH} height={height} rx={10} fill="#1c1917" />
      <rect x={0} y={top(PAD_FAR - 6, boardEnd + 6)} width={72} height={count * ROW + 12} fill="#3a2318" />
      {[22, 50].map((x) => (
        <rect key={x} x={x} y={top(PAD_FAR - 6, boardEnd + 6)} width={2.5} height={count * ROW + 12} fill="#a8a29e" />
      ))}
      <rect
        x={136}
        y={top(PAD_FAR - 8, boardEnd + 14)}
        width={30}
        height={count * ROW + 22}
        rx={6}
        fill="#0c0a09"
        stroke="#57534e"
      />
      <rect x={336} y={top(PAD_FAR - 6, boardEnd + 6)} width={24} height={count * ROW + 12} fill="#78716c" />

      {getDisplayStringOrder(tuning, 'tab').map((index) => {
        const str = tuning.strings[index];
        const lineY = screenY(stringY(index));
        const bend = vibrating === index ? wobble : 0;
        const isTarget = step?.stringIndex === index;
        return (
          <g key={index}>
            <path
              d={`M0 ${lineY}Q168 ${lineY + bend * 2} 336 ${lineY}`}
              fill="none"
              stroke={str.color}
              strokeWidth={Math.max(1.4, str.gaugePx * 0.8)}
              opacity={isTarget ? 1 : 0.55}
            />
            <text x={8} y={lineY - 5} fontSize={10} fontWeight={700} fill={str.color}>
              {str.shortName}
            </text>
          </g>
        );
      })}

      {shapes.curled
        .slice()
        .reverse()
        .map((s, i) => (
          <path key={i} d={s.outline} fill={SKIN.base} stroke={SKIN.line} strokeWidth={1.2} />
        ))}
      {!slapPose && digit('p')}
      {digit('m')}
      {digit('i')}
      <path d={palm} fill={SKIN.base} />
      {slapPose && digit('p')}
    </svg>
  );
};
