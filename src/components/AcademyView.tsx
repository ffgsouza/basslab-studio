import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Gamepad2,
  GraduationCap,
  Guitar,
  Upload,
} from 'lucide-react';
import {
  ACADEMIC_CURRICULUM,
  AcademicLesson,
  CurriculumLevel,
} from '../curriculum/academicCurriculum';
import { BassLabStore, exportStoreJson, importStoreJson } from '../curriculum/progressStore';
import { midiToNoteName } from '../music/tuning';
import { BassTuning } from '../music/types';
import { ContextualAIButton } from './ContextualAIButton';
import { HelpButton } from './HelpButton';
import { SplitPane } from './layout/SplitPane';

interface AcademyViewProps {
  tuning: BassTuning;
  store: BassLabStore;
  activeLessonId: string | null;
  onStartLesson: (lesson: AcademicLesson, destination: 'simulator' | 'minigame') => void;
  onAskAI?: (prompt: string) => void;
  onReplaceStore?: (store: BassLabStore) => void;
}

const LEVELS: CurriculumLevel[] = [
  'Iniciante',
  'Intermediário',
  'Brasileiro & Groove',
  'Avançado',
  'Ritmos & Repertório',
];

export const AcademyView: React.FC<AcademyViewProps> = ({
  tuning,
  store,
  activeLessonId,
  onStartLesson,
  onAskAI,
  onReplaceStore,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const handleExport = () => {
    const blob = new Blob([exportStoreJson(store)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `basslab-progresso-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupMsg({ ok: true, text: 'Progresso exportado.' });
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file || !onReplaceStore) return;
    try {
      const merged = importStoreJson(await file.text(), store);
      onReplaceStore(merged);
      setBackupMsg({ ok: true, text: 'Progresso importado e mesclado com o deste aparelho.' });
    } catch (err) {
      setBackupMsg({ ok: false, text: err instanceof Error ? err.message : 'Falha ao importar.' });
    }
  };

  const [selectedLevel, setSelectedLevel] = useState<CurriculumLevel | 'Todos'>('Todos');
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    activeLessonId ?? ACADEMIC_CURRICULUM[0].id
  );

  const filteredLessons = useMemo(() => {
    if (selectedLevel === 'Todos') return ACADEMIC_CURRICULUM;
    return ACADEMIC_CURRICULUM.filter((l) => l.level === selectedLevel);
  }, [selectedLevel]);

  const selectedLesson = useMemo(
    () =>
      ACADEMIC_CURRICULUM.find((l) => l.id === selectedLessonId) ??
      ACADEMIC_CURRICULUM[0],
    [selectedLessonId]
  );

  const completedCount = useMemo(
    () => ACADEMIC_CURRICULUM.filter((l) => store.lessons[l.id]?.completed).length,
    [store.lessons]
  );

  const progressPct = Math.round((completedCount / ACADEMIC_CURRICULUM.length) * 100);

  return (
    <div className="space-y-3">
      {/* Academy Header & Overall Progress */}
      <div className="desk-card p-4">
        <div className="flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="flex items-center gap-1">
              <h2 className="text-base sm:text-lg font-semibold">Academia de Contrabaixo</h2>
              <HelpButton title="Sobre a Academia">
                <p>
                  Do iniciante ao avançado, com currículo estruturado com base nas metodologias Berklee, Hal Leonard e
                  Pedagogia da Música Brasileira (Bossa Nova, Samba, Baião, Walking Bass e Harmonia Moderna).
                </p>
                <h3>Levar o progresso para outro aparelho</h3>
                <p>
                  <strong>Exportar</strong> baixa um arquivo com seu progresso. <strong>Importar</strong>, no outro
                  aparelho, junta esse arquivo com o que já estiver lá.
                </p>
              </HelpButton>
            </div>
          </div>

          <div className="desk-card-muted min-w-[210px] p-2.5">
            <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
              <span className="desk-muted font-medium">Progresso Acadêmico</span>
              <span className="num font-semibold" style={{ color: 'var(--accent)' }}>
                {completedCount}/{ACADEMIC_CURRICULUM.length} ({progressPct}%)
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--border)' }}
            >
              <div
                className="h-full transition-all"
                style={{ width: `${progressPct}%`, backgroundColor: 'var(--primary-action)' }}
              />
            </div>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                onClick={handleExport}
                title="Baixa um arquivo com seu progresso para levar a outro aparelho"
                className="desk-btn flex items-center gap-1 px-2 py-1 text-[12px]"
              >
                <Download className="h-3 w-3" /> Exportar
              </button>
              {onReplaceStore && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Mescla um progresso exportado em outro aparelho"
                  className="desk-btn flex items-center gap-1 px-2 py-1 text-[12px]"
                >
                  <Upload className="h-3 w-3" /> Importar
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
            {backupMsg && (
              <p className="mt-1 text-[12px]" style={{ color: backupMsg.ok ? 'var(--success)' : 'var(--danger)' }}>
                {backupMsg.text}
              </p>
            )}
          </div>
        </div>

        {/* Level Filter Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedLevel('Todos')}
            className={`px-3 py-1 text-xs rounded-md border font-medium transition-colors ${
              selectedLevel === 'Todos' ? 'desk-btn-accent font-semibold' : 'desk-btn'
            }`}
          >
            Todos os Níveis ({ACADEMIC_CURRICULUM.length})
          </button>
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`px-3 py-1 text-xs rounded-md border font-medium transition-colors ${
                selectedLevel === lvl ? 'desk-btn-accent font-semibold' : 'desk-btn'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Syllabus List + Detailed Pedagogical Card */}
      <SplitPane
        id="academy"
        label="Divisor entre a lista de lições e a lição"
        defaultRatio={0.42}
        minFirst={240}
        minSecond={340}
        first={
          <div className="space-y-1.5 max-h-[680px] overflow-y-auto pr-1">
            {filteredLessons.map((lesson) => {
              const prog = store.lessons[lesson.id];
              const isSelected = lesson.id === selectedLesson.id;

              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setSelectedLessonId(lesson.id)}
                  className="w-full text-left rounded-md border p-3 transition-colors"
                  style={
                    isSelected
                      ? {
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                        }
                      : {
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                        }
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="desk-card-muted flex h-6 w-6 shrink-0 items-center justify-center num text-xs font-bold"
                        style={{ color: 'var(--accent)' }}
                      >
                        {lesson.number}
                      </span>
                      <span className="text-[12px] font-semibold desk-muted">
                        {lesson.level} • {lesson.category}
                      </span>
                    </div>
                    {prog?.completed && (
                      <span
                        className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[12px] font-semibold border"
                        style={{
                          backgroundColor: 'var(--success-soft)',
                          borderColor: 'var(--success)',
                          color: 'var(--success)',
                        }}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {prog.bestAccuracy}%
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold">{lesson.title}</h3>
                  <p className="mt-0.5 text-xs desk-muted line-clamp-1">{lesson.subtitle}</p>
                </button>
              );
            })}
          </div>
        }
        second={
          <div className="desk-card p-4 flex flex-col gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b desk-border pb-2.5">
                <div>
                  <span
                    className="text-[12px] font-semibold"
                    style={{ color: 'var(--accent)' }}
                  >
                    Módulo {selectedLesson.number} • {selectedLesson.level}
                  </span>
                  <h3 className="text-lg font-bold mt-0.5">{selectedLesson.title}</h3>
                  <p className="text-xs desk-muted mt-0.5">{selectedLesson.subtitle}</p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="desk-card-muted px-2.5 py-1 text-[12px] desk-muted">
                    Ref: {selectedLesson.referenceMethod}
                  </span>
                  {onAskAI && (
                    <ContextualAIButton
                      onClick={() =>
                        onAskAI(
                          `Estou estudando o Módulo ${selectedLesson.number} ("${selectedLesson.title}" - nível ${selectedLesson.level}) na Academia. Explique de forma prática o objetivo (${selectedLesson.objective}) e sugira uma variação de groove para praticar.`
                        )
                      }
                      title="Perguntar ao Professor IA sobre esta lição"
                    />
                  )}
                </div>
              </div>

              {/* Textos da lição em popup; na tela fica só a fórmula */}
              <div className="flex flex-wrap items-center gap-2">
                <HelpButton title="Objetivo da lição" label="Objetivo">
                  <p>{selectedLesson.objective}</p>
                </HelpButton>
                <HelpButton title="Teoria e análise" label="Teoria">
                  <p>{selectedLesson.theoryNotes}</p>
                  <p className="num">
                    <strong>{selectedLesson.intervalFormula}</strong>
                  </p>
                </HelpButton>
                <HelpButton title="Checklist de técnica" label="Checklist de técnica">
                  <ul>
                    {selectedLesson.techniqueChecklist.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </HelpButton>
              </div>
              <p className="num text-[13px] font-medium" style={{ color: 'var(--accent)' }}>
                {selectedLesson.intervalFormula}
              </p>

              {/* Exercise Preview Strip */}
              <div>
                <span className="text-[12px] font-semibold desk-muted block mb-1.5">
                  Notas do Exercício ({selectedLesson.song.notes.length} notas • {selectedLesson.song.bpm} BPM)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedLesson.song.notes.slice(0, 16).map((n) => (
                    <span
                      key={n.id}
                      className="desk-card-muted px-2 py-0.5 num text-[12px]"
                    >
                      {midiToNoteName(n.midi)}{' '}
                      <span style={{ color: 'var(--accent)' }}>
                        ({tuning.strings[n.stringIndex]?.shortName ?? 'E'}:{n.fret})
                      </span>
                    </span>
                  ))}
                  {selectedLesson.song.notes.length > 16 && (
                    <span className="px-2 py-0.5 text-[12px] desk-dim">
                      +{selectedLesson.song.notes.length - 16} notas...
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* CTA Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2.5 border-t desk-border">
              <button
                type="button"
                onClick={() => onStartLesson(selectedLesson, 'simulator')}
                className="desk-btn-soft-accent flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold"
              >
                <Guitar className="h-4 w-4" />
                Praticar no Simulador
              </button>

              <button
                type="button"
                onClick={() => onStartLesson(selectedLesson, 'minigame')}
                className="desk-btn-primary flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold"
              >
                <Gamepad2 className="h-4 w-4" />
                Jogar no Minigame
              </button>
            </div>
          </div>
        }
      />
    </div>
  );
};
