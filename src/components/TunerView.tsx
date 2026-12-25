import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Timer } from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import {
  CalibrationResult,
  centsFromMidi,
  computeLatencyCalibration,
  DEFAULT_LATENCY_SEC,
  exactMidiFromFrequency,
} from '../audio/timing';
import { midiToNoteName } from '../music/tuning';
import { BassTuning } from '../music/types';
import { HelpButton } from './HelpButton';
import { SplitPane } from './layout/SplitPane';

interface TunerViewProps {
  tuning: BassTuning;
  audioState: AudioInputState;
  a4Hz: number;
  onChangeA4: (hz: number) => void;
  latencyMs: number | null;
  onChangeLatency: (ms: number | null) => void;
}

/** Afinado quando o desvio fica dentro disso. */
const IN_TUNE_CENTS = 5;
const CALIBRATION_CLICKS = 8;
const CALIBRATION_BPM = 80;

type CalibrationPhase = 'idle' | 'countdown' | 'running' | 'done' | 'failed';

export const TunerView: React.FC<TunerViewProps> = ({
  tuning,
  audioState,
  a4Hz,
  onChangeA4,
  latencyMs,
  onChangeLatency,
}) => {
  const pitch = audioState.pitch;

  // Suaviza os cents para o ponteiro não tremer
  const [smoothCents, setSmoothCents] = useState(0);

  const reading = useMemo(() => {
    if (!pitch) return null;
    const exact = exactMidiFromFrequency(pitch.frequency, a4Hz);
    const nearestMidi = Math.round(exact);
    // Corda mais próxima (até 6 semitons) para o modo de afinação por corda
    let stringIdx = -1;
    let bestDist = Infinity;
    tuning.strings.forEach((s, idx) => {
      const d = Math.abs(exact - s.midi);
      if (d < bestDist) {
        bestDist = d;
        stringIdx = idx;
      }
    });
    const nearString = bestDist <= 6 ? tuning.strings[stringIdx] : null;
    const targetMidi = nearString && bestDist <= 0.6 ? nearString.midi : nearestMidi;
    return {
      frequency: pitch.frequency,
      targetMidi,
      cents: centsFromMidi(pitch.frequency, targetMidi, a4Hz),
      nearStringIndex: nearString ? stringIdx : -1,
    };
  }, [pitch, a4Hz, tuning]);

  useEffect(() => {
    if (!reading) return;
    setSmoothCents((prev) => prev * 0.6 + reading.cents * 0.4);
  }, [reading]);

  const centsShown = reading ? Math.round(smoothCents) : 0;
  const inTune = reading !== null && Math.abs(smoothCents) <= IN_TUNE_CENTS;
  const needlePct = 50 + Math.max(-50, Math.min(50, smoothCents));

  const handleToggleMic = async () => {
    if (audioState.isListening) audioInputManager.stop();
    else await audioInputManager.start();
  };

  // ---------- Calibração de latência ----------
  const [phase, setPhase] = useState<CalibrationPhase>('idle');
  const [lastResult, setLastResult] = useState<CalibrationResult | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const startCalibration = useCallback(async () => {
    if (!audioState.isListening) {
      await audioInputManager.start();
    }
    const ctx = bassSynth.getContext();
    const beatSec = 60 / CALIBRATION_BPM;
    // 4 cliques de contagem (sem medir) + N cliques medidos
    const countIn = 4;
    const t0 = ctx.currentTime + 0.6;
    const expected: number[] = [];
    for (let i = 0; i < countIn + CALIBRATION_CLICKS; i++) {
      const t = t0 + i * beatSec;
      bassSynth.playMetronomeClick(i < countIn ? i === 0 : true, t);
      if (i >= countIn) expected.push(t);
    }
    setPhase('countdown');
    setLastResult(null);

    const toMs = (sec: number) => Math.max(0, (sec - ctx.currentTime) * 1000);
    timersRef.current.push(window.setTimeout(() => setPhase('running'), toMs(t0 + countIn * beatSec - 0.1)));
    const endTime = expected[expected.length - 1] + 0.6;
    timersRef.current.push(
      window.setTimeout(() => {
        const onsets = audioInputManager
          .getPlayedNotes(expected[0] - 0.2)
          .map((n) => n.time);
        const result = computeLatencyCalibration(expected, onsets);
        if (result) {
          setLastResult(result);
          setPhase('done');
          onChangeLatency(Math.round(result.latencySec * 1000));
        } else {
          setPhase('failed');
        }
      }, toMs(endTime))
    );
  }, [audioState.isListening, onChangeLatency]);

  const effectiveLatencyMs = latencyMs ?? Math.round(DEFAULT_LATENCY_SEC * 1000);

  return (
    <SplitPane
      id="tuner"
      label="Divisor entre o afinador e a calibração"
      defaultRatio={0.68}
      minFirst={420}
      minSecond={240}
      first={
        <div className="desk-card h-full p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Afinador</h2>
              <p className="desk-muted text-xs">
                {tuning.name}. Toque uma corda solta e deixe soar.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="desk-muted text-xs" htmlFor="a4-ref">
                Referência A4
              </label>
              <input
                id="a4-ref"
                type="number"
                min={415}
                max={466}
                step={1}
                value={a4Hz}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= 415 && v <= 466) onChangeA4(v);
                }}
                className="desk-input w-20 px-2 py-1 text-sm"
              />
              <span className="desk-muted text-xs">Hz</span>
              <button
                type="button"
                onClick={handleToggleMic}
                className={`${audioState.isListening ? 'desk-btn-accent' : 'desk-btn-primary'} flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold`}
              >
                {audioState.isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                {audioState.isListening ? 'Desligar microfone' : 'Ligar microfone'}
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center gap-3" aria-live="polite">
            <div
              className="text-6xl font-bold tabular-nums"
              style={{ color: reading ? (inTune ? 'var(--success)' : 'var(--text)') : 'var(--text-dim)' }}
            >
              {reading ? midiToNoteName(reading.targetMidi) : '--'}
            </div>
            <div className="desk-muted text-sm tabular-nums">
              {reading
                ? `${reading.frequency.toFixed(2)} Hz · ${centsShown > 0 ? '+' : ''}${centsShown} cents`
                : audioState.isListening
                  ? 'Aguardando som...'
                  : 'Ligue o microfone para afinar'}
            </div>

            {/* Escala de -50 a +50 cents */}
            <div
              className="relative h-10 w-full max-w-xl rounded-md border"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-2)' }}
              role="meter"
              aria-label="Desvio em cents"
              aria-valuemin={-50}
              aria-valuemax={50}
              aria-valuenow={centsShown}
            >
              <div
                className="absolute inset-y-0"
                style={{
                  left: `${50 - IN_TUNE_CENTS}%`,
                  width: `${IN_TUNE_CENTS * 2}%`,
                  backgroundColor: 'var(--success-soft)',
                }}
              />
              {[-50, -25, 0, 25, 50].map((c) => (
                <div
                  key={c}
                  className="absolute bottom-0 h-2 w-px"
                  style={{ left: `${50 + c}%`, backgroundColor: 'var(--text-dim)' }}
                />
              ))}
              {reading && (
                <div
                  className="absolute inset-y-1 w-1 rounded transition-[left] duration-75"
                  style={{
                    left: `calc(${needlePct}% - 2px)`,
                    backgroundColor: inTune ? 'var(--success)' : 'var(--danger)',
                  }}
                />
              )}
            </div>
            <div className="desk-dim flex w-full max-w-xl justify-between text-[12px]">
              <span>-50 (baixo)</span>
              <span>0</span>
              <span>+50 (alto)</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {tuning.strings
              .slice()
              .reverse()
              .map((s) => {
                const active = reading?.nearStringIndex === s.index;
                return (
                  <div
                    key={s.index}
                    className="min-w-16 rounded-md border px-3 py-2 text-center"
                    style={{
                      borderColor: active ? (inTune ? 'var(--success)' : 'var(--accent)') : 'var(--border)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface)',
                    }}
                  >
                    <div className="text-sm font-semibold">{midiToNoteName(s.midi)}</div>
                    <div className="desk-dim text-[12px] tabular-nums">
                      {(a4Hz * Math.pow(2, (s.midi - 69) / 12)).toFixed(2)} Hz
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      }
      second={
        <div className="desk-card h-full p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Timer className="h-4 w-4" /> Calibrar latência
                <HelpButton title="Calibrar latência">
                  <p>
                    Mede o atraso entre o som do app e o que o microfone capta, para o modo Tempo real e o Minigame
                    julgarem o tempo certo.
                  </p>
                  <ul>
                    <li>Use o mesmo fone ou caixa e a mesma entrada de áudio do estudo.</li>
                    <li>Espere os 4 cliques de contagem.</li>
                    <li>
                      Toque uma nota curta no baixo junto com cada um dos {CALIBRATION_CLICKS} cliques seguintes.
                    </li>
                  </ul>
                </HelpButton>
              </h3>
              <p className="mt-2 text-xs">
                Latência atual: <strong className="tabular-nums">{effectiveLatencyMs} ms</strong>
                {latencyMs === null ? ' (padrão, não calibrada)' : ' (calibrada)'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {latencyMs !== null && (
                <button type="button" className="desk-btn px-2.5 py-1.5 text-xs" onClick={() => onChangeLatency(null)}>
                  Voltar ao padrão
                </button>
              )}
              <button
                type="button"
                className="desk-btn-primary px-3 py-1.5 text-xs font-semibold"
                disabled={phase === 'countdown' || phase === 'running'}
                onClick={startCalibration}
              >
                {phase === 'countdown' ? 'Contagem...' : phase === 'running' ? 'Toque junto!' : 'Calibrar'}
              </button>
            </div>
          </div>
          {phase === 'done' && lastResult && (
            <p className="mt-2 text-xs" style={{ color: 'var(--success)' }}>
              Calibrado: {Math.round(lastResult.latencySec * 1000)} ms ({lastResult.matched} de{' '}
              {CALIBRATION_CLICKS} notas, variação de {Math.round(lastResult.spreadSec * 1000)} ms).
              {lastResult.spreadSec > 0.06 && ' A variação ficou alta, vale repetir.'}
            </p>
          )}
          {phase === 'failed' && (
            <p className="mt-2 text-xs" style={{ color: 'var(--danger)' }}>
              Não detectei notas suficientes junto com os cliques. Confira o ganho de entrada e tente de novo.
            </p>
          )}
        </div>
      }
    />
  );
};
