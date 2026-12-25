import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play, Save, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { describeTimingSummary } from '../audio/timing';
import { midiToPtNoteName } from '../music/tuning';
import { encodeWav, outcomeOf, Take, TakeMeta, TakeNote, timingOf } from '../takes/take';
import { deleteTake, listTakes, loadTake, saveTake } from '../takes/takeStorage';
import { TakeMix, useTakePlayer } from '../takes/useTakePlayer';
import { HelpButton } from './HelpButton';
import { TakeTimeline, TakeTimelineHandle } from './TakeTimeline';

/** Começa pouco antes da primeira nota, pulando a contagem. */
const firstPosition = (take: Take) => Math.max(0, take.notes[0].time - 0.5);

const ZOOMS = [60, 110, 180, 300];
/** Quanto antes do erro a escuta começa, para ouvir a nota chegando. */
const LEAD_IN_SEC = 1;

const MIXES: { id: TakeMix; label: string }[] = [
  { id: 'both', label: 'Os dois' },
  { id: 'mine', label: 'Só eu' },
  { id: 'reference', label: 'Só referência' },
];

interface TakeReviewProps {
  take: Take | null;
  /** O transporte está tocando: a escuta da gravação espera. */
  busy: boolean;
  onChangeTake: (take: Take | null) => void;
  onListeningChange: (listening: boolean) => void;
}

function noteProblem(n: TakeNote): string | null {
  const ms = Math.round(Math.abs(n.offsetSec ?? 0) * 1000);
  switch (outcomeOf(n)) {
    case 'early':
      return `adiantou ${ms} ms`;
    case 'late':
      return `atrasou ${ms} ms`;
    case 'wrong':
      return n.playedMidi === null ? 'nota trocada' : `você tocou ${midiToPtNoteName(n.playedMidi)}`;
    case 'held':
      return 'já soava, sem novo ataque';
    case 'missed':
      return 'não ouvi';
    default:
      return null;
  }
}

