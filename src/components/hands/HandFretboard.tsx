import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Hand } from 'lucide-react';
import {
  FrettingStep,
  HandNote,
  planFrettingHand,
  planPluckingHand,
  PluckStep,
} from '../../music/handPlan';
import type { BassistCue } from '../avatar/BassistScene';
import type { PerformedNote } from '../avatar/handMotion';
import { Fretboard } from '../Fretboard';
import { FrettingHand, FrettingTarget, HAND_MARGIN_PX } from './FrettingHand';
import { PluckingHand } from './PluckingHand';

// O 3D só é baixado por quem liga as mãos
const BassistStage = lazy(() => import('../avatar/BassistStage'));

const STORAGE_KEY = 'basslab_hands_v1';

interface HandPrefs {
  fretting: boolean;
  plucking: boolean;
  /** Câmera do baixista no ponto de vista de quem toca */
  playerView: boolean;
}

function loadPrefs(): HandPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<HandPrefs>;
    return {
      fretting: saved.fretting === true,
      plucking: saved.plucking !== false,
      playerView: saved.playerView === true,
    };
  } catch {
    return { fretting: false, plucking: true, playerView: false };
  }
}

/** Antecedência com que a mão deixa a nota atual para chegar à próxima no tempo. */
const REACH_SEC = 0.1;
const SHIFT_SEC = 0.17;
const FREE_HISTORY = 12;

const FINGER_NAMES = ['corda solta', 'indicador', 'médio', 'anular', 'mínimo'];
const PLUCK_NAMES = { p: 'polegar', i: 'indicador', m: 'médio' };

interface PlayableHandNote extends HandNote {
  startBeat: number;
  durationBeats: number;
}

interface HandFretboardProps extends Omit<React.ComponentProps<typeof Fretboard>, 'overlay'> {
  /** Sequência tocada; vazia no modo livre, em que a mão segue os toques no braço */
  notes: PlayableHandNote[];
  currentIndex: number;
  isPlaying: boolean;
  secPerBeat: number;
  /**
   * Passos da mão do ataque já escritos (exercícios de técnica), no lugar dos planejados.
   * null = a técnica não tem pose desenhada, então só a mão da escala aparece.
   */
  pluckingSteps?: PluckStep[] | null;
}

function describeFretting(step: FrettingStep, note: HandNote, stringName: string): string {
  if (note.technique === 'ghost') {
    return note.fret === 0
      ? `Dedos encostados na corda ${stringName}, sem apertar`
      : `Dedo ${step.finger} (${FINGER_NAMES[step.finger]}) só encosta na corda ${stringName}, casa ${note.fret}`;
  }
  if (note.fret === 0) return `Corda ${stringName} solta, sem dedo`;
  return `Dedo ${step.finger} (${FINGER_NAMES[step.finger]}) na corda ${stringName}, casa ${note.fret}`;
}

function describePlucking(step: PluckStep): string {
  const ghost = step.ghost ? ', nota abafada (ghost)' : '';
  if (step.kind === 'legato') return 'Sem ataque: a mão da escala soa a nota (ligado ou slide)';
  if (step.kind === 'slap') return `Polegar (p) bate na corda e volta${ghost}`;
  if (step.kind === 'pop') return 'Indicador (i) puxa a corda (pop)';
  return `Dedo ${PLUCK_NAMES[step.finger ?? 'i']} (${step.finger})${ghost}`;
}

/** Se o 3D não abrir neste aparelho, as mãos desenhadas sobre o braço assumem. */
class StageBoundary extends React.Component<{ onError: () => void; children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Braço do simulador com a opção de mostrar o baixista tocando. */
export const HandFretboard: React.FC<HandFretboardProps> = ({
  notes,
  currentIndex,
  isPlaying,
  secPerBeat,
  pluckingSteps,
  ...board
}) => {
  const { tuning, orientation, externalPluck, onFretClick } = board;
  const [prefs, setPrefs] = useState<HandPrefs>(loadPrefs);
  const updatePrefs = (next: HandPrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Sem armazenamento a opção vale só nesta sessão
    }
  };

