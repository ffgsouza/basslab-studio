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
      className={`desk-btn flex shrink-0 items-center justify-center ${className}`}
    >
      <Sparkles className="h-4 w-4" style={{ color: 'var(--accent)' }} />
    </button>
  );
};
