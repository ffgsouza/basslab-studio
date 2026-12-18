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
        compact ? 'px-2 py-1' : 'px-2.5 py-1.5'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs">
        <Gauge className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
        <span className="desk-muted font-medium hidden sm:inline">Velocidade</span>
        <span
          className="font-mono font-bold min-w-[40px] text-right"
          style={{ color: 'var(--accent)' }}
        >
          {pct}%
        </span>
        <span className="font-mono text-[11px] desk-dim">({effectiveBpm} BPM)</span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(clampSpeed(speed - 0.05))}
          title="Diminuir velocidade em 5%"
          aria-label="Diminuir velocidade"
          className="desk-btn flex h-6 w-6 items-center justify-center"
        >
          <Minus className="h-3 w-3" />
        </button>

        <input
          type="range"
          aria-label="Controle de velocidade de reprodução"
          min={0.25}
          max={1.5}
          step={0.05}
          value={speed}
          onChange={(e) => onChange(clampSpeed(parseFloat(e.target.value)))}
          className="w-20 sm:w-24 cursor-pointer"
          style={{ accentColor: 'var(--accent)' }}
        />

        <button
          type="button"
          onClick={() => onChange(clampSpeed(speed + 0.05))}
          title="Aumentar velocidade em 5%"
          aria-label="Aumentar velocidade"
          className="desk-btn flex h-6 w-6 items-center justify-center"
        >
          <Plus className="h-3 w-3" />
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
              className="rounded px-1.5 py-0.5 font-mono text-[11px] border transition-colors"
              style={
                active
                  ? {
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                      borderColor: 'transparent',
                      fontWeight: 700,
                    }
                  : {
                      backgroundColor: 'var(--surface)',
                      color: 'var(--text-muted)',
                      borderColor: 'var(--border)',
                    }
              }
            >
              {preset}x
            </button>
          );
        })}
      </div>
    </div>
  );
};
