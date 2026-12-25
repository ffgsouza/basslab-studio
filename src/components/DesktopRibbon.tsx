import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FlipVertical2,
  Guitar,
  Mic,
  MicOff,
  PanelLeft,
  Settings,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import { AppThemeId } from '../curriculum/progressStore';
import { BASS_TUNINGS } from '../music/tuning';
import { BassConfigId } from '../music/types';

export type AppTab = 'simulator' | 'tuner' | 'importer' | 'youtube' | 'minigame' | 'techniques' | 'academy';

interface DesktopRibbonProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  songTitle: string;
  songBpm: number;
  tuningId: BassConfigId;
  onChangeTuning: (id: BassConfigId) => void;
  audioState: AudioInputState;
  octaveTolerant: boolean;
  onToggleOctaveTolerant: (val: boolean) => void;
  orientation: 'tab' | 'pov';
  onToggleOrientation: () => void;
  showNoteNames: boolean;
  onToggleShowNoteNames: () => void;
  leftOpen: boolean;
  onToggleLeft: () => void;
  agentOpen: boolean;
  onToggleAgent: () => void;
  onOpenAIConfig: () => void;
  aiConfigured: boolean;
  ribbonCollapsed: boolean;
  onToggleRibbonCollapsed: () => void;
  theme: AppThemeId;
  onChangeTheme: (theme: AppThemeId) => void;
}

const TABS: { id: AppTab; label: string }[] = [
  { id: 'simulator', label: 'Simulador' },
  { id: 'tuner', label: 'Afinador' },
  { id: 'importer', label: 'Músicas & Cifras' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'minigame', label: 'Minigame' },
  { id: 'techniques', label: 'Técnicas' },
  { id: 'academy', label: 'Academia' },
];

const THEMES: { id: AppThemeId; label: string }[] = [
  { id: 'claro', label: 'Claro' },
  { id: 'gradiente', label: 'Gradiente' },
  { id: 'escuro', label: 'Escuro' },
  { id: 'madeira', label: 'Luthier' },
];

