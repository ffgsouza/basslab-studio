import React, { useEffect, useId, useRef, useState } from 'react';
import { CircleQuestionMark, X } from 'lucide-react';
import { DragHandle } from './layout/DragHandle';

interface HelpButtonProps {
  /** Título do popup. */
  title: string;
  /** Texto ao lado do ícone. Sem ele, o botão é só a interrogação. */
  label?: string;
  /** Chamado ao abrir, para pausar o que estiver tocando. */
  onOpen?: () => void;
  className?: string;
  children: React.ReactNode;
}

/** Interrogação que abre um popup com o texto explicativo, para a tela ficar só com o que se usa. */
export const HelpButton: React.FC<HelpButtonProps> = ({ title, label, onOpen, className = '', children }) => {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    // Com o popup aberto, os atalhos da tela (espaço, setas, teclas do jogo) não valem,
    // mesmo que o foco tenha saído do popup
    const onKeyDown = (e: KeyboardEvent) => {
      if (!dialog?.contains(e.target as Node)) e.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label ? undefined : `Ajuda: ${title}`}
        title={label ? undefined : `Ajuda: ${title}`}
        // Espaço também é o atalho de tocar e pausar
        onKeyDown={(e) => e.stopPropagation()}
        onClick={() => {
          onOpen?.();
          setOpen(true);
        }}
        className={
          label
            ? `desk-btn flex items-center gap-1.5 px-3 text-[13px] font-medium ${className}`
            : `help-btn ${className}`
        }
      >
        <CircleQuestionMark className={label ? 'h-4 w-4 shrink-0 desk-muted' : 'h-[18px] w-[18px]'} />
        {label}
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          aria-labelledby={titleId}
          data-popup=""
          className="help-dialog"
          onClose={() => setOpen(false)}
          onKeyDown={(e) => e.stopPropagation()}
          // O conteúdo cobre a caixa inteira: clique no próprio dialog é no fundo escurecido.
          // Arrastar ou selecionar texto e soltar lá fora não fecha.
          onPointerDown={(e) => {
            pressedOutsideRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && pressedOutsideRef.current) e.currentTarget.close();
          }}
        >
          <div className="flex max-h-[inherit] flex-col">
            <DragHandle className="flex shrink-0 items-center justify-between gap-3 py-3 pl-5 pr-3">
              <h2 id={titleId} className="text-base font-semibold">
                {title}
              </h2>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Fechar"
                title="Fechar"
                className="desk-btn shrink-0 desk-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </DragHandle>
            <div className="help-body min-h-0 overflow-y-auto px-5 pb-5">{children}</div>
          </div>
        </dialog>
      )}
    </>
  );
};