  // Modo livre: a mão acompanha as últimas casas tocadas no braço
  const isFree = notes.length === 0;
  const [touched, setTouched] = useState<{ note: HandNote; tick: number }[]>([]);
  useEffect(() => setTouched([]), [isFree, tuning]);
  const handleFretClick = (stringIndex: number, fret: number, midi: number) => {
    if (isFree) {
      const entry = { note: { stringIndex, fret }, tick: performance.now() };
      setTouched((prev) => [...prev.slice(-(FREE_HISTORY - 1)), entry]);
    }
    onFretClick?.(stringIndex, fret, midi);
  };

  const sequence: HandNote[] = useMemo(() => (isFree ? touched.map((t) => t.note) : notes), [isFree, touched, notes]);
  const index = isFree ? touched.length - 1 : currentIndex;
  const fretting = useMemo(() => planFrettingHand(sequence), [sequence]);
  const plucking = useMemo(() => pluckingSteps ?? planPluckingHand(sequence), [pluckingSteps, sequence]);
  const [has3d, setHas3d] = useState(true);
  const lose3d = useCallback(() => setHas3d(false), []);
  const showPlucking = (has3d || prefs.plucking) && pluckingSteps !== null;
  const tick = isFree ? touched[touched.length - 1]?.tick ?? null : externalPluck?.tick ?? null;

