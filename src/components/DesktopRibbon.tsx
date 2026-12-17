import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronUp,
  FlipVertical,
  Gamepad2,
  Guitar,
  Mic,
  MicOff,
  Music2,
  PanelLeft,
  PanelRight,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import { BASS_TUNINGS } from '../music/tuning';
import { BassConfigId } from '../music/types';

export type AppTab = 'simulator' | 'importer' | 'minigame' | 'academy';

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
}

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
}) => {
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [synthMuted, setSynthMuted] = useState(bassSynth.isMuted());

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

  const vuPercent = Math.min(100, Math.round(audioState.rms * 650));
  const pitch = audioState.pitch;

  const tabs: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'simulator', label: 'Simulador', icon: <Guitar className="h-3.5 w-3.5" /> },
    { id: 'importer', label: 'Músicas & Cifras', icon: <Music2 className="h-3.5 w-3.5" /> },
    { id: 'minigame', label: 'Minigame', icon: <Gamepad2 className="h-3.5 w-3.5" /> },
    { id: 'academy', label: 'Academia (30)', icon: <BookOpen className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="relative z-40 select-none border-b border-stone-800 bg-stone-950">
      {/* 1. Desktop 36px Title Bar */}
      <div className="flex h-9 items-center gap-2.5 bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 px-3">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-amber-500 to-orange-600 text-stone-950 shadow">
            <Activity className="h-3.5 w-3.5 stroke-[2.6]" />
          </div>
          <span className="text-xs sm:text-[13px] font-bold tracking-tight text-stone-100">
            BassLab <span className="text-amber-400">Studio</span>
          </span>
          <span className="hidden md:inline-block rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-stone-400">
            Desktop
          </span>
        </div>

        <div className="hidden sm:block h-4 w-px bg-stone-700/80" />

        {/* Active Document / Study Title */}
        <div className="hidden sm:flex min-w-0 flex-1 items-center gap-2 text-xs text-stone-300">
          <span className="truncate font-medium text-stone-200">{songTitle}</span>
          <span className="shrink-0 font-mono text-[11px] text-amber-400/90">{songBpm} BPM</span>
        </div>

        {/* Right Titlebar Controls */}
        <div className="ml-auto flex items-center gap-1.5 relative">
          {/* Live Mic Pill */}
          <button
            type="button"
            onClick={handleToggleMic}
            title="Ativar ou pausar entrada de microfone / interface P10"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
              audioState.isListening
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                audioState.isListening ? 'bg-emerald-400 animate-pulse' : 'bg-stone-500'
              }`}
            />
            <span className="font-mono">
              {pitch
                ? `${pitch.noteName} · ${pitch.frequency.toFixed(0)}Hz`
                : audioState.isListening
                  ? 'Ouvindo…'
                  : 'Mic off'}
            </span>
          </button>

          {/* Audio Settings Popover Trigger */}
          <button
            type="button"
            onClick={() => {
              if (!showAudioSettings) {
                void audioInputManager.refreshDevices();
              }
              setShowAudioSettings((v) => !v);
            }}
            title="Configurações de Áudio / Interface USB"
            className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer ${
              showAudioSettings
                ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                : 'border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          {/* Quick Professor IA Sidebar Toggle */}
          <button
            type="button"
            onClick={onToggleAgent}
            title="Abrir / Recolher Professor IA na lateral"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-all cursor-pointer ${
              agentOpen
                ? 'border-amber-400 bg-amber-500 text-stone-950 shadow-sm shadow-amber-500/25'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Professor IA</span>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                aiConfigured ? (agentOpen ? 'bg-stone-950' : 'bg-emerald-400') : 'bg-rose-400'
              }`}
            />
          </button>

          {/* Audio Settings Popover */}
          {showAudioSettings && (
            <div className="absolute right-0 top-9 z-50 w-80 rounded-xl border border-stone-700 bg-stone-900 p-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-stone-800 pb-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Entrada de Áudio (Mic / Interface)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAudioSettings(false)}
                  className="text-xs text-stone-400 hover:text-white cursor-pointer"
                >
                  Fechar
                </button>
              </div>

              {audioState.error && (
                <div className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-300">
                  {audioState.error}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-stone-400 mb-1">Dispositivo de Entrada</label>
                  <select
                    value={audioState.selectedDeviceId}
                    onChange={(e) => void audioInputManager.setDevice(e.target.value)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-stone-200 outline-none focus:border-amber-500"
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
                  <div className="flex justify-between text-stone-400 mb-1">
                    <span>Ganho de Entrada</span>
                    <span className="font-mono text-stone-200">{audioState.gain.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={4.5}
                    step={0.1}
                    value={audioState.gain}
                    onChange={(e) => audioInputManager.setGain(parseFloat(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-stone-400 mb-1">
                    <span>Noise Gate (Filtro de Ruído)</span>
                    <span className="font-mono text-stone-200">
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
                    className="w-full accent-amber-500"
                  />
                </div>

                <label className="flex items-start gap-2 rounded-lg border border-stone-800 bg-stone-950/70 p-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={octaveTolerant}
                    onChange={(e) => onToggleOctaveTolerant(e.target.checked)}
                    className="mt-0.5 accent-amber-500"
                  />
                  <div>
                    <span className="block font-medium text-stone-200">
                      Modo Microfone / Caixa (Tolerância de Oitava)
                    </span>
                    <span className="text-[11px] text-stone-400 leading-tight block mt-0.5">
                      Microfones de notebook/tablet captam mais os harmônicos (82Hz) do que o E1 (41Hz).
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subtle TSCC-style studio accent hairline */}
      <div className="h-[2px] w-full desktop-title-accent" />

      {/* 2. Desktop Ribbon Tab Strip */}
      <div className="flex items-end justify-between gap-2 border-b border-stone-800 bg-stone-900/90 px-2.5 pt-1">
        <div className="flex items-end gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-t-lg border border-b-0 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'border-stone-700 bg-stone-950 text-amber-400 font-semibold -mb-px pb-[7px]'
                    : 'border-transparent text-stone-400 hover:bg-stone-800/70 hover:text-stone-200'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleRibbonCollapsed}
          title={ribbonCollapsed ? 'Expandir barra Ribbon' : 'Recolher barra Ribbon'}
          className="mb-1 flex items-center gap-1 rounded-md border border-stone-800 bg-stone-950 px-2 py-0.5 text-[11px] text-stone-400 hover:text-stone-200 cursor-pointer shrink-0"
        >
          {ribbonCollapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{ribbonCollapsed ? 'Faixa' : 'Recolher'}</span>
        </button>
      </div>

      {/* 3. Collapsible Desktop Ribbon Body */}
      {!ribbonCollapsed && (
        <div className="flex items-stretch overflow-x-auto bg-stone-950/95 px-2 py-1.5 gap-1">
          {/* Fixed Left Action Group (ribbon-fixo) */}
          <div className="flex items-center gap-1 border-r border-stone-800 pr-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleMic}
              aria-pressed={audioState.isListening}
              className={`ribbon-btn ${
                audioState.isListening
                  ? '!border-emerald-500/50 !bg-emerald-500/15 !text-emerald-300'
                  : 'text-stone-200'
              }`}
            >
              {audioState.isListening ? (
                <Mic className="h-4 w-4 text-emerald-400 animate-pulse" />
              ) : (
                <MicOff className="h-4 w-4 text-stone-400" />
              )}
              <span>{audioState.isListening ? 'Ouvindo' : 'Mic / P10'}</span>
              <div className="h-1 w-10 overflow-hidden rounded-full bg-stone-800">
                <div
                  className="h-full bg-emerald-400 transition-all duration-75"
                  style={{ width: `${audioState.isListening ? vuPercent : 0}%` }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-pressed={!synthMuted}
              className="ribbon-btn text-stone-200"
              title={synthMuted ? 'Ativar som do baixo virtual' : 'Silenciar baixo virtual'}
            >
              {synthMuted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-sky-400" />
              )}
              <span>{synthMuted ? 'Baixo Mudo' : 'Som Baixo'}</span>
            </button>

            <div className="flex flex-col justify-center px-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 mb-0.5">
                Afinação
              </span>
              <select
                aria-label="Afinação e cordas do contrabaixo"
                value={tuningId}
                onChange={(e) => onChangeTuning(e.target.value as BassConfigId)}
                className="rounded-md border border-stone-700 bg-stone-900 px-2 py-1 text-xs font-medium text-stone-100 outline-none focus:border-amber-500 cursor-pointer"
              >
                {Object.values(BASS_TUNINGS).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Painéis Group */}
          <div className="flex items-center gap-1 border-r border-stone-800 px-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLeft}
              aria-pressed={leftOpen}
              className="ribbon-btn text-stone-200"
              title="Mostrar ou recolher painel Explorador à esquerda"
            >
              <PanelLeft className="h-4 w-4 text-amber-400" />
              <span>Explorador</span>
            </button>

            <button
              type="button"
              onClick={onToggleAgent}
              aria-pressed={agentOpen}
              className="ribbon-btn text-stone-200"
              title="Mostrar ou recolher Professor IA na lateral direita"
            >
              <PanelRight className="h-4 w-4 text-amber-400" />
              <span>Professor IA</span>
            </button>
          </div>

          {/* Braço & Exibição Group */}
          <div className="flex items-center gap-1 border-r border-stone-800 px-2 shrink-0">
            <button
              type="button"
              onClick={onToggleOrientation}
              aria-pressed={orientation === 'pov'}
              className="ribbon-btn text-stone-200"
              title="Alternar orientação do braço (Tablatura vs Músico POV)"
            >
              <FlipVertical className="h-4 w-4 text-sky-400" />
              <span>{orientation === 'tab' ? 'Visão Tab' : 'Visão POV'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleShowNoteNames}
              aria-pressed={showNoteNames}
              className="ribbon-btn text-stone-200"
              title="Mostrar nome das notas ou números de casas/graus"
            >
              <Tag className="h-4 w-4 text-emerald-400" />
              <span>{showNoteNames ? 'Rótulo: Notas' : 'Rótulo: Casas'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!showAudioSettings) void audioInputManager.refreshDevices();
                setShowAudioSettings((v) => !v);
              }}
              aria-pressed={showAudioSettings}
              className="ribbon-btn text-stone-200"
            >
              <SlidersHorizontal className="h-4 w-4 text-stone-300" />
              <span>Config Áudio</span>
            </button>
          </div>

          {/* Assistente IA Group */}
          <div className="flex items-center gap-1 px-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAIConfig}
              className="ribbon-btn text-stone-200"
              title="Configurar provedor de IA (OpenRouter, Gemini, OpenAI, Claude, Local)"
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span>Config IA</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
