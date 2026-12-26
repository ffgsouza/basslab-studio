import React, { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Drum,
  Eye,
  Guitar,
  ListMusic,
  Maximize,
  Minimize,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Timer,
} from 'lucide-react';
import { drumMachine, DrumPatternId, recommendDrumPatternForSong } from '../../audio/drumMachine';
import { useElementSize } from '../../layout/useElementSize';
import { BassTuning, PlayableSong } from '../../music/types';
import { scoreMetrics } from '../../notation/drawScore';
import { buildScore } from '../../notation/score';
import type { BassistCue } from '../avatar/BassistScene';
import { DrumLoopControl } from '../DrumLoopControl';
import { Fretboard } from '../Fretboard';
import { HelpButton } from '../HelpButton';
import { SpeedControl } from '../SpeedControl';
import { performedNotes } from './performedNotes';
import { formatTime, parseRegion, Region } from './region';
import { ScoreStrip } from './ScoreStrip';
import { useLessonPlayer } from './useLessonPlayer';

const BassistStage = lazy(() => import('../avatar/BassistStage'));

const GAP = 8;
/** Riff curto passa rápido demais para uma vez só: já entra em loop. */
const SHORT_BARS = 8;
/** Celular deitado: a barra do player fica em uma linha. */
const SHORT_SCREEN_PX = 480;

/** Se o 3D não abrir neste aparelho, o braço desenhado assume. */
class StageBoundary extends React.Component<{ onError: () => void; children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Altura visível da área rolável em volta, para a tela caber sem rolagem. */
function useVisibleHeight(ref: React.RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const area = ref.current?.closest('main');
    if (!area) return;
    const measure = () => setHeight(area.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [ref]);
  return height;
}

/** A tela não apaga enquanto a música toca. */
function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let released = false;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request('screen').then(
      (l) => {
        if (released) void l.release();
        else lock = l;
      },
      () => {
        // Bateria fraca ou aba escondida: segue sem o bloqueio
      }
    );
    return () => {
      released = true;
      void lock?.release();
    };
  }, [active]);
}

interface VideoLessonViewProps {
  song: PlayableSong;
  tuning: BassTuning;
  orientation: 'tab' | 'pov';
  showNoteNames: boolean;
  libraryOpen: boolean;
  onOpenLibrary: () => void;
  /** Tela cheia: o App esconde menus e painéis. */
  immersive: boolean;
  onChangeImmersive: (value: boolean) => void;
}

