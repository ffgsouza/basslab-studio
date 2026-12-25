import React from 'react';
import { Gauge, Minus, Plus } from 'lucide-react';

interface SpeedControlProps {
  baseBpm: number;
  speed: number;
  onChange: (nextSpeed: number) => void;
  compact?: boolean;
}

const PRESETS = [0.5, 0.75, 1.0, 1.25];

function clampSpeed(val: number): number {
  const rounded = Math.round(val * 20) / 20;
  return Math.max(0.25, Math.min(1.5, rounded));
}

export const SpeedControl: React.FC<SpeedControlProps> = ({
  baseBpm,
  speed,
  onChange,
  compact = false,
}) => {
  const effectiveBpm = Math.round(baseBpm * speed);
  const pct = Math.round(speed * 100);

  return (
    <div
      className={`desk-card-muted flex flex-wrap items-center gap-2 ${
        compact ? 'px-1' : 'px-2.5 py-1.5'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs">
        <Gauge className={`h-4 w-4 shrink-0 desk-muted ${compact ? 'hidden lg:block' : ''}`} />
        {!compact && <span className="desk-muted font-medium">Velocidade</span>}
        <span
          className="num font-bold min-w-[36px] text-right"
        >
          {pct}%
        </span>
        {!compact && <span className="num text-[12px] desk-dim">({effectiveBpm} BPM)</span>}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(clampSpeed(speed - 0.05))}
          title="Diminuir velocidade em 5%"
          aria-label="Diminuir velocidade"
          className="desk-btn flex items-center justify-center"
        >
          <Minus className="h-4 w-4" />
        </button>

        <input
          type="range"
          aria-label="Controle de velocidade de reprodução"
          min={0.25}
          max={1.5}
          step={0.05}
          value={speed}
          onChange={(e) => onChange(clampSpeed(parseFloat(e.target.value)))}
          className={`w-24 cursor-pointer ${compact ? 'hidden lg:block' : ''}`}
          style={{ accentColor: 'var(--accent)' }}
        />

        <button
          type="button"
          onClick={() => onChange(clampSpeed(speed + 0.05))}
          title="Aumentar velocidade em 5%"
          aria-label="Aumentar velocidade"
          className="desk-btn flex items-center justify-center"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-1">
        {PRESETS.map((preset) => {
          const active = Math.abs(speed - preset) < 0.01;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => onChange(preset)}
              aria-pressed={active}
              className={`num min-w-[40px]! px-1.5 text-[12px] font-semibold ${
                active ? 'desk-btn-accent' : 'desk-btn desk-muted'
              }`}
            >
              {preset}x
            </button>
          );
        })}
      </div>
    </div>
  );
};
