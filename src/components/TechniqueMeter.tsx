import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { bassSynth } from '../audio/bassSynth';
import { ANALYSIS_WINDOW, AudioInputState, audioInputManager } from '../audio/pitchDetector';
import { BendMeasure, lastSustainedRun, measureBend, measureVibrato, VibratoMeasure } from '../techniques/analysis';

interface TechniqueMeterProps {
  kind: 'bend' | 'vibrato';
  audioState: AudioInputState;
}

const TARGETS = [
  { cents: 50, label: '¼ de tom' },
  { cents: 100, label: '1 semitom' },
];
const ON_TARGET_CENTS = 10;
const MIN_BEND_CENTS = 15;
const HISTORY_SEC = 3;
const W = 520;
const H = 130;

function bendText(m: BendMeasure, target: number): { text: string; ok: boolean } {
  const cents = Math.round(m.peakCents);
  const diff = cents - target;
  if (Math.abs(diff) <= ON_TARGET_CENTS) return { text: `Chegou a ${cents} cents. No alvo.`, ok: true };
  return {
    text: `Chegou a ${cents} cents. ${diff < 0 ? `Faltaram ${-diff}` : `Passou ${diff}`} para o alvo de ${target}.`,
    ok: false,
  };
}

function vibratoText(m: VibratoMeasure): string {
  const steadiness = m.irregularity < 0.12 ? 'regular' : m.irregularity < 0.25 ? 'um pouco irregular' : 'irregular';
  return `${m.rateHz.toFixed(1).replace('.', ',')} ciclos por segundo, cerca de ${Math.round(m.depthCents)} cents, ${steadiness}.`;
}

export const TechniqueMeter: React.FC<TechniqueMeterProps> = ({ kind, audioState }) => {
  const [target, setTarget] = useState(50);
  const [bend, setBend] = useState<BendMeasure | null>(null);
  const [vibrato, setVibrato] = useState<VibratoMeasure | null>(null);
  const [trace, setTrace] = useState<{ t: number; cents: number }[]>([]);

  // audioState muda a ~20 Hz enquanto o microfone está ligado; a última medida fica na tela
  useEffect(() => {
    if (!audioState.isListening) return;
    const now = audioInputManager.getContextTime();
    const frames = audioInputManager.getPitchFrames(now - HISTORY_SEC, now);
    const run = lastSustainedRun(frames);
    if (run.length >= 5 && now - run[run.length - 1].time < 0.4) {
      const measure = measureBend(run);
      const base = measure?.baseMidi ?? run[0].exactMidi;
      setTrace(run.map((f) => ({ t: f.time - now + HISTORY_SEC, cents: (f.exactMidi - base) * 100 })));
      // Antes de a corda sair do lugar, continua na tela o resultado do bend anterior
      if (kind === 'bend' && measure && measure.peakCents >= MIN_BEND_CENTS) setBend(measure);
      if (kind === 'vibrato') {
        const v = measureVibrato(run, ANALYSIS_WINDOW / bassSynth.getContext().sampleRate);
        if (v) setVibrato(v);
      }
    }
  }, [audioState, kind]);

  const range = kind === 'bend' ? { min: -25, max: 135 } : { min: -60, max: 80 };
  const y = (cents: number) => H - ((Math.max(range.min, Math.min(range.max, cents)) - range.min) / (range.max - range.min)) * H;
  const x = (t: number) => (t / HISTORY_SEC) * W;
  const bendResult = bend ? bendText(bend, target) : null;

  return (
    <section className="desk-card p-4" aria-label={kind === 'bend' ? 'Medidor de bend' : 'Medidor de vibrato'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Activity className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          {kind === 'bend' ? 'Medidor de bend' : 'Medidor de vibrato'}
        </h3>
        {kind === 'bend' && (
          <div className="flex gap-1.5" role="group" aria-label="Alvo do bend">
            {TARGETS.map((opt) => (
              <button
                key={opt.cents}
                type="button"
                aria-pressed={target === opt.cents}
                onClick={() => setTarget(opt.cents)}
                className={`min-h-9 px-3 text-xs font-medium ${target === opt.cents ? 'desk-btn-accent' : 'desk-btn desk-muted'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!audioState.isListening ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <button type="button" className="desk-btn-primary min-h-10 px-4 text-sm font-semibold" onClick={() => void audioInputManager.start()}>
            Ligar microfone
          </button>
          <span className="desk-muted">
            {kind === 'bend'
              ? 'Toque uma nota, espere um instante e estique a corda.'
              : 'Toque uma nota longa e oscile por pelo menos um segundo.'}
          </span>
        </div>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-32 w-full" preserveAspectRatio="none" aria-hidden="true">
            <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--border)" strokeWidth={1.5} />
            {kind === 'bend' && (
              <rect x={0} width={W} y={y(target + ON_TARGET_CENTS)} height={y(target - ON_TARGET_CENTS) - y(target + ON_TARGET_CENTS)} fill="var(--success-soft)" />
            )}
            <polyline
              points={trace.map((p) => `${x(p.t).toFixed(1)},${y(p.cents).toFixed(1)}`).join(' ')}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <p
            className="mt-2 text-sm font-medium"
            style={bendResult && kind === 'bend' ? { color: bendResult.ok ? 'var(--success)' : 'var(--warning)' } : undefined}
          >
            {kind === 'bend'
              ? (bendResult?.text ?? 'Toque uma nota, espere um instante e estique a corda até a faixa verde.')
              : vibrato
                ? vibratoText(vibrato)
                : 'Toque uma nota longa e oscile por pelo menos um segundo.'}
          </p>
        </>
      )}
      {audioState.error && (
        <p className="mt-2 text-xs" style={{ color: 'var(--danger)' }}>
          {audioState.error}
        </p>
      )}
    </section>
  );
};
