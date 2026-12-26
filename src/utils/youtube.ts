export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  author: string;
  thumbnailUrl: string;
  addedAt?: string;
}

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  cueVideoById: (videoId: string) => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackRate: (rate: number) => void;
  getPlaybackRate: () => number;
  getAvailablePlaybackRates: () => number[];
  destroy: () => void;
}

export interface YTPlayerEvent {
  target: YTPlayerInstance;
  data: number;
}

export interface YTNamespace {
  Player: new (
    element: string | HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: YTPlayerEvent) => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const RECENT_KEY = 'basslab-yt-recent-v1';
const NOTES_KEY = 'basslab-yt-notes-v1';

export function extractYouTubeVideoId(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;

  // ID solto de 11 caracteres. Só letras minúsculas é palavra ("contrabaixo"), não ID.
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) {
    return /^[a-z]+$/.test(raw) ? null : raw;
  }

  try {
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      if (seg && /^[A-Za-z0-9_-]{11}$/.test(seg)) return seg;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;

      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
        const candidate = parts[1];
        if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) return candidate;
      }
    }
  } catch {
    // Fallback regex below
  }

  const regexMatch = raw.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/);
  return regexMatch ? regexMatch[1] : null;
}

const YOUTUBE_LINK_RE =
  /(?:https?:\/\/)?(?:[a-z]+\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s<>()[\]"'`]+/gi;

/** IDs dos vídeos do YouTube citados num texto, na ordem em que aparecem e sem repetir. */
export function findYouTubeVideoIds(text: string): string[] {
  const ids = (text.match(YOUTUBE_LINK_RE) ?? [])
    .map(extractYouTubeVideoId)
    .filter((id): id is string => id !== null);
  return [...new Set(ids)];
}

/** Explica na tela por que o player oficial recusou o vídeo (códigos do onError da IFrame API). */
export function describePlayerError(code: number): string {
  switch (code) {
    case 2:
      return 'Este link não corresponde a um vídeo válido. Confira e cole de novo.';
    case 100:
      return 'Este vídeo foi removido ou é privado. Cole o link de outro vídeo.';
    case 101:
    case 150:
      return 'O dono deste vídeo só permite tocar no site do YouTube. Cole o link de outra versão da música para estudar aqui.';
    case 153:
      return 'O YouTube não reconheceu o endereço do app. Desative extensões ou modo de privacidade que escondem a origem da página e tente de novo.';
    default:
      return 'O player do YouTube não conseguiu tocar este vídeo neste aparelho. Tente de novo ou cole outro link.';
  }
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

/** Dados provisórios de um vídeo, enquanto o título não chega. */
export function placeholderVideo(videoId: string): YouTubeVideoItem {
  return {
    videoId,
    title: `Vídeo YouTube (${videoId})`,
    author: 'YouTube',
    thumbnailUrl: getYouTubeThumbnailUrl(videoId),
  };
}

export async function fetchYouTubeVideo(videoId: string): Promise<YouTubeVideoItem> {
  const fallback = placeholderVideo(videoId);

  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(endpoint);
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };
    return {
      videoId,
      title: data.title?.trim() || fallback.title,
      author: data.author_name?.trim() || fallback.author,
      thumbnailUrl: data.thumbnail_url || fallback.thumbnailUrl,
    };
  } catch {
    return fallback;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeIFrameApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API indisponível fora do navegador.'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('Falha ao inicializar YouTube IFrame API.'));
      }
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        // Sem remover a tag, a próxima tentativa esperaria um script que já falhou
        ytApiPromise = null;
        tag.remove();
        reject(new Error('Não foi possível carregar o script oficial do YouTube.'));
      };
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export function loadRecentYouTubeVideos(): YouTubeVideoItem[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as YouTubeVideoItem[];
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function saveRecentYouTubeVideo(item: YouTubeVideoItem): YouTubeVideoItem[] {
  const prev = loadRecentYouTubeVideos().filter((v) => v.videoId !== item.videoId);
  const next = [{ ...item, addedAt: new Date().toISOString() }, ...prev].slice(0, 12);
  return writeRecent(next);
}

function writeRecent(items: YouTubeVideoItem[]): YouTubeVideoItem[] {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
  return items;
}

/** Atualiza título e autor de um vídeo do histórico sem mudar a ordem. */
export function updateRecentYouTubeVideo(item: YouTubeVideoItem): YouTubeVideoItem[] {
  return writeRecent(
    loadRecentYouTubeVideos().map((v) => (v.videoId === item.videoId ? { ...v, ...item } : v))
  );
}

export function removeRecentYouTubeVideo(videoId: string): YouTubeVideoItem[] {
  return writeRecent(loadRecentYouTubeVideos().filter((v) => v.videoId !== videoId));
}

export function loadYouTubeNotes(videoId: string): string {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) return '';
    const map = JSON.parse(raw) as Record<string, string>;
    return map[videoId] ?? '';
  } catch {
    return '';
  }
}

export function saveYouTubeNotes(videoId: string, text: string): void {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[videoId] = text;
    localStorage.setItem(NOTES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/** A busca por chave da YouTube Data API saiu do app: apaga a chave que ficou guardada. */
export function forgetYouTubeApiKey(): void {
  try {
    localStorage.removeItem('basslab-yt-apikey-v1');
  } catch {
    // ignore storage errors
  }
}
