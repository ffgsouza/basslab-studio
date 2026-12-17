import React from 'react';
import { Drum } from 'lucide-react';
import { DRUM_PATTERN_LIST, DrumPatternId } from '../audio/drumMachine';

interface DrumLoopControlProps {
  enabled: boolean;
  onToggle: () => void;
  patternId: DrumPatternId;
  onChangePattern: (id: DrumPatternId) => void;
  volume?: number;
  onChangeVolume?: (vol: number) => void;
  compact?: boolean;
}

export const DrumLoopControl: React.FC<DrumLoopControlProps> = ({
  enabled,
  onToggle,
  patternId,
  onChangePattern,
  volume,
  onChangeVolume,
  compact = false,
}) => {
  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 rounded-xl border ${
        enabled
          ? 'border-emerald-500/40 bg-emerald-500/10'
          : 'border-stone-700 bg-stone-950'
      } ${compact ? 'px-2 py-1' : 'px-2.5 py-1.5'}`}
    >
      <button
        type="button"
        onClick={onToggle}
        title={enabled ? 'Desativar loop de bateria' : 'Ativar loop de bateria'}
        className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold cursor-pointer transition-colors ${
          enabled
            ? 'bg-emerald-500 text-stone-950'
            : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
        }`}
      >
        <Drum className="h-3.5 w-3.5" />
        <span>Bateria</span>
      </button>

      <select
        aria-label="Ritmo do loop de bateria"
        value={patternId}
        onChange={(e) => onChangePattern(e.target.value as DrumPatternId)}
        className="rounded-lg border border-stone-700/80 bg-stone-950 px-2 py-1 text-xs text-stone-100 outline-none focus:border-emerald-500 cursor-pointer"
      >
        {DRUM_PATTERN_LIST.map((pat) => (
          <option key={pat.id} value={pat.id}>
            {pat.name}
          </option>
        ))}
      </select>

      {!compact && volume !== undefined && onChangeVolume && (
        <label className="flex items-center gap-1.5 pl-1 text-[11px] text-stone-300">
          <span className="hidden sm:inline text-stone-400">Vol</span>
          <input
            type="range"
            aria-label="Volume da bateria"
            min={0.1}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
            className="w-16 accent-emerald-500 cursor-pointer"
          />
        </label>
      )}
    </div>
  );
};
