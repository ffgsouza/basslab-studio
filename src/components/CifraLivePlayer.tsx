import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Gamepad2,
  Guitar,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ScrollText,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import {
  drumMachine,
  DrumPatternId,
  recommendDrumPatternForSong,
} from '../audio/drumMachine';
import { ParsedCifraLine, ParsedCifraResult } from '../music/cifraParser';
import { buildParsedCifraFromChords } from '../music/midiChordDetector';
import { midiToNoteName, midiToPtNoteName } from '../music/tuning';
import { BassTuning, PlayableSong } from '../music/types';
import { DrumLoopControl } from './DrumLoopControl';
import { Fretboard } from './Fretboard';
import { SpeedControl } from './SpeedControl';

interface CifraLivePlayerProps {
  song: PlayableSong;
  tuning: BassTuning;
  parsedCifra?: ParsedCifraResult | null;
  stageMode: boolean;
  onToggleStageMode: () => void;
  onOpenSimulator: () => void;
  onOpenMinigame: () => void;
}

export const CifraLivePlayer: React.FC<CifraLivePlayerProps> = ({
  song,
  tuning,
  parsedCifra = null,
  stageMode,
  onToggleStageMode,
  onOpenSimulator,
  onOpenMinigame,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
  const [loopOn, setLoopOn] = useState(false);
  const [harmonyOn, setHarmonyOn] = useState(true);
  const [bassGuideOn, setBassGuideOn] = useState(true);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [drumsOn, setDrumsOn] = useState(true);
  const [drumPattern, setDrumPattern] = useState<DrumPatternId>(() => recommendDrumPatternForSong(song));
  const [autoScroll, setAutoScroll] = useState(true);
  const [showMiniFretboard, setShowMiniFretboard] = useState(false);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [fileViewMode, setFileViewMode] = useState<'chords' | 'notes'>('chords');

  const [currentBeat, setCurrentBeat] = useState(0);
  const [activeNoteIdx, setActiveNoteIdx] = useState(0);
  const [activeChordIdx, setActiveChordIdx] = useState(0);
  const [autoPluck, setAutoPluck] = useState<{
    stringIndex: number;
    fret: number;
    midi: number;
    tick: number;
  } | null>(null);

  // Refs for smooth 60fps loop without stale closures
  const playheadBeatRef = useRef(0);
  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;
  const loopRef = useRef(loopOn);
  loopRef.current = loopOn;
  const harmonyRef = useRef(harmonyOn);
  harmonyRef.current = harmonyOn;
  const bassGuideRef = useRef(bassGuideOn);
  bassGuideRef.current = bassGuideOn;
  const metronomeRef = useRef(metronomeOn);
  metronomeRef.current = metronomeOn;
  const drumsRef = useRef(drumsOn);
  drumsRef.current = drumsOn;
  const drumPatternRef = useRef(drumPattern);
  drumPatternRef.current = drumPattern;
  const lastScrolledLineIdRef = useRef<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const chords = song.chords ?? [];

  const effectiveParsedCifra = useMemo(() => {
    if (song.source === 'cifra' && parsedCifra && parsedCifra.lines.length > 0) {
      return parsedCifra;
    }
    if (chords.length > 0 && fileViewMode === 'chords') {
      return buildParsedCifraFromChords(chords);
    }
    return null;
  }, [song.source, parsedCifra, chords, fileViewMode]);

  const hasCifraLines = Boolean(effectiveParsedCifra && effectiveParsedCifra.lines.length > 0);

  const totalBeats = useMemo(() => {
    const lastNoteEnd =
      song.notes.length > 0
        ? song.notes[song.notes.length - 1].startBeat +
          song.notes[song.notes.length - 1].durationBeats
        : 0;
    const lastChordEnd =
      chords.length > 0
        ? chords[chords.length - 1].startBeat + chords[chords.length - 1].durationBeats
        : 0;
    return Math.max(4, lastNoteEnd, lastChordEnd);
  }, [song.notes, chords]);

  // Reset playhead when song changes
  useEffect(() => {
    setIsPlaying(false);
    playheadBeatRef.current = 0;
    setCurrentBeat(0);
    setActiveNoteIdx(0);
    setActiveChordIdx(0);
    setAutoPluck(null);
    setDrumPattern(recommendDrumPatternForSong(song));
    lastScrolledLineIdRef.current = null;
  }, [song]);

  const seekToBeat = useCallback(
    (targetBeat: number) => {
      const clamped = Math.max(0, Math.min(totalBeats - 0.01, targetBeat));
      playheadBeatRef.current = clamped;
      setCurrentBeat(clamped);

      const nIdx = song.notes.findIndex(
        (n) => n.startBeat <= clamped && clamped < n.startBeat + Math.max(0.25, n.durationBeats)
      );
      if (nIdx !== -1) {
        setActiveNoteIdx(nIdx);
      } else {
        const nextIdx = song.notes.findIndex((n) => n.startBeat >= clamped);
        setActiveNoteIdx(nextIdx === -1 ? Math.max(0, song.notes.length - 1) : nextIdx);
      }

      const cIdx = chords.findIndex(
        (c) => c.startBeat <= clamped && clamped < c.startBeat + c.durationBeats
      );
      if (cIdx !== -1) {
        setActiveChordIdx(cIdx);
      }
    },
    [totalBeats, song.notes, chords]
  );

  // Beat-based playback scheduler
  useEffect(() => {
    if (!isPlaying || (song.notes.length === 0 && chords.length === 0)) return;

    const startBeat = playheadBeatRef.current;
    let lastNoteTriggered = song.notes.findIndex((n) => n.startBeat > startBeat) - 1;
    if (lastNoteTriggered === -2) lastNoteTriggered = song.notes.length - 1;
    if (startBeat === 0) lastNoteTriggered = -1;

    let lastChordTriggered = chords.findIndex((c) => c.startBeat > startBeat) - 1;
    if (lastChordTriggered === -2) lastChordTriggered = chords.length - 1;
    if (startBeat === 0) lastChordTriggered = -1;

    let lastReStrumChord = -1;
    let lastMetronomeBeat = Math.floor(startBeat) - 1;
    let lastDrumStep = Math.floor(startBeat * 4) - 1;
    let lastFrameMs = performance.now();
    let rafId = 0;

    const tick = (nowMs: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const curBpm = song.bpm * speedRef.current;
      playheadBeatRef.current += dtSec * (curBpm / 60);
      const beat = playheadBeatRef.current;
      setCurrentBeat(beat);

      // Metronome
      const intBeat = Math.floor(beat);
      if (metronomeRef.current && intBeat > lastMetronomeBeat) {
        lastMetronomeBeat = intBeat;
        const tsNum = song.timeSignature[0] || 4;
        bassSynth.playMetronomeClick(((intBeat % tsNum) + tsNum) % tsNum === 0);
      }

      // 16th-note drum loop
      const drumStep = Math.floor(beat * 4);
      if (drumsRef.current && drumStep > lastDrumStep) {
        lastDrumStep = drumStep;
        drumMachine.triggerStep(drumPatternRef.current, drumStep);
      }

      // Chords / Harmony
      for (let c = lastChordTriggered + 1; c < chords.length; c++) {
        const ch = chords[c];
        if (ch.startBeat <= beat) {
          lastChordTriggered = c;
          setActiveChordIdx(c);
          if (harmonyRef.current) {
            const durSec = Math.max(0.35, ch.durationBeats * (60 / curBpm) * 0.92);
            bassSynth.playChord(ch.rootPc, ch.intervals, durSec, 0.52);
          }
        } else {
          break;
        }
      }

      // Gentle mid-bar re-strum on 4+ beat chords for natural rhythm feel
      if (harmonyRef.current && lastChordTriggered >= 0 && lastChordTriggered !== lastReStrumChord) {
        const curCh = chords[lastChordTriggered];
        if (curCh && curCh.durationBeats >= 4 && beat >= curCh.startBeat + 2) {
          lastReStrumChord = lastChordTriggered;
          const remSec = Math.max(0.25, (curCh.durationBeats - 2) * (60 / curBpm) * 0.85);
          bassSynth.playChord(curCh.rootPc, curCh.intervals, remSec, 0.34);
        }
      }

      // Bass notes
      for (let i = lastNoteTriggered + 1; i < song.notes.length; i++) {
        const n = song.notes[i];
        if (n.startBeat <= beat) {
          lastNoteTriggered = i;
          setActiveNoteIdx(i);
          setAutoPluck({
            stringIndex: n.stringIndex,
            fret: n.fret,
            midi: n.midi,
            tick: nowMs + i * 0.001,
          });
          if (bassGuideRef.current) {
            const durSec = Math.max(0.12, n.durationBeats * (60 / curBpm));
            bassSynth.playNote(n.midi, durSec, 0.8, n.technique ?? 'normal');
          }
        } else {
          break;
        }
      }

      if (beat >= totalBeats) {
        if (loopRef.current) {
          playheadBeatRef.current = 0;
          lastNoteTriggered = -1;
          lastChordTriggered = -1;
          lastReStrumChord = -1;
          lastMetronomeBeat = -1;
          lastDrumStep = -1;
          lastScrolledLineIdRef.current = null;
          setCurrentBeat(0);
          setActiveNoteIdx(0);
          setActiveChordIdx(0);
        } else {
          setIsPlaying(false);
          playheadBeatRef.current = 0;
          setCurrentBeat(0);
          return;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, song, chords, totalBeats]);

  // Active cifra line calculation for highlighting & auto-scroll
  const activeLineId = useMemo(() => {
    if (!hasCifraLines || !effectiveParsedCifra) return null;
    const found = effectiveParsedCifra.lines.find(
      (ln) => ln.type === 'chord-lyric' && currentBeat >= ln.startBeat && currentBeat < ln.endBeat
    );
    return found?.id ?? null;
  }, [hasCifraLines, effectiveParsedCifra, currentBeat]);

  useEffect(() => {
    if (!autoScroll || !isPlaying || !viewportRef.current) return;
    if (hasCifraLines && activeLineId && activeLineId !== lastScrolledLineIdRef.current) {
      lastScrolledLineIdRef.current = activeLineId;
      const el = viewportRef.current.querySelector(`[data-line-id="${activeLineId}"]`) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } else if (!hasCifraLines) {
      const el = viewportRef.current.querySelector(
        `[data-player-note-idx="${activeNoteIdx}"]`
      ) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }
  }, [autoScroll, isPlaying, hasCifraLines, activeLineId, activeNoteIdx]);

  const currentNote = song.notes[activeNoteIdx] ?? null;
  const currentChord = chords[activeChordIdx] ?? null;
  const nextChord = chords[activeChordIdx + 1] ?? null;
  const tsNum = song.timeSignature[0] || 4;
  const beatInBar = ((Math.floor(currentBeat) % tsNum) + tsNum) % tsNum;
  const progressPct = totalBeats > 0 ? Math.min(100, Math.round((currentBeat / totalBeats) * 100)) : 0;

  const fontSizeClass =
    fontScale === 'sm' ? 'text-xs' : fontScale === 'lg' ? 'text-base sm:text-lg' : 'text-sm';

  const renderChordLineTokens = (line: ParsedCifraLine) => {
    const placements = line.chords ?? [];
    if (placements.length === 0) return null;

    // Build monospaced spacing segments preserving column alignment above lyrics
    const segments: React.ReactNode[] = [];
    let cursor = 0;

    placements.forEach((p, idx) => {
      const spacesCount = Math.max(idx === 0 ? 0 : 1, p.column - cursor);
      if (spacesCount > 0) {
        segments.push(
          <span key={`sp-${p.chordIndex}`} className="whitespace-pre">
            {' '.repeat(spacesCount)}
          </span>
        );
      }
      cursor = p.column + p.symbol.length;
      const isCurrentChord = p.chordIndex === activeChordIdx && (isPlaying || currentBeat > 0);
      segments.push(
        <button
          key={`ch-${p.chordIndex}`}
          type="button"
          onClick={() => {
            seekToBeat(p.startBeat);
            if (!isPlaying && harmonyOn) {
              const chObj = chords[p.chordIndex];
              if (chObj) bassSynth.playChord(chObj.rootPc, chObj.intervals, 1.0, 0.55);
            }
          }}
          title={`Ir para ${p.symbol}`}
          className={`inline-block rounded-md px-1.5 py-0.5 font-mono font-extrabold transition-all cursor-pointer ${
            isCurrentChord
              ? 'bg-amber-500 text-stone-950 shadow-md shadow-amber-500/30 scale-105'
              : 'text-amber-400 hover:bg-amber-500/20'
          }`}
        >
          {p.symbol}
        </button>
      );
    });

    return <div className={`font-mono leading-relaxed ${fontSizeClass}`}>{segments}</div>;
  };

  return (
    <div className="rounded-2xl border border-stone-800 bg-stone-900/75 p-4 flex flex-col gap-3.5 shadow-xl">
      {/* Header + Stage Mode */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Player ao Vivo
            </span>
            <h3 className="text-sm sm:text-base font-bold text-stone-100 truncate max-w-[280px] sm:max-w-md">
              {song.title}
            </h3>
          </div>
          <p className="text-[11px] text-stone-400 mt-0.5">
            Escute a harmonia + linha de baixo e acompanhe a rolagem automática em tempo real ({tuning.shortLabel})
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {hasCifraLines && (
            <div className="flex items-center rounded-lg border border-stone-700 bg-stone-950 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setFontScale((f) => (f === 'lg' ? 'md' : 'sm'))}
                className="px-2 py-1 text-stone-300 hover:text-white cursor-pointer"
                title="Diminuir fonte da cifra"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontScale((f) => (f === 'sm' ? 'md' : 'lg'))}
                className="px-2 py-1 text-stone-300 hover:text-white cursor-pointer"
                title="Aumentar fonte da cifra"
              >
                A+
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleStageMode}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
              stageMode
                ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                : 'border-stone-700 bg-stone-950 text-stone-300 hover:bg-stone-800'
            }`}
          >
            {stageMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {stageMode ? 'Mostrar Editor' : 'Modo Palco'}
          </button>
        </div>
      </div>

      {/* Transport & Speed Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-stone-800 bg-stone-950/75 p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (playheadBeatRef.current >= totalBeats - 0.1) {
                seekToBeat(0);
              }
              setIsPlaying((p) => !p);
            }}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow cursor-pointer ${
              isPlaying
                ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                : 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
            }`}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {isPlaying ? 'Pausar' : 'Ouvir & Acompanhar'}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              seekToBeat(0);
            }}
            title="Voltar ao início"
            className="rounded-xl border border-stone-700 bg-stone-900 p-2 text-stone-300 hover:bg-stone-800 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setLoopOn((l) => !l)}
            className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer ${
              loopOn
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-stone-700 bg-stone-900 text-stone-400 hover:text-stone-200'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            Loop
          </button>
        </div>

        <SpeedControl
          baseBpm={song.bpm}
          speed={speedMultiplier}
          onChange={setSpeedMultiplier}
          compact
        />
      </div>

      {/* Audio Mixer & View Toggles */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {chords.length > 0 && (
          <button
            type="button"
            onClick={() => setHarmonyOn((h) => !h)}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer ${
              harmonyOn
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-stone-700 bg-stone-950 text-stone-400'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Harmonia (Acordes)
          </button>
        )}

        <button
          type="button"
          onClick={() => setBassGuideOn((b) => !b)}
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer ${
            bassGuideOn
              ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
              : 'border-stone-700 bg-stone-950 text-stone-400'
          }`}
        >
          {bassGuideOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          Baixo Guia
        </button>

        <button
          type="button"
          onClick={() => setMetronomeOn((m) => !m)}
          className={`rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer ${
            metronomeOn
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-stone-700 bg-stone-950 text-stone-400'
          }`}
        >
          Metrônomo
        </button>

        <DrumLoopControl
          enabled={drumsOn}
          onToggle={() => setDrumsOn((d) => !d)}
          patternId={drumPattern}
          onChangePattern={setDrumPattern}
          compact
        />

        <button
          type="button"
          onClick={() => setAutoScroll((a) => !a)}
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer ${
            autoScroll
              ? 'border-violet-500/40 bg-violet-500/15 text-violet-300'
              : 'border-stone-700 bg-stone-950 text-stone-400'
          }`}
        >
          <ScrollText className="h-3.5 w-3.5" />
          Rolagem Auto
        </button>

        <button
          type="button"
          onClick={() => setShowMiniFretboard((v) => !v)}
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium cursor-pointer ${
            showMiniFretboard
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-stone-700 bg-stone-950 text-stone-400'
          }`}
        >
          <Guitar className="h-3.5 w-3.5" />
          Braço ao Vivo
        </button>

        {song.source !== 'cifra' && chords.length > 0 && (
          <div className="flex rounded-lg border border-stone-700 bg-stone-950 p-0.5">
            <button
              type="button"
              onClick={() => setFileViewMode('chords')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                fileViewMode === 'chords' ? 'bg-amber-500 text-stone-950 font-bold' : 'text-stone-300'
              }`}
            >
              Cifras Detectadas
            </button>
            <button
              type="button"
              onClick={() => setFileViewMode('notes')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                fileViewMode === 'notes' ? 'bg-amber-500 text-stone-950 font-bold' : 'text-stone-300'
              }`}
            >
              Notas
            </button>
          </div>
        )}
      </div>

      {/* Live Chord + Beat + Fret Indicator Strip */}
      <div className="rounded-xl border border-stone-800 bg-stone-950 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {currentChord && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] uppercase text-stone-400">Acorde:</span>
                <span className="rounded-lg bg-amber-500 px-2.5 py-0.5 font-mono text-sm font-black text-stone-950">
                  {currentChord.symbol}
                </span>
                {nextChord && (
                  <span className="text-xs font-mono text-stone-500">
                    → {nextChord.symbol}
                  </span>
                )}
              </div>
            )}

            {/* Beat Pulse Dots */}
            <div className="flex items-center gap-1">
              {Array.from({ length: tsNum }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2.5 w-2.5 rounded-full transition-transform ${
                    isPlaying && beatInBar === idx
                      ? idx === 0
                        ? 'bg-amber-400 scale-125'
                        : 'bg-emerald-400 scale-110'
                      : 'bg-stone-800'
                  }`}
                />
              ))}
            </div>
          </div>

          {currentNote && (
            <span className="font-mono text-xs text-amber-300 font-semibold">
              Baixo: {midiToPtNoteName(currentNote.midi)} • Corda{' '}
              {tuning.strings[currentNote.stringIndex]?.shortName} • Casa {currentNote.fret} • Dedo{' '}
              {currentNote.finger === 0 ? '0' : currentNote.finger}
            </span>
          )}
        </div>

        {/* Clickable Seek Progress Bar */}
        <div
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            seekToBeat(frac * totalBeats);
          }}
          title="Clique para avançar ou voltar na música"
          className="h-2 w-full rounded-full bg-stone-800 overflow-hidden cursor-pointer"
        >
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-75"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Collapsible Live Synced Fretboard */}
      {showMiniFretboard && (
        <Fretboard
          tuning={tuning}
          orientation="tab"
          showNoteNames
          maxFret={15}
          targetPosition={
            currentNote
              ? {
                  stringIndex: currentNote.stringIndex,
                  fret: currentNote.fret,
                  finger: currentNote.finger,
                  technique: currentNote.technique,
                }
              : null
          }
          externalPluck={autoPluck}
        />
      )}

      {/* Auto-Scrolling Cifra Viewport OR Tab/MIDI Note Stream */}
      <div
        ref={viewportRef}
        className={`rounded-xl border border-stone-800 bg-stone-950/90 p-3.5 overflow-y-auto scroll-smooth ${
          stageMode ? 'max-h-[480px]' : 'max-h-[340px]'
        }`}
      >
        {hasCifraLines && effectiveParsedCifra ? (
          <div className="space-y-3">
            {effectiveParsedCifra.lines.map((line) => {
              if (line.type === 'section') {
                return (
                  <div key={line.id} className="pt-2 first:pt-0">
                    <span className="inline-block rounded-md bg-stone-800/90 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 border border-stone-700">
                      {line.sectionLabel}
                    </span>
                  </div>
                );
              }

              if (line.type === 'lyric') {
                return (
                  <p key={line.id} className={`text-stone-300 leading-relaxed ${fontSizeClass}`}>
                    {line.lyricLine}
                  </p>
                );
              }

              const isActiveLine = line.id === activeLineId;
              return (
                <div
                  key={line.id}
                  data-line-id={line.id}
                  className={`rounded-xl border px-3 py-2 transition-colors ${
                    isActiveLine
                      ? 'border-amber-500/50 bg-amber-500/10'
                      : 'border-transparent hover:bg-stone-900/60'
                  }`}
                >
                  {renderChordLineTokens(line)}
                  {line.lyricLine && (
                    <p
                      className={`mt-1 font-mono whitespace-pre-wrap leading-relaxed ${fontSizeClass} ${
                        isActiveLine ? 'text-stone-100 font-medium' : 'text-stone-300'
                      }`}
                    >
                      {line.lyricLine}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {song.notes.map((n, idx) => {
              const isCurrent = idx === activeNoteIdx;
              const strName = tuning.strings[n.stringIndex]?.shortName ?? '?';
              return (
                <button
                  key={n.id}
                  type="button"
                  data-player-note-idx={idx}
                  onClick={() => {
                    seekToBeat(n.startBeat);
                    if (!isPlaying) {
                      bassSynth.playNote(n.midi, 0.6, 0.85, n.technique);
                      setAutoPluck({
                        stringIndex: n.stringIndex,
                        fret: n.fret,
                        midi: n.midi,
                        tick: performance.now(),
                      });
                    }
                  }}
                  className={`flex min-w-[78px] flex-col items-center rounded-xl border px-2.5 py-2 text-center transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-amber-400 bg-amber-500/20 shadow-md scale-105'
                      : 'border-stone-800 bg-stone-900/80 hover:border-stone-600'
                  }`}
                >
                  <span className="font-mono text-xs font-extrabold text-stone-100">
                    {midiToNoteName(n.midi)}
                  </span>
                  <span className="font-mono text-[11px] text-amber-300">
                    {strName}:{n.fret} (D{n.finger})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Primary Launch Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-800">
        <button
          type="button"
          onClick={onOpenSimulator}
          className="flex items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-800 px-4 py-3 text-xs font-bold text-stone-100 hover:bg-stone-700 cursor-pointer"
        >
          <Guitar className="h-4 w-4 text-amber-400" />
          Estudar no Simulador
        </button>

        <button
          type="button"
          onClick={onOpenMinigame}
          className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-3 text-xs font-bold text-stone-950 shadow-lg shadow-amber-500/20 hover:brightness-110 cursor-pointer"
        >
          <Gamepad2 className="h-4 w-4" />
          Jogar no Minigame
        </button>
      </div>
    </div>
  );
};
