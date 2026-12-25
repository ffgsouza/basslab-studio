import React, { useRef, useState } from 'react';
import { firstWidth, fitsSideBySide, HANDLE_PX, loadSplit, saveSplit } from '../../layout/splitSizes';
import { useElementSize } from '../../layout/useElementSize';
import { SplitHandle } from './SplitHandle';

interface SplitPaneProps {
  /** Identifica o ajuste guardado neste aparelho. */
  id: string;
  /** O que o divisor separa, para leitor de tela. */
  label: string;
  /** Parte da largura que cabe à primeira seção, de 0 a 1. */
  defaultRatio: number;
  minFirst: number;
  minSecond: number;
  /** `null` deixa a segunda seção sozinha, sem divisor. */
  first: React.ReactNode;
  second: React.ReactNode;
}

/**
 * Duas seções com divisor ajustável. Decide pelo espaço que recebeu, não pela tela: sem
 * largura para as duas, empilha e esconde o divisor. As seções não são remontadas na troca.
 */
export const SplitPane: React.FC<SplitPaneProps> = ({
  id,
  label,
  defaultRatio,
  minFirst,
  minSecond,
  first,
  second,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const { width } = useElementSize(ref);
  const [ratio, setRatio] = useState(() => loadSplit(id) ?? defaultRatio);

  const limits = { minFirst, minSecond };
  const split = first !== null && fitsSideBySide(width, limits);
  const px = split ? firstWidth(width, ratio, limits) : 0;

  return (
    <div
      ref={ref}
      className={split ? 'grid items-stretch' : 'grid gap-3'}
      style={{ gridTemplateColumns: split ? `${px}px ${HANDLE_PX}px minmax(0, 1fr)` : 'minmax(0, 1fr)' }}
    >
      {first !== null && <div className="min-w-0">{first}</div>}
      {split && (
        <SplitHandle
          label={label}
          value={px}
          min={minFirst}
          max={width - HANDLE_PX - minSecond}
          onChange={(next, done) => {
            const nextRatio = next / (width - HANDLE_PX);
            setRatio(nextRatio);
            if (done) saveSplit(id, nextRatio);
          }}
          onReset={() => {
            setRatio(defaultRatio);
            saveSplit(id, null);
          }}
        />
      )}
      <div className="min-w-0">{second}</div>
    </div>
  );
};
