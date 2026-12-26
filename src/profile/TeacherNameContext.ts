import { createContext, useContext } from 'react';
import { DEFAULT_TEACHER_NAME } from './studentProfile';

/** Nome do professor em uso, para botões e dicas de qualquer tela. */
export const TeacherNameContext = createContext(DEFAULT_TEACHER_NAME);

export const useTeacherName = (): string => useContext(TeacherNameContext);
