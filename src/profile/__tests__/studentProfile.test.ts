import { describe, expect, it } from 'vitest';
import {
  EMPTY_PROFILE,
  MAX_MEMORIES,
  MAX_NAME_CHARS,
  mergeProfiles,
  normalizeProfile,
  rememberFacts,
  teacherDisplayName,
  toTeacher,
} from '../studentProfile';

describe('perfil do aluno', () => {
  it('limpa os campos e descarta tipos errados', () => {
    expect(normalizeProfile(undefined)).toEqual(EMPTY_PROFILE);
    const p = normalizeProfile({
      teacherName: '  Mestre\n Nico ',
      studentName: 'x'.repeat(100),
      story: 42,
      memories: ['Toca há 2 anos', 7, ''],
    });
    expect(p.teacherName).toBe('Mestre Nico');
    expect(p.studentName).toHaveLength(MAX_NAME_CHARS);
    expect(p.story).toBe('');
    expect(p.memories).toEqual(['Toca há 2 anos']);
  });

  it('usa o nome padrão do professor quando o campo está vazio', () => {
    expect(teacherDisplayName(EMPTY_PROFILE)).toBe('Professor IA');
    expect(teacherDisplayName({ ...EMPTY_PROFILE, teacherName: 'Nina' })).toBe('Nina');
  });

  it('acerta a preposição do nome', () => {
    expect(toTeacher('Professor IA')).toBe('ao Professor IA');
    expect(toTeacher('Professora Ana')).toBe('à Professora Ana');
    expect(toTeacher('Nina')).toBe('a Nina');
  });

  it('não repete anotações e descarta as mais antigas no limite', () => {
    const p = rememberFacts({ ...EMPTY_PROFILE, memories: ['Toca há 2 anos'] }, ['toca há 2 anos.', 'Gosta de samba']);
    expect(p.memories).toEqual(['Toca há 2 anos', 'Gosta de samba']);
    const full = rememberFacts(p, Array.from({ length: MAX_MEMORIES }, (_, i) => `Fato ${i}`));
    expect(full.memories).toHaveLength(MAX_MEMORIES);
    expect(full.memories).not.toContain('Toca há 2 anos');
  });

  it('backup sem perfil não apaga o do aparelho', () => {
    const current = { teacherName: 'Nina', teacherAvatar: '' as const, studentName: 'Rui', story: 'Toco há 2 anos', memories: ['A'] };
    expect(mergeProfiles(current, EMPTY_PROFILE)).toEqual(current);
    expect(mergeProfiles(current, { ...EMPTY_PROFILE, studentName: 'Bia', memories: ['B'] })).toEqual({
      ...current,
      studentName: 'Bia',
      memories: ['A', 'B'],
    });
  });
});
