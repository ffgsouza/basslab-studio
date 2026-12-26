import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Guitar,
  History,
  KeyRound,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Tv,
} from 'lucide-react';
import { AudioInputState } from '../audio/pitchDetector';
import { usePauseForVoice } from '../audio/voiceFocus';
import { generateBasslineFromChords, parseCifraText } from '../music/cifraParser';
import { getScaleById, mapScaleToFretboard, SCALES_AND_ARPEGGIOS } from '../music/scales';
import { PITCH_CLASS_LABELS } from '../music/tuning';
import { BassTuning, PlayableSong } from '../music/types';
import {
  extractYouTubeVideoId,
  fetchYouTubeOEmbed,
  formatSeconds,
  getYouTubeThumbnailUrl,
  loadRecentYouTubeVideos,
  loadYouTubeApiKey,
  loadYouTubeNotes,
  loadYouTubeIFrameApi,
  saveRecentYouTubeVideo,
  saveYouTubeApiKey,
  saveYouTubeNotes,
  searchYouTubeVideos,
  YouTubeVideoItem,
  YTPlayerInstance,
} from '../utils/youtube';
import { ContextualAIButton } from './ContextualAIButton';
import { Fretboard } from './Fretboard';
import { HelpButton } from './HelpButton';
import { SplitPane } from './layout/SplitPane';

interface YouTubeStudioViewProps {
  tuning: BassTuning;
  orientation: 'tab' | 'pov';
  showNoteNames: boolean;
  audioState: AudioInputState;
  onLoadCifraSong: (song: PlayableSong, destination: 'simulator' | 'minigame') => void;
  onAskAI?: (prompt: string) => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5];

const QUICK_SEARCH_PRESETS = [
  { label: 'Stand By Me bass cover', query: 'Stand By Me bass cover' },
  { label: 'Bossa Nova backing track no bass', query: 'Bossa Nova backing track no bass' },
  { label: 'Funk drum loop 100 bpm', query: 'Funk drum loop 100 bpm' },
];

