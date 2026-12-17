import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AudioInputState, audioInputManager } from './audio/pitchDetector';
import { AcademyView } from './components/AcademyView';
import { AITeacherView } from './components/AITeacherView';
import { AppTab, AudioHeader } from './components/AudioHeader';
import { BassHeroGame } from './components/BassHeroGame';
import { SimulatorView } from './components/SimulatorView';
import { SongImporterView } from './components/SongImporterView';
import { ACADEMIC_CURRICULUM, AcademicLesson } from './curriculum/academicCurriculum';
import {
  BassLabStore,
  loadStore,
  recordLessonResult,
  recordSongGameScore,
  updatePreferences,
} from './curriculum/progressStore';
import { remapSongToTuning } from './music/fingering';
import { BASS_TUNINGS } from './music/tuning';
import { BassConfigId, PlayableSong } from './music/types';

export const App: React.FC = () => {
  const [store, setStore] = useState<BassLabStore>(() => loadStore());
  const [activeTab, setActiveTab] = useState<AppTab>('simulator');
  const [audioState, setAudioState] = useState<AudioInputState>(() => audioInputManager.getState());

  // Default to Lesson 1 on first load so the user can immediately play & test
  const [rawSong, setRawSong] = useState<PlayableSong>(ACADEMIC_CURRICULUM[0].song);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(ACADEMIC_CURRICULUM[0].id);
  const [simTelemetry, setSimTelemetry] = useState<{
    hits: number;
    mistakes: number;
    accuracy: number;
    currentNoteLabel?: string;
    lastFeedback?: string;
  }>({ hits: 0, mistakes: 0, accuracy: 100 });

  useEffect(() => {
    const unsub = audioInputManager.subscribe(setAudioState);
    return () => {
      unsub();
    };
  }, []);

  const tuning = BASS_TUNINGS[store.preferences.tuningId] ?? BASS_TUNINGS['4-standard'];

  const adaptedSong = useMemo(() => {
    return remapSongToTuning(rawSong, tuning);
  }, [rawSong, tuning]);

  const activeLessonMeta = useMemo(() => {
    if (!activeLessonId) return null;
    const found = ACADEMIC_CURRICULUM.find((l) => l.id === activeLessonId);
    if (!found) return null;
    return {
      title: found.title,
      objective: found.objective,
      scaleOverlay: found.scaleOverlay,
    };
  }, [activeLessonId]);

  const handleChangeTuning = useCallback((tuningId: BassConfigId) => {
    setStore((prev) => updatePreferences(prev, { tuningId }));
  }, []);

  const handleToggleOrientation = useCallback(() => {
    setStore((prev) =>
      updatePreferences(prev, {
        orientation: prev.preferences.orientation === 'tab' ? 'pov' : 'tab',
      })
    );
  }, []);

  const handleToggleShowNoteNames = useCallback(() => {
    setStore((prev) =>
      updatePreferences(prev, {
        showNoteNames: !prev.preferences.showNoteNames,
      })
    );
  }, []);

  const handleToggleOctaveTolerant = useCallback((val: boolean) => {
    setStore((prev) => updatePreferences(prev, { octaveTolerant: val }));
  }, []);

  const handleLoadImportedSong = useCallback(
    (song: PlayableSong, destination: 'simulator' | 'minigame') => {
      setRawSong(song);
      setActiveLessonId(null);
      setActiveTab(destination);
    },
    []
  );

  const handleStartLesson = useCallback(
    (lesson: AcademicLesson, destination: 'simulator' | 'minigame') => {
      setRawSong(lesson.song);
      setActiveLessonId(lesson.id);
      setActiveTab(destination);
    },
    []
  );

  const handleSelectLessonSongFromGame = useCallback((song: PlayableSong) => {
    setRawSong(song);
    const matchingLesson = ACADEMIC_CURRICULUM.find((l) => l.song.id === song.id);
    setActiveLessonId(matchingLesson?.id ?? null);
  }, []);

  const handlePracticeCompleted = useCallback(
    (accuracy: number, score: number) => {
      if (activeLessonId) {
        setStore((prev) => recordLessonResult(prev, activeLessonId, accuracy, score));
      }
    },
    [activeLessonId]
  );

  const handleGameFinished = useCallback(
    (songKey: string, songTitle: string, score: number, accuracy: number) => {
      setStore((prev) => {
        let next = recordSongGameScore(prev, songKey, songTitle, score, accuracy);
        if (activeLessonId) {
          next = recordLessonResult(next, activeLessonId, accuracy, score);
        }
        return next;
      });
    },
    [activeLessonId]
  );

  const completedLessonsCount = useMemo(
    () => ACADEMIC_CURRICULUM.filter((l) => store.lessons[l.id]?.completed).length,
    [store.lessons]
  );

  const teacherTelemetry = useMemo(
    () => ({
      activeTab,
      songTitle: adaptedSong.title,
      songSource: adaptedSong.source,
      bpm: adaptedSong.bpm,
      tuningName: tuning.name,
      stringCount: tuning.stringCount,
      currentNoteLabel: simTelemetry.currentNoteLabel,
      hits: simTelemetry.hits,
      mistakes: simTelemetry.mistakes,
      accuracy: simTelemetry.accuracy,
      lastFeedback: simTelemetry.lastFeedback,
      detectedNote: audioState.pitch
        ? `${audioState.pitch.noteName} (${audioState.pitch.frequency.toFixed(1)} Hz)`
        : undefined,
      completedLessonsCount,
      totalLessonsCount: ACADEMIC_CURRICULUM.length,
    }),
    [activeTab, adaptedSong, tuning, simTelemetry, audioState.pitch, completedLessonsCount]
  );

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col">
      <AudioHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        tuningId={store.preferences.tuningId}
        onChangeTuning={handleChangeTuning}
        audioState={audioState}
        octaveTolerant={store.preferences.octaveTolerant}
        onToggleOctaveTolerant={handleToggleOctaveTolerant}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 sm:px-5 sm:py-5">
        {activeTab === 'simulator' && (
          <SimulatorView
            song={adaptedSong}
            tuning={tuning}
            orientation={store.preferences.orientation}
            onToggleOrientation={handleToggleOrientation}
            showNoteNames={store.preferences.showNoteNames}
            onToggleShowNoteNames={handleToggleShowNoteNames}
            audioState={audioState}
            octaveTolerant={store.preferences.octaveTolerant}
            activeLessonMeta={activeLessonMeta}
            onLaunchMinigame={() => setActiveTab('minigame')}
            onOpenImporter={() => setActiveTab('importer')}
            onPracticeCompleted={handlePracticeCompleted}
            onTelemetryChange={setSimTelemetry}
          />
        )}

        {activeTab === 'importer' && (
          <SongImporterView tuning={tuning} onLoadSong={handleLoadImportedSong} />
        )}

        {activeTab === 'minigame' && (
          <BassHeroGame
            song={adaptedSong}
            tuning={tuning}
            audioState={audioState}
            octaveTolerant={store.preferences.octaveTolerant}
            onSelectSong={handleSelectLessonSongFromGame}
            onBackToSimulator={() => setActiveTab('simulator')}
            onGameFinished={handleGameFinished}
          />
        )}

        {activeTab === 'academy' && (
          <AcademyView
            tuning={tuning}
            store={store}
            activeLessonId={activeLessonId}
            onStartLesson={handleStartLesson}
          />
        )}

        {activeTab === 'teacher' && (
          <AITeacherView
            tuning={tuning}
            telemetry={teacherTelemetry}
            onLoadExercise={handleLoadImportedSong}
          />
        )}
      </main>
    </div>
  );
};

export default App;
