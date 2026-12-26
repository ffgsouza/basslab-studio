import { describe, expect, it } from 'vitest';
import { BassLabStore, exportStoreJson, importStoreJson, normalizeStore } from '../progressStore';

const base = (): BassLabStore => normalizeStore({});

describe('normalizeStore', () => {
  it('preenche preferências novas em dados antigos', () => {
    const s = normalizeStore({ preferences: { tuningId: '5-standard' } as never });
    expect(s.preferences.tuningId).toBe('5-standard');
    expect(s.preferences.a4Hz).toBe(440);
    expect(s.preferences.latencyMs).toBeNull();
  });

  it('converte temas de versões antigas para os atuais', () => {
    const themeOf = (theme: unknown) => normalizeStore({ preferences: { theme } as never }).preferences.theme;
    expect(themeOf('claro')).toBe('estudio');
    expect(themeOf('madeira')).toBe('luthier');
    expect(themeOf(undefined)).toBe('estudio');
    expect(themeOf('dia')).toBe('dia');
  });

  it('descarta campos com tipo errado', () => {
    const s = normalizeStore({ lessons: [] as never, songScores: 'x' as never });
    expect(s.lessons).toEqual({});
    expect(s.songScores).toEqual({});
  });
});

describe('exportar e importar progresso', () => {
  it('ida e volta preserva os dados', () => {
    const a = base();
    a.lessons.l1 = { completed: true, bestAccuracy: 90, bestScore: 900, lastPracticedAt: '2026-12-01T00:00:00Z' };
    const restored = importStoreJson(exportStoreJson(a), base());
    expect(restored.lessons.l1.bestAccuracy).toBe(90);
  });

  it('mescla mantendo o melhor resultado de cada lição', () => {
    const tablet = base();
    tablet.lessons.l1 = { completed: false, bestAccuracy: 60, bestScore: 600, lastPracticedAt: '2026-12-10T00:00:00Z' };
    tablet.lessons.l2 = { completed: true, bestAccuracy: 80, bestScore: 800, lastPracticedAt: '2026-12-05T00:00:00Z' };
    const pc = base();
    pc.lessons.l1 = { completed: true, bestAccuracy: 85, bestScore: 500, lastPracticedAt: '2026-12-01T00:00:00Z' };
    const merged = importStoreJson(exportStoreJson(tablet), pc);
    expect(merged.lessons.l1).toEqual({
      completed: true,
      bestAccuracy: 85,
      bestScore: 600,
      lastPracticedAt: '2026-12-10T00:00:00Z',
    });
    expect(merged.lessons.l2.completed).toBe(true);
  });

  it('leva o perfil do aluno no backup', () => {
    const tablet = { ...base(), profile: { teacherName: 'Nina', teacherAvatar: 'jazz-mulher' as const, studentName: 'Rui', story: 'Toco há 2 anos', memories: ['A'] } };
    expect(importStoreJson(exportStoreJson(tablet), base()).profile).toEqual(tablet.profile);
  });

  it('recusa arquivo que não é backup', () => {
    expect(() => importStoreJson('{"foo":1}', base())).toThrow(/backup/);
    expect(() => importStoreJson('não é json', base())).toThrow(/JSON/);
  });
});
