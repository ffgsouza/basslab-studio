import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { BEATS_PER_BAR, isGhost } from '../techniques/exercise';
import { Articulation, ResolvedExercise, ResolvedNote } from '../techniques/types';
import { NoteStatus } from '../techniques/useExercisePlayer';
import { BassTuning } from '../music/types';

export interface TechniqueTabHandle {
  /** Move o cursor sem re-renderizar a tablatura. null esconde. */
  setBeat: (beat: number | null) => void;
}

interface TechniqueTabProps {
  exercise: ResolvedExercise;
  tuning: BassTuning;
  currentIndex: number;
  statuses: Record<number, NoteStatus>;
  onNoteClick: (index: number) => void;
  ref?: React.Ref<TechniqueTabHandle>;
}

const LEFT = 50;
const RIGHT = 14;
const SYMBOL_Y = 14;
const TOP = 40;
const STRING_GAP = 24;

const ABOVE: Partial<Record<Articulation, string>> = {
  hammer: 'H',
  pull: 'PO',
  slide: 'sl.',
  tap: '+',
  'palm-mute': 'P.M.',
};

function noteText(n: ResolvedNote): string {
  if (isGhost(n.art)) return 'X';
  if (n.art === 'harmonic') return `<${n.fret}>`;
  return String(n.fret);
}

function aboveText(n: ResolvedNote, prev: ResolvedNote | undefined): string | null {
  if (n.art === 'bend') return n.bendCents === 100 ? '↑½' : '↑¼';
  if (n.art === 'palm-mute' && prev?.art === 'palm-mute') return null;
  return ABOVE[n.art] ?? null;
}

