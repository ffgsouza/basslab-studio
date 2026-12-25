import { useEffect, useRef, useState } from 'react';

const SETTLED_PX = 0.15;

/**
 * Aproxima um vetor de números do alvo com constante de tempo `tauMs`.
 * Só pede quadros enquanto há movimento.
 */
export function useGlide(target: number[], tauMs: number): number[] {
  const [value, setValue] = useState(target);
  const valueRef = useRef(target);
  const targetRef = useRef(target);
  targetRef.current = target;
  const key = target.map((n) => n.toFixed(2)).join(',');

  useEffect(() => {
    const goal = targetRef.current;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || valueRef.current.length !== goal.length) {
      valueRef.current = goal;
      setValue(goal);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const k = 1 - Math.exp(-Math.max(0, now - last) / tauMs);
      last = now;
      let moving = false;
      const next = valueRef.current.map((v, i) => {
        const delta = goal[i] - v;
        if (Math.abs(delta) < SETTLED_PX) return goal[i];
        moving = true;
        return v + delta * k;
      });
      valueRef.current = next;
      setValue(next);
      if (moving) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [key, tauMs]);

  return value.length === target.length ? value : target;
}
