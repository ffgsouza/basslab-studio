import React, { useEffect, useMemo, useState } from 'react';
import { bassSynth } from '../audio/bassSynth';
import {
  getDisplayStringOrder,
  midiToNoteName,
  midiToShortName,
} from '../music/tuning';
import { BassTuning, FretboardScaleNote, NoteTechnique } from '../music/types';

export interface HighlightedFret {
  stringIndex: number;
  fret: number;
  finger?: 0 | 1 | 2 | 3 | 4;
  technique?: NoteTechnique;
}

interface FretboardProps {
  tuning: BassTuning;
  orientation: 'tab' | 'pov';
  showNoteNames: boolean;
  maxFret?: number;
  scaleNotes?: FretboardScaleNote[];
  targetPosition?: HighlightedFret | null;
  nextPosition?: HighlightedFret | null;
  detectedMidi?: number | null;
  validationStatus?: 'idle' | 'correct' | 'wrong';
  externalPluck?: { stringIndex: number; fret: number; midi: number; tick: number } | null;
  onFretClick?: (stringIndex: number, fret: number, midi: number) => void;
  /** Camada sobre o braço (ex.: mão animada). Mede as casas pelos atributos data-string/data-fret. */
  overlay?: React.ReactNode;
}

const SINGLE_DOT_FRETS = new Set([3, 5, 7, 9, 15, 17, 19]);

/**
 * Realistic fret width distribution (wider near nut, narrower up the neck)
 */
function getFretFlexWeight(fret: number): number {
  if (fret === 0) return 0.72;
  return Math.max(0.55, 1.35 - fret * 0.036);
}

function getScaleBadgeClass(intervalLabel: string, isRoot: boolean): string {
  if (isRoot) return 'bg-[var(--accent)] text-[var(--accent-text)] font-bold';
  if (intervalLabel === '3' || intervalLabel === 'b3')
    return 'bg-sky-400 text-stone-950 font-semibold';
  if (intervalLabel === '5' || intervalLabel === 'b5')
    return 'bg-emerald-400 text-stone-950 font-semibold';
  if (intervalLabel === '7' || intervalLabel === 'b7' || intervalLabel === 'bb7')
    return 'bg-violet-400 text-stone-950 font-semibold';
  return 'bg-stone-500 text-white font-semibold';
}

