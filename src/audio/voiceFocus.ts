import { useEffect, useRef } from 'react';

const listeners = new Set<() => void>();

/** Pausa músicas, exercícios e jogos: o aluno vai falar com o professor. */
export function pauseForVoice(): void {
  for (const listener of [...listeners]) listener();
}

/** Registra como pausar o que esta tela toca quando o aluno começa a gravar uma mensagem. */
export function usePauseForVoice(onPause: () => void): void {
  const ref = useRef(onPause);
  useEffect(() => {
    ref.current = onPause;
  });
  useEffect(() => {
    const listener = () => ref.current();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
}
