import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FolderOpen,
  Music,
  PanelLeftClose,
  Search,
} from 'lucide-react';
import {
  ACADEMIC_CURRICULUM,
  AcademicLesson,
  CurriculumLevel,
} from '../curriculum/academicCurriculum';
import { BassLabStore } from '../curriculum/progressStore';
import { CIFRA_SAMPLES, CifraSample, generateBasslineFromChords, parseCifraText } from '../music/cifraParser';
import { parseAsciiTab, TAB_SAMPLES, TabSample } from '../music/tabParser';
import { BassTuning, PlayableSong } from '../music/types';

interface LibrarySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  tuning: BassTuning;
  store: BassLabStore;
  activeLessonId: string | null;
  activeSongTitle: string;
  onSelectLesson: (lesson: AcademicLesson) => void;
  onSelectPresetSong: (song: PlayableSong) => void;
}

const LEVELS: CurriculumLevel[] = [
  'Iniciante',
  'Intermediário',
  'Brasileiro & Groove',
  'Ritmos & Repertório',
  'Avançado',
];

export const LibrarySidebar: React.FC<LibrarySidebarProps> = ({
  isOpen,
  onClose,
  tuning,
  store,
  activeLessonId,
  activeSongTitle,
  onSelectLesson,
  onSelectPresetSong,
}) => {
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    Iniciante: true,
    'Ritmos & Repertório': true,
    presets: true,
  });

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ACADEMIC_CURRICULUM;
    return ACADEMIC_CURRICULUM.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        l.category.toLowerCase().includes(q) ||
        l.level.toLowerCase().includes(q)
    );
  }, [query]);

  if (!isOpen) return null;

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLoadCifraSample = (sample: CifraSample) => {
    const parsed = parseCifraText(sample.text, 4);
    const song = generateBasslineFromChords(parsed, {
      title: sample.title,
      artist: sample.artist,
      style: sample.style,
      bpm: sample.bpm,
      beatsPerChord: 4,
      tuning,
      region: 'low',
    });
    onSelectPresetSong(song);
  };

  const handleLoadTabSample = (sample: TabSample) => {
    const song = parseAsciiTab(sample.text, {
      title: sample.title,
      bpm: sample.bpm,
      beatsPerColumn: sample.beatsPerColumn,
      tuning,
    });
    onSelectPresetSong(song);
  };

  const content = (
    <aside
      aria-label="Explorador de Lições e Músicas"
      className="flex h-full w-[270px] lg:w-[258px] flex-col border-r border-stone-800 bg-stone-950/95 text-stone-200"
    >
      {/* Panel Header */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-stone-800 bg-stone-900/70 px-3">
        <div className="flex items-center gap-1.5">
          <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300">
            Explorador
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Recolher Explorador"
          className="flex h-6 w-6 items-center justify-center rounded border border-stone-700/80 bg-stone-900 text-stone-400 hover:bg-stone-800 hover:text-white cursor-pointer"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Search Box */}
      <div className="border-b border-stone-800/80 p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-stone-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar lição ou ritmo..."
            className="w-full rounded-lg border border-stone-800 bg-stone-900 py-1.5 pl-8 pr-2 text-xs text-stone-100 placeholder:text-stone-500 outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Scrollable Tree */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2 text-xs">
        {LEVELS.map((level) => {
          const items = filteredLessons.filter((l) => l.level === level);
          if (items.length === 0) return null;
          const expanded = query.trim().length > 0 || Boolean(openGroups[level]);
          const doneInLevel = items.filter((l) => store.lessons[l.id]?.completed).length;

          return (
            <div key={level} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(level)}
                className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] font-bold uppercase tracking-wide text-stone-400 hover:bg-stone-900 hover:text-stone-200 cursor-pointer"
              >
                <span className="flex items-center gap-1 truncate">
                  {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{level}</span>
                </span>
                <span className="font-mono text-[10px] text-stone-500">
                  {doneInLevel}/{items.length}
                </span>
              </button>

              {expanded && (
                <ul className="space-y-0.5 pl-2">
                  {items.map((lesson) => {
                    const isActive = activeLessonId === lesson.id;
                    const done = Boolean(store.lessons[lesson.id]?.completed);
                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => onSelectLesson(lesson)}
                          className={`flex w-full items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                            isActive
                              ? 'border-amber-500/50 bg-amber-500/15 text-amber-200 font-semibold'
                              : 'border-transparent text-stone-300 hover:bg-stone-900 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[10px] text-amber-400 w-4 shrink-0">
                              {lesson.number}.
                            </span>
                            <span className="truncate text-[11.5px]">{lesson.title}</span>
                          </span>
                          {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}

        {/* Ready-to-play Cifras & Tabs */}
        {!query.trim() && (
          <div className="pt-2 border-t border-stone-800/80 space-y-1">
            <button
              type="button"
              onClick={() => toggleGroup('presets')}
              className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left text-[11px] font-bold uppercase tracking-wide text-stone-400 hover:bg-stone-900 hover:text-stone-200 cursor-pointer"
            >
              <span className="flex items-center gap-1">
                {openGroups.presets ? (
                  <ChevronDown className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                Cifras &amp; Tabs Prontas
              </span>
              <span className="font-mono text-[10px] text-stone-500">
                {CIFRA_SAMPLES.length + TAB_SAMPLES.length}
              </span>
            </button>

            {openGroups.presets && (
              <ul className="space-y-0.5 pl-2">
                {CIFRA_SAMPLES.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => handleLoadCifraSample(s)}
                      className={`flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11.5px] cursor-pointer ${
                        activeSongTitle === s.title && !activeLessonId
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-200 font-semibold'
                          : 'border-transparent text-stone-300 hover:bg-stone-900 hover:text-white'
                      }`}
                    >
                      <Music className="h-3 w-3 shrink-0 text-amber-400" />
                      <span className="truncate">{s.title}</span>
                    </button>
                  </li>
                ))}
                {TAB_SAMPLES.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => handleLoadTabSample(s)}
                      className={`flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-[11.5px] cursor-pointer ${
                        activeSongTitle === s.title && !activeLessonId
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-200 font-semibold'
                          : 'border-transparent text-stone-300 hover:bg-stone-900 hover:text-white'
                      }`}
                    >
                      <FileCode2 className="h-3 w-3 shrink-0 text-sky-400" />
                      <span className="truncate">{s.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop docked left panel */}
      <div className="hidden lg:flex h-full shrink-0">{content}</div>

      {/* Tablet / small-screen slide-over drawer */}
      <div className="fixed inset-0 z-50 flex lg:hidden">
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          onClick={onClose}
          aria-hidden="true"
        />
        <div className="relative z-10 h-full shadow-2xl">{content}</div>
      </div>
    </>
  );
};
