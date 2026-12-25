import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Guitar, Mic, Pause, Play, Repeat } from 'lucide-react';
import { AudioInputState, audioInputManager } from '../audio/pitchDetector';
import { BassLabStore } from '../curriculum/progressStore';
import { BassTuning, PlayableSong } from '../music/types';
import { TECHNIQUES } from '../techniques/catalog';
import { exerciseToSong, isGhost, lowStringFretShift, resolveExercise } from '../techniques/exercise';
import { exerciseHands } from '../techniques/hands';
import { getTechniqueProgress, recordExerciseAccuracy, setTechniqueMastered } from '../techniques/progress';
import { Technique, TechniqueExercise, TechniqueGroup } from '../techniques/types';
import { useExercisePlayer } from '../techniques/useExercisePlayer';
import { ContextualAIButton } from './ContextualAIButton';
import { Fretboard } from './Fretboard';
import { HandFretboard } from './hands/HandFretboard';
import { HelpButton } from './HelpButton';
import { SplitPane } from './layout/SplitPane';
import { SpeedControl } from './SpeedControl';
import { TechniqueMeter } from './TechniqueMeter';
import { TechniqueTab, TechniqueTabHandle } from './TechniqueTab';

interface TechniquesViewProps {
  tuning: BassTuning;
  orientation: 'tab' | 'pov';
  showNoteNames: boolean;
  audioState: AudioInputState;
  octaveTolerant: boolean;
  store: BassLabStore;
  onChangeStore: React.Dispatch<React.SetStateAction<BassLabStore>>;
  onOpenInSimulator: (song: PlayableSong) => void;
  onAskAI?: (prompt: string) => void;
}

const GROUPS: TechniqueGroup[] = ['Mão direita', 'Mão esquerda', 'Duas mãos'];

const HelpList: React.FC<{ title: string; items: string[] }> = ({ title, items }) => (
  <HelpButton title={title} label={title}>
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  </HelpButton>
);

const Toggle: React.FC<{ on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }> = ({
  on,
  disabled,
  onClick,
  children,
}) => (
  <button
    type="button"
    aria-pressed={on}
    disabled={disabled}
    onClick={onClick}
    className={`flex min-h-10 items-center gap-1.5 px-3 text-xs font-medium disabled:opacity-45 ${
      on ? 'desk-btn-soft-accent' : 'desk-btn desk-muted'
    }`}
  >
    {children}
  </button>
);

interface ExercisePanelProps extends Omit<TechniquesViewProps, 'store' | 'onAskAI'> {
  technique: Technique;
  exercise: TechniqueExercise;
  best: number;
  latencyCalibrated: boolean;
}