export const DesktopRibbon: React.FC<DesktopRibbonProps> = ({
  activeTab,
  onSelectTab,
  songTitle,
  songBpm,
  tuningId,
  onChangeTuning,
  audioState,
  octaveTolerant,
  onToggleOctaveTolerant,
  orientation,
  onToggleOrientation,
  showNoteNames,
  onToggleShowNoteNames,
  leftOpen,
  onToggleLeft,
  agentOpen,
  onToggleAgent,
  onOpenAIConfig,
  aiConfigured,
  ribbonCollapsed,
  onToggleRibbonCollapsed,
  theme,
  onChangeTheme,
}) => {
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [synthMuted, setSynthMuted] = useState(() => bassSynth.isMuted());

  const handleToggleMic = async () => {
    if (audioState.isListening) {
      audioInputManager.stop();
    } else {
      await audioInputManager.start();
    }
  };

  const handleToggleMute = () => {
    const next = !synthMuted;
    bassSynth.setMuted(next);
    setSynthMuted(next);
  };

  const micActive = audioState.isListening;
  const pitch = audioState.pitch;
  const activeTitleStatus = micActive
    ? `Escutando • ${pitch ? `${pitch.noteName} (${Math.round(pitch.frequency)} Hz)` : 'Sinal ativo'}`
    : 'Áudio desligado';

  return (
    <header className="relative z-40 shrink-0 select-none">
      {/* Clean 34px TSCC-style Titlebar (brand + centered doc title + single status pill) */}
      <div
        className="flex h-[34px] items-center justify-between px-3 text-[12px] transition-colors"
        style={{
          background: micActive ? 'var(--titlebar-active-bg)' : 'var(--titlebar-bg)',
          color: 'var(--titlebar-text)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Guitar className="h-4 w-4 opacity-90 shrink-0" />
          <span className="font-semibold tracking-tight whitespace-nowrap">BassLab Studio</span>
        </div>

        <div className="hidden sm:flex items-center gap-2 truncate px-4 text-center">
          <span className="font-medium truncate max-w-[360px]">{songTitle}</span>
          <span className="opacity-70 text-[11px] font-mono">({songBpm} BPM)</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] opacity-90 whitespace-nowrap">
          <span
            className={`h-2 w-2 rounded-full ${micActive ? 'bg-emerald-400 animate-pulse' : 'bg-white/40'}`}
          />
          <span>{activeTitleStatus}</span>
        </div>
      </div>

      {/* Clean Tab Strip (text-only folder tabs + compact Theme switcher + collapse chevron) */}
      <div className="desk-tab-strip flex items-end justify-between px-3 pt-1">
        <nav className="flex items-end gap-0.5 overflow-x-auto" aria-label="Abas principais">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`px-3.5 py-1.5 text-[12px] rounded-t-md border transition-colors whitespace-nowrap -mb-px ${
                  active ? 'font-semibold border-b-0' : 'border-transparent desk-hover'
                }`}
                style={
                  active
                    ? {
                        backgroundColor: 'var(--ribbon-bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--accent)',
                      }
                    : { color: 'var(--text-muted)' }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 pb-1 shrink-0">
          <label className="flex items-center gap-1.5 text-[11px] desk-muted">
            <span className="hidden md:inline">Tema</span>
            <select
              aria-label="Tema da interface"
              value={theme}
              onChange={(e) => onChangeTheme(e.target.value as AppThemeId)}
              className="desk-input px-2 py-0.5 text-[11px]"
            >
              {THEMES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onToggleRibbonCollapsed}
            title={ribbonCollapsed ? 'Expandir barra de ferramentas' : 'Recolher barra de ferramentas'}
            className="desk-btn p-1 desk-muted"
          >
            {ribbonCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Ribbon Body */}
      {!ribbonCollapsed && (
        <div className="desk-ribbon-body relative flex flex-wrap items-center gap-2 px-3 py-1.5">
          {/* Group 1: Áudio & Instrumento */}
          <div className="flex items-center gap-1 pr-3 border-r desk-border">
            <button
              type="button"
              onClick={() => void handleToggleMic()}
              aria-pressed={micActive}
              className={`ribbon-btn ${micActive ? 'active' : ''}`}
              title="Ligar ou desligar microfone / interface P10"
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-md text-white"
                style={{
                  backgroundColor: micActive ? 'var(--danger)' : 'var(--primary-action)',
                }}
              >
                {micActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </span>
              <span>{micActive ? 'Parar Mic' : 'Ativar Mic'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-pressed={!synthMuted}
              className="ribbon-btn"
              title={synthMuted ? 'Ativar som do baixo virtual' : 'Silenciar baixo virtual'}
            >
              {synthMuted ? (
                <VolumeX className="h-4 w-4" style={{ color: 'var(--danger)' }} />
              ) : (
                <Volume2 className="h-4 w-4 desk-muted" />
              )}
              <span>{synthMuted ? 'Baixo Mudo' : 'Som Baixo'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAudioSettings((v) => !v)}
              className={`ribbon-btn ${showAudioSettings ? 'active' : ''}`}
              title="Configurar placa P10, ganho, gate e tolerância de oitava"
            >
              <SlidersHorizontal className="h-4 w-4 desk-muted" />
              <span>Áudio / P10</span>
            </button>

            <div className="flex flex-col gap-0.5 px-1.5">
              <span className="text-[10px] desk-dim">Baixo / Afinação</span>
              <select
                aria-label="Afinação e cordas do contrabaixo"
                value={tuningId}
                onChange={(e) => onChangeTuning(e.target.value as BassConfigId)}
                className="desk-input px-2 py-1 text-[11px]"
              >
                {Object.values(BASS_TUNINGS).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Group 2: Braço & Exibição */}
          <div className="flex items-center gap-1 pr-3 border-r desk-border">
            <button
              type="button"
              onClick={onToggleOrientation}
              className="ribbon-btn"
              title="Alternar entre visão do músico (POV) e tablatura"
            >
              <FlipVertical2 className="h-4 w-4 desk-muted" />
              <span>{orientation === 'pov' ? 'Visão POV' : 'Visão TAB'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleShowNoteNames}
              className={`ribbon-btn ${showNoteNames ? 'active' : ''}`}
              title="Mostrar ou ocultar nomes das notas no braço"
            >
              {showNoteNames ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 desk-muted" />}
              <span>{showNoteNames ? 'Notas: Sim' : 'Notas: Não'}</span>
            </button>
          </div>

          {/* Group 3: Painéis & Professor IA */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleLeft}
              className={`ribbon-btn ${leftOpen ? 'active' : ''}`}
              title="Exibir ou ocultar painel de Biblioteca"
            >
              <PanelLeft className="h-4 w-4" />
              <span>Biblioteca</span>
            </button>

            <button
              type="button"
              onClick={onToggleAgent}
              className={`ribbon-btn ${agentOpen ? 'active' : ''}`}
              title="Abrir ou recolher painel lateral do Professor IA"
            >
              <Bot className="h-4 w-4" />
              <span>Professor IA</span>
            </button>

            <button
              type="button"
              onClick={onOpenAIConfig}
              className="ribbon-btn"
              title="Configurar modelo, assinatura ou chave API do Professor IA"
            >
              <Settings className="h-4 w-4 desk-muted" />
              <span>{aiConfigured ? 'Config. IA' : 'Ativar IA'}</span>
            </button>
          </div>

          {/* Audio / P10 Settings Popover */}
          {showAudioSettings && (
            <div className="desk-card absolute left-3 top-full mt-1 z-50 w-80 p-3 shadow-lg">
              <div className="flex items-center justify-between border-b desk-border pb-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span className="text-xs font-semibold">Entrada de Áudio (Mic / P10)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAudioSettings(false)}
                  className="desk-muted hover:opacity-80"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {audioState.error && (
                <p
                  className="mb-2.5 rounded px-2 py-1.5 text-[11px]"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  {audioState.error}
                </p>
              )}

              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block text-[11px] desk-muted mb-1">Dispositivo de entrada</label>
                  <select
                    value={audioState.selectedDeviceId}
                    onChange={(e) => void audioInputManager.setDevice(e.target.value)}
                    className="desk-input w-full px-2 py-1.5 text-xs"
                  >
                    {audioState.devices.length === 0 ? (
                      <option value="">Padrão do Sistema (ative o mic para listar)</option>
                    ) : (
                      audioState.devices.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || `Entrada de Áudio ${i + 1}`}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="desk-muted">Ganho de entrada</span>
                    <span className="font-mono" style={{ color: 'var(--accent)' }}>
                      {audioState.gain.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={4.5}
                    step={0.1}
                    value={audioState.gain}
                    onChange={(e) => audioInputManager.setGain(parseFloat(e.target.value))}
                    className="w-full"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="desk-muted">Noise Gate (Filtro de ruído)</span>
                    <span className="font-mono" style={{ color: 'var(--accent)' }}>
                      {(audioState.rmsGate * 100).toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.003}
                    max={0.06}
                    step={0.002}
                    value={audioState.rmsGate}
                    onChange={(e) => audioInputManager.setRmsGate(parseFloat(e.target.value))}
                    className="w-full"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                </div>

                <label className="flex items-start gap-2 cursor-pointer desk-card-muted p-2">
                  <input
                    type="checkbox"
                    checked={octaveTolerant}
                    onChange={(e) => onToggleOctaveTolerant(e.target.checked)}
                    className="mt-0.5"
                    style={{ accentColor: 'var(--accent)' }}
                  />
                  <div>
                    <p className="text-[11px] font-medium">Aceitar oitava equivalente</p>
                    <p className="text-[10px] desk-muted">
                      Recomendado para microfone de notebook que capta harmônicos (82 Hz).
                    </p>
                  </div>
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
