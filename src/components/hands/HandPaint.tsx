import React from 'react';
import { FingerShape } from './fingerShape';

export const SKIN = {
  light: '#f0c3a0',
  base: '#dda27a',
  shade: '#b97a55',
  line: '#7a4a31',
  nail: '#f9dfd0',
};

/** Gradientes compartilhados; `id` evita colisão entre SVGs na mesma página. */
export const HandDefs: React.FC<{ id: string; flip?: boolean }> = ({ id, flip = false }) => (
  <defs>
    <linearGradient id={`${id}-skin`} x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stopColor={SKIN.light} />
      <stop offset="0.6" stopColor={SKIN.base} />
      <stop offset="1" stopColor={SKIN.shade} />
    </linearGradient>
    {/* A mão some em direção ao punho */}
    <linearGradient id={`${id}-palm`} x1="0" x2="0" y1={flip ? '1' : '0'} y2={flip ? '0' : '1'}>
      <stop offset="0" stopColor={SKIN.shade} stopOpacity="0" />
      <stop offset="0.45" stopColor={SKIN.base} />
      <stop offset="1" stopColor={SKIN.light} />
    </linearGradient>
  </defs>
);

interface FingerProps {
  shape: FingerShape;
  paintId: string;
  label: string;
  /** Dedo que toca agora */
  active: boolean;
  /** Dedo que toca em seguida */
  upcoming?: boolean;
}

export const FingerPaint: React.FC<FingerProps> = ({ shape, paintId, label, active, upcoming = false }) => {
  const { nail } = shape;
  const badge = shape.at(0.55);
  return (
    <g>
      <path d={shape.outline} fill="#000" opacity={0.28} transform="translate(3 4)" />
      <path
        d={shape.outline}
        fill={`url(#${paintId}-skin)`}
        stroke={active ? 'var(--accent)' : SKIN.line}
        strokeWidth={active ? 2.5 : 1.2}
        strokeLinejoin="round"
      />
      {shape.creases.map((d) => (
        <path key={d} d={d} fill="none" stroke={SKIN.line} strokeWidth={0.9} opacity={0.5} />
      ))}
      <rect
        x={-nail.size * 0.28}
        y={-nail.size * 0.27}
        width={nail.size * 0.58}
        height={nail.size * 0.54}
        rx={nail.size * 0.22}
        fill={SKIN.nail}
        stroke={SKIN.shade}
        strokeWidth={0.7}
        transform={`translate(${nail.x} ${nail.y}) rotate(${nail.angle})`}
      />
      <circle
        cx={badge.x}
        cy={badge.y}
        r={9}
        fill={active ? 'var(--accent)' : '#1c1917'}
        stroke={upcoming ? 'var(--accent)' : active ? '#1c1917' : 'none'}
        strokeWidth={1.5}
        strokeDasharray={upcoming && !active ? '3 2' : undefined}
        opacity={active || upcoming ? 1 : 0.6}
      />
      <text
        x={badge.x}
        y={badge.y}
        dy="0.35em"
        textAnchor="middle"
        fontSize={12}
        fontWeight={800}
        fill={active ? 'var(--accent-text)' : '#ffffff'}
      >
        {label}
      </text>
    </g>
  );
};
