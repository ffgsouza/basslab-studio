import { findTeacherAvatar, TeacherAvatarId } from './teacherAvatars';

/** Nome mostrado enquanto o aluno não escolhe outro para o professor. */
export const DEFAULT_TEACHER_NAME = 'Professor IA';
const DEFAULT_FEMALE_TEACHER_NAME = 'Professora IA';

export const MAX_NAME_CHARS = 40;
export const MAX_STORY_CHARS = 2000;
export const MAX_MEMORY_CHARS = 200;
/** Teto de anotações: ao passar dele, as mais antigas saem. */
export const MAX_MEMORIES = 30;

export interface StudentProfile {
  /** Nome escolhido para o professor. Vazio = nome padrão, conforme a aparência. */
  teacherName: string;
  /** Aparência escolhida na galeria. Vazio = DEFAULT_TEACHER_AVATAR. */
  teacherAvatar: TeacherAvatarId | '';
  studentName: string;
  /** Texto livre do aluno: experiência, instrumento, objetivos, tempo de estudo. */
  story: string;
  /** Fatos que o professor anotou nas conversas, do mais antigo ao mais recente. */
  memories: string[];
}

export const EMPTY_PROFILE: StudentProfile = { teacherName: '', teacherAvatar: '', studentName: '', story: '', memories: [] };

function singleLine(value: unknown, maxChars: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, maxChars).trim() : '';
}

function sameFact(a: string, b: string): boolean {
  const key = (s: string) => s.toLocaleLowerCase('pt-BR').replace(/[\s.!]+$/, '');
  return key(a) === key(b);
}

function mergeMemories(current: string[], incoming: unknown[]): string[] {
  const merged = [...current];
  for (const raw of incoming) {
    const fact = singleLine(raw, MAX_MEMORY_CHARS);
    if (fact && !merged.some((m) => sameFact(m, fact))) merged.push(fact);
  }
  return merged.slice(-MAX_MEMORIES);
}

/** Limpa e limita os campos, venham eles do formulário, do navegador ou de um backup. */
export function normalizeProfile(value: unknown): StudentProfile {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<
    Record<keyof StudentProfile, unknown>
  >;
  return {
    teacherName: singleLine(raw.teacherName, MAX_NAME_CHARS),
    teacherAvatar: findTeacherAvatar(raw.teacherAvatar)?.id ?? '',
    studentName: singleLine(raw.studentName, MAX_NAME_CHARS),
    story: typeof raw.story === 'string' ? raw.story.trim().slice(0, MAX_STORY_CHARS) : '',
    memories: mergeMemories([], Array.isArray(raw.memories) ? raw.memories : []),
  };
}

export function defaultTeacherName(avatar: StudentProfile['teacherAvatar']): string {
  return findTeacherAvatar(avatar)?.gender === 'mulher' ? DEFAULT_FEMALE_TEACHER_NAME : DEFAULT_TEACHER_NAME;
}

export function teacherDisplayName(profile: StudentProfile): string {
  return profile.teacherName || defaultTeacherName(profile.teacherAvatar);
}

/** Nome com a preposição de quem recebe a pergunta: "ao Professor João", "à Professora Ana", "a Nina". */
export function toTeacher(name: string): string {
  if (/^(professora|profa\.?|mestra|dona)(\s|$)/i.test(name)) return `à ${name}`;
  if (/^(professor|prof\.?|mestre|seu)(\s|$)/i.test(name)) return `ao ${name}`;
  return `a ${name}`;
}

/** Acrescenta fatos novos, sem repetir os que já estão anotados. */
export function rememberFacts(profile: StudentProfile, facts: string[]): StudentProfile {
  return { ...profile, memories: mergeMemories(profile.memories, facts) };
}

/** Backup importado: o que ele traz preenchido vale, e as anotações dos dois se somam. */
export function mergeProfiles(current: StudentProfile, incoming: StudentProfile): StudentProfile {
  return {
    teacherName: incoming.teacherName || current.teacherName,
    teacherAvatar: incoming.teacherAvatar || current.teacherAvatar,
    studentName: incoming.studentName || current.studentName,
    story: incoming.story || current.story,
    memories: mergeMemories(current.memories, incoming.memories),
  };
}