export const YouTubeStudioView: React.FC<YouTubeStudioViewProps> = ({
  tuning,
  orientation,
  showNoteNames,
  audioState,
  onLoadCifraSong,
  onAskAI,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [apiKey, setApiKey] = useState<string>(() => loadYouTubeApiKey());
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [recentVideos, setRecentVideos] = useState<YouTubeVideoItem[]>(() =>
    loadRecentYouTubeVideos()
  );
  const [searchResults, setSearchResults] = useState<YouTubeVideoItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [activeVideo, setActiveVideo] = useState<YouTubeVideoItem | null>(() => {
    const rec = loadRecentYouTubeVideos();
    return rec[0] ?? null;
  });
  const [embedBlocked, setEmbedBlocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  // Loop A-B state
  const [pointA, setPointA] = useState<number | null>(null);
  const [pointB, setPointB] = useState<number | null>(null);
  const [loopEnabled, setLoopEnabled] = useState(false);

  // Video cifra / notes stored locally per videoId
  const [videoNotes, setVideoNotes] = useState('');

  // Support fretboard
  const [showFretboard, setShowFretboard] = useState(true);
  const [scaleRootPc, setScaleRootPc] = useState(0);
  const [scaleId, setScaleId] = useState('minor-pentatonic');

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loopRef = useRef({ pointA, pointB, loopEnabled });

  useEffect(() => {
    loopRef.current = { pointA, pointB, loopEnabled };
  }, [pointA, pointB, loopEnabled]);

  useEffect(() => {
    if (activeVideo) {
      setVideoNotes(loadYouTubeNotes(activeVideo.videoId));
      setPointA(null);
      setPointB(null);
      setLoopEnabled(false);
      setCurrentTime(0);
      setDuration(0);
      setEmbedBlocked(false);
    }
  }, [activeVideo?.videoId]);

  useEffect(() => {
    if (!activeVideo) return;
    let cancelled = false;
    let timerId: number | undefined;

    const mountPlayer = async () => {
      try {
        const YT = await loadYouTubeIFrameApi();
        if (cancelled || !playerContainerRef.current) return;

        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // ignore
          }
          playerRef.current = null;
        }

        const mountEl = document.createElement('div');
        playerContainerRef.current.innerHTML = '';
        playerContainerRef.current.appendChild(mountEl);

        playerRef.current = new YT.Player(mountEl, {
          videoId: activeVideo.videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              const d = ev.target.getDuration?.() ?? 0;
              if (d > 0) setDuration(d);
              ev.target.setPlaybackRate?.(playbackRate);
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const state = ev.data;
              setIsPlaying(state === YT.PlayerState.PLAYING);
              const d = ev.target.getDuration?.() ?? 0;
              if (d > 0) setDuration(d);
            },
            onError: (ev) => {
              if (cancelled) return;
              // 101 & 150 = owner disabled playback in embedded players
              if (ev.data === 101 || ev.data === 150 || ev.data === 100) {
                setEmbedBlocked(true);
              }
            },
          },
        });

        timerId = window.setInterval(() => {
          const p = playerRef.current;
          if (!p) return;
          const t = p.getCurrentTime?.() ?? 0;
          const d = p.getDuration?.() ?? 0;
          setCurrentTime(t);
          if (d > 0) setDuration(d);

          const lp = loopRef.current;
          if (lp.loopEnabled && lp.pointA !== null && lp.pointB !== null && lp.pointB > lp.pointA + 0.3) {
            if (t >= lp.pointB) {
              p.seekTo?.(lp.pointA, true);
            }
          }
        }, 200);
      } catch (err) {
        if (!cancelled) {
          setStatusError(
            err instanceof Error ? err.message : 'Erro ao carregar Player oficial do YouTube.'
          );
        }
      }
    };

    void mountPlayer();

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearInterval(timerId);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, [activeVideo?.videoId]);

  const handleLoadVideoById = async (videoId: string, presetItem?: YouTubeVideoItem) => {
    setStatusError(null);
    const meta = presetItem ?? {
      videoId,
      ...(await fetchYouTubeOEmbed(videoId)),
    };
    setActiveVideo(meta);
    const updated = saveRecentYouTubeVideo(meta);
    setRecentVideos(updated);
  };

  const handleSubmit = async (e?: React.FormEvent, explicitInput?: string) => {
    e?.preventDefault();
    const text = (explicitInput ?? inputValue).trim();
    if (!text) return;
    setStatusError(null);

    const directId = extractYouTubeVideoId(text);
    if (directId) {
      setSearchResults(null);
      await handleLoadVideoById(directId);
      return;
    }

    if (!apiKey.trim()) {
      setShowApiConfig(true);
      setStatusError(
        'Cole um link direto do YouTube para abrir na hora, ou informe uma chave gratuita da YouTube Data API v3 em "API Busca" para pesquisar por nome aqui dentro.'
      );
      return;
    }

    setSearching(true);
    try {
      const results = await searchYouTubeVideos(text, apiKey);
      setSearchResults(results);
      if (results.length === 0) {
        setStatusError('Nenhum vídeo encontrado para essa busca.');
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao buscar vídeos.');
    } finally {
      setSearching(false);
    }
  };

  const handleChangeSpeed = (rate: number) => {
    setPlaybackRate(rate);
    try {
      playerRef.current?.setPlaybackRate?.(rate);
    } catch {
      // ignore if player not ready
    }
  };

  const handleTogglePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    if (isPlaying) p.pauseVideo();
    else p.playVideo();
  };

  usePauseForVoice(() => {
    if (isPlaying) playerRef.current?.pauseVideo();
  });

  const handleSeekRelative = (delta: number) => {
    const p = playerRef.current;
    if (!p) return;
    const next = Math.max(0, (p.getCurrentTime?.() ?? 0) + delta);
    p.seekTo(next, true);
    setCurrentTime(next);
  };

  const handleSaveNotes = (next: string) => {
    setVideoNotes(next);
    if (activeVideo) {
      saveYouTubeNotes(activeVideo.videoId, next);
    }
  };

  const handleSendNotesToSimulator = () => {
    const parsed = parseCifraText(videoNotes, 4);
    if (parsed.chords.length === 0) {
      setStatusError('Escreva ao menos um acorde válido (ex.: G   Em   C   D) nas anotações para enviar ao Simulador.');
      return;
    }
    const song = generateBasslineFromChords(parsed, {
      title: activeVideo?.title ?? 'Cifra do YouTube',
      artist: activeVideo?.author ?? 'YouTube',
      style: 'root-fifth',
      bpm: 100,
      beatsPerChord: 4,
      tuning,
      region: 'low',
    });
    onLoadCifraSong(song, 'simulator');
  };

  const activeScaleDef = useMemo(() => getScaleById(scaleId), [scaleId]);
  const scaleNotes = useMemo(() => {
    if (!showFretboard || !activeScaleDef) return [];
    return mapScaleToFretboard(scaleRootPc, activeScaleDef, tuning, 15);
  }, [showFretboard, activeScaleDef, scaleRootPc, tuning]);

  const listToDisplay = searchResults ?? recentVideos;
  const externalSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    inputValue.trim() || 'bass backing track'
  )}`;

  return (
    <div className="space-y-3">
      {/* Top Search / Direct Link Bar */}
      <div className="desk-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tv className="h-4 w-4 shrink-0" style={{ color: 'var(--danger)' }} />
              <h2 className="text-base font-semibold">Player YouTube</h2>
              <HelpButton title="Estudar com o YouTube">
                <p>
                  Cole um link do YouTube para tocar junto no player oficial, com velocidade reduzida (0.5x a 1.5x) e
                  Loop A-B para repetir um trecho.
                </p>
                <h3>Loop A-B</h3>
                <p>
                  Toque em <strong>A</strong> no começo do trecho e em <strong>B</strong> no fim. O loop liga sozinho.
                </p>
                <h3>Busca por nome</h3>
                <p>
                  Para buscar aqui dentro, cadastre em <strong>API Busca</strong> uma chave da YouTube Data API v3. A
                  cota grátis é de 10 mil unidades por dia, e a chave fica só neste navegador.
                </p>
                <h3>O que fica guardado</h3>
                <p>Histórico, cifras e anotações ficam só neste navegador, separados por vídeo.</p>
              </HelpButton>
            </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowApiConfig((v) => !v)}
              className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium ${
                showApiConfig ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
              }`}
              title="Configurar chave gratuita da YouTube Data API v3 (salva apenas neste navegador)"
            >
              <KeyRound className="h-3.5 w-3.5" />
              API Busca
            </button>

            <a
              href={externalSearchUrl}
              target="_blank"
              rel="noreferrer"
              className="desk-btn flex items-center gap-1 px-2.5 py-1 text-xs font-medium"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Pesquisar no YouTube
            </a>

            {onAskAI && (
              <ContextualAIButton
                onClick={() =>
                  onAskAI(
                    activeVideo
                      ? `Estou estudando o vídeo "${activeVideo.title}" (${activeVideo.author}) no Player YouTube. ${
                          videoNotes.trim()
                            ? `Minhas cifras/anotações:\n${videoNotes.trim()}\n`
                            : ''
                        }Me dê dicas de estudo, escalas prováveis e como tirar a linha de baixo de ouvido.`
                      : 'Como usar melhor o Loop A-B e velocidade reduzida no YouTube para tirar linhas de contrabaixo de ouvido?'
                  )
                }
                about="este vídeo"
              />
            )}
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 desk-dim" />
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Cole o link do YouTube (ex.: https://youtu.be/...) ou digite uma busca..."
              className="desk-input w-full pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="desk-btn-primary px-4 py-1.5 text-xs font-semibold shrink-0 disabled:opacity-50"
          >
            {searching ? 'Buscando...' : 'Abrir / Buscar'}
          </button>
        </form>

        {showApiConfig && (
          <div className="desk-card-muted p-2.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="desk-muted">Chave da YouTube Data API v3:</span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                saveYouTubeApiKey(e.target.value);
              }}
              placeholder="AIza..."
              className="desk-input flex-1 min-w-[200px] px-2.5 py-1 num text-xs"
            />
          </div>
        )}

        {statusError && (
          <div
            className="rounded-md border px-3 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--warning-soft)',
              borderColor: 'var(--warning)',
              color: 'var(--warning)',
            }}
          >
            {statusError}
          </div>
        )}
      </div>

      {/* Vídeo e braço | histórico e anotações */}
      <SplitPane
        id="youtube"
        label="Divisor entre o vídeo e as anotações"
        defaultRatio={0.58}
        minFirst={360}
        minSecond={260}
        first={
          <div className="space-y-3">
            <div className="desk-card p-3 space-y-2.5">
              {activeVideo ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <img
                      src={activeVideo.thumbnailUrl || getYouTubeThumbnailUrl(activeVideo.videoId)}
                      alt={activeVideo.title}
                      className="h-11 w-20 rounded object-cover border desk-border shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xs sm:text-sm font-semibold truncate">{activeVideo.title}</h3>
                      <p className="text-[12px] desk-muted truncate">{activeVideo.author}</p>
                    </div>
                    <div className="desk-card-muted px-2 py-1 num text-[12px] shrink-0">
                      {formatSeconds(currentTime)} / {formatSeconds(duration)}
                    </div>
                  </div>

                  {/* Official Visible 16:9 YouTube Embed */}
                  {embedBlocked ? (
                    <div className="desk-card-muted aspect-video flex flex-col items-center justify-center p-6 text-center gap-3">
                      <img
                        src={getYouTubeThumbnailUrl(activeVideo.videoId)}
                        alt={activeVideo.title}
                        className="w-48 rounded border desk-border"
                      />
                      <p className="text-xs desk-muted max-w-sm">
                        O dono deste vídeo desabilitou a reprodução incorporada fora do YouTube.
                      </p>
                      <a
                        href={`https://www.youtube.com/watch?v=${activeVideo.videoId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="desk-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir no YouTube
                      </a>
                    </div>
                  ) : (
                    <div className="aspect-video w-full overflow-hidden rounded-md border desk-border bg-black">
                      <div ref={playerContainerRef} className="h-full w-full" />
                    </div>
                  )}

                  {/* Practice Transport, Speed & A-B Loop */}
                  <div className="desk-card-muted p-2 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleTogglePlay}
                          className="desk-btn-primary flex items-center gap-1 px-3 py-1 text-xs font-semibold"
                        >
                          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {isPlaying ? 'Pausar' : 'Tocar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSeekRelative(-5)}
                          className="desk-btn flex items-center gap-0.5 px-2 py-1 text-xs"
                          title="Voltar 5 segundos"
                        >
                          <SkipBack className="h-3.5 w-3.5" />
                          -5s
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSeekRelative(5)}
                          className="desk-btn flex items-center gap-0.5 px-2 py-1 text-xs"
                          title="Avançar 5 segundos"
                        >
                          +5s
                          <SkipForward className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playerRef.current?.seekTo(0, true);
                            setCurrentTime(0);
                          }}
                          className="desk-btn p-1 desk-muted"
                          title="Voltar ao início"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-[12px] desk-muted mr-1">Velocidade</span>
                        {SPEED_OPTIONS.map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => handleChangeSpeed(rate)}
                            className={`px-2 py-0.5 rounded num text-[12px] border ${
                              Math.abs(playbackRate - rate) < 0.01
                                ? 'desk-btn-accent font-semibold'
                                : 'desk-btn desk-muted'
                            }`}
                          >
                            {rate}x
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Loop A-B Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t desk-border-subtle text-xs">
                      <span className="desk-muted font-medium">Loop A-B:</span>
                      <button
                        type="button"
                        onClick={() => setPointA(currentTime)}
                        className="desk-btn px-2 py-0.5 num text-[12px]"
                      >
                        A: {pointA !== null ? formatSeconds(pointA) : '--:--'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (pointA !== null && currentTime > pointA + 0.3) {
                            setPointB(currentTime);
                            setLoopEnabled(true);
                          } else {
                            setPointB(currentTime);
                          }
                        }}
                        className="desk-btn px-2 py-0.5 num text-[12px]"
                      >
                        B: {pointB !== null ? formatSeconds(pointB) : '--:--'}
                      </button>
                      <button
                        type="button"
                        disabled={pointA === null || pointB === null || pointB <= pointA}
                        onClick={() => setLoopEnabled((v) => !v)}
                        className={`flex items-center gap-1 px-2.5 py-0.5 text-[12px] font-medium disabled:opacity-40 ${
                          loopEnabled ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
                        }`}
                      >
                        <Repeat className="h-3 w-3" />
                        {loopEnabled ? 'Loop Ativo' : 'Ativar Loop'}
                      </button>
                      {(pointA !== null || pointB !== null) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPointA(null);
                            setPointB(null);
                            setLoopEnabled(false);
                          }}
                          className="desk-btn px-2 py-0.5 text-[12px] desk-muted"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="desk-card-muted aspect-video flex flex-col items-center justify-center p-6 text-center gap-2">
                  <Tv className="h-10 w-10 opacity-60" style={{ color: 'var(--danger)' }} />
                  <p className="text-sm font-semibold">Cole um link do YouTube acima para começar</p>
                </div>
              )}
            </div>

            {/* Support Fretboard for Jamming Along */}
            <div className="desk-card p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Guitar className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                  <span className="text-xs font-semibold">Braço Virtual de Apoio</span>
                  {audioState.pitch && (
                    <span
                      className="rounded px-1.5 py-0.5 num text-[12px] font-semibold"
                      style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                    >
                      Mic: {audioState.pitch.noteName} ({audioState.pitch.frequency.toFixed(0)} Hz)
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Tônica da escala de apoio"
                    value={scaleRootPc}
                    onChange={(e) => setScaleRootPc(Number(e.target.value))}
                    className="desk-input px-2 py-0.5 text-[12px]"
                  >
                    {PITCH_CLASS_LABELS.map((item) => (
                      <option key={item.pc} value={item.pc}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Escala de apoio"
                    value={scaleId}
                    onChange={(e) => setScaleId(e.target.value)}
                    className="desk-input px-2 py-0.5 text-[12px]"
                  >
                    {SCALES_AND_ARPEGGIOS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.ptName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowFretboard((v) => !v)}
                    className="desk-btn px-2 py-0.5 text-[12px] desk-muted"
                  >
                    {showFretboard ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>
              </div>

              {showFretboard && (
                <Fretboard
                  tuning={tuning}
                  orientation={orientation}
                  showNoteNames={showNoteNames}
                  maxFret={15}
                  scaleNotes={scaleNotes}
                  detectedMidi={audioState.pitch?.midi ?? null}
                />
              )}
            </div>
          </div>
        }
        second={
          <div className="space-y-3">
            <div className="desk-card p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <History className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>{searchResults ? 'Resultados da Busca' : 'Histórico'}</span>
                </div>
                {searchResults && (
                  <button
                    type="button"
                    onClick={() => setSearchResults(null)}
                    className="desk-btn px-2 py-0.5 text-[12px] desk-muted"
                  >
                    Ver Histórico
                  </button>
                )}
              </div>

              {/* Quick search presets */}
              <div className="flex flex-wrap gap-1">
                {QUICK_SEARCH_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setInputValue(preset.query);
                      if (apiKey.trim()) {
                        void handleSubmit(undefined, preset.query);
                      } else {
                        window.open(
                          `https://www.youtube.com/results?search_query=${encodeURIComponent(preset.query)}`,
                          '_blank',
                          'noreferrer'
                        );
                      }
                    }}
                    className="desk-btn px-2 py-0.5 text-[12px] desk-muted"
                    title={apiKey.trim() ? 'Buscar aqui' : 'Abrir busca no YouTube em nova aba'}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                {listToDisplay.length === 0 ? (
                  <p className="text-xs desk-muted py-4 text-center">
                    Os vídeos que você abrir aparecem aqui.
                  </p>
                ) : (
                  listToDisplay.map((item) => {
                    const selected = activeVideo?.videoId === item.videoId;
                    return (
                      <div
                        key={item.videoId}
                        className="flex items-center gap-2 rounded-md border p-1.5 transition-colors"
                        style={
                          selected
                            ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                            : { backgroundColor: 'var(--surface-2)', borderColor: 'var(--border)' }
                        }
                      >
                        <button
                          type="button"
                          onClick={() => void handleLoadVideoById(item.videoId, item)}
                          className="flex items-center gap-2 flex-1 min-w-0 text-left"
                        >
                          <img
                            src={item.thumbnailUrl || getYouTubeThumbnailUrl(item.videoId)}
                            alt={item.title}
                            className="h-11 w-20 rounded object-cover shrink-0 border desk-border"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium truncate">{item.title}</p>
                            <p className="text-[12px] desk-muted truncate">{item.author}</p>
                          </div>
                        </button>

                        {!searchResults && (
                          <button
                            type="button"
                            onClick={() => {
                              const next = recentVideos.filter((v) => v.videoId !== item.videoId);
                              setRecentVideos(next);
                              localStorage.setItem('basslab-yt-recent-v1', JSON.stringify(next));
                            }}
                            title="Remover do histórico"
                            className="desk-btn p-1 desk-dim"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Per-video Cifra & Notes */}
            <div className="desk-card p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">Cifra / Anotações do Vídeo</span>
              </div>
              <textarea
                rows={8}
                value={videoNotes}
                onChange={(e) => handleSaveNotes(e.target.value)}
                placeholder={'Ex.:\n[Intro]\nG   Em   C   D\n\n[Refrão]\nG   B7   Em   C'}
                className="desk-input w-full p-2.5 font-mono text-xs leading-relaxed"
              />
              <button
                type="button"
                onClick={handleSendNotesToSimulator}
                className="desk-btn-primary flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-semibold"
              >
                <Guitar className="h-3.5 w-3.5" />
                Estudar Cifra no Simulador
              </button>
            </div>
          </div>
        }
      />
    </div>
  );
};