/** A música do app em forma de vídeo-aula: partitura e tablatura rolando em cima, baixista embaixo. */
export const VideoLessonView: React.FC<VideoLessonViewProps> = ({
  song,
  tuning,
  orientation,
  showNoteNames,
  libraryOpen,
  onOpenLibrary,
  immersive,
  onChangeImmersive,
}) => {
  const [speed, setSpeed] = useState(1);
  const [metronome, setMetronome] = useState(false);
  const [bass, setBass] = useState(true);
  const [drums, setDrums] = useState(true);
  const [drumPattern, setDrumPattern] = useState<DrumPatternId>(() => recommendDrumPatternForSong(song));
  const [drumVolume, setDrumVolume] = useState(() => drumMachine.getVolume());
  const [playerView, setPlayerView] = useState(false);
  const [has3d, setHas3d] = useState(true);
  const lose3d = useCallback(() => setHas3d(false), []);

  const score = useMemo(() => buildScore(song), [song]);
  const metrics = useMemo(() => scoreMetrics(score, tuning.stringCount), [score, tuning]);
  const totalBars = score.bars.length;
  const [loop, setLoop] = useState(totalBars <= SHORT_BARS);
  const [region, setRegion] = useState<Region>({ from: 0, to: totalBars });
  const [inputs, setInputs] = useState({ first: '1', last: String(totalBars) });
  const [shownSong, setShownSong] = useState(song);
  if (shownSong !== song) {
    // Música nova já entra inteira, no mesmo desenho em que chega
    setShownSong(song);
    setRegion({ from: 0, to: totalBars });
    setInputs({ first: '1', last: String(totalBars) });
    setDrumPattern(recommendDrumPatternForSong(song));
    setLoop(totalBars <= SHORT_BARS);
  }
  const wholeSong = region.from === 0 && region.to >= totalBars;

  const player = useLessonPlayer(song, score.barBeats, region, { speed, loop, metronome, bass, drums, drumPattern });
  const { isPlaying, current, count, length, toggle, seek, subscribe, getPosition, getLap } = player;
  useWakeLock(isPlaying);

  const applyRegion = (first: string, last: string) => {
    const next = parseRegion(Number(first), Number(last), totalBars);
    setInputs({ first: String(next.from + 1), last: String(next.to) });
    if (next.from === region.from && next.to === region.to) return;
    setRegion(next);
    if (next.from > 0 || next.to < totalBars) setLoop(true);
  };

  // Baixista
  const secPerBeat = 60 / (song.bpm * speed);
  const performed = useMemo(() => performedNotes(song.notes, secPerBeat), [song, secPerBeat]);
  const cue: BassistCue = useMemo(
    () => ({ notes: performed, index: current.index, isPlaying, tick: current.tick }),
    [performed, current, isPlaying]
  );

  // Medidas: a partitura primeiro, o baixista com o resto da tela
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const { width } = useElementSize(rootRef);
  const { height: dockHeight } = useElementSize(dockRef);
  const { height: headHeight } = useElementSize(headRef);
  const visible = useVisibleHeight(rootRef);
  const scoreLimit = Math.max(120, (visible - dockHeight) * (immersive ? 0.45 : 0.42));
  const space = Math.max(4.5, Math.min(12, width / 44, scoreLimit / metrics.height));
  const scoreHeight = Math.round(metrics.height * space);
  const headSpace = immersive ? 0 : headHeight + GAP;
  const room = visible - 16 - headSpace - scoreHeight - dockHeight - GAP * 2;
  const stageHeight = Math.max(immersive ? 120 : Math.min(280, width * 0.6), Math.min(room, width * (width >= 640 ? 0.75 : 0.95)));

  // Barra de tempo: atualizada direto no elemento, a cada quadro
  const sliderRef = useRef<HTMLInputElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const update = () => {
      const position = Math.max(0, getPosition() - getLap() * length);
      if (sliderRef.current) sliderRef.current.value = String(position);
      if (timeRef.current) timeRef.current.textContent = formatTime(position * secPerBeat);
    };
    update();
    return subscribe(update);
  }, [subscribe, getPosition, getLap, length, secPerBeat]);

  const jumpBars = (direction: -1 | 1) => {
    const bar = getPosition() / score.barBeats;
    // Para trás: primeiro o começo do compasso, depois o anterior
    const target = direction > 0 ? Math.floor(bar + 1e-6) + 1 : Math.ceil(bar - 0.3) - 1;
    const start = getLap() * length;
    const next = target * score.barBeats;
    if (direction > 0 && !loop && next >= start + length) return;
    seek(Math.max(loop ? 0 : start, next));
  };

  // Tela cheia do navegador quando existe; no iPhone só os menus do app somem
  const setFullscreen = useCallback(
    (on: boolean) => {
      onChangeImmersive(on);
      const root = document.documentElement;
      if (on) root.requestFullscreen?.().catch(() => {});
      else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
    [onChangeImmersive]
  );
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) onChangeImmersive(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      onChangeImmersive(false);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [onChangeImmersive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      if (e.key === ' ') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && immersive) setFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle, immersive, setFullscreen]);

  const toggleClass = (on: boolean) =>
    `flex items-center justify-center gap-1.5 px-2.5 text-[13px] font-semibold ${
      on ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
    }`;
  const iconButton = 'desk-btn flex items-center justify-center desk-muted';
  const note = song.notes[current.index];

  return (
    <div ref={rootRef} className="space-y-2">
      {!immersive && (
        <div ref={headRef} className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-lg font-bold sm:text-2xl">{song.title}</h2>
              <HelpButton title="Vídeo-aula" onOpen={player.pause}>
                <p>
                  Mostra a música aberta no app como um vídeo de aula: partitura e tablatura rolando em cima e o baixista
                  tocando embaixo, no mesmo tempo.
                </p>
                <ul>
                  <li>Toque na partitura para pular para aquele ponto. Arraste para percorrer a música.</li>
                  <li>
                    Desligue <strong>Baixo</strong> para tocar você a linha, só com a bateria.
                  </li>
                  <li>Escolha os compassos de um trecho para repetir só aquela parte.</li>
                </ul>
                <h3>Como ler a partitura</h3>
                <p>
                  A partitura não traz armadura de clave: cada sustenido, bemol ou bequadro vem escrito ao lado da nota e
                  vale até o fim do compasso. Como é costume no contrabaixo, a escrita fica uma oitava acima do som.
                </p>
                <p>
                  Na tablatura, x é nota abafada, T é slap com o polegar, P é pop, h é hammer-on, p é pull-off e sl. é
                  slide.
                </p>
              </HelpButton>
            </div>
            <p className="num truncate text-[13px] desk-muted">
              {song.source !== 'lesson' && song.artist ? `${song.artist} · ` : ''}
              {Math.round(song.bpm * speed)} BPM · {song.timeSignature[0]}/{song.timeSignature[1]} · {totalBars}{' '}
              {totalBars === 1 ? 'compasso' : 'compassos'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!libraryOpen && (
              <button
                type="button"
                onClick={onOpenLibrary}
                aria-label="Escolher música"
                className="desk-btn flex items-center justify-center gap-1.5 px-3 text-[13px] font-semibold"
              >
                <ListMusic className="h-4 w-4" />
                <span className="hidden sm:inline">Escolher música</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Tela cheia"
              className="desk-btn flex items-center justify-center gap-1.5 px-3 text-[13px] font-semibold"
            >
              <Maximize className="h-4 w-4" />
              <span className="hidden sm:inline">Tela cheia</span>
            </button>
          </div>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl" style={{ height: scoreHeight, backgroundColor: '#fbfaf6' }}>
        {width > 0 && (
          <ScoreStrip
            score={score}
            metrics={metrics}
            tuning={tuning}
            region={region}
            loop={loop}
            player={player}
            width={width}
            space={space}
          />
        )}
        {count !== null && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-live="assertive">
            <span className="num grid h-20 w-20 place-items-center rounded-full bg-black/75 text-4xl font-bold text-white">
              {count}
            </span>
          </div>
        )}
      </div>

      {has3d ? (
        <StageBoundary onError={lose3d}>
          <Suspense fallback={<div className="bassist-stage rounded-2xl" style={{ height: stageHeight }} />}>
            <BassistStage
              tuning={tuning}
              cue={cue}
              isPlaying={isPlaying}
              playerView={playerView}
              showPlucking
              fitHeight={stageHeight}
              onUnavailable={lose3d}
            />
          </Suspense>
        </StageBoundary>
      ) : (
        <Fretboard
          tuning={tuning}
          orientation={orientation}
          showNoteNames={showNoteNames}
          targetPosition={note ? { stringIndex: note.stringIndex, fret: note.fret, finger: note.finger } : null}
          externalPluck={
            note && current.tick !== null
              ? { stringIndex: note.stringIndex, fret: note.fret, midi: note.midi, tick: current.tick }
              : null
          }
        />
      )}

      <div
        ref={dockRef}
        className={`player-dock sticky bottom-0 z-30 p-2.5 ${
          immersive && visible < SHORT_SCREEN_PX ? 'flex flex-row-reverse items-center gap-3' : 'space-y-1.5'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-1">
          <span ref={timeRef} className="num w-9 text-right text-xs font-semibold" />
          <input
            ref={sliderRef}
            type="range"
            aria-label="Posição na música"
            min={0}
            max={length - 0.01}
            step={0.01}
            defaultValue={0}
            onChange={(e) => seek(getLap() * length + Number(e.target.value))}
            className="min-w-0 flex-1 cursor-pointer"
          />
          <span className="num w-9 text-xs desk-muted">{formatTime(length * secPerBeat)}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
          <button type="button" onClick={() => seek(0)} title="Voltar ao começo" aria-label="Voltar ao começo" className={iconButton}>
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpBars(-1)}
            title="Compasso anterior"
            aria-label="Compasso anterior"
            className={iconButton}
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggle}
            title={isPlaying ? 'Pausar' : 'Reproduzir'}
            aria-label={isPlaying ? 'Pausar' : 'Reproduzir'}
            className="play-btn h-12! w-12!"
          >
            {isPlaying ? (
              <Pause className="h-6 w-6" fill="currentColor" strokeWidth={0} />
            ) : (
              <Play className="ml-0.5 h-6 w-6" fill="currentColor" />
            )}
          </button>
          <button
            type="button"
            onClick={() => jumpBars(1)}
            title="Próximo compasso"
            aria-label="Próximo compasso"
            className={iconButton}
          >
            <SkipForward className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setLoop((v) => !v)} aria-pressed={loop} className={toggleClass(loop)}>
            <Repeat className="h-4 w-4" />
            Loop
          </button>
          <button
            type="button"
            onClick={() => setBass((v) => !v)}
            aria-pressed={bass}
            title="Som do baixo"
            className={toggleClass(bass)}
          >
            <Guitar className="h-4 w-4" />
            Baixo
          </button>
          <button
            type="button"
            onClick={() => setDrums((v) => !v)}
            aria-pressed={drums}
            title="Som da bateria"
            className={toggleClass(drums)}
          >
            <Drum className="h-4 w-4" />
            Bateria
          </button>
          <button
            type="button"
            onClick={() => setMetronome((v) => !v)}
            aria-pressed={metronome}
            aria-label="Metrônomo"
            title="Metrônomo"
            className={toggleClass(metronome)}
          >
            <Timer className="h-4 w-4" />
          </button>
          {has3d && (
            <button
              type="button"
              onClick={() => setPlayerView((v) => !v)}
              aria-pressed={playerView}
              aria-label="Visão de quem toca"
              title="Visão de quem toca"
              className={toggleClass(playerView)}
            >
              <Eye className="h-4 w-4" />
            </button>
          )}
          {immersive && (
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              aria-label="Sair da tela cheia"
              title="Sair da tela cheia"
              className={iconButton}
            >
              <Minimize className="h-4 w-4" />
            </button>
          )}
          <div className={immersive ? 'hidden lg:ml-auto lg:block' : 'sm:ml-auto'}>
            <SpeedControl baseBpm={song.bpm} speed={speed} onChange={setSpeed} compact />
          </div>
        </div>
      </div>

      {!immersive && (
        <div className="desk-card flex flex-wrap items-center gap-x-6 gap-y-3 p-4 text-[13px]">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              applyRegion(inputs.first, inputs.last);
            }}
          >
            <label htmlFor="lesson-first" className="desk-muted">
              Repetir do compasso
            </label>
            <input
              id="lesson-first"
              type="number"
              inputMode="numeric"
              min={1}
              max={totalBars}
              value={inputs.first}
              onChange={(e) => setInputs({ ...inputs, first: e.target.value })}
              className="desk-input w-14 px-1.5 py-1"
            />
            <label htmlFor="lesson-last" className="desk-muted">
              ao
            </label>
            <input
              id="lesson-last"
              type="number"
              inputMode="numeric"
              min={1}
              max={totalBars}
              value={inputs.last}
              onChange={(e) => setInputs({ ...inputs, last: e.target.value })}
              className="desk-input w-14 px-1.5 py-1"
            />
            <button type="submit" className="desk-btn px-3 font-semibold">
              Aplicar
            </button>
            {!wholeSong && (
              <button
                type="button"
                className="desk-btn px-3 desk-muted"
                onClick={() => {
                  applyRegion('1', String(totalBars));
                  setLoop(false);
                }}
              >
                Música inteira
              </button>
            )}
          </form>
          <DrumLoopControl
            enabled={drums}
            onToggle={() => setDrums((v) => !v)}
            patternId={drumPattern}
            onChangePattern={setDrumPattern}
            volume={drumVolume}
            onChangeVolume={(volume) => {
              setDrumVolume(volume);
              drumMachine.setVolume(volume);
            }}
          />
        </div>
      )}
    </div>
  );
};
