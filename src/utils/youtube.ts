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
const API_KEY_STORAGE = 'basslab-yt-apikey-v1';

export function extractYouTubeVideoId(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;

  // Raw 11-char video ID
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) {
    return raw;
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

export async function fetchYouTubeOEmbed(
  videoId: string
): Promise<{ title: string; author: string; thumbnailUrl: string }> {
  const fallback = {
    title: `Vídeo YouTube (${videoId})`,
    author: 'YouTube',
    thumbnailUrl: getYouTubeThumbnailUrl(videoId),
  };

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
      title: data.title?.trim() || fallback.title,
      author: data.author_name?.trim() || fallback.author,
      thumbnailUrl: data.thumbnail_url || fallback.thumbnailUrl,
    };
  } catch {
    return fallback;
  }
}

export async function searchYouTubeVideos(
  query: string,
  apiKey: string
): Promise<YouTubeVideoItem[]> {
  const cleanQuery = query.trim();
  const cleanKey = apiKey.trim();
  if (!cleanQuery) return [];
  if (!cleanKey) {
    throw new Error('Informe uma chave gratuita da YouTube Data API v3 para pesquisar por nome.');
  }

  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&q=${encodeURIComponent(
    cleanQuery
  )}&key=${encodeURIComponent(cleanKey)}`;

  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Falha na busca do YouTube (${res.status}). ${body.slice(0, 140)}`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: {
          medium?: { url?: string };
          high?: { url?: string };
          default?: { url?: string };
        };
      };
    }>;
  };

  return (data.items ?? [])
    .filter((item) => Boolean(item.id?.videoId))
    .map((item) => {
      const videoId = item.id!.videoId!;
      return {
        videoId,
        title: item.snippet?.title ?? `Vídeo ${videoId}`,
        author: item.snippet?.channelTitle ?? 'YouTube',
        thumbnailUrl:
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.default?.url ||
          getYouTubeThumbnailUrl(videoId),
      };
    });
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
        ytApiPromise = null;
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
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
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

export function loadYouTubeApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveYouTubeApiKey(key: string): void {
  try {
    if (!key.trim()) {
      localStorage.removeItem(API_KEY_STORAGE);
    } else {
      localStorage.setItem(API_KEY_STORAGE, key.trim());
    }
  } catch {
    // ignore storage errors
  }
}