const ExercisePanel: React.FC<ExercisePanelProps> = ({
  technique,
  exercise,
  best,
  latencyCalibrated,
  tuning,
  orientation,
  showNoteNames,
  audioState,
  octaveTolerant,
  onChangeStore,
  onOpenInSimulator,
}) => {
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [metronome, setMetronome] = useState(true);
  const [drums, setDrums] = useState(false);
  const [guide, setGuide] = useState(true);
  const [wantsEvaluation, setWantsEvaluation] = useState(false);
  const evaluate = wantsEvaluation && audioState.isListening;
  const tabRef = useRef<TechniqueTabHandle | null>(null);

  const resolved = useMemo(() => resolveExercise(exercise, tuning), [exercise, tuning]);
  const song = useMemo(() => exerciseToSong(resolved, technique.name), [resolved, technique.name]);

  const player = useExercisePlayer(
    resolved,
    { speed, loop, metronome, drums, guide, evaluate, octaveTolerant },
    {
      onBeat: (beat) => tabRef.current?.setBeat(beat),
      onLap: (r) => {
        if (r.judged > 0) onChangeStore((prev) => recordExerciseAccuracy(prev, exercise.id, r.accuracy));
      },
    }
  );

  const { isPlaying, setIsPlaying, currentIndex, statuses, lastResult } = player;
  const current = resolved.notes[currentIndex];
  const next = resolved.notes[currentIndex + 1];
  const mark = (n: typeof current) =>
    n && !isGhost(n.art) ? { stringIndex: n.stringIndex, fret: n.fret, finger: n.finger } : null;
  const maxFretUsed = Math.max(...resolved.notes.map((n) => n.fret));
  const hands = useMemo(() => exerciseHands(resolved.notes), [resolved]);
  const board = {
    tuning,
    orientation,
    showNoteNames,
    maxFret: maxFretUsed > 12 ? 15 : 12,
    targetPosition: mark(current),
    nextPosition: mark(next),
  };

  // Dispara a vibração da corda e o movimento da mão a cada nota
  const [pluck, setPluck] = useState<{ stringIndex: number; fret: number; midi: number; tick: number } | null>(null);
  useEffect(() => {
    setPluck(current ? { stringIndex: current.stringIndex, fret: current.fret, midi: current.midi, tick: performance.now() } : null);
  }, [current]);

  const toggleEvaluation = async () => {
    if (evaluate) {
      setWantsEvaluation(false);
      return;
    }
    setWantsEvaluation(true);
    if (!audioState.isListening) await audioInputManager.start();
  };

  return (
    <>
      <div className="num mt-3 flex items-center gap-1 text-sm desk-muted">
        {exercise.targetBpm > exercise.bpm ? `De ${exercise.bpm} a ${exercise.targetBpm} BPM` : `${exercise.bpm} BPM`}
        <HelpButton title={exercise.title}>
          <p>{exercise.goal}</p>
          <p>
            {exercise.targetBpm > exercise.bpm
              ? `Comece em ${exercise.bpm} BPM e suba até ${exercise.targetBpm}, só quando estiver limpo.`
              : `Mantenha em ${exercise.bpm} BPM.`}
          </p>
          <h3>Como ler a tablatura</h3>
          <p>
            <strong>Mão</strong> indica quem faz soar a nota. <strong>Dedo</strong> é o da mão esquerda. Toque numa
            nota para ouvi-la.
          </p>
        </HelpButton>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          className="desk-btn-primary flex min-h-10 items-center gap-2 px-4 text-sm font-semibold"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {isPlaying ? 'Parar' : evaluate ? 'Tocar e avaliar' : 'Ouvir exercício'}
        </button>
        <Toggle on={loop} onClick={() => setLoop((v) => !v)}>
          <Repeat className="h-3.5 w-3.5" /> Loop
        </Toggle>
        <Toggle on={metronome} onClick={() => setMetronome((v) => !v)}>Metrônomo</Toggle>
        <Toggle on={guide && !evaluate} disabled={evaluate} onClick={() => setGuide((v) => !v)}>Som guia</Toggle>
        <Toggle on={drums && !evaluate} disabled={evaluate} onClick={() => setDrums((v) => !v)}>Bateria</Toggle>
        <Toggle on={evaluate} onClick={() => void toggleEvaluation()}>
          <Mic className="h-3.5 w-3.5" /> Avaliar meu baixo
        </Toggle>
        <SpeedControl baseBpm={exercise.bpm} speed={speed} onChange={setSpeed} compact />
      </div>

      {evaluate && (
        <div className="mt-2 flex items-center gap-1 text-xs desk-muted">
          Avaliação ligada: som guia e bateria mudos.
          <HelpButton title="Avaliar meu baixo">
            <p>Som guia e bateria ficam mudos na avaliação, para o microfone ouvir só o seu baixo.</p>
            <p>Há um compasso de contagem antes de começar.</p>
          </HelpButton>
        </div>
      )}
      {audioState.error && wantsEvaluation && (
        <p className="mt-2 text-xs" style={{ color: 'var(--danger)' }}>
          {audioState.error}
        </p>
      )}
      {lowStringFretShift(tuning) > 0 && exercise.steps.some((s) => 'string' in s && s.string === 'E') && (
        <div className="mt-2 flex items-center gap-1 text-xs desk-muted">
          Drop D: corda grave duas casas acima.
          <HelpButton title="Exercício em Drop D">
            <p>As notas da corda grave foram para duas casas acima, para manter a altura.</p>
            <p>Para estudar com o dedilhado original, use a afinação padrão.</p>
          </HelpButton>
        </div>
      )}

      <div className="desk-card-muted mt-3 p-2">
        <TechniqueTab
          ref={tabRef}
          exercise={resolved}
          tuning={tuning}
          currentIndex={currentIndex}
          statuses={statuses}
          onNoteClick={(i) => {
            if (!isPlaying) player.previewNote(i);
          }}
        />
      </div>

      {lastResult && (
        <div className="desk-card-muted mt-3 p-3 text-sm" role="status">
          <p className="font-semibold">
            {lastResult.judged > 0
              ? `Ouvi ${lastResult.heard} de ${lastResult.judged} notas avaliadas (${lastResult.accuracy}%).`
              : 'Nenhuma nota deste exercício pôde ser avaliada neste andamento.'}
          </p>
          {lastResult.timing && <p className="mt-1 desk-muted">Tempo: {lastResult.timing}.</p>}
          {lastResult.timing && !latencyCalibrated && (
            <p className="mt-1 desk-muted">Tempo aproximado: calibre a latência em Afinador.</p>
          )}
          {lastResult.skipped > 0 && (
            <p className="mt-1 desk-muted">
              {lastResult.skipped} não avaliadas: ghost notes ou notas curtas demais para o detector.
            </p>
          )}
        </div>
      )}
      {best > 0 && !lastResult && <p className="mt-2 text-xs desk-muted">Seu melhor resultado aqui: {best}% das notas avaliadas.</p>}

      <div className="mt-3">
        {hands ? (
          <HandFretboard
            notes={hands.notes}
            pluckingSteps={hands.plucking}
            currentIndex={Math.max(0, currentIndex)}
            isPlaying={isPlaying && currentIndex >= 0}
            secPerBeat={60 / (exercise.bpm * speed)}
            externalPluck={pluck}
            {...board}
          />
        ) : (
          <Fretboard externalPluck={pluck} {...board} />
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        {song ? (
          <button type="button" className="desk-btn flex min-h-10 items-center gap-2 px-3 font-medium" onClick={() => onOpenInSimulator(song)}>
            <Guitar className="h-4 w-4" /> Abrir no Simulador
          </button>
        ) : (
          <span className="flex items-center gap-1 desk-muted">
            Este exercício só toca aqui.
            <HelpButton title="Por que não abre no Simulador">
              <p>
                O modo guiado do Simulador espera a altura exata de cada casa e acusaria erro nas ghost notes, nos
                harmônicos, nos bends e no vibrato.
              </p>
            </HelpButton>
          </span>
        )}
      </div>
    </>
  );
};

export const TechniquesView: React.FC<TechniquesViewProps> = (props) => {
  const { audioState, store, onChangeStore, onAskAI, tuning } = props;
  const [techniqueId, setTechniqueId] = useState(TECHNIQUES[0].id);
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const topRef = useRef<HTMLDivElement | null>(null);

  const technique = TECHNIQUES.find((t) => t.id === techniqueId) ?? TECHNIQUES[0];
  const exercise = technique.exercises[exerciseIdx] ?? technique.exercises[0];
  const mastered = getTechniqueProgress(store, technique.id).completed;
  const masteredCount = TECHNIQUES.filter((t) => getTechniqueProgress(store, t.id).completed).length;

  return (
    <SplitPane
      id="techniques"
      label="Divisor entre a lista de técnicas e a técnica"
      defaultRatio={0.26}
      minFirst={190}
      minSecond={520}
      first={
        <nav className="@container desk-card p-4" aria-label="Técnicas">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold">Técnicas</h2>
            <span className="text-xs desk-muted">
              {masteredCount} de {TECHNIQUES.length} marcadas como dominadas
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {GROUPS.map((group) => (
              <div key={group} className="flex flex-col gap-1.5 @xl:flex-row @xl:items-start">
                <span className="w-24 shrink-0 text-xs desk-muted @xl:pt-3">{group}</span>
                <div className="flex flex-wrap gap-1.5">
                  {TECHNIQUES.filter((t) => t.group === group).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      aria-current={t.id === technique.id ? 'page' : undefined}
                      onClick={() => {
                        setTechniqueId(t.id);
                        setExerciseIdx(0);
                        topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className={`flex min-h-10 items-center gap-1.5 px-3 text-sm font-medium ${
                        t.id === technique.id ? 'desk-btn-accent' : 'desk-btn'
                      }`}
                    >
                      {getTechniqueProgress(store, t.id).completed && <Check className="h-3.5 w-3.5" aria-label="dominada" />}
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </nav>
      }
      second={
        <div className="space-y-3">
        <div ref={topRef} className="desk-card scroll-mt-2 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">{technique.name}</h2>
              {technique.aka && <p className="text-xs desk-muted">{technique.aka}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {onAskAI && (
                <ContextualAIButton
                  title="Perguntar ao Professor IA sobre esta técnica"
                  onClick={() =>
                    onAskAI(
                      `Estou estudando a técnica "${technique.name}" no contrabaixo (${tuning.shortLabel}), exercício "${exercise.title}" a ${exercise.bpm} BPM. Explique como corrigir os erros mais comuns e sugira uma rotina curta de estudo.`
                    )
                  }
                />
              )}
              <Toggle on={mastered} onClick={() => onChangeStore((prev) => setTechniqueMastered(prev, technique.id, !mastered))}>
                <CheckCircle2 className="h-4 w-4" /> {mastered ? 'Dominada' : 'Marcar como dominada'}
              </Toggle>
            </div>
          </div>
          <p className="mt-1 text-[13px] desk-muted">Na tablatura: {technique.symbol}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <HelpButton title={technique.name} label="O que é">
              <p>{technique.summary}</p>
              <h3>Como deve soar</h3>
              <p>{technique.sound}</p>
            </HelpButton>
            <HelpList title="Mão direita" items={technique.rightHand} />
            <HelpList title="Mão esquerda" items={technique.leftHand} />
            <HelpList title="Erros comuns" items={technique.mistakes} />
            <HelpButton title="O que o microfone avalia" label="Microfone">
              <p>{technique.mic.measures}</p>
              <h3>Não avalia</h3>
              <p>{technique.mic.cannot}</p>
            </HelpButton>
          </div>
        </div>

        <section className="desk-card p-4" aria-label="Exercícios">
          <h3 className="text-sm font-semibold">Exercícios</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {technique.exercises.map((ex, i) => (
              <button
                key={ex.id}
                type="button"
                aria-pressed={ex.id === exercise.id}
                onClick={() => setExerciseIdx(i)}
                className={`min-h-10 px-3 py-1.5 text-left text-xs font-medium ${
                  ex.id === exercise.id ? 'desk-btn-accent' : 'desk-btn'
                }`}
              >
                {i + 1}. {ex.title}
              </button>
            ))}
          </div>
          <ExercisePanel
            key={exercise.id}
            {...props}
            technique={technique}
            exercise={exercise}
            latencyCalibrated={store.preferences.latencyMs !== null}
            best={getTechniqueProgress(store, exercise.id).bestAccuracy}
          />
        </section>

        {technique.meter && <TechniqueMeter key={technique.meter} kind={technique.meter} audioState={audioState} />}
        </div>
      }
    />
  );
};
