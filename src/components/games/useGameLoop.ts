import { RefObject, useEffect, useRef } from 'react';

export type FrameCallback = (ctx: CanvasRenderingContext2D, width: number, height: number, dt: number) => void;

/** Maior passo por quadro. Se a aba ficar em segundo plano, o jogo congela em vez de saltar. */
const MAX_DT_SEC = 0.1;

/** Loop de desenho de um canvas, em pixels CSS e com a densidade da tela (até 2x). */
export function useGameLoop(canvasRef: RefObject<HTMLCanvasElement | null>, onFrame: FrameCallback): void {
  const callbackRef = useRef(onFrame);
  useEffect(() => {
    callbackRef.current = onFrame;
  });

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(MAX_DT_SEC, (now - last) / 1000));
      last = now;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        const pw = Math.round(w * dpr);
        const ph = Math.round(h * dpr);
        if (canvas.width !== pw || canvas.height !== ph) {
          canvas.width = pw;
          canvas.height = ph;
        }
        if (w > 0 && h > 0) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          callbackRef.current(ctx, w, h, dt);
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [canvasRef]);
}