function describeMeta(t: TakeMeta): string {
  const date = new Date(t.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const score = t.judged > 0 ? `, ${t.hits} de ${t.judged} certas` : '';
  return `${date}, ${t.bpm} BPM${score}`;
}

const TakePanel: React.FC<{
  take: Take;
  busy: boolean;
  saved: boolean;
  onSave: () => void;
  onClose: () => void;
  onListeningChange: (listening: boolean) => void;
}> = ({ take, busy, saved, onSave, onClose, onListeningChange }) => {
  const timelineRef = useRef<TakeTimelineHandle | null>(null);
  const positionRef = useRef(firstPosition(take));
  const [zoom, setZoom] = useState(2);
  const { playing, play, stop, mix, setMix } = useTakePlayer(take, (sec) => {
    positionRef.current = sec;
    timelineRef.current?.setPosition(sec, true);
  });

  useEffect(() => {
    positionRef.current = firstPosition(take);
    timelineRef.current?.showFrom(positionRef.current);
  }, [take]);
  useEffect(() => {
    if (busy) stop();
  }, [busy, stop]);
  useEffect(() => {
    onListeningChange(playing);
    return () => onListeningChange(false);
  }, [playing, onListeningChange]);

  const problems = useMemo(
    () => take.notes.flatMap((note) => (noteProblem(note) ? [{ note, text: noteProblem(note)! }] : [])),
    [take]
  );
  const timing = useMemo(() => timingOf(take), [take]);
  const skipped = take.notes.length - take.judged;
  const loops = take.notes.some((n) => n.lap > 0);

  const seek = useCallback(
    (sec: number) => {
      positionRef.current = sec;
      timelineRef.current?.setPosition(sec, false);
      if (playing) play(sec);
    },
    [playing, play]
  );

  const download = () => {
    const url = URL.createObjectURL(new Blob([encodeWav(take.audio.samples, take.audio.sampleRate)], { type: 'audio/wav' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${take.songTitle.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'gravacao'}.wav`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-semibold">Sua gravação: {take.songTitle}</h3>
          <p className="num mt-0.5 text-[13px] desk-muted">
            {take.judged > 0 ? `${take.hits} de ${take.judged} notas certas` : 'Nenhuma nota pôde ser avaliada'}
            {timing ? `. Tempo: ${describeTimingSummary(timing)}.` : '.'}
          </p>
        </div>
        <button type="button" onClick={onClose} title="Fechar gravação" aria-label="Fechar gravação" className="desk-btn shrink-0 desk-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (playing) stop();
            else play(positionRef.current >= take.durationSec - 0.1 ? firstPosition(take) : positionRef.current);
          }}
          className="desk-btn-primary flex items-center gap-1.5 px-4 text-[13px] font-semibold disabled:opacity-50"
        >
          {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
          {playing ? 'Pausar' : 'Ouvir'}
        </button>
        <div className="desk-segment" role="group" aria-label="O que ouvir">
          {MIXES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mix === m.id} onClick={() => setMix(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 sm:ml-auto">
          <button type="button" disabled={zoom === 0} onClick={() => setZoom((z) => z - 1)} title="Afastar" aria-label="Afastar" className="desk-btn desk-muted disabled:opacity-40">
            <ZoomOut className="h-4 w-4" />
          </button>
          <button type="button" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom((z) => z + 1)} title="Aproximar" aria-label="Aproximar" className="desk-btn desk-muted disabled:opacity-40">
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] desk-muted">
          <span>Em cima, a referência. Embaixo, você.</span>
          <Legend color="--success" label="No tempo" />
          <Legend color="--warning" label="Adiantada ou atrasada (ms)" />
          <Legend color="--danger" label="Errada ou não ouvida" />
        </div>
        <TakeTimeline ref={timelineRef} take={take} pxPerSec={ZOOMS[zoom]} onSeek={seek} />
      </div>

      {problems.length > 0 ? (
        <div className="mt-3">
          <p className="mb-1.5 text-[13px] font-semibold">
            {problems.length} {problems.length === 1 ? 'ponto' : 'pontos'} para corrigir. Toque para ouvir.
          </p>
          <ul className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">
            {problems.map(({ note, text }, i) => (
              <li key={i}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => play(Math.max(0, note.time - LEAD_IN_SEC))}
                  className="desk-btn num px-3 text-[13px] disabled:opacity-50"
                >
                  <span className="desk-muted">
                    {loops ? `Volta ${note.lap + 1}, ` : ''}compasso {note.bar}, tempo {note.beat.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}:
                  </span>{' '}
                  <span className="font-semibold">{midiToPtNoteName(note.midi)}</span>, {text}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        take.judged > 0 && <p className="mt-3 text-[13px] font-semibold">Todas as notas avaliadas saíram certas e no tempo.</p>
      )}
      {!take.calibrated && take.judged > 0 && (
        <div className="mt-2 flex items-center gap-1 text-[13px] desk-muted">
          Latência não calibrada: tempo alinhado pela sua média.
          <HelpButton title="Latência não calibrada">
            <p>
              A latência deste aparelho ainda não foi calibrada, então a gravação foi alinhada pela sua média. Dá para
              ver quais notas saíram do tempo, mas não se você adianta ou atrasa no geral.
            </p>
            <p>
              Para isso, calibre em <strong>Afinador</strong> e grave de novo.
            </p>
          </HelpButton>
        </div>
      )}
      {skipped > 0 && (
        <div className="mt-2 flex items-center gap-1 text-[13px] desk-muted">
          {skipped} sem avaliação
          <HelpButton title="Notas sem avaliação">
            <p>Ghost notes, notas simultâneas e notas curtas demais para o detector ficam fora da conta.</p>
          </HelpButton>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" disabled={saved} onClick={onSave} className="desk-btn flex items-center gap-1.5 px-3 text-[13px] font-semibold disabled:opacity-60">
          <Save className="h-4 w-4" />
          {saved ? 'Guardada' : 'Guardar neste aparelho'}
        </button>
        <button type="button" onClick={download} className="desk-btn flex items-center gap-1.5 px-3 text-[13px] font-semibold">
          <Download className="h-4 w-4" />
          Baixar WAV
        </button>
        <span className="text-[12px] desk-dim">O áudio fica só neste aparelho.</span>
      </div>
    </>
  );
};

const Legend: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <span className="flex items-center gap-1.5">
    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: `var(${color})` }} />
    {label}
  </span>
);

export const TakeReview: React.FC<TakeReviewProps> = ({ take, busy, onChangeTake, onListeningChange }) => {
  const [saved, setSaved] = useState<TakeMeta[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSaved(await listTakes());
    } catch {
      // Navegação privada pode bloquear o IndexedDB: a gravação atual segue funcionando
      setSaved([]);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const attempt = async (work: () => Promise<void>, message: string) => {
    setError(null);
    try {
      await work();
    } catch {
      setError(message);
    }
    await refresh();
  };

  if (!take && saved.length === 0) return null;
  return (
    <section className="desk-card p-4" aria-label="Gravações">
      {take && (
        <TakePanel
          take={take}
          busy={busy}
          saved={saved.some((s) => s.id === take.id)}
          onSave={() => void attempt(() => saveTake(take), 'Não consegui guardar. O navegador pode estar sem espaço ou em modo privado. Use Baixar WAV.')}
          onClose={() => onChangeTake(null)}
          onListeningChange={onListeningChange}
        />
      )}
      {error && (
        <p role="alert" className="mt-2 text-[13px]" style={{ color: 'var(--danger)' }}>
          {error}
        </p>
      )}
      {saved.length > 0 && (
        <details className={take ? 'mt-3' : ''}>
          <summary className="cursor-pointer py-1.5 text-[13px] font-semibold">Gravações guardadas ({saved.length})</summary>
          <ul className="mt-1.5 space-y-1.5">
            {saved.map((s) => (
              <li key={s.id} className="desk-card-muted flex items-center gap-2 py-1.5 pl-3 pr-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold">{s.songTitle}</p>
                  <p className="num text-[12px] desk-muted">{describeMeta(s)}</p>
                </div>
                <button
                  type="button"
                  disabled={busy || s.id === take?.id}
                  onClick={() =>
                    void attempt(async () => {
                      const loaded = await loadTake(s.id);
                      if (!loaded) throw new Error('gravação ausente');
                      onChangeTake(loaded);
                    }, 'Não consegui abrir esta gravação.')
                  }
                  className="desk-btn px-3 text-[13px] font-semibold disabled:opacity-50"
                >
                  {s.id === take?.id ? 'Aberta' : 'Abrir'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmDelete !== s.id) {
                      setConfirmDelete(s.id);
                      return;
                    }
                    setConfirmDelete(null);
                    void attempt(() => deleteTake(s.id), 'Não consegui apagar esta gravação.');
                  }}
                  onBlur={() => setConfirmDelete(null)}
                  title="Apagar gravação"
                  aria-label={confirmDelete === s.id ? `Confirmar: apagar gravação de ${s.songTitle}` : `Apagar gravação de ${s.songTitle}`}
                  className="desk-btn desk-muted px-2.5 text-[13px] font-semibold"
                >
                  {confirmDelete === s.id ? 'Apagar?' : <Trash2 className="h-4 w-4" />}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
};
