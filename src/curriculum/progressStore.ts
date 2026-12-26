import { BassConfigId } from '../music/types';
import { EMPTY_PROFILE, mergeProfiles, normalizeProfile, StudentProfile } from '../profile/studentProfile';

export interface LessonProgress {
  completed: boolean;
  bestAccuracy: number;
  bestScore: number;
  lastPracticedAt: string;
}

export interface SongHighScore {
  songTitle: string;
  bestScore: number;
  bestAccuracy: number;
  stars: 1 | 2 | 3;
}

export const APP_THEME_IDS = ['estudio', 'palco', 'luthier', 'dia'] as const;
export type AppThemeId = (typeof APP_THEME_IDS)[number];

/** Converte temas de versões antigas ('claro', 'gradiente', 'escuro', 'madeira') para os atuais. */
export function normalizeTheme(value: unknown): AppThemeId {
  if (APP_THEME_IDS.includes(value as AppThemeId)) return value as AppThemeId;
  return value === 'madeira' ? 'luthier' : 'estudio';
}

export interface UserPreferences {
  tuningId: BassConfigId;
  orientation: 'tab' | 'pov';
  octaveTolerant: boolean;
  showNoteNames: boolean;
  theme: AppThemeId;
  /** Latência calibrada (ms) entre o som esperado e a detecção do microfone. null = padrão. */
  latencyMs: number | null;
  /** Referência de afinação do afinador (Hz). */
  a4Hz: number;
  /** Fone ou entrada por cabo: o microfone não ouve o app, então guia e bateria podem tocar na avaliação. */
  isolatedInput: boolean;
}

export interface BassLabStore {
  lessons: Record<string, LessonProgress>;
  songScores: Record<string, SongHighScore>;
  preferences: UserPreferences;
  profile: StudentProfile;
}

const STORAGE_KEY = 'basslab-studio-store-v1';

const DEFAULT_STORE: BassLabStore = {
  lessons: {},
  songScores: {},
  preferences: {
    tuningId: '4-standard',
    orientation: 'tab',
    octaveTolerant: true,
    showNoteNames: true,
    theme: 'estudio',
    latencyMs: null,
    a4Hz: 440,
    isolatedInput: false,
  },
  profile: EMPTY_PROFILE,
};

/** Completa campos ausentes (dados antigos ou de outra versão) com os padrões. */
export function normalizeStore(parsed: Partial<BassLabStore> | null | undefined): BassLabStore {
  const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  const savedPreferences = isRecord(parsed?.preferences) ? parsed!.preferences : {};
  return {
    lessons: isRecord(parsed?.lessons) ? (parsed!.lessons as BassLabStore['lessons']) : {},
    songScores: isRecord(parsed?.songScores) ? (parsed!.songScores as BassLabStore['songScores']) : {},
    preferences: {
      ...DEFAULT_STORE.preferences,
      ...savedPreferences,
      theme: normalizeTheme((savedPreferences as Partial<UserPreferences>).theme),
    },
    profile: normalizeProfile(parsed?.profile),
  };
}

export function loadStore(): BassLabStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STORE;
    return normalizeStore(JSON.parse(raw) as Partial<BassLabStore>);
  } catch {
    return DEFAULT_STORE;
  }
}

const EXPORT_FORMAT = 'basslab-studio-progress';
const EXPORT_VERSION = 1;

/** JSON para levar o progresso de um aparelho para outro (tablet <-> PC). */
export function exportStoreJson(store: BassLabStore, now = new Date()): string {
  return JSON.stringify(
    { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), data: store },
    null,
    2
  );
}

/**
 * Lê um backup exportado. Mescla com o progresso atual mantendo o melhor resultado de cada
 * lição e música; as preferências do backup substituem as atuais, e o perfil também, onde ele
 * vier preenchido.
 */
export function importStoreJson(text: string, current: BassLabStore): BassLabStore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error('Arquivo não é um JSON válido.', { cause: err });
  }
  const obj = parsed as { format?: unknown; version?: unknown; data?: unknown };
  if (!obj || obj.format !== EXPORT_FORMAT || typeof obj.data !== 'object') {
    throw new Error('Arquivo não é um backup de progresso do BassLab Studio.');
  }
  if (typeof obj.version === 'number' && obj.version > EXPORT_VERSION) {
    throw new Error('Backup feito numa versão mais nova do app. Atualize a página e tente de novo.');
  }
  const incoming = normalizeStore(obj.data as Partial<BassLabStore>);

  const lessons = { ...current.lessons };
  for (const [id, inc] of Object.entries(incoming.lessons)) {
    const prev = lessons[id];
    lessons[id] = prev
      ? {
          completed: prev.completed || inc.completed,
          bestAccuracy: Math.max(prev.bestAccuracy, inc.bestAccuracy),
          bestScore: Math.max(prev.bestScore, inc.bestScore),
          lastPracticedAt: prev.lastPracticedAt > inc.lastPracticedAt ? prev.lastPracticedAt : inc.lastPracticedAt,
        }
      : inc;
  }
  const songScores = { ...current.songScores };
  for (const [key, inc] of Object.entries(incoming.songScores)) {
    const prev = songScores[key];
    songScores[key] = prev
      ? {
          songTitle: inc.songTitle || prev.songTitle,
          bestScore: Math.max(prev.bestScore, inc.bestScore),
          bestAccuracy: Math.max(prev.bestAccuracy, inc.bestAccuracy),
          stars: Math.max(prev.stars, inc.stars) as 1 | 2 | 3,
        }
      : inc;
  }
  const merged: BassLabStore = {
    lessons,
    songScores,
    preferences: incoming.preferences,
    profile: mergeProfiles(current.profile, incoming.profile),
  };
  saveStore(merged);
  return merged;
}

export function saveStore(store: BassLabStore): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordLessonResult(
  store: BassLabStore,
  lessonId: string,
  accuracy: number,
  score = 0
): BassLabStore {
  const prev = store.lessons[lessonId];
  const updated: BassLabStore = {
    ...store,
    lessons: {
      ...store.lessons,
      [lessonId]: {
        completed: (prev?.completed ?? false) || accuracy >= 70,
        bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, Math.round(accuracy)),
        bestScore: Math.max(prev?.bestScore ?? 0, Math.round(score)),
        lastPracticedAt: new Date().toISOString(),
      },
    },
  };
  saveStore(updated);
  return updated;
}

export function recordSongGameScore(
  store: BassLabStore,
  songKey: string,
  songTitle: string,
  score: number,
  accuracy: number
): BassLabStore {
  const stars: 1 | 2 | 3 = accuracy >= 90 ? 3 : accuracy >= 75 ? 2 : 1;
  const prev = store.songScores[songKey];
  const updated: BassLabStore = {
    ...store,
    songScores: {
      ...store.songScores,
      [songKey]: {
        songTitle,
        bestScore: Math.max(prev?.bestScore ?? 0, Math.round(score)),
        bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, Math.round(accuracy)),
        stars: prev ? (Math.max(prev.stars, stars) as 1 | 2 | 3) : stars,
      },
    },
  };
  saveStore(updated);
  return updated;
}

export function updatePreferences(
  store: BassLabStore,
  patch: Partial<UserPreferences>
): BassLabStore {
  const updated: BassLabStore = {
    ...store,
    preferences: { ...store.preferences, ...patch },
  };
  saveStore(updated);
  return updated;
}

export function updateProfile(store: BassLabStore, patch: Partial<StudentProfile>): BassLabStore {
  const updated: BassLabStore = {
    ...store,
    profile: normalizeProfile({ ...store.profile, ...patch }),
  };
  saveStore(updated);
  return updated;
}
