import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';
import { VoiceRecorder } from '../../audio/voiceRecorder';
import { VoicePhase } from './useVoiceMessage';

interface VoiceBarProps {
  phase: Exclude<VoicePhase, 'idle'>;
  recorder: VoiceRecorder | null;
  /** Para onde o áudio vai, avisado enquanto grava. */
  destination: string;
  onSend: () => void;
  onCancel: () => void;
  onChooseDevice: (deviceId: string) => void;
}

const STATUS: Record<VoiceBarProps['phase'], string> = {
  starting: 'Abrindo o microfone...',
  recording: 'Gravando',
  held: 'Áudio guardado',
  transcribing: 'Transcrevendo...',
};

/** Fala normal fica por volta de 0,1 RMS. */
const METER_GAIN = 5;

function formatTime(sec: number): string {
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Ocupa o lugar do campo de texto enquanto há uma mensagem falada em andamento. */
export const VoiceBar: React.FC<VoiceBarProps> = ({
  phase,
  recorder,
  destination,
  onSend,
  onCancel,
  onChooseDevice,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const meterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!recorder) return;
    const timer = window.setInterval(() => {
      setElapsed(recorder.elapsedSec());
      if (meterRef.current) meterRef.current.style.transform = `scaleX(${Math.min(1, recorder.level() * METER_GAIN)})`;
    }, 100);
    return () => window.clearInterval(timer);
  }, [recorder]);

  const recording = phase === 'recording';
  const busy = phase === 'starting' || phase === 'transcribing';

  return (
    // Espaço também é o atalho de tocar e pausar a música
    <div className="space-y-2 border-t desk-border p-2.5" onKeyDown={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          title="Descartar áudio"
          aria-label="Descartar áudio"
          className="desk-btn flex h-10 w-10 shrink-0 items-center justify-center desk-muted"
        >
          <Trash2 className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {busy && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: 'var(--accent)' }} />}
            {recording && (
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: 'var(--danger)' }} />
            )}
            <span role="status" className="truncate">
              {STATUS[phase]}
            </span>
            {recording && <span className="num ml-auto desk-muted">{formatTime(elapsed)}</span>}
          </div>
          {recording && (
            <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-2)' }}>
              <div
                ref={meterRef}
                className="h-full origin-left rounded-full transition-transform duration-100"
                style={{ backgroundColor: 'var(--accent)', transform: 'scaleX(0)' }}
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onSend}
          disabled={busy}
          title={phase === 'held' ? 'Enviar de novo' : 'Enviar áudio'}
          aria-label={phase === 'held' ? 'Enviar de novo' : 'Enviar áudio'}
          className="desk-btn-accent flex h-10 w-10 shrink-0 items-center justify-center disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>

      {recording && recorder && (
        <div className="flex items-center gap-2 text-[11px] desk-muted">
          {recorder.devices.length > 1 && (
            <select
              aria-label="Microfone da voz"
              title="Microfone da voz. Trocar recomeça a gravação."
              value={recorder.deviceId}
              onChange={(e) => onChooseDevice(e.target.value)}
              className="desk-input min-w-0 flex-1 px-2 text-[11px]"
            >
              {recorder.devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Microfone ${i + 1}`}
                </option>
              ))}
            </select>
          )}
          <span className="shrink-0">Vai para: {destination}</span>
        </div>
      )}
    </div>
  );
};
