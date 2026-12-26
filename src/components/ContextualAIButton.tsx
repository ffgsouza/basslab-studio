import React from 'react';
import { Sparkles } from 'lucide-react';
import { toTeacher } from '../profile/studentProfile';
import { useTeacherName } from '../profile/TeacherNameContext';

interface ContextualAIButtonProps {
  onClick: () => void;
  /** Assunto da pergunta, como em "esta lição". */
  about: string;
  className?: string;
}

export const ContextualAIButton: React.FC<ContextualAIButtonProps> = ({ onClick, about, className = '' }) => {
  const label = `Perguntar ${toTeacher(useTeacherName())} sobre ${about}`;
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`desk-btn flex shrink-0 items-center justify-center ${className}`}
    >
      <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
    </button>
  );
};
