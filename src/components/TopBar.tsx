import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Eye,
  EyeOff,
  FlipVertical2,
  LibraryBig,
  Mic,
  MicOff,
  SlidersHorizontal,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import { AppThemeId } from '../curriculum/progressStore';
import { BASS_TUNINGS } from '../music/tuning';
import { BassConfigId } from '../music/types';
import { TeacherAvatarId } from '../profile/teacherAvatars';
import { useTeacherName } from '../profile/TeacherNameContext';
import { BrandMark } from './BrandMark';
import { HelpButton } from './HelpButton';
import { DragHandle } from './layout/DragHandle';
import { TeacherAvatar } from './teacher/TeacherAvatar';

interface TopBarProps {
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
  onOpenProfile: () => void;
  aiConfigured: boolean;
  teacherAvatar: TeacherAvatarId;
  theme: AppThemeId;
  onChangeTheme: (theme: AppThemeId) => void;
}

/** Amostras fixas de cada tema: fundo, cartão e destaque (mesmos valores do index.css). */
const THEMES: { id: AppThemeId; label: string; swatch: [string, string, string] }[] = [
  { id: 'estudio', label: 'Estúdio', swatch: ['#0e0f12', '#2a2e36', '#ff9142'] },
  { id: 'palco', label: 'Palco', swatch: ['#0c0f1e', '#29304f', '#ff77ae'] },
  { id: 'luthier', label: 'Luthier', swatch: ['#16100d', '#3a2d26', '#8fdcc2'] },
  { id: 'dia', label: 'Dia', swatch: ['#eceef1', '#ffffff', '#b93c08'] },
];

