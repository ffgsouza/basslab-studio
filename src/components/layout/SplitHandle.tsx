import React, { useEffect, useRef, useState } from 'react';
import { clamp } from '../../layout/splitSizes';

const KEY_STEP_PX = 24;

interface SplitHandleProps {
  /** O que o divisor separa, para leitor de tela e dica. */
  label: string;
  /** Tamanho atual, em pixels, da seção controlada. */
  value: number;
  min: number;
  max: number;
  /** `done` marca o fim do gesto: é a hora de guardar a preferência. */
  onChange: (value: number, done: boolean) => void;
  /** Toque duplo: volta ao tamanho padrão. */
  onReset: () => void;
  /** 'x' divide colunas (padrão); 'y' divide seções empilhadas. */
  axis?: 'x' | 'y';
  /** A seção controlada fica depois do divisor (à direita). */
  invert?: boolean;
  className?: string;
}

/** Divisor arrastável por mouse, dedo ou teclado. */
export const SplitHandle: React.FC<SplitHandleProps> = ({
  label,
  value,
  min,
  max,
  onChange,
  onReset,
  axis = 'x',
  invert = false,
  className = '',
}) => {
  const dragRef = useRef<{ start: number; value: number; last: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const direction = invert ? -1 : 1;

  useEffect(() => {
    if (!dragging) return;
    document.body.dataset.resizing = axis;
    return () => {
      delete document.body.dataset.resizing;
    };
  }, [dragging, axis]);

  const position = (e: React.PointerEvent) => (axis === 'x' ? e.clientX : e.clientY);

  const finish = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDragging(false);
    // Toque sem arrastar não vira preferência
    if (drag.last !== drag.value) onChange(drag.last, true);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const back = axis === 'x' ? 'ArrowLeft' : 'ArrowUp';
    const forward = axis === 'x' ? 'ArrowRight' : 'ArrowDown';
    let next: number;
    if (e.key === back) next = value - KEY_STEP_PX * direction;
    else if (e.key === forward) next = value + KEY_STEP_PX * direction;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    else return;
    e.preventDefault();
    // As setas também pilotam minigames
    e.stopPropagation();
    onChange(clamp(next, min, max), true);
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(value)}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      title="Arraste para ajustar. Toque duas vezes para voltar ao padrão."
      data-axis={axis}
      data-dragging={dragging || undefined}
      className={`split-handle ${className}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { start: position(e), value, last: value };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const next = clamp(drag.value + (position(e) - drag.start) * direction, min, max);
        if (next === drag.last) return;
        drag.last = next;
        onChange(next, false);
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    >
      <span className="split-grip" />
    </div>
  );
};
