import React, { useMemo, useState } from 'react';
import {
  BookOpen,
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
import {
  CIFRA_SAMPLES,
  CifraSample,
  generateBasslineFromChords,
  parseCifraText,
} from '../music/cifraParser';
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

  const q = query.trim().toLowerCase();
  const filteredCifras = CIFRA_SAMPLES.filter(
    (s) => !q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)
  );
  const filteredTabs = TAB_SAMPLES.filter(
    (s) => !q || s.title.toLowerCase().includes(q)
  );

  const asideContent = (
    <aside
      aria-label="Biblioteca de Lições e Músicas"
      className="desk-surface flex h-full w-[264px] shrink-0 flex-col border-r select-none"
    >
      {/* Panel Header */}
      <div className="desk-panel-header flex h-9 shrink-0 items-center justify-between px-3">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <FolderOpen className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          <span>Biblioteca</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Recolher Biblioteca"
          className="desk-muted hover:opacity-80 p-0.5 rounded"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Filter */}
      <div className="p-2 border-b desk-border-subtle">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 desk-dim" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar lição ou cifra..."
            className="desk-input w-full pl-8 pr-2 py-1 text-xs"
          />
        </div>
      </div>

      {/* Scrollable Tree */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 text-xs">
        {LEVELS.map((lvl) => {
          const items = filteredLessons.filter((l) => l.level === lvl);
          if (q && items.length === 0) return null;
          const expanded = q ? true : !!openGroups[lvl];
          const doneCount = items.filter((l) => store.lessons[l.id]?.completed).length;

          return (
            <div key={lvl}>
              <button
                type="button"
                onClick={() => toggleGroup(lvl)}
                className="desk-hover flex w-full items-center justify-between rounded px-1.5 py-1 text-left font-semibold"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5 desk-dim shrink-0" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 desk-dim shrink-0" />
                  )}
                  <BookOpen className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate">{lvl}</span>
                </span>
                <span className="font-mono text-[10px] desk-muted shrink-0">
                  {doneCount}/{items.length}
                </span>
              </button>

              {expanded && (
                <div className="mt-0.5 space-y-0.5 pl-4">
                  {items.map((lesson) => {
                    const selected = activeLessonId === lesson.id;
                    const done = !!store.lessons[lesson.id]?.completed;
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => onSelectLesson(lesson)}
                        className="flex w-full items-center justify-between gap-1.5 rounded px-2 py-1 text-left transition-colors"
                        style={
                          selected
                            ? {
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                                fontWeight: 600,
                              }
                            : undefined
                        }
                      >
                        <span className="truncate">
                          {lesson.number}. {lesson.title}
                        </span>
                        {done && (
                          <CheckCircle2
                            className="h-3 w-3 shrink-0"
                            style={{ color: 'var(--success)' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Presets: Cifras & Riffs */}
        <div>
            <button
              type="button"
              onClick={() => toggleGroup('presets')}
              className="desk-hover flex w-full items-center justify-between rounded px-1.5 py-1 text-left font-semibold"
            >
            <span className="flex items-center gap-1.5">
              {openGroups.presets || q ? (
                <ChevronDown className="h-3.5 w-3.5 desk-dim" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 desk-dim" />
              )}
              <Music className="h-3.5 w-3.5" style={{ color: 'var(--primary-action)' }} />
              <span>Repertório & Riffs</span>
            </span>
            <span className="font-mono text-[10px] desk-muted">
              {filteredCifras.length + filteredTabs.length}
            </span>
          </button>

          {(openGroups.presets || q) && (
            <div className="mt-0.5 space-y-0.5 pl-4">
              {filteredCifras.map((sample) => {
                const selected = !activeLessonId && activeSongTitle === sample.title;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleLoadCifraSample(sample)}
                    className="flex w-full flex-col rounded px-2 py-1 text-left transition-colors"
                    style={
                      selected
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                            fontWeight: 600,
                          }
                        : undefined
                    }
                  >
                    <span className="truncate">{sample.title}</span>
                    <span className="text-[10px] desk-dim truncate">
                      Cifra · {sample.artist} · {sample.bpm} BPM
                    </span>
                  </button>
                );
              })}

              {filteredTabs.map((sample) => {
                const selected = !activeLessonId && activeSongTitle === sample.title;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleLoadTabSample(sample)}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left transition-colors"
                    style={
                      selected
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                            fontWeight: 600,
                          }
                        : undefined
                    }
                  >
                    <FileCode2 className="h-3 w-3 shrink-0 desk-dim" />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate">{sample.title}</span>
                      <span className="block text-[10px] desk-dim truncate">
                        Tab · {sample.bpm} BPM
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:flex h-full shrink-0">{asideContent}</div>
      <div className="fixed inset-0 z-50 flex lg:hidden">
        <div className="fixed inset-0 bg-black/50" onClick={onClose} />
        <div className="relative z-10 h-full">{asideContent}</div>
      </div>
    </>
  );
};
