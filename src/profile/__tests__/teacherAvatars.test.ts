import { describe, expect, it } from 'vitest';
import { buildBassTeacherSystemPrompt, PracticeTelemetry } from '../../ai/bassTeacher';
import { EMPTY_PROFILE, mergeProfiles, normalizeProfile, teacherDisplayName } from '../studentProfile';
import { DEFAULT_TEACHER_AVATAR, findTeacherAvatar, TEACHER_AVATARS, TEACHER_STYLES } from '../teacherAvatars';

const telemetry: PracticeTelemetry = {
  activeTab: 'simulator',
  songTitle: 'Lição 1',
  songSource: 'lesson',
  bpm: 80,
  tuningName: '4 cordas',
  stringCount: 4,
  hits: 0,
  mistakes: 0,
  accuracy: 100,
  completedLessonsCount: 0,
  totalLessonsCount: 30,
};

describe('galeria de professores', () => {
  it('tem um homem e uma mulher em cada estilo', () => {
    for (const style of TEACHER_STYLES) {
      const genders = TEACHER_AVATARS.filter((a) => a.id.startsWith(`${style.id}-`)).map((a) => a.gender);
      expect(genders).toEqual(['homem', 'mulher']);
    }
    expect(findTeacherAvatar(DEFAULT_TEACHER_AVATAR)).toBeDefined();
  });

  it('guarda a escolha e descarta uma aparência que não existe', () => {
    expect(normalizeProfile({ teacherAvatar: 'jazz-mulher' }).teacherAvatar).toBe('jazz-mulher');
    expect(normalizeProfile({ teacherAvatar: 'polca-homem' }).teacherAvatar).toBe('');
    expect(normalizeProfile({}).teacherAvatar).toBe('');
  });

  it('backup sem aparência não apaga a escolhida', () => {
    const current = { ...EMPTY_PROFILE, teacherAvatar: 'rock-mulher' as const };
    expect(mergeProfiles(current, EMPTY_PROFILE).teacherAvatar).toBe('rock-mulher');
  });

  it('ajusta o nome padrão ao gênero, sem mexer no nome escolhido', () => {
    expect(teacherDisplayName({ ...EMPTY_PROFILE, teacherAvatar: 'reggae-mulher' })).toBe('Professora IA');
    expect(teacherDisplayName({ ...EMPTY_PROFILE, teacherAvatar: 'reggae-homem' })).toBe('Professor IA');
    expect(teacherDisplayName({ ...EMPTY_PROFILE, teacherAvatar: 'reggae-mulher', teacherName: 'Nina' })).toBe('Nina');
  });

  it('a IA recebe só a concordância, nunca o estilo da aparência', () => {
    const prompt = buildBassTeacherSystemPrompt(telemetry, { ...EMPTY_PROFILE, teacherAvatar: 'reggae-mulher' });
    expect(prompt).toContain('fale de si no feminino');
    expect(prompt).not.toMatch(/reggae/i);
    expect(buildBassTeacherSystemPrompt(telemetry, EMPTY_PROFILE)).not.toContain('fale de si');
  });
});
