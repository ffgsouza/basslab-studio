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
      className={`flex flex-wrap items-center gap-1.5 rounded-md border ${
        compact ? 'px-2 py-1' : 'px-2.5 py-1.5'
      }`}
      style={
        enabled
          ? { backgroundColor: 'var(--success-soft)', borderColor: 'var(--success)' }
          : { backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }
      }
    >
      <button
        type="button"
        onClick={onToggle}
        title={enabled ? 'Desativar loop de bateria' : 'Ativar loop de bateria'}
        className="flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold transition-colors"
        style={
          enabled
            ? { backgroundColor: 'var(--primary-action)', color: '#ffffff' }
            : { backgroundColor: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' }
        }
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
        <label className="flex items-center gap-1.5 pl-1 text-[11px] desk-muted">
          <span className="hidden sm:inline">Vol</span>
          <input
            type="range"
            aria-label="Volume da bateria"
            min={0.1}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
            className="w-16 cursor-pointer"
            style={{ accentColor: 'var(--primary-action)' }}
          />
        </label>
      )}
    </div>
  );
};
