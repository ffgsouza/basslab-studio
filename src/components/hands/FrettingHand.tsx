import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { FrettingStep, restingFret } from '../../music/handPlan';
import { fingerShape } from './fingerShape';
import { FingerPaint, HandDefs, SKIN } from './HandPaint';
import { useGlide } from './useGlide';

/** Espaço livre que a mão ocupa fora do braço, do lado da corda aguda. */
export const HAND_MARGIN_PX = 74;

const FINGERS = [1, 2, 3, 4] as const;
const GLIDE_TAU_MS = 28;

export interface FrettingTarget {
  step: FrettingStep;
  stringIndex: number;
  fret: number;
  ghost?: boolean;
}

interface BoardGeometry {
  width: number;
  height: number;
  top: number;
  bottom: number;
  rowHeight: number;
  stringY: Record<number, number>;
  fretBox: Record<number, { left: number; right: number }>;
}

function measureBoard(root: HTMLElement): BoardGeometry | null {
  const cells = root.querySelectorAll<HTMLElement>('[data-string][data-fret]');
  if (cells.length === 0) return null;
  const origin = root.getBoundingClientRect();
  const geometry: BoardGeometry = {
    width: root.clientWidth,
    height: root.clientHeight,
    top: Infinity,
    bottom: -Infinity,
    rowHeight: 0,
    stringY: {},
    fretBox: {},
  };
  cells.forEach((cell) => {
    const r = cell.getBoundingClientRect();
    const top = r.top - origin.top;
    const left = r.left - origin.left;
    geometry.stringY[Number(cell.dataset.string)] = top + r.height / 2;
    geometry.fretBox[Number(cell.dataset.fret)] = { left, right: left + r.width };
    geometry.top = Math.min(geometry.top, top);
    geometry.bottom = Math.max(geometry.bottom, top + r.height);
    geometry.rowHeight = r.height;
  });
  return geometry;
}

interface FrettingHandProps {
  /** Nota que a mão está tocando ou prestes a tocar */
  current: FrettingTarget;
  /** Próxima nota, para o dedo já se preparar sobre a corda */
  next?: FrettingTarget | null;
  /** false = dedos sobre as cordas, sem apertar */
  pressing: boolean;
  /** 'tab' tem a corda aguda em cima; 'pov' tem embaixo */
  orientation: 'tab' | 'pov';
  /** Muda quando as casas mudam de lugar sem o contêiner mudar de tamanho (afinação, trastes) */
  layoutKey: string;
}

/**
 * Mão da escala desenhada sobre o braço. Deve ficar dentro do mesmo contêiner
 * relativo das casas, de onde lê a geometria real.
 */
export const FrettingHand: React.FC<FrettingHandProps> = ({ current, next, pressing, orientation, layoutKey }) => {
  const paintId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const [board, setBoard] = useState<BoardGeometry | null>(null);

  useLayoutEffect(() => {
    const root = anchorRef.current?.parentElement;
    if (!root) return;
    const update = () => setBoard(measureBoard(root));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
  }, [layoutKey]);

  return (
    <div ref={anchorRef} className="pointer-events-none absolute inset-0 z-40" aria-hidden="true">
      {board && (
        <HandDrawing
          key={`${layoutKey}-${board.width}`}
          board={board}
          paintId={paintId}
          current={current}
          next={next ?? null}
          pressing={pressing}
          orientation={orientation}
        />
      )}
    </div>
  );
};

