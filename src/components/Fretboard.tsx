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
  if (isRoot) return 'bg-amber-500 text-stone-950 ring-2 ring-amber-300/60 font-bold';
  if (intervalLabel === '3' || intervalLabel === 'b3')
    return 'bg-sky-500/85 text-stone-950 font-semibold';
  if (intervalLabel === '5' || intervalLabel === 'b5')
    return 'bg-emerald-500/85 text-stone-950 font-semibold';
  if (intervalLabel === '7' || intervalLabel === 'b7' || intervalLabel === 'bb7')
    return 'bg-violet-500/85 text-white font-semibold';
  return 'bg-stone-600/85 text-stone-100';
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
    <div className="w-full rounded-2xl border border-stone-800 bg-stone-950/90 p-3 sm:p-4 shadow-xl">
      {/* Legend Strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-stone-300">{tuning.name}</span>
          {lastPlucked && (
            <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-amber-300">
              Tocada: {midiToNoteName(lastPlucked.midi)} (Corda {tuning.strings[lastPlucked.stringIndex]?.shortName} • Casa {lastPlucked.fret})
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
          {targetPosition && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/40" />
              Alvo (Dedo {targetPosition.finger ?? '•'})
            </span>
          )}
          {scaleNotes.length > 0 && (
            <>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> R
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> 3ª
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> 5ª
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> 7ª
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
                className={`text-center font-mono text-[11px] ${
                  fret === 0
                    ? 'text-amber-400 font-bold'
                    : SINGLE_DOT_FRETS.has(fret) || fret === 12
                      ? 'text-stone-200 font-semibold'
                      : 'text-stone-500'
                }`}
              >
                {fret === 0 ? 'Solta' : fret}
              </div>
            ))}
          </div>

          {/* Rosewood Neck Body */}
          <div
            className="relative rounded-xl border border-stone-700/80 shadow-inner overflow-hidden"
            style={{
              background:
                'linear-gradient(180deg, #2b1a12 0%, #3a2318 45%, #2a1911 100%)',
            }}
          >
            {/* Pearloid Inlay Dots Layer */}
            <div className="pointer-events-none absolute inset-0 flex pl-11">
              {frets.map((fret) => (
                <div
                  key={`inlay-${fret}`}
                  style={{ flexGrow: getFretFlexWeight(fret), flexBasis: 0 }}
                  className="relative flex items-center justify-center"
                >
                  {SINGLE_DOT_FRETS.has(fret) && (
                    <div className="h-3.5 w-3.5 rounded-full bg-stone-200/20 ring-1 ring-stone-100/20" />
                  )}
                  {fret === 12 && (
                    <div className="flex flex-col justify-between h-[58%]">
                      <div className="h-3.5 w-3.5 rounded-full bg-stone-200/25 ring-1 ring-stone-100/25" />
                      <div className="h-3.5 w-3.5 rounded-full bg-stone-200/25 ring-1 ring-stone-100/25" />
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
                    className="relative flex h-11 sm:h-12 items-center"
                  >
                    {/* Left String Tuning Peg Label */}
                    <button
                      type="button"
                      onClick={() => handlePluck(str.index, 0)}
                      title={`Tocar corda solta ${str.name}`}
                      className="z-20 flex h-full w-11 shrink-0 items-center justify-center border-r-2 border-stone-300/70 bg-stone-900/95 font-mono text-xs font-bold hover:bg-stone-800 cursor-pointer"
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
                        background:
                          'linear-gradient(90deg, #d6d3d1 0%, #a8a29e 50%, #e7e5e4 100%)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.8)',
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
                              ? 'bg-emerald-500 text-stone-950 ring-4 ring-emerald-400/50 scale-110'
                              : validationStatus === 'wrong'
                                ? 'bg-amber-400 text-stone-950 ring-4 ring-rose-500/70'
                                : 'bg-amber-400 text-stone-950 ring-4 ring-amber-400/40 animate-pulse';
                          markerEl = (
                            <div
                              className={`relative z-30 flex h-8 w-8 items-center justify-center rounded-full shadow-lg transition-transform ${ringColor}`}
                            >
                              <span className="font-mono text-xs font-extrabold">
                                {showNoteNames ? midiToShortName(midi) : fret}
                              </span>
                              {targetPosition.finger !== undefined && (
                                <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-stone-950 text-[10px] font-bold text-amber-300 ring-1 ring-amber-400">
                                  {targetPosition.finger === 0 ? '0' : targetPosition.finger}
                                </span>
                              )}
                            </div>
                          );
                        } else if (isDetected) {
                          const detClass =
                            validationStatus === 'wrong'
                              ? 'bg-rose-500 text-white ring-4 ring-rose-400/50'
                              : 'bg-emerald-500 text-stone-950 ring-4 ring-emerald-300/50';
                          markerEl = (
                            <div
                              className={`relative z-25 flex h-7 w-7 items-center justify-center rounded-full font-mono text-[11px] font-bold shadow-md ${detClass}`}
                            >
                              {midiToShortName(midi)}
                            </div>
                          );
                        } else if (isNext) {
                          markerEl = (
                            <div className="relative z-20 flex h-7 w-7 items-center justify-center rounded-full border-2 border-dashed border-amber-400/70 bg-stone-950/75 font-mono text-[10px] font-bold text-amber-300">
                              {showNoteNames ? midiToShortName(midi) : fret}
                            </div>
                          );
                        } else if (scaleNote) {
                          markerEl = (
                            <div
                              className={`relative z-20 flex h-6 w-6 items-center justify-center rounded-full text-[10px] shadow ${getScaleBadgeClass(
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
                            className={`group relative flex h-full items-center justify-center cursor-pointer transition-colors hover:bg-white/5 ${
                              fret === 0
                                ? 'bg-stone-900/60 border-r-[4px] border-stone-200/80'
                                : 'border-r-[2px] border-stone-400/45'
                            }`}
                          >
                            {markerEl}
                            {!markerEl && (
                              <span className="z-20 hidden group-hover:flex h-6 w-6 items-center justify-center rounded-full bg-stone-100/20 font-mono text-[10px] font-semibold text-stone-100 backdrop-blur-xs">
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
