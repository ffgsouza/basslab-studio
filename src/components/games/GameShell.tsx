import React, { useEffect, useRef, useState } from 'react';
import { Heart, Mic, MicOff, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { AudioInputState, audioInputManager } from '../../audio/pitchDetector';
import { usePauseForVoice } from '../../audio/voiceFocus';
import { SongHighScore } from '../../curriculum/progressStore';
import { BassTuning } from '../../music/types';
import { loadSplit, saveSplit } from '../../layout/splitSizes';
import { useElementSize } from '../../layout/useElementSize';
import { HelpButton } from '../HelpButton';
import { DragHandle } from '../layout/DragHandle';
import { SplitHandle } from '../layout/SplitHandle';
import { STAGE_DANGER } from '../stage';

/** Props comuns a todos os minigames que não usam a música carregada. */
export interface MinigameProps {
  tuning: BassTuning;
  orientation: 'tab' | 'pov';
  showNoteNames: boolean;
  audioState: AudioInputState;
  octaveTolerant: boolean;
  scores: Record<string, SongHighScore>;
  onFinished: (scoreKey: string, title: string, score: number, accuracy: number) => void;
}

export type GamePhase = 'ready' | 'playing' | 'paused' | 'over';

export interface HudStat {
  label: string;
  value: string;
  /** Destaca valor crítico, como energia baixa. */
  warn?: boolean;
}

interface GameShellProps {
  name: string;
  tagline: string;
  levels: ReadonlyArray<{ id: string; label: string; description: string }>;
  levelId: string;
  onChangeLevel: (id: string) => void;
  extraControls?: React.ReactNode;
  phase: GamePhase;
  onStart: () => void;
  onTogglePause: () => void;
  audioState: AudioInputState;
  bestScore?: number;
  hud: HudStat[];
  lives?: { left: number; total: number };
  /** Como jogar sem o baixo ligado. */
  touchHint: string;
  howTo: string[];
  result: { title: string; score: number; accuracy: number; detail: string };
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Altura do canvas. `withFretboard` deixa espaço para o braço inteiro na tela do tablet;
 * antes e depois da partida o palco fica alto o bastante para o cartão de início e resultado.
 * --stage-h é a altura que o jogador escolheu no divisor entre o palco e o braço.
 */
export function stageHeightClass(phase: GamePhase, withFretboard: boolean): string {
  if (phase === 'ready' || phase === 'over') return 'h-[max(360px,var(--stage-h,clamp(360px,calc(100dvh-330px),560px)))]';
  return withFretboard 
    ? 'h-[var(--stage-h,clamp(230px,calc(100dvh-590px),460px))]'
    : 'h-[clamp(340px,calc(100dvh-310px),620px)]';
}

const STAGE_SPLIT_ID = 'game-stage';
const STAGE_MIN_PX = 200;
const STAGE_IDLE_MIN_PX = 360;
const STAGE_MAX_PX = 760;

const HUD_BOX = 'rounded-lg px-2.5 py-1';

export const GameShell: React.FC<GameShellProps> = ({
  name,
  tagline,
  levels,
  levelId,
  onChangeLevel,
  extraControls,
  phase,
  onStart,
  onTogglePause,
  audioState,
  bestScore,
  hud,
  lives,
  touchHint,
  howTo,
  result,
  children,
  footer,
}) => {
  const level = levels.find((l) => l.id === levelId) ?? levels[0];
  const active = phase === 'playing' || phase === 'paused';

  const stageRef = useRef<HTMLDivElement | null>(null);
  const { height: stagePx } = useElementSize(stageRef);
  const [stageHeight, setStageHeight] = useState(() => loadSplit(STAGE_SPLIT_ID));

  const help = (
    <>
      <p>{tagline}</p>
      <ul>
        {howTo.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <h3>Sem o baixo</h3>
      <p>{touchHint}</p>
      <h3>Atalho</h3>
      <p>
        <strong>Espaço</strong> começa, pausa e continua.
      </p>
    </>
  );

  usePauseForVoice(() => {
    if (phase === 'playing') onTogglePause();
  });

  const handleMain = active ? onTogglePause : onStart;
  const mainRef = useRef(handleMain);
  useEffect(() => {
    mainRef.current = handleMain;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button')) return;
      e.preventDefault();
      mainRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleStartWithMic = async () => {
    await audioInputManager.start();
    if (audioInputManager.getState().isListening) onStart();
  };

  const startButtons = (label: string) => (
    <div className="flex flex-wrap justify-center gap-2">
      {audioState.isListening ? (
        <button type="button" onClick={onStart} className="desk-btn-primary px-5 py-2.5 text-sm font-semibold">
          {label}
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => void handleStartWithMic()}
            className="desk-btn-primary flex items-center gap-2 px-5 py-2.5 text-sm font-semibold"
          >
            <Mic className="h-4 w-4" />
            Ligar microfone e jogar
          </button>
          <button type="button" onClick={onStart} className="desk-btn px-5 py-2.5 text-sm font-medium">
            Jogar pelo toque
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="desk-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <h2 className="text-base sm:text-lg font-semibold">{name}</h2>
          <HelpButton title={`Como jogar: ${name}`} onOpen={phase === 'playing' ? onTogglePause : undefined}>
            {help}
          </HelpButton>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extraControls}
          <select
            aria-label="Nível do jogo"
            value={levelId}
            disabled={active}
            onChange={(e) => onChangeLevel(e.target.value)}
            className="desk-input px-2.5 py-2 text-xs disabled:opacity-50"
          >
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          {active && (
            <>
              <button
                type="button"
                onClick={onTogglePause}
                className="desk-btn-primary flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold"
              >
                {phase === 'playing' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {phase === 'playing' ? 'Pausar' : 'Continuar'}
              </button>
              <button
                type="button"
                onClick={onStart}
                className="desk-btn flex items-center gap-1 px-2.5 py-2 text-xs font-medium"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar
              </button>
            </>
          )}
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl bg-[#0a0b0e]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            {hud.map((s) => (
              <div key={s.label} className={HUD_BOX}>
                <span className="block text-[12px] text-stone-400">{s.label}</span>
                <span className="num text-xl font-bold leading-tight" style={{ color: s.warn ? STAGE_DANGER : '#ffffff' }}>
                  {s.value}
                </span>
              </div>
            ))}
            {lives && (
              <div className={HUD_BOX} role="img" aria-label={`${lives.left} de ${lives.total} vidas`}>
                <span className="block text-[12px] text-stone-400">Vidas</span>
                <span className="flex h-[22px] items-center gap-1">
                  {Array.from({ length: lives.total }, (_, i) => (
                    <Heart
                      key={i}
                      className={`h-4 w-4 ${i < lives.left ? 'fill-rose-500 text-rose-500' : 'text-stone-700'}`}
                    />
                  ))}
                </span>
              </div>
            )}
          </div>
          <div className={`${HUD_BOX} hidden text-right sm:block`}>
            <span className="flex items-center justify-end gap-1 text-[12px] text-stone-400">
              {audioState.isListening ? (
                <Mic className="h-3 w-3 text-emerald-400" />
              ) : (
                <MicOff className="h-3 w-3" />
              )}
              {audioState.isListening ? 'Baixo real ativo' : 'Toque na tela'}
            </span>
            <span className="num text-sm font-bold text-stone-100">
              {audioState.pitch
                ? `${audioState.pitch.noteName} ${audioState.pitch.cents >= 0 ? '+' : ''}${audioState.pitch.cents}c`
                : '---'}
            </span>
          </div>
        </div>

        <div
          ref={stageRef}
          className="relative"
          style={stageHeight === null ? undefined : ({ '--stage-h': `${stageHeight}px` } as React.CSSProperties)}
        >
          {children}

          {phase === 'paused' && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/60">
              <button
                type="button"
                onClick={onTogglePause}
                className="desk-btn-primary flex items-center gap-2 px-6 py-3 text-sm font-semibold"
              >
                <Play className="h-4 w-4" />
                Continuar
              </button>
            </div>
          )}

          {(phase === 'ready' || phase === 'over') && (
            <div
              data-popup-area=""
              className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/70 p-3"
            >
              <div key={phase} data-popup="" className="desk-card m-auto w-full max-w-lg px-5 pb-5 text-center">
                {phase === 'ready' ? (
                  <>
                    <DragHandle className="-mx-5 px-5 pt-5">
                      <h3 className="text-lg font-bold">{name}</h3>
                      <p className="desk-muted mt-1 text-xs">
                        <strong style={{ color: 'var(--text)' }}>{level.label}:</strong> {level.description}
                      </p>
                    </DragHandle>
                    <div className="my-4 flex justify-center">
                      <HelpButton title={`Como jogar: ${name}`} label="Como jogar">
                        {help}
                      </HelpButton>
                    </div>
                    {startButtons('Jogar')}
                  </>
                ) : (
                  <>
                    <DragHandle className="-mx-5 px-5 pt-5">
                      <Trophy className="mx-auto mb-1 h-9 w-9" style={{ color: 'var(--accent)' }} />
                      <h3 className="text-lg font-bold">{result.title}</h3>
                      <p className="desk-muted mt-1 text-xs">{result.detail}</p>
                    </DragHandle>
                    <div className="desk-card-muted my-3 grid grid-cols-3 gap-2 p-3 num text-xs">
                      <div>
                        <span className="block desk-dim">Pontos</span>
                        <span className="text-base font-bold" style={{ color: 'var(--accent)' }}>
                          {result.score}
                        </span>
                      </div>
                      <div>
                        <span className="block desk-dim">Precisão</span>
                        <span className="text-base font-bold" style={{ color: 'var(--success)' }}>
                          {result.accuracy}%
                        </span>
                      </div>
                      <div>
                        <span className="block desk-dim">Recorde</span>
                        <span className="text-base font-bold">{Math.max(bestScore ?? 0, result.score)}</span>
                      </div>
                    </div>
                    {startButtons('Jogar de novo')}
                  </>
                )}
                {audioState.error && (
                  <p className="mt-3 text-xs" style={{ color: 'var(--danger)' }}>
                    {audioState.error}
                  </p>
                )}
                {phase === 'ready' && bestScore !== undefined && (
                  <p className="desk-dim mt-3 text-xs">Recorde neste nível: {bestScore}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {footer && (
        <div className="-my-1.5">
          <SplitHandle
            axis="y"
            label="Divisor entre o jogo e o braço"
            value={stagePx}
            min={active ? STAGE_MIN_PX : STAGE_IDLE_MIN_PX}
            max={STAGE_MAX_PX}
            onChange={(next, done) => {
              setStageHeight(next);
              if (done) saveSplit(STAGE_SPLIT_ID, next);
            }}
            onReset={() => {
              setStageHeight(null);
              saveSplit(STAGE_SPLIT_ID, null);
            }}
          />
        </div>
      )}
      {footer}
    </div>
  );
};