const HandDrawing: React.FC<{
  board: BoardGeometry;
  paintId: string;
  current: FrettingTarget;
  next: FrettingTarget | null;
  pressing: boolean;
  orientation: 'tab' | 'pov';
}> = ({ board, paintId, current, next, pressing, orientation }) => {
  const { step } = current;
  // Direção em que os dedos apontam: da corda aguda para a grave
  const dir = orientation === 'tab' ? 1 : -1;
  const edge = orientation === 'tab' ? board.top : board.bottom;
  const lastFret = Math.max(...Object.keys(board.fretBox).map(Number));

  /** O dedo aperta logo atrás do traste, não no meio da casa. */
  const pressX = (fret: number) => {
    const box = board.fretBox[Math.min(Math.max(fret, 1), lastFret)];
    const overflow = Math.max(0, fret - lastFret) * (box.right - box.left);
    return box.left + (box.right - box.left) * 0.74 + overflow;
  };

  const nextIsReachable = next !== null && next.fret > 0 && next.step.position === step.position;
  // Na corda solta os dedos saem de cima das cordas para ela soar
  const handY = step.finger === 0 && !current.ghost
    ? edge + dir * board.rowHeight * 1.1
    : board.stringY[current.stringIndex] ?? edge;

  const pose = FINGERS.map((finger) => {
    const isActive = finger === step.finger;
    const isNext = !isActive && nextIsReachable && finger === next!.step.finger;
    let x = pressX(restingFret(step.position, step.span, finger));
    // Mínimo e anular dividem a casa no 1-2-4 e no mínimo recolhido
    if (finger === 3 && step.span === '1-2-4') x -= 17;
    let y = handY - dir * board.rowHeight * 0.42;
    if (isActive) {
      x = pressX(current.fret);
      y = handY;
    } else if (isNext) {
      x = pressX(next!.fret);
      y = (board.stringY[next!.stringIndex] ?? handY) - dir * board.rowHeight * 0.16;
    }
    // Um dedo vizinho na mesma casa cede espaço para o que toca
    if (finger === 3 && step.finger === 4 && Math.abs(x - pressX(current.fret)) < 12) x -= 17;
    if (finger === 4 && step.finger === 3 && Math.abs(x - pressX(current.fret)) < 12) x += 17;
    // Dedos livres nunca recuam para fora do braço
    const minReach = edge + dir * board.rowHeight * 0.2;
    y = dir > 0 ? Math.max(y, minReach) : Math.min(y, minReach);
    return { finger, isActive, isNext, x, y };
  });

  const palmX = pose.reduce((sum, p) => sum + p.x, 0) / 4;
  const spread = Math.min(38, Math.max(24, (pose[3].x - pose[0].x) / 4.2));
  const glided = useGlide([palmX, spread, ...pose.flatMap((p) => [p.x, p.y])], GLIDE_TAU_MS);
  const [gPalmX, gSpread] = glided;

  const knuckleY = edge - dir * 38;
  const fingers = pose.map((p, i) => {
    const tip = { x: glided[2 + i * 2], y: glided[3 + i * 2] };
    const base = {
      x: gPalmX + (i - 1.5) * gSpread,
      y: knuckleY + dir * [3, 0, 2, 9][i],
    };
    const bend = {
      x: tip.x * 0.8 + base.x * 0.2 + (i - 1.5) * 2,
      y: base.y + (tip.y - base.y) * 0.42,
    };
    const width = [25, 26, 25, 21][i];
    return { ...p, tip, base, shape: fingerShape(base, bend, tip, width, width * 0.74) };
  });

  const active = fingers.find((f) => f.isActive);
  const settled =
    active !== undefined && Math.hypot(active.tip.x - active.x, active.tip.y - active.y) < 5;
  const contact = pressing && settled && active;

  // Do lado de cima há ainda a régua de casas entre o braço e a margem
  const wristY = orientation === 'tab' ? 0 : board.height;
  const first = fingers[0].base;
  const pinky = fingers[3].base;
  const out = gSpread / 2 + 2;
  // Contorno do dorso com uma saliência por articulação, cobrindo a base dos dedos
  const palm =
    `M${gPalmX - gSpread * 1.2} ${wristY}` +
    `Q${first.x - out - 4} ${first.y - dir * 16} ${first.x - out} ${first.y + dir * 2}` +
    fingers
      .map(({ base }) => `Q${base.x} ${base.y + dir * 17} ${base.x + out} ${base.y + dir * 1}`)
      .join('') +
    `Q${pinky.x + out + 3} ${pinky.y - dir * 18} ${gPalmX + gSpread * 1.35} ${wristY}Z`;

  // Polegar atrás do braço, na altura do dedo 2, no meio da largura
  const thumb = { x: fingers[1].tip.x - 4, y: (board.top + board.bottom) / 2 };

  return (
    <svg width={board.width} height={board.height} className="absolute inset-0 overflow-visible">
      <HandDefs id={paintId} flip={dir < 0} />
      <rect
        x={thumb.x - 13}
        y={thumb.y - 26}
        width={26}
        height={52}
        rx={13}
        fill="none"
        stroke={SKIN.light}
        strokeWidth={1.5}
        strokeDasharray="4 4"
        opacity={0.4}
      />
      {contact && (
        <circle
          cx={active.tip.x}
          cy={active.tip.y}
          r={17}
          fill={current.ghost ? 'none' : 'var(--accent)'}
          fillOpacity={0.35}
          stroke="var(--accent)"
          strokeWidth={2}
          strokeDasharray={current.ghost ? '4 3' : undefined}
        />
      )}
      {[...fingers]
        .sort((a, b) => Number(a.isActive) - Number(b.isActive) || b.finger - a.finger)
        .map((f) => (
          <g key={f.finger} opacity={f.isActive || f.isNext ? 0.97 : 0.82}>
            <FingerPaint
              shape={f.shape}
              paintId={paintId}
              label={String(f.finger)}
              active={f.isActive && pressing}
              upcoming={f.isNext || (f.isActive && !pressing)}
            />
          </g>
        ))}
      <path d={palm} fill={`url(#${paintId}-palm)`} />
    </svg>
  );
};
