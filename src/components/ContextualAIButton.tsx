import React from 'react';
import { Sparkles } from 'lucide-react';

interface ContextualAIButtonProps {
  onClick: () => void;
  title?: string;
  ariaLabel?: string;
  className?: string;
}

export const ContextualAIButton: React.FC<ContextualAIButtonProps> = ({
  onClick,
  title = 'Perguntar ao Professor IA sobre este painel',
  ariaLabel = 'Perguntar ao Professor IA',
  className = '',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      className={`h-7 w-7 rounded-full border flex items-center justify-center transition-transform hover:scale-105 active:scale-95 shrink-0 cursor-pointer ${className}`}
      style={{
        borderColor: 'var(--primary-action)',
        backgroundColor: 'var(--success-soft)',
        color: 'var(--primary-action)',
      }}
    >
      <Sparkles className="h-3.5 w-3.5" />
    </button>
  );
};