export const Fretboard: React.FC<FretboardProps> = ({
  tuning,
  orientation,
  showNoteNames,
  maxFret = 15,
  scaleNotes = [],
  targetPosition = null,
  nextPosition = null,
  detectedMidi = null,
  validationStatus = 'idle',
  externalPluck = null,
  onFretClick,
  overlay,
}) => {
  const [vibratingString, setVibratingString] = useState<{ index: number; tick: number } | null>(null);
  const [lastPlucked, setLastPlucked] = useState<{ stringIndex: number; fret: number; midi: number } | null>(
    null
  );

  useEffect(() => {
    if (!externalPluck) return;
    setVibratingString({ index: externalPluck.stringIndex, tick: externalPluck.tick });
    setLastPlucked({
      stringIndex: externalPluck.stringIndex,
      fret: externalPluck.fret,
      midi: externalPluck.midi,
    });
  }, [externalPluck]);

  const displayOrder = useMemo(
    () => getDisplayStringOrder(tuning, orientation),
    [tuning, orientation]
  );

  const frets = useMemo(() => Array.from({ length: maxFret + 1 }, (_, i) => i), [maxFret]);

  const scaleLookup = useMemo(() => {
    const map = new Map<string, FretboardScaleNote>();
    for (const n of scaleNotes) {
      map.set(`${n.stringIndex}-${n.fret}`, n);
    }
    return map;
  }, [scaleNotes]);

  const handlePluck = (stringIndex: number, fret: number) => {
    const str = tuning.strings[stringIndex];
    if (!str) return;
    const midi = str.midi + fret;
    bassSynth.playNote(midi, 0.75, 0.85, 'normal');
    setVibratingString({ index: stringIndex, tick: Date.now() });
    setLastPlucked({ stringIndex, fret, midi });
    onFretClick?.(stringIndex, fret, midi);
  };

  return (
    <div className="desk-card w-full p-3 sm:p-4">
      {/* Legend Strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold">{tuning.name}</span>
          {lastPlucked && (
            <span className="desk-chip num px-2.5 py-0.5">
              Tocada: {midiToNoteName(lastPlucked.midi)} (Corda {tuning.strings[lastPlucked.stringIndex]?.shortName} • Casa {lastPlucked.fret})
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[12px] desk-muted">
          {targetPosition && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
              Alvo (Dedo {targetPosition.finger ?? '•'})
            </span>
          )}
          {scaleNotes.length > 0 && (
            <>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" /> Tônica
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> 3ª
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> 5ª
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-violet-400" /> 7ª
              </span>
            </>
          )}
        </div>
      </div>

      {/* Scrollable Fretboard Container */}
      <div className="overflow-x-auto pb-2">
        <div className="relative flex min-w-[820px] flex-col select-none">
          {/* Fret Numbers Header */}
          <div className="flex items-center pl-11 mb-1">
            {frets.map((fret) => (
              <div
                key={`hdr-${fret}`}
                style={{ flexGrow: getFretFlexWeight(fret), flexBasis: 0 }}
                className={`text-center num text-[12px] ${
                  fret === 0
                    ? 'font-semibold'
                    : SINGLE_DOT_FRETS.has(fret) || fret === 12
                      ? 'font-semibold'
                      : 'desk-dim'
                }`}
              >
                {fret === 0 ? 'Solta' : fret}
              </div>
            ))}
          </div>

          {/* Rosewood Neck Body */}
          <div
            className="relative overflow-hidden rounded-md"
            style={{
              background: 'linear-gradient(180deg, var(--neck-top), var(--neck-bottom))',
            }}
          >
            {/* Pearloid Inlay Dots Layer */}
            <div className="pointer-events-none absolute inset-0 flex pl-11">
              {frets.map((fret) => (
                <div
                  key={`inlay-${fret}`}
                  style={{ flexGrow: getFretFlexWeight(fret), flexBasis: 0 }}
                  className="relative flex min-w-0 items-center justify-center"
                >
                  {SINGLE_DOT_FRETS.has(fret) && (
                    <div className="h-3.5 w-3.5 rounded-full bg-white/20" />
                  )}
                  {fret === 12 && (
                    <div className="flex flex-col justify-between h-[58%]">
                      <div className="h-3.5 w-3.5 rounded-full bg-white/25" />
                      <div className="h-3.5 w-3.5 rounded-full bg-white/25" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Strings Rows */}
            <div className="relative z-10 flex flex-col">
              {displayOrder.map((stringIndex) => {
                const str = tuning.strings[stringIndex];
                const isVibrating = vibratingString?.index === stringIndex;

                return (
                  <div
                    key={`str-row-${str.index}-${isVibrating ? vibratingString?.tick : 0}`}
                    className={`relative flex items-center ${tuning.stringCount > 4 ? 'h-11' : 'h-12 lg:h-14'}`}
                  >
                    {/* Left String Tuning Peg Label */}
                    <button
                      type="button"
                      onClick={() => handlePluck(str.index, 0)}
                      title={`Tocar corda solta ${str.name}`}
                      className="z-20 flex h-full w-11 shrink-0 items-center justify-center bg-black/45 num text-[13px] font-bold hover:bg-black/25 cursor-pointer"
                      style={{ color: str.color }}
                    >
                      {str.name}
                    </button>

                    {/* Metallic String Line spanning full neck */}
                    <div
                      className={`pointer-events-none absolute left-11 right-0 z-10 ${
                        isVibrating ? 'animate-string-pluck' : ''
                      }`}
                      style={{
                        height: `${str.gaugePx}px`,
                        background: `linear-gradient(180deg, color-mix(in srgb, ${str.color} 55%, white), ${str.color} 45%, color-mix(in srgb, ${str.color} 55%, black))`,
                        boxShadow: isVibrating
                          ? `0 0 14px ${str.color}, 0 2px 3px rgba(0,0,0,0.6)`
                          : '0 2px 3px rgba(0,0,0,0.6)',
                      }}
                    />

                    {/* Fret Cells */}
                    <div className="flex flex-1 h-full">
                      {frets.map((fret) => {
                        const midi = str.midi + fret;
                        const scaleNote = scaleLookup.get(`${str.index}-${fret}`);
                        const isTarget =
                          targetPosition?.stringIndex === str.index &&
                          targetPosition?.fret === fret;
                        const isNext =
                          nextPosition?.stringIndex === str.index &&
                          nextPosition?.fret === fret &&
                          !isTarget;
                        const isDetected = detectedMidi !== null && detectedMidi === midi;

                        // Determine marker appearance
                        let markerEl: React.ReactNode = null;

                        if (isTarget) {
                          const ringColor =
                            validationStatus === 'correct'
                              ? 'bg-emerald-400 text-stone-950 ring-4 ring-emerald-400/40 scale-110'
                              : validationStatus === 'wrong'
                                ? 'bg-[var(--accent)] text-[var(--accent-text)] ring-4 ring-rose-500'
                                : 'bg-[var(--accent)] text-[var(--accent-text)] ring-4 ring-white/25';
                          markerEl = (
                            <div
                              className={`relative z-30 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform ${ringColor}`}
                            >
                              <span className="num text-[14px] font-extrabold">
                                {showNoteNames ? midiToShortName(midi) : fret}
                              </span>
                              {targetPosition.finger !== undefined && (
                                <span className="absolute -right-1.5 -top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-[11px] font-bold text-stone-950">
                                  {targetPosition.finger === 0 ? '0' : targetPosition.finger}
                                </span>
                              )}
                            </div>
                          );
                        } else if (isDetected) {
                          const detClass =
                            validationStatus === 'wrong'
                              ? 'bg-rose-600 text-white ring-4 ring-rose-400/40'
                              : 'bg-emerald-400 text-stone-950 ring-4 ring-emerald-300/40';
                          markerEl = (
                            <div
                              className={`relative z-25 flex h-7 w-7 shrink-0 items-center justify-center rounded-full num text-[12px] font-bold shadow-md ${detClass}`}
                            >
                              {midiToShortName(midi)}
                            </div>
                          );
                        } else if (isNext) {
                          markerEl = (
                            <div className="relative z-20 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-stone-950/80 num text-[12px] font-bold text-white">
                              {showNoteNames ? midiToShortName(midi) : fret}
                            </div>
                          );
                        } else if (scaleNote) {
                          markerEl = (
                            <div
                              className={`relative z-20 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] shadow ${getScaleBadgeClass(
                                scaleNote.intervalLabel,
                                scaleNote.isRoot
                              )}`}
                            >
                              {showNoteNames ? midiToShortName(midi) : scaleNote.intervalLabel}
                            </div>
                          );
                        }

                        return (
                          <button
                            key={`cell-${str.index}-${fret}`}
                            type="button"
                            data-string={str.index}
                            data-fret={fret}
                            onClick={() => handlePluck(str.index, fret)}
                            style={{ flexGrow: getFretFlexWeight(fret), flexBasis: 0 }}
                            title={`${midiToNoteName(midi)} — Corda ${str.shortName}, Casa ${fret}`}
                            className={`group relative flex h-full min-w-0 items-center justify-center cursor-pointer transition-colors hover:bg-white/5 ${
                              fret === 0
                                ? 'border-r-[5px] border-stone-200/90 bg-black/30'
                                : 'border-r-[2px] border-white/25'
                            }`}
                          >
                            {markerEl}
                            {!markerEl && (
                              <span className="z-20 hidden group-hover:flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-100/20 num text-[12px] font-semibold text-stone-100 backdrop-blur-xs">
                                {midiToShortName(midi)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {overlay}
        </div>
      </div>
    </div>
  );
};
