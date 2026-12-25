import { describe, expect, it } from 'vitest';
import { exportStoreJson, importStoreJson, normalizeStore } from '../../curriculum/progressStore';
import { getTechniqueProgress, recordExerciseAccuracy, setTechniqueMastered } from '../progress';

describe('progresso das técnicas', () => {
  it('nota alta não marca a técnica como dominada', () => {
    const s = recordExerciseAccuracy(normalizeStore({}), 'slap-1', 100);
    expect(getTechniqueProgress(s, 'slap-1')).toMatchObject({ bestAccuracy: 100, completed: false });
    expect(getTechniqueProgress(s, 'slap').completed).toBe(false);
  });

  it('mantém o melhor resultado', () => {
    let s = recordExerciseAccuracy(normalizeStore({}), 'slap-1', 80);
    s = recordExerciseAccuracy(s, 'slap-1', 60);
    expect(getTechniqueProgress(s, 'slap-1').bestAccuracy).toBe(80);
  });

  it('permite marcar e desmarcar, e vai junto no backup', () => {
    const marked = setTechniqueMastered(normalizeStore({}), 'slap', true);
    expect(getTechniqueProgress(importStoreJson(exportStoreJson(marked), normalizeStore({})), 'slap').completed).toBe(true);
    expect(getTechniqueProgress(setTechniqueMastered(marked, 'slap', false), 'slap').completed).toBe(false);
  });
});