export const TechniqueTab: React.FC<TechniqueTabProps> = ({
  exercise,
  tuning,
  currentIndex,
  statuses,
  onNoteClick,
  ref,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const cursorRef = useRef<SVGLineElement | null>(null);

  const { notes, totalBeats } = exercise;
  const beatWidth = useMemo(() => {
    const shortest = Math.min(...notes.map((n) => n.beats));
    return shortest <= 0.25 ? 124 : shortest <= 0.5 ? 78 : 60;
  }, [notes]);

  const strings = tuning.strings;
  const yOf = (stringIndex: number) => TOP + (strings.length - 1 - stringIndex) * STRING_GAP;
  const xOf = (beat: number) => LEFT + 16 + beat * beatWidth;
  const bottom = TOP + (strings.length - 1) * STRING_GAP;
  const width = xOf(totalBeats) + RIGHT;
  const height = bottom + 62;

  useImperativeHandle(ref, () => ({
    setBeat: (beat) => {
      const cursor = cursorRef.current;
      if (!cursor) return;
      if (beat === null || beat < 0) {
        cursor.style.opacity = '0';
        return;
      }
      cursor.style.opacity = '1';
      cursor.style.transform = `translateX(${beat * beatWidth}px)`;
    },
  }), [beatWidth]);

  // Acompanha a nota atual dentro da faixa rolável, sem mexer na rolagem da página
  const currentBeat = notes[currentIndex]?.startBeat;
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || currentBeat === undefined) return;
    const x = LEFT + 16 + currentBeat * beatWidth;
    if (x < el.scrollLeft + 60 || x > el.scrollLeft + el.clientWidth - 120) {
      el.scrollTo({ left: Math.max(0, x - 80), behavior: 'smooth' });
    }
  }, [currentBeat, beatWidth]);

  const colorOf = (i: number): string => {
    if (i === currentIndex) return 'var(--accent)';
    if (statuses[i] === 'ok') return 'var(--success)';
    if (statuses[i] === 'miss') return 'var(--danger)';
    if (statuses[i] === 'skipped') return 'var(--text-dim)';
    return 'var(--text)';
  };

  return (
    <div ref={scrollRef} className="overflow-x-auto pb-1">
      <svg width={width} height={height} role="group" aria-label={`Tablatura: ${exercise.title}`} className="block select-none">
        {strings.map((s) => (
          <g key={s.index}>
            <text x={12} y={yOf(s.index) + 4} fontSize={12} fontWeight={700} fill={s.color} fontFamily="monospace">
              {s.shortName}
            </text>
            <line x1={LEFT} x2={width - 4} y1={yOf(s.index)} y2={yOf(s.index)} stroke="var(--border)" strokeWidth={0.8 + s.gaugePx * 0.25} />
          </g>
        ))}

        {[
          ['mão', 22],
          ['dedo', 37],
          ['tempo', 52],
        ].map(([label, dy]) => (
          <text key={label} x={8} y={bottom + Number(dy)} fontSize={10.5} fill="var(--text-dim)">
            {label}
          </text>
        ))}

        {Array.from({ length: totalBeats + 1 }, (_, b) => {
          const isBar = b % BEATS_PER_BAR === 0;
          const x = xOf(b) - 16;
          return (
            <g key={b}>
              {isBar && <line x1={x} x2={x} y1={TOP} y2={bottom} stroke="var(--text-dim)" strokeWidth={1.4} />}
              {b < totalBeats && (
                <text x={xOf(b)} y={bottom + 52} fontSize={11} textAnchor="middle" fill="var(--text-dim)" fontWeight={isBar ? 700 : 400}>
                  {(b % BEATS_PER_BAR) + 1}
                </text>
              )}
            </g>
          );
        })}

        <line
          ref={cursorRef}
          x1={xOf(0)}
          x2={xOf(0)}
          y1={TOP - 12}
          y2={bottom + 12}
          stroke="var(--accent)"
          strokeWidth={2}
          style={{ opacity: 0 }}
        />

        {notes.map((n, i) => {
          const x = xOf(n.startBeat);
          const y = yOf(n.stringIndex);
          const prev = notes[i - 1];
          const text = noteText(n);
          const above = aboveText(n, prev);
          const boxWidth = Math.max(18, text.length * 8 + 6);
          const color = colorOf(i);
          const joined = prev && prev.stringIndex === n.stringIndex && prev.startBeat + prev.beats >= n.startBeat - 1e-6;
          const px = prev ? xOf(prev.startBeat) : 0;
          const mid = (px + x) / 2;
          return (
            <g key={n.id}>
              {joined && (n.art === 'hammer' || n.art === 'pull') && (
                <path d={`M ${px + 5} ${y - 11} Q ${mid} ${y - 21} ${x - 5} ${y - 11}`} fill="none" stroke="var(--accent)" strokeWidth={1.6} />
              )}
              {joined && n.art === 'slide' && prev && (
                <line
                  x1={px + 13}
                  x2={x - 13}
                  y1={y + (n.fret > prev.fret ? 6 : -6)}
                  y2={y + (n.fret > prev.fret ? -6 : 6)}
                  stroke="var(--accent)"
                  strokeWidth={1.8}
                />
              )}
              {n.art === 'vibrato' && (
                <path
                  d={`M ${x} ${SYMBOL_Y - 2} ${'q 4 -7 8 0 t 8 0 '.repeat(Math.max(1, Math.min(6, Math.floor((n.beats * beatWidth - 20) / 16))))}`}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={1.8}
                />
              )}
              {above && (
                <text x={x} y={SYMBOL_Y} fontSize={11} fontWeight={700} textAnchor="middle" fill="var(--accent)">
                  {above}
                </text>
              )}
              <g
                role="button"
                tabIndex={0}
                aria-label={`Ouvir nota ${i + 1}: ${isGhost(n.art) ? 'ghost note' : `casa ${n.fret}`}, corda ${strings[n.stringIndex].shortName}`}
                onClick={() => onNoteClick(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onNoteClick(i);
                }}
              >
                <rect
                  x={x - Math.min(20, n.beats * beatWidth * 0.5)}
                  y={y - STRING_GAP / 2}
                  width={Math.min(40, n.beats * beatWidth)}
                  height={STRING_GAP}
                  fill="transparent"
                />
                <rect
                  x={x - boxWidth / 2}
                  y={y - 9}
                  width={boxWidth}
                  height={18}
                  rx={5}
                  fill={i === currentIndex ? 'var(--accent)' : 'var(--surface)'}
                  stroke={statuses[i] && i !== currentIndex ? color : 'transparent'}
                  strokeWidth={1.6}
                  strokeDasharray={statuses[i] === 'skipped' ? '2 2' : undefined}
                />
                <text
                  x={x}
                  y={y + 4.5}
                  fontSize={13}
                  fontWeight={700}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fill={i === currentIndex ? 'var(--accent-text)' : color}
                >
                  {text}
                </text>
              </g>
              <text x={x} y={bottom + 22} fontSize={12} fontWeight={600} textAnchor="middle" fill="var(--text-muted)">
                {n.hand ?? ''}
              </text>
              <text x={x} y={bottom + 37} fontSize={11} textAnchor="middle" fill="var(--text-dim)">
                {n.finger > 0 ? n.finger : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
