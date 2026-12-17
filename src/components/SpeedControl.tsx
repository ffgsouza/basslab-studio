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
      className={`flex flex-wrap items-center gap-2 rounded-xl border border-stone-700/90 bg-stone-950/90 ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      }`}
    >
      <div className="flex items-center gap-1.5 text-xs">
        <Gauge className="h-3.5 w-3.5 text-amber-400 shrink-0" />
        <span className="text-stone-400 font-medium hidden sm:inline">Velocidade</span>
        <span className="font-mono font-bold text-amber-300 min-w-[42px] text-right">{pct}%</span>
        <span className="font-mono text-[11px] text-stone-400">({effectiveBpm} BPM)</span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(clampSpeed(speed - 0.05))}
          title="Diminuir velocidade em 5%"
          aria-label="Diminuir velocidade"
          className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800 hover:text-white cursor-pointer"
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
          className="w-24 sm:w-28 accent-amber-500 cursor-pointer"
        />

        <button
          type="button"
          onClick={() => onChange(clampSpeed(speed + 0.05))}
          title="Aumentar velocidade em 5%"
          aria-label="Aumentar velocidade"
          className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800 hover:text-white cursor-pointer"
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
              className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] transition-colors cursor-pointer ${
                active
                  ? 'bg-amber-500 text-stone-950 font-bold'
                  : 'bg-stone-900 text-stone-400 hover:bg-stone-800 hover:text-stone-200 border border-stone-800'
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
