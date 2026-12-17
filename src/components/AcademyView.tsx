import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Gamepad2,
  GraduationCap,
  Guitar,
  Sparkles,
} from 'lucide-react';
import {
  ACADEMIC_CURRICULUM,
  AcademicLesson,
  CurriculumLevel,
} from '../curriculum/academicCurriculum';
import { BassLabStore } from '../curriculum/progressStore';
import { midiToNoteName } from '../music/tuning';
import { BassTuning } from '../music/types';

interface AcademyViewProps {
  tuning: BassTuning;
  store: BassLabStore;
  activeLessonId: string | null;
  onStartLesson: (lesson: AcademicLesson, destination: 'simulator' | 'minigame') => void;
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
}) => {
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
    <div className="space-y-4">
      {/* Academy Header & Overall Progress */}
      <div className="rounded-2xl border border-stone-800 bg-stone-900/70 p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-stone-100">
                Academia de Contrabaixo Elétrico (Iniciante ao Avançado)
              </h2>
              <p className="text-xs text-stone-400 mt-0.5">
                Currículo estruturado com base nas metodologias Berklee, Hal Leonard e Pedagogia da Música
                Brasileira (Bossa Nova, Samba, Baião, Walking Bass &amp; Harmonia Moderna).
              </p>
            </div>
          </div>

          <div className="min-w-[210px] rounded-xl border border-stone-800 bg-stone-950 p-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-stone-400 font-medium">Progresso Acadêmico</span>
              <span className="font-mono font-bold text-amber-400">
                {completedCount}/{ACADEMIC_CURRICULUM.length} ({progressPct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-stone-800">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Level Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedLevel('Todos')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              selectedLevel === 'Todos'
                ? 'bg-amber-500 text-stone-950 font-bold'
                : 'border border-stone-700 bg-stone-950 text-stone-300 hover:bg-stone-800'
            }`}
          >
            Todos os Níveis ({ACADEMIC_CURRICULUM.length})
          </button>
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                selectedLevel === lvl
                  ? 'bg-amber-500 text-stone-950 font-bold'
                  : 'border border-stone-700 bg-stone-950 text-stone-300 hover:bg-stone-800'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Syllabus List + Detailed Pedagogical Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left List */}
        <div className="lg:col-span-5 space-y-2 max-h-[680px] overflow-y-auto pr-1">
          {filteredLessons.map((lesson) => {
            const prog = store.lessons[lesson.id];
            const isSelected = lesson.id === selectedLesson.id;

            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => setSelectedLessonId(lesson.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-amber-500 bg-amber-500/10 shadow-md shadow-amber-500/5'
                    : 'border-stone-800 bg-stone-900/60 hover:border-stone-700 hover:bg-stone-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-stone-950 font-mono text-xs font-bold text-amber-400 border border-stone-800">
                      {lesson.number}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                      {lesson.level} • {lesson.category}
                    </span>
                  </div>
                  {prog?.completed && (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                      <CheckCircle2 className="h-3 w-3" />
                      {prog.bestAccuracy}%
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-stone-100">{lesson.title}</h3>
                <p className="mt-0.5 text-xs text-stone-400 line-clamp-1">{lesson.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* Right Detail Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-stone-800 bg-stone-900/70 p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-800 pb-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Módulo {selectedLesson.number} • {selectedLesson.level}
                </span>
                <h3 className="text-xl font-black text-stone-100 mt-0.5">
                  {selectedLesson.title}
                </h3>
                <p className="text-xs text-stone-400 mt-0.5">{selectedLesson.subtitle}</p>
              </div>

              <span className="rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1 text-[11px] text-stone-300">
                Ref: {selectedLesson.referenceMethod}
              </span>
            </div>

            {/* Objective & Theory */}
            <div className="space-y-3">
              <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 mb-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  Objetivo Pedagógico
                </div>
                <p className="text-xs sm:text-sm text-stone-200 leading-relaxed">
                  {selectedLesson.objective}
                </p>
              </div>

              <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300 mb-1">
                  <BookOpen className="h-3.5 w-3.5" />
                  Fundamentação Teórica &amp; Análise
                </div>
                <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                  {selectedLesson.theoryNotes}
                </p>
                <div className="mt-2.5 rounded-lg bg-stone-900 px-3 py-1.5 font-mono text-xs text-amber-300 border border-stone-800">
                  {selectedLesson.intervalFormula}
                </div>
              </div>

              <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-3.5">
                <span className="text-xs font-bold text-emerald-300 block mb-2">
                  Checklist de Técnica &amp; Execução
                </span>
                <ul className="space-y-1.5 text-xs text-stone-300">
                  {selectedLesson.techniqueChecklist.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Exercise Preview Strip */}
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block mb-2">
                Notas do Exercício ({selectedLesson.song.notes.length} notas • {selectedLesson.song.bpm} BPM)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedLesson.song.notes.slice(0, 16).map((n) => (
                  <span
                    key={n.id}
                    className="rounded-md border border-stone-800 bg-stone-950 px-2 py-1 font-mono text-[11px] text-stone-200"
                  >
                    {midiToNoteName(n.midi)}{' '}
                    <span className="text-amber-400">
                      ({tuning.strings[n.stringIndex]?.shortName ?? 'E'}:{n.fret})
                    </span>
                  </span>
                ))}
                {selectedLesson.song.notes.length > 16 && (
                  <span className="px-2 py-1 text-[11px] text-stone-500">
                    +{selectedLesson.song.notes.length - 16} notas...
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* CTA Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-stone-800">
            <button
              type="button"
              onClick={() => onStartLesson(selectedLesson, 'simulator')}
              className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
            >
              <Guitar className="h-4 w-4" />
              Praticar Passo-a-Passo no Simulador
            </button>

            <button
              type="button"
              onClick={() => onStartLesson(selectedLesson, 'minigame')}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-3 text-xs sm:text-sm font-bold text-stone-950 shadow-lg shadow-amber-500/20 hover:brightness-110 cursor-pointer"
            >
              <Gamepad2 className="h-4 w-4" />
              Desafio no Minigame (Bass Hero)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
