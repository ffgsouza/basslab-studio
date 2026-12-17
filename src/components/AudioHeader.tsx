import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Gamepad2,
  Guitar,
  Mic,
  MicOff,
  Music2,
  Settings2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import { bassSynth } from '../audio/bassSynth';
import { BASS_TUNINGS } from '../music/tuning';
import { BassConfigId } from '../music/types';

export type AppTab = 'simulator' | 'importer' | 'minigame' | 'academy' | 'teacher';

interface AudioHeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  tuningId: BassConfigId;
  onChangeTuning: (id: BassConfigId) => void;
  audioState: AudioInputState;
  octaveTolerant: boolean;
  onToggleOctaveTolerant: (val: boolean) => void;
}

export const AudioHeader: React.FC<AudioHeaderProps> = ({
  activeTab,
  onSelectTab,
  tuningId,
  onChangeTuning,
  audioState,
  octaveTolerant,
  onToggleOctaveTolerant,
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
  const inTune = pitch ? Math.abs(pitch.cents) <= 15 : false;

  const navItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'simulator', label: 'Simulador', icon: <Guitar className="h-4 w-4" /> },
    { id: 'importer', label: 'Músicas & Cifras', icon: <Music2 className="h-4 w-4" /> },
    { id: 'minigame', label: 'Minigame', icon: <Gamepad2 className="h-4 w-4" /> },
    { id: 'academy', label: 'Academia', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'teacher', label: 'Professor IA', icon: <Bot className="h-4 w-4" /> },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-stone-800/90 bg-stone-950/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-stone-950 shadow-lg shadow-amber-500/20">
            <Activity className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-stone-100 leading-none">
              BassLab <span className="text-amber-400">Studio</span>
            </h1>
            <p className="mt-0.5 text-[11px] text-stone-400 hidden sm:block">
              Simulador Acadêmico &amp; Bass Hero
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 rounded-xl border border-stone-800 bg-stone-900/90 p-1 order-3 w-full justify-between sm:order-2 sm:w-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-stone-950 shadow-sm font-semibold'
                    : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Instrument & Audio Controls */}
        <div className="relative flex items-center gap-2 order-2 sm:order-3">
          {/* Tuning Selector */}
          <select
            aria-label="Afinação e cordas do contrabaixo"
            value={tuningId}
            onChange={(e) => onChangeTuning(e.target.value as BassConfigId)}
            className="rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1.5 text-xs font-medium text-stone-200 outline-none focus:border-amber-500 cursor-pointer"
          >
            {Object.values(BASS_TUNINGS).map((t) => (
              <option key={t.id} value={t.id}>
                {t.shortLabel}
              </option>
            ))}
          </select>

          {/* Synth Output Mute */}
          <button
            type="button"
            onClick={handleToggleMute}
            title={synthMuted ? 'Ativar som do contrabaixo virtual' : 'Silenciar contrabaixo virtual'}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs transition-colors cursor-pointer ${
              synthMuted
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-400'
                : 'border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            {synthMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {/* Live Pitch Readout Pill */}
          <div className="hidden md:flex items-center gap-2 rounded-lg border border-stone-800 bg-stone-900/90 px-2.5 py-1 min-w-[155px]">
            <div className="flex flex-col flex-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono font-bold text-stone-100">
                  {pitch ? pitch.noteName : audioState.isListening ? '---' : 'Sem áudio'}
                </span>
                <span
                  className={`font-mono text-[10px] ${
                    pitch
                      ? inTune
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                      : 'text-stone-500'
                  }`}
                >
                  {pitch ? `${pitch.frequency.toFixed(1)}Hz` : 'Afinação'}
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-stone-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    vuPercent > 75 ? 'bg-amber-400' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${audioState.isListening ? vuPercent : 0}%` }}
                />
              </div>
            </div>
          </div>

          {/* Mic / Interface Button */}
          <button
            type="button"
            onClick={handleToggleMic}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              audioState.isListening
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-sm shadow-emerald-500/10'
                : 'bg-stone-800 text-stone-200 border border-stone-700 hover:bg-stone-700'
            }`}
          >
            {audioState.isListening ? (
              <>
                <Mic className="h-3.5 w-3.5 animate-pulse" />
                <span className="hidden sm:inline">Ouvindo</span>
              </>
            ) : (
              <>
                <MicOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ativar Mic / P10</span>
              </>
            )}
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
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              showAudioSettings
                ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                : 'border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Settings2 className="h-4 w-4" />
          </button>

          {/* Audio Settings Popover */}
          {showAudioSettings && (
            <div className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-stone-700 bg-stone-900 p-4 shadow-2xl">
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
                      Desmarque se estiver plugado via interface USB direta.
                    </span>
                  </div>
                </label>

                {pitch && (
                  <div className="rounded-lg bg-stone-950 p-2 text-center font-mono">
                    <span className="text-stone-400">Detectado: </span>
                    <span className="font-bold text-amber-300">{pitch.noteName}</span>{' '}
                    <span className="text-stone-400">
                      ({pitch.frequency.toFixed(1)} Hz, {pitch.cents >= 0 ? `+${pitch.cents}` : pitch.cents}c)
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
