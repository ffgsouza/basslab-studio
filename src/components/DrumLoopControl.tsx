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
      className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'text-[13px]'}`}
    >
      <button
        type="button"
        onClick={onToggle}
        title={enabled ? 'Desativar loop de bateria' : 'Ativar loop de bateria'}
        aria-pressed={enabled}
        className={`flex items-center gap-1.5 px-3 text-[13px] font-semibold ${
          enabled ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
        }`}
      >
        <Drum className="h-3.5 w-3.5" />
        <span>Bateria</span>
      </button>

      <select
        aria-label="Ritmo do loop de bateria"
        value={patternId}
        onChange={(e) => onChangePattern(e.target.value as DrumPatternId)}
        className="desk-input px-2 py-1 text-xs"
      >
        {DRUM_PATTERN_LIST.map((pat) => (
          <option key={pat.id} value={pat.id}>
            {pat.name}
          </option>
        ))}
      </select>

      {!compact && volume !== undefined && onChangeVolume && (
        <label className="flex items-center gap-1.5 pl-1 text-[12px] desk-muted">
          <span className="hidden sm:inline">Vol</span>
          <input
            type="range"
            aria-label="Volume da bateria"
            min={0.1}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
            className="w-24 cursor-pointer"
            style={{ accentColor: 'var(--primary-action)' }}
          />
        </label>
      )}
    </div>
  );
};
