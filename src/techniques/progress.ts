import { BassLabStore, LessonProgress, saveStore } from '../curriculum/progressStore';

/**
 * O progresso das técnicas fica junto do das lições, com prefixo próprio, e assim entra no
 * exportar/importar da Academia sem mudar o formato do backup.
 */
const key = (id: string) => `tecnica:${id}`;

const EMPTY: LessonProgress = { completed: false, bestAccuracy: 0, bestScore: 0, lastPracticedAt: '' };

function patch(store: BassLabStore, id: string, change: Partial<LessonProgress>, now: Date): BassLabStore {
  const prev = store.lessons[key(id)] ?? EMPTY;
  const updated: BassLabStore = {
    ...store,
    lessons: { ...store.lessons, [key(id)]: { ...prev, ...change, lastPracticedAt: now.toISOString() } },
  };
  saveStore(updated);
  return updated;
}

export function getTechniqueProgress(store: BassLabStore, id: string): LessonProgress {
  return store.lessons[key(id)] ?? EMPTY;
}

/** Quem decide que a técnica está dominada é o músico: o microfone não ouve o gesto. */
export function setTechniqueMastered(store: BassLabStore, techniqueId: string, mastered: boolean, now = new Date()): BassLabStore {
  return patch(store, techniqueId, { completed: mastered }, now);
}

/** Guarda a melhor porcentagem de notas ouvidas, sem marcar nada como concluído. */
export function recordExerciseAccuracy(store: BassLabStore, exerciseId: string, accuracy: number, now = new Date()): BassLabStore {
  const best = Math.max(getTechniqueProgress(store, exerciseId).bestAccuracy, Math.round(accuracy));
  return patch(store, exerciseId, { bestAccuracy: best }, now);
}
