import React, { useCallback, useEffect, useRef, useState } from 'react';
import { clampOffset, Offset } from '../../layout/popupDrag';

const CONTROLS = 'button, a, input, select, textarea, label';

interface DragHandleProps {
  className?: string;
  children: React.ReactNode;
}

/**
 * Cabeçalho que arrasta o popup com o dedo ou o mouse. O popup é o ancestral com `data-popup`.
 * Se houver um `data-popup-area` em volta, ele não sai dali; senão, o limite é a tela.
 * Toque duplo volta à posição original, e cada abertura começa nela.
 */
export const DragHandle: React.FC<DragHandleProps> = ({ className = '', children }) => {
  const handleRef = useRef<HTMLDivElement | null>(null);
  const wantedRef = useRef<Offset>({ x: 0, y: 0 });
  const appliedRef = useRef<Offset>({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; from: Offset } | null>(null);
  const [dragging, setDragging] = useState(false);

  /** Põe o popup na posição pedida, ou no ponto mais próximo que a tela permite. */
  const place = useCallback(() => {
    const handle = handleRef.current;
    const popup = handle?.closest<HTMLElement>('[data-popup]');
    if (!handle || !popup) return;
    const rect = popup.getBoundingClientRect();
    if (rect.width === 0) return;
    const area = popup.closest('[data-popup-area]')?.getBoundingClientRect();
    const applied = appliedRef.current;
    const next = clampOffset(
      wantedRef.current,
      { left: rect.left - applied.x, top: rect.top - applied.y, width: rect.width, height: rect.height },
      area ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight },
      handle.getBoundingClientRect().bottom - rect.top,
      area !== undefined,
    );
    appliedRef.current = next;
    const moved = next.x !== 0 || next.y !== 0;
    popup.style.translate = moved ? `${next.x}px ${next.y}px` : '';
    popup.toggleAttribute('data-moved', moved);
  }, []);

  // Girar o tablet ou mudar o tamanho do popup não pode deixar o cabeçalho fora da tela
  useEffect(() => {
    const popup = handleRef.current?.closest<HTMLElement>('[data-popup]');
    if (!popup) return;
    const observer = new ResizeObserver(place);
    observer.observe(popup);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [place]);

  /** Botões do cabeçalho seguem clicáveis, e um popup aberto dentro deste cuida do próprio arraste. */
  const isHandle = (e: React.SyntheticEvent) => {
    const target = e.target as Element;
    return (
      !target.closest(CONTROLS) && target.closest('[data-popup]') === e.currentTarget.closest('[data-popup]')
    );
  };

  const finish = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    wantedRef.current = appliedRef.current;
    setDragging(false);
  };

  return (
    <div
      ref={handleRef}
      title="Arraste para mover. Toque duas vezes para voltar ao lugar."
      data-dragging={dragging || undefined}
      className={`drag-handle ${className}`}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary || !isHandle(e)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { x: e.clientX, y: e.clientY, from: appliedRef.current };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        const drag = dragRef.current;
        if (!drag || !e.isPrimary) return;
        wantedRef.current = { x: drag.from.x + e.clientX - drag.x, y: drag.from.y + e.clientY - drag.y };
        place();
      }}
      onPointerUp={finish}
      onPointerCancel={finish}
      onDoubleClick={(e) => {
        if (!isHandle(e)) return;
        wantedRef.current = { x: 0, y: 0 };
        place();
      }}
    >
      <span className="drag-grip" aria-hidden="true" />
      {children}
    </div>
  );
};
