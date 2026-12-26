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
import {
  BeatClock,
  gridIndicesInRange,
  itemsStartingInRange,
  SCHEDULE_AHEAD_SEC,
  splitLoopRange,
  START_DELAY_SEC,
} from '../audio/transport';
import { usePauseForVoice } from '../audio/voiceFocus';
import { ParsedCifraLine, ParsedCifraResult } from '../music/cifraParser';
import { buildParsedCifraFromChords } from '../music/midiChordDetector';
import { midiToNoteName, midiToPtNoteName } from '../music/tuning';
import { BassTuning, PlayableSong } from '../music/types';
import { DrumLoopControl } from './DrumLoopControl';
import { HelpButton } from './HelpButton';
import { HandFretboard } from './hands/HandFretboard';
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
  usePauseForVoice(() => setIsPlaying(false));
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
  // Memoizado: um [] novo a cada render reiniciava o transporte em músicas sem acordes
  const chords = useMemo(() => song.chords ?? [], [song.chords]);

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

  // Transporte no relógio do AudioContext com agendamento antecipado
  useEffect(() => {
    if (!isPlaying || (song.notes.length === 0 && chords.length === 0)) return;

    const ctx = bassSynth.getContext();
    const tsNum = song.timeSignature[0] || 4;

    let clock = new BeatClock(0, 0, song.bpm * speedRef.current);
    // Batidas absolutas (crescem através das voltas do loop)
    let scheduledUntil = 0;
    let uiIteration = 0;
    let lastNoteTriggered = -1;
    let lastChordTriggered = -1;
    let lastWrittenBeat = Number.NaN;
    let segmentStartBeat = 0;
    let rafId = 0;

    const restartAt = (beat: number) => {
      const now = ctx.currentTime;
      clock = new BeatClock(beat, now + START_DELAY_SEC, song.bpm * speedRef.current);
      scheduledUntil = beat;
      segmentStartBeat = beat;
      uiIteration = 0;
      lastNoteTriggered = song.notes.findIndex((n) => n.startBeat >= beat) - 1;
      if (lastNoteTriggered === -2) lastNoteTriggered = song.notes.length - 1;
      lastChordTriggered = chords.findIndex((c) => c.startBeat >= beat) - 1;
      if (lastChordTriggered === -2) lastChordTriggered = chords.length - 1;
    };

    const scheduleAudio = (now: number) => {
      const horizon = clock.beatAt(now + SCHEDULE_AHEAD_SEC);
      const cap = loopRef.current ? Infinity : (uiIteration + 1) * totalBeats;
      const to = Math.min(horizon, cap);
      if (to <= scheduledUntil) return;
      const secPerBeat = 60 / clock.bpm;

      for (const seg of splitLoopRange(scheduledUntil, to, totalBeats)) {
        const base = seg.iteration * totalBeats;
        const at = (b: number) => clock.timeAt(base + b);

        if (metronomeRef.current) {
          for (const b of gridIndicesInRange(seg.from, seg.to, 1)) {
            bassSynth.playMetronomeClick(((b % tsNum) + tsNum) % tsNum === 0, at(b));
          }
        }
        if (drumsRef.current) {
          for (const step of gridIndicesInRange(seg.from, seg.to, 0.25)) {
            drumMachine.triggerStep(drumPatternRef.current, step, at(step * 0.25));
          }
        }
        if (harmonyRef.current) {
          for (const { item: ch } of itemsStartingInRange(chords, seg.from, seg.to)) {
            const durSec = Math.max(0.35, ch.durationBeats * secPerBeat * 0.92);
            bassSynth.playChord(ch.rootPc, ch.intervals, durSec, 0.52, at(ch.startBeat));
          }
          // Gentle mid-bar re-strum on 4+ beat chords for natural rhythm feel
          for (const ch of chords) {
            if (ch.durationBeats < 4) continue;
            const restrumBeat = ch.startBeat + 2;
            if (restrumBeat < seg.from || restrumBeat >= seg.to) continue;
            const remSec = Math.max(0.25, (ch.durationBeats - 2) * secPerBeat * 0.85);
            bassSynth.playChord(ch.rootPc, ch.intervals, remSec, 0.34, at(restrumBeat));
          }
        }
        if (bassGuideRef.current) {
          for (const { item: n } of itemsStartingInRange(song.notes, seg.from, seg.to)) {
            bassSynth.playNoteAtTime(
              n.midi,
              at(n.startBeat),
              Math.max(0.12, n.durationBeats * secPerBeat),
              0.8,
              n.technique ?? 'normal'
            );
          }
        }
      }
      scheduledUntil = to;
    };

    restartAt(playheadBeatRef.current);
    lastWrittenBeat = playheadBeatRef.current;

    const tick = (nowMs: number) => {
      // Seek feito durante a reprodução
      if (playheadBeatRef.current !== lastWrittenBeat) {
        restartAt(playheadBeatRef.current);
      }

      const now = ctx.currentTime;
      const targetBpm = song.bpm * speedRef.current;
      if (targetBpm !== clock.bpm) {
        clock.setBpm(targetBpm, Math.max(now, clock.timeAt(scheduledUntil)));
      }

      scheduleAudio(now);

      const absBeat = Math.max(segmentStartBeat, clock.beatAt(now));

      if (!loopRef.current && absBeat >= (uiIteration + 1) * totalBeats) {
        setIsPlaying(false);
        playheadBeatRef.current = 0;
        setCurrentBeat(0);
        return;
      }

      const iteration = Math.floor(absBeat / totalBeats);
      if (iteration > uiIteration) {
        uiIteration = iteration;
        lastNoteTriggered = -1;
        lastChordTriggered = -1;
        lastScrolledLineIdRef.current = null;
        setActiveNoteIdx(0);
        setActiveChordIdx(0);
      }

      const beat = Math.max(0, absBeat - uiIteration * totalBeats);
      playheadBeatRef.current = beat;
      lastWrittenBeat = beat;
      setCurrentBeat(beat);

      for (let c = lastChordTriggered + 1; c < chords.length; c++) {
        if (chords[c].startBeat > beat) break;
        lastChordTriggered = c;
        setActiveChordIdx(c);
      }

      for (let i = lastNoteTriggered + 1; i < song.notes.length; i++) {
        const n = song.notes[i];
        if (n.startBeat > beat) break;
        lastNoteTriggered = i;
        setActiveNoteIdx(i);
        setAutoPluck({
          stringIndex: n.stringIndex,
          fret: n.fret,
          midi: n.midi,
          tick: nowMs + i * 0.001,
        });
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
          className="inline-block rounded px-1.5 py-0.5 num font-bold transition-all cursor-pointer"
          style={
            isCurrentChord
              ? { backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }
              : { color: 'var(--accent)' }
          }
        >
          {p.symbol}
        </button>
      );
    });

    return <div className={`font-mono leading-relaxed ${fontSizeClass}`}>{segments}</div>;
  };

  return (
    <div className="desk-card p-3.5 flex flex-col gap-3">
      {/* Header + Stage Mode */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="rounded px-2 py-0.5 text-[12px] font-semibold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              Player ao Vivo
            </span>
            <h3 className="text-sm sm:text-base font-semibold truncate max-w-[280px] sm:max-w-md">
              {song.title}
            </h3>
            <HelpButton title="Player ao vivo">
              <p>
                Escute a harmonia e a linha de baixo e acompanhe a rolagem automática em tempo real, com as posições
                para {tuning.name}.
              </p>
              <p>
                <strong>Modo Palco</strong> esconde o editor e deixa só o player. Toque num acorde, numa nota ou na
                barra de progresso para ir até aquele ponto.
              </p>
            </HelpButton>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {hasCifraLines && (
            <div className="desk-card-muted flex items-center p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setFontScale((f) => (f === 'lg' ? 'md' : 'sm'))}
                className="desk-hover rounded px-2 py-1 desk-muted"
                title="Diminuir fonte da cifra"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontScale((f) => (f === 'sm' ? 'md' : 'lg'))}
                className="desk-hover rounded px-2 py-1 desk-muted"
                title="Aumentar fonte da cifra"
              >
                A+
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleStageMode}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium ${
              stageMode ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
            }`}
          >
            {stageMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {stageMode ? 'Mostrar Editor' : 'Modo Palco'}
          </button>
        </div>
      </div>

      {/* Transport & Speed Controls */}
      <div className="desk-card-muted flex flex-wrap items-center justify-between gap-2 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (playheadBeatRef.current >= totalBeats - 0.1) {
                seekToBeat(0);
              }
              setIsPlaying((p) => !p);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md ${
              isPlaying ? 'desk-btn-accent' : 'desk-btn-primary'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pausar' : 'Ouvir & Acompanhar'}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              seekToBeat(0);
            }}
            title="Voltar ao início"
            className="desk-btn p-1.5 desk-muted"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setLoopOn((l) => !l)}
            className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium ${
              loopOn ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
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
            className={`flex items-center gap-1 px-2.5 py-1 font-medium ${
              harmonyOn ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Harmonia (Acordes)
          </button>
        )}

        <button
          type="button"
          onClick={() => setBassGuideOn((b) => !b)}
          className={`flex items-center gap-1 px-2.5 py-1 font-medium ${
            bassGuideOn ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
          }`}
        >
          {bassGuideOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          Baixo Guia
        </button>

        <button
          type="button"
          onClick={() => setMetronomeOn((m) => !m)}
          className={`px-2.5 py-1 font-medium ${
            metronomeOn ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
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
          className={`flex items-center gap-1 px-2.5 py-1 font-medium ${
            autoScroll ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
          }`}
        >
          <ScrollText className="h-3.5 w-3.5" />
          Rolagem Auto
        </button>

        <button
          type="button"
          onClick={() => setShowMiniFretboard((v) => !v)}
          className={`flex items-center gap-1 px-2.5 py-1 font-medium ${
            showMiniFretboard ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
          }`}
        >
          <Guitar className="h-3.5 w-3.5" />
          Braço ao Vivo
        </button>

        {song.source !== 'cifra' && chords.length > 0 && (
          <div className="desk-card-muted flex p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => setFileViewMode('chords')}
              className={`rounded px-2 py-1 text-[12px] font-medium ${
                fileViewMode === 'chords' ? 'desk-btn-accent font-semibold' : 'desk-muted'
              }`}
            >
              Cifras Detectadas
            </button>
            <button
              type="button"
              onClick={() => setFileViewMode('notes')}
              className={`rounded px-2 py-1 text-[12px] font-medium ${
                fileViewMode === 'notes' ? 'desk-btn-accent font-semibold' : 'desk-muted'
              }`}
            >
              Notas
            </button>
          </div>
        )}
      </div>

      {/* Live Chord + Beat + Fret Indicator Strip */}
      <div className="desk-card-muted p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            {currentChord && (
              <div className="flex items-center gap-2">
                <span className="text-[12px] desk-muted">Acorde:</span>
                <span
                  className="rounded px-2 py-0.5 num text-sm font-bold"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  {currentChord.symbol}
                </span>
                {nextChord && (
                  <span className="text-xs num desk-dim">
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
                  className="h-2.5 w-2.5 rounded-full transition-transform"
                  style={{
                    backgroundColor:
                      isPlaying && beatInBar === idx
                        ? idx === 0
                          ? 'var(--accent)'
                          : 'var(--success)'
                        : 'var(--border)',
                    transform: isPlaying && beatInBar === idx ? 'scale(1.2)' : 'scale(1)',
                  }}
                />
              ))}
            </div>
          </div>

          {currentNote && (
            <span className="num text-xs font-semibold" style={{ color: 'var(--accent)' }}>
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
          className="h-2 w-full rounded-full overflow-hidden cursor-pointer"
          style={{ backgroundColor: 'var(--border)' }}
        >
          <div
            className="h-full transition-all duration-75"
            style={{ width: `${progressPct}%`, backgroundColor: 'var(--primary-action)' }}
          />
        </div>
      </div>

      {/* Collapsible Live Synced Fretboard */}
      {showMiniFretboard && (
        <HandFretboard
          notes={song.notes}
          currentIndex={activeNoteIdx}
          isPlaying={isPlaying}
          secPerBeat={60 / (song.bpm * speedMultiplier)}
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
        className={`desk-card-muted p-3 overflow-y-auto scroll-smooth ${
          stageMode ? 'max-h-[480px]' : 'max-h-[340px]'
        }`}
      >
        {hasCifraLines && effectiveParsedCifra ? (
          <div className="space-y-2.5">
            {effectiveParsedCifra.lines.map((line) => {
              if (line.type === 'section') {
                return (
                  <div key={line.id} className="pt-2 first:pt-0">
                    <span
                      className="desk-card inline-block px-2 py-0.5 text-[12px] font-semibold"
                      style={{ color: 'var(--accent)' }}
                    >
                      {line.sectionLabel}
                    </span>
                  </div>
                );
              }

              if (line.type === 'lyric') {
                return (
                  <p key={line.id} className={`desk-muted leading-relaxed ${fontSizeClass}`}>
                    {line.lyricLine}
                  </p>
                );
              }

              const isActiveLine = line.id === activeLineId;
              return (
                <div
                  key={line.id}
                  data-line-id={line.id}
                  className="rounded-md border px-2.5 py-1.5 transition-colors"
                  style={
                    isActiveLine
                      ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                      : { borderColor: 'transparent' }
                  }
                >
                  {renderChordLineTokens(line)}
                  {line.lyricLine && (
                    <p
                      className={`mt-1 font-mono whitespace-pre-wrap leading-relaxed ${fontSizeClass} ${
                        isActiveLine ? 'font-medium' : 'desk-muted'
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
          <div className="flex flex-wrap gap-1.5">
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
                  className="flex min-w-[74px] flex-col items-center rounded-md border px-2 py-1.5 text-center transition-colors"
                  style={
                    isCurrent
                      ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }
                      : { backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }
                  }
                >
                  <span className="num text-xs font-bold">{midiToNoteName(n.midi)}</span>
                  <span className="num text-[12px]" style={{ color: 'var(--accent)' }}>
                    {strName}:{n.fret} (D{n.finger})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Primary Launch Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t desk-border">
        <button
          type="button"
          onClick={onOpenSimulator}
          className="desk-btn flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold"
        >
          <Guitar className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          Estudar no Simulador
        </button>

        <button
          type="button"
          onClick={onOpenMinigame}
          className="desk-btn-primary flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold"
        >
          <Gamepad2 className="h-4 w-4" />
          Jogar no Minigame
        </button>
      </div>
    </div>
  );
};