  // Enquanto toca, a mão larga a nota um pouco antes para chegar à próxima no tempo
  // A fase guarda a nota a que pertence: numa nota nova ela volta a 'hold' já no mesmo quadro
  const [timedPhase, setTimedPhase] = useState<{ key: string; phase: 'released' | 'reaching' } | null>(null);
  const noteKey = `${currentIndex}-${tick}`;
  const phase = timedPhase?.key === noteKey ? timedPhase.phase : 'hold';
  const note = isFree ? undefined : notes[currentIndex];
  const nextNote = isFree ? undefined : notes[currentIndex + 1];
  const needsShift = nextNote !== undefined && fretting[currentIndex + 1].position !== fretting[currentIndex]?.position;
  useEffect(() => {
    setTimedPhase(null);
    // O baixista 3D tem a própria linha do tempo; as fases são das mãos 2D
    if (!isPlaying || !note || !prefs.fretting || has3d) return;
    const enter = (next: 'released' | 'reaching') => () => setTimedPhase({ key: noteKey, phase: next });
    const timers = [window.setTimeout(enter('released'), note.durationBeats * secPerBeat * 1000)];
    if (nextNote) {
      const gap = (nextNote.startBeat - note.startBeat) * secPerBeat;
      const lead = needsShift ? SHIFT_SEC : REACH_SEC;
      timers.push(window.setTimeout(enter('reaching'), Math.max(gap - lead, gap * 0.45) * 1000));
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [isPlaying, note, nextNote, needsShift, secPerBeat, noteKey, prefs.fretting, has3d]);

  const targetAt = (i: number): FrettingTarget | null => {
    const n = sequence[i];
    return n ? { step: fretting[i], stringIndex: n.stringIndex, fret: n.fret, ghost: n.technique === 'ghost' } : null;
  };
  const reaching = isPlaying && phase === 'reaching' && nextNote !== undefined;
  const handTarget = targetAt(reaching ? currentIndex + 1 : index);
  const upcoming = reaching ? null : targetAt(index + 1);

  const step = fretting[index];
  const nextStep = fretting[index + 1];
  const pluck = plucking[index] ?? null;
  const stringName = sequence[index] ? tuning.strings[sequence[index].stringIndex]?.shortName ?? '?' : '';
  const spaceOnTop = orientation === 'tab';

  const pressing = !reaching && phase === 'hold';
  const strokeTick = isFree || isPlaying ? tick : null;
  const nextPluck = plucking[index + 1] ?? null;
  // Toda a sequência vai para o baixista: ele prepara cada dedo antes da nota
  const performed: PerformedNote[] = useMemo(
    () =>
      sequence.map((n, i) => {
        const timed = isFree ? null : notes[i];
        const start = timed ? timed.startBeat * secPerBeat : touched[i].tick / 1000;
        return {
          start,
          end: timed ? start + timed.durationBeats * secPerBeat : Infinity,
          fretting: { step: fretting[i], stringIndex: n.stringIndex, fret: n.fret, ghost: n.technique === 'ghost' },
          pluck: pluckingSteps === null ? null : plucking[i] ?? null,
          accent: timed !== null && Number.isInteger(timed.startBeat),
        };
      }),
    [sequence, isFree, notes, touched, secPerBeat, fretting, plucking, pluckingSteps]
  );
  const cue: BassistCue = useMemo(
    () => ({ notes: performed, index, isPlaying, tick: strokeTick }),
    [performed, index, isPlaying, strokeTick]
  );

  const details = prefs.fretting && (
    <div className="desk-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-wrap gap-x-8 gap-y-2 text-xs">
        {step && sequence[index] ? (
          <>
            <div>
              <div className="desk-muted">Mão da escala</div>
              <div className="text-sm font-semibold">{describeFretting(step, sequence[index], stringName)}</div>
              <div className="desk-muted">
                Indicador na casa {step.position},{' '}
                {step.span === '1-2-4' ? 'dedos 1-2-4 em três casas' : 'uma casa por dedo'}
              </div>
            </div>
            <div style={{ color: 'var(--accent)' }} className="order-last min-h-4 w-full font-medium">
              {nextStep?.shift && `A seguir: leve a mão para a casa ${nextStep.position}`}
            </div>
            {showPlucking && pluck && (
              <div>
                <div className="desk-muted">Mão do ataque</div>
                <div className="text-sm font-semibold">{describePlucking(pluck)}</div>
              </div>
            )}
          </>
        ) : (
          <p className="desk-muted">Toque em uma casa do braço para ver a mão e o dedo indicado.</p>
        )}
      </div>
      {showPlucking && !has3d && (
        <PluckingHand
          tuning={tuning}
          orientation={orientation}
          step={pluck}
          next={nextPluck}
          tick={strokeTick}
          className="w-full max-w-[360px] shrink-0"
        />
      )}
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={prefs.fretting}
          onClick={() => updatePrefs({ ...prefs, fretting: !prefs.fretting })}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ${
            prefs.fretting ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
          }`}
        >
          <Hand className="h-4 w-4" />
          {prefs.fretting ? 'Ocultar mãos' : 'Mostrar mãos'}
        </button>
        {prefs.fretting && has3d && (
          <button
            type="button"
            aria-pressed={prefs.playerView}
            onClick={() => updatePrefs({ ...prefs, playerView: !prefs.playerView })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium ${
              prefs.playerView ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
            }`}
          >
            <Eye className="h-4 w-4" />
            Visão de quem toca
          </button>
        )}
        {prefs.fretting && !has3d && pluckingSteps !== null && (
          <button
            type="button"
            aria-pressed={prefs.plucking}
            onClick={() => updatePrefs({ ...prefs, plucking: !prefs.plucking })}
            className={`px-3 py-1.5 text-xs font-medium ${prefs.plucking ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'}`}
          >
            Mão do ataque
          </button>
        )}
      </div>

      {prefs.fretting && has3d && (
        <StageBoundary onError={lose3d}>
          <Suspense fallback={<div className="bassist-stage h-[280px] rounded-2xl" />}>
            <BassistStage
              tuning={tuning}
              cue={cue}
              isPlaying={isPlaying}
              playerView={prefs.playerView}
              showPlucking={showPlucking}
              onUnavailable={lose3d}
            />
          </Suspense>
        </StageBoundary>
      )}
      {has3d && details}

      <Fretboard
        {...board}
        onFretClick={handleFretClick}
        overlay={
          prefs.fretting && !has3d && (
            <>
              {/* Reserva o espaço da mão fora do braço, do lado da corda aguda */}
              <div style={{ height: HAND_MARGIN_PX, order: spaceOnTop ? -1 : 1 }} aria-hidden="true" />
              {handTarget && (
                <FrettingHand
                  current={handTarget}
                  next={upcoming}
                  pressing={pressing}
                  orientation={orientation}
                  layoutKey={`${tuning.id}-${orientation}-${board.maxFret ?? ''}`}
                />
              )}
            </>
          )
        }
      />

      {!has3d && details}
    </div>
  );
};
