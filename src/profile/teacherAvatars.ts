/** Galeria de aparências do professor. Só muda o visual: a IA e o que ela ensina são os mesmos em todas. */
export type TeacherGender = 'homem' | 'mulher';

export const TEACHER_STYLES = [
  { id: 'reggae', label: 'Reggae' },
  { id: 'rock', label: 'Rock' },
  { id: 'jazz', label: 'Jazz' },
  { id: 'samba', label: 'Samba' },
  { id: 'funk', label: 'Funk e soul' },
  { id: 'worship', label: 'Worship' },
] as const;

export type TeacherStyle = (typeof TEACHER_STYLES)[number]['id'];
export type TeacherAvatarId = `${TeacherStyle}-${TeacherGender}`;

export interface TeacherAvatarOption {
  id: TeacherAvatarId;
  styleLabel: string;
  gender: TeacherGender;
}

export const TEACHER_AVATARS: TeacherAvatarOption[] = TEACHER_STYLES.flatMap(({ id, label }) =>
  (['homem', 'mulher'] as const).map((gender) => ({ id: `${id}-${gender}` as const, styleLabel: label, gender }))
);

/** Aparência mostrada enquanto o aluno não escolhe outra. */
export const DEFAULT_TEACHER_AVATAR: TeacherAvatarId = 'reggae-homem';

export function findTeacherAvatar(id: unknown): TeacherAvatarOption | undefined {
  return TEACHER_AVATARS.find((a) => a.id === id);
}