export const TopBar: React.FC<TopBarProps> = ({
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
  onOpenProfile,
  aiConfigured,
  teacherAvatar,
  theme,
  onChangeTheme,
}) => {
  const teacherName = useTeacherName();
  const [showSettings, setShowSettings] = useState(false);
  const [synthMuted, setSynthMuted] = useState(() => bassSynth.isMuted());
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showSettings) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!settingsRef.current?.contains(e.target as Node)) setShowSettings(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSettings(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showSettings]);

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

  const tuningSelect = (
    <select
      aria-label="Afinação e cordas do contrabaixo"
      value={tuningId}
      onChange={(e) => onChangeTuning(e.target.value as BassConfigId)}
      className="desk-input w-full px-3 text-[13px] font-medium"
    >
      {Object.values(BASS_TUNINGS).map((t) => (
        <option key={t.id} value={t.id}>
          {t.shortLabel}
        </option>
      ))}
    </select>
  );

  return (
    <header className="relative z-40 flex h-16 shrink-0 select-none items-center gap-2 px-3 sm:gap-3 sm:px-4">
      <div className="flex shrink-0 items-center gap-2.5 md:w-[172px]">
        <BrandMark className="h-8 w-8 shrink-0" />
        <span className="hidden text-[17px] font-bold tracking-tight md:inline">BassLab Studio</span>
      </div>

      <button
        type="button"
        onClick={onToggleLeft}
        aria-pressed={leftOpen}
        title="Mostrar ou ocultar a biblioteca"
        className={`flex shrink-0 items-center justify-center gap-2 px-3 text-[13px] font-semibold ${
          leftOpen ? 'desk-btn-soft-accent' : 'desk-btn'
        }`}
      >
        <LibraryBig className="h-[18px] w-[18px]" />
        <span className="hidden sm:inline">Biblioteca</span>
      </button>

      <div className="hidden min-w-0 flex-1 px-2 lg:block">
        <p className="truncate text-[14px] font-semibold leading-tight">{songTitle}</p>
        <p className="num text-[12px] leading-tight desk-muted">{songBpm} BPM</p>
      </div>
      <div className="flex-1 lg:hidden" />

      <div className="hidden w-[132px] shrink-0 sm:block">{tuningSelect}</div>

      <button
        type="button"
        onClick={() => void handleToggleMic()}
        aria-pressed={micActive}
        title="Ligar ou desligar o microfone ou a interface P10"
        className={`flex shrink-0 items-center justify-center gap-2 px-4 text-[13px] font-semibold ${
          micActive ? 'desk-btn-soft-accent' : 'desk-btn'
        }`}
      >
        {micActive ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" style={{ color: 'var(--accent)' }} />}
        <span className="num whitespace-nowrap">
          {micActive ? (pitch ? `${pitch.noteName} · ${Math.round(pitch.frequency)} Hz` : 'Ouvindo') : 'Ligar mic'}
        </span>
      </button>

      <div ref={settingsRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          aria-expanded={showSettings}
          aria-label="Ajustes de som, braço, tema e professor"
          title="Ajustes de som, braço, tema e professor"
          className={`flex items-center justify-center ${showSettings ? 'desk-btn-soft-accent' : 'desk-btn'}`}
        >
          <SlidersHorizontal className="h-[18px] w-[18px]" />
        </button>

        {showSettings && (
          <div
            data-popup=""
            className="desk-card fixed inset-x-3 top-16 flex max-h-[calc(100dvh-5rem)] flex-col overflow-hidden border desk-border sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px]"
            style={{ boxShadow: 'var(--shadow-dock)' }}
          >
            <DragHandle className="flex shrink-0 items-center justify-between gap-3 py-2 pl-4 pr-2">
              <h2 className="text-base font-semibold">Ajustes</h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label="Fechar"
                title="Fechar"
                className="desk-btn shrink-0 desk-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </DragHandle>
            <div className="min-h-0 space-y-5 overflow-y-auto px-4 pb-4">
            <section>
              <h3 className="mb-2 text-[14px] font-semibold">Tema</h3>
              <div className="grid grid-cols-4 gap-2">
                {THEMES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeTheme(item.id)}
                    aria-pressed={theme === item.id}
                    className="flex flex-col items-center gap-1.5 text-[12px] font-medium"
                  >
                    <span
                      className="flex h-12 w-full items-end justify-between rounded-md border-2 p-1.5"
                      style={{
                        backgroundColor: item.swatch[0],
                        borderColor: theme === item.id ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      <span className="h-3 w-5 rounded-full" style={{ backgroundColor: item.swatch[1] }} />
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full"
                        style={{ backgroundColor: item.swatch[2], color: item.swatch[0] }}
                      >
                        {theme === item.id && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                    </span>
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-[14px] font-semibold">Baixo e braço</h3>
              <div className="sm:hidden">{tuningSelect}</div>
              <div className="grid grid-cols-3 gap-2 text-[12px] font-medium">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-pressed={!synthMuted}
                  className="desk-card-muted desk-hover flex flex-col items-center gap-1.5 px-1 py-2.5"
                >
                  {synthMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                  {synthMuted ? 'Baixo mudo' : 'Som ligado'}
                </button>
                <button
                  type="button"
                  onClick={onToggleOrientation}
                  title="Alternar entre visão do músico (POV) e tablatura"
                  className="desk-card-muted desk-hover flex flex-col items-center gap-1.5 px-1 py-2.5"
                >
                  <FlipVertical2 className="h-5 w-5" />
                  {orientation === 'pov' ? 'Visão POV' : 'Visão TAB'}
                </button>
                <button
                  type="button"
                  onClick={onToggleShowNoteNames}
                  aria-pressed={showNoteNames}
                  className="desk-card-muted desk-hover flex flex-col items-center gap-1.5 px-1 py-2.5"
                >
                  {showNoteNames ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                  {showNoteNames ? 'Com notas' : 'Sem notas'}
                </button>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-[14px] font-semibold">Entrada de áudio (mic ou P10)</h3>
          {audioState.error && (
            <p
              className="mb-2.5 rounded px-2 py-1.5 text-[13px]"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {audioState.error}
            </p>
          )}

          <div className="space-y-3 text-[13px]">
            <div>
              <label className="block text-[13px] desk-muted mb-1">Dispositivo de entrada</label>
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
              <div className="flex justify-between text-[13px] mb-1">
                <span className="desk-muted">Ganho de entrada</span>
                <span className="num" style={{ color: 'var(--accent)' }}>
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
              <div className="flex justify-between text-[13px] mb-1">
                <span className="desk-muted">Noise Gate (Filtro de ruído)</span>
                <span className="num" style={{ color: 'var(--accent)' }}>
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

            <div className="flex items-center justify-between gap-2 desk-card-muted p-2">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium">
              <input
                type="checkbox"
                checked={octaveTolerant}
                onChange={(e) => onToggleOctaveTolerant(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
                Aceitar oitava equivalente
              </label>
              <HelpButton title="Aceitar oitava equivalente">
                <p>Recomendado para microfone de notebook, que capta os harmônicos (82 Hz) melhor que a fundamental.</p>
              </HelpButton>
            </div>
          </div>
            </section>

            <section className="space-y-2">
              <h3 className="text-[14px] font-semibold">Professor e perfil</h3>
              <button
                type="button"
                onClick={() => {
                  setShowSettings(false);
                  onOpenProfile();
                }}
                className="desk-btn flex w-full items-center justify-center gap-2 px-3 text-[13px] font-semibold"
              >
                <UserRound className="h-[18px] w-[18px]" />
                <span>Escolher professor e editar perfil</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSettings(false);
                  onOpenAIConfig();
                }}
                className="desk-btn flex w-full items-center justify-center gap-2 px-3 text-[13px] font-semibold"
              >
                <Bot className="h-[18px] w-[18px]" />
                <span>{aiConfigured ? 'Configurar modelo de IA' : 'Ativar o professor'}</span>
              </button>
            </section>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onToggleAgent}
        aria-pressed={agentOpen}
        aria-label={teacherName}
        title="Abrir ou recolher a conversa com o professor"
        className={`flex shrink-0 items-center justify-center gap-2 px-3 text-[13px] font-semibold ${
          agentOpen ? 'desk-btn-soft-accent' : 'desk-btn'
        }`}
      >
        <TeacherAvatar id={teacherAvatar} crop="rosto" className="-my-1 h-7 w-7 shrink-0 rounded-full" />
        <span className="hidden max-w-[160px] truncate xl:inline">{teacherName}</span>
      </button>
    </header>
  );
};
