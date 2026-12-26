import { createContext, useContext } from 'react';
import { DEFAULT_TEACHER_NAME } from './studentProfile';
import { DEFAULT_TEACHER_AVATAR, TeacherAvatarId } from './teacherAvatars';

/** Nome do professor em uso, para botões e dicas de qualquer tela. */
export const TeacherNameContext = createContext(DEFAULT_TEACHER_NAME);

/** Aparência do professor escolhida na galeria, para o baixista 3D de qualquer tela. */
export const TeacherAvatarContext = createContext<TeacherAvatarId>(DEFAULT_TEACHER_AVATAR);

export const useTeacherName = (): string => useContext(TeacherNameContext);
