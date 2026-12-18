import React from 'react';
import { Bot } from 'lucide-react';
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
    <footer
      className="flex h-[26px] shrink-0 items-center justify-between gap-3 border-t desk-border px-3 text-[11px] select-none"
      style={{ backgroundColor: 'var(--status-bg)', color: 'var(--text-muted)' }}
    >
      {/* Left live status */}
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex items-center gap-1.5 shrink-0">
          <span
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: audioState.isListening ? 'var(--success)' : 'var(--text-dim)',
            }}
          />
          <span
            className={audioState.isListening ? 'font-medium' : ''}
            style={audioState.isListening ? { color: 'var(--success)' } : undefined}
          >
            {audioState.isListening ? 'Mic / P10 ativo' : 'Mic desligado'}
          </span>
          {audioState.isListening && pitch && (
            <span className="font-mono font-semibold" style={{ color: 'var(--text)' }}>
              · {pitch.noteName} ({pitch.frequency.toFixed(0)} Hz)
            </span>
          )}
        </span>

        <span className="opacity-40 hidden sm:inline">|</span>

        <span className="hidden sm:inline truncate max-w-[260px]" style={{ color: 'var(--text)' }}>
          {songTitle}
        </span>
      </div>

      {/* Center summary */}
      <div className="hidden md:flex items-center gap-2 font-mono text-[10.5px]">
        <span>{tuning.shortLabel}</span>
        <span>•</span>
        <span>{songBpm} BPM</span>
        <span>•</span>
        <span>
          Academia {completedLessons}/{totalLessons}
        </span>
      </div>

      {/* Right AI status */}
      <button
        type="button"
        onClick={onOpenAIConfig}
        className="flex items-center gap-1.5 hover:underline shrink-0"
        style={{ color: aiReady ? 'var(--accent)' : 'var(--text-muted)' }}
        title="Abrir configuração do Professor IA"
      >
        <Bot className="h-3.5 w-3.5" />
        <span>
          {aiReady
            ? `${PROVIDER_NAMES[aiConfig.provider].split(' ')[0]} · ${aiConfig.model}`
            : 'Configurar Professor IA'}
        </span>
      </button>
    </footer>
  );
};
