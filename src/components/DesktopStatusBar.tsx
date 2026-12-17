import React from 'react';
import { AIConfigState, isAIConfigured, PROVIDER_NAMES } from '../ai/aiClient';
import { AudioInputState } from '../audio/pitchDetector';
import { BassTuning } from '../music/types';

interface DesktopStatusBarProps {
  audioState: AudioInputState;
  tuning: BassTuning;
  songTitle: string;
  songBpm: number;
  completedLessons: number;
  totalLessons: number;
  aiConfig: AIConfigState;
  onOpenAIConfig: () => void;
}

export const DesktopStatusBar: React.FC<DesktopStatusBarProps> = ({
  audioState,
  tuning,
  songTitle,
  songBpm,
  completedLessons,
  totalLessons,
  aiConfig,
  onOpenAIConfig,
}) => {
  const aiReady = isAIConfigured(aiConfig);
  const pitch = audioState.pitch;

  return (
    <footer className="flex h-[26px] shrink-0 items-center justify-between gap-3 border-t border-stone-800 bg-stone-950 px-3 text-[11px] text-stone-400 select-none">
      {/* Left live status */}
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex items-center gap-1.5 shrink-0">
          <span
            className={`h-2 w-2 rounded-full ${
              audioState.isListening ? 'bg-emerald-400 animate-pulse' : 'bg-stone-600'
            }`}
          />
          <span className={audioState.isListening ? 'text-emerald-300 font-medium' : ''}>
            {pitch
              ? `Áudio: ${pitch.noteName} (${pitch.frequency.toFixed(1)} Hz)`
              : audioState.isListening
                ? 'Áudio: Ouvindo…'
                : 'Áudio: Inativo'}
          </span>
        </span>

        <span className="hidden sm:inline text-stone-700">|</span>
        <span className="hidden sm:inline shrink-0 text-stone-300">{tuning.shortLabel}</span>

        <span className="hidden md:inline text-stone-700">|</span>
        <span className="hidden md:inline truncate text-stone-400">
          {songTitle} · <span className="font-mono text-amber-400/90">{songBpm} BPM</span>
        </span>
      </div>

      {/* Right progress & AI badge */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="hidden sm:inline font-mono">
          Academia:{' '}
          <strong className="text-stone-200">
            {completedLessons}/{totalLessons}
          </strong>
        </span>

        <span className="hidden sm:inline text-stone-700">|</span>

        <button
          type="button"
          onClick={onOpenAIConfig}
          className="flex items-center gap-1.5 hover:text-amber-300 cursor-pointer"
          title="Abrir configuração do Professor IA"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${aiReady ? 'bg-emerald-400' : 'bg-amber-400'}`}
          />
          <span className="font-mono truncate max-w-[200px]">
            {aiReady
              ? `IA: ${PROVIDER_NAMES[aiConfig.provider].split(' ')[0]} · ${aiConfig.model}`
              : 'IA: Configurar'}
          </span>
        </button>
      </div>
    </footer>
  );
};
