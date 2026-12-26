import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AIConfigState, isAIConfigured, loadAIConfig } from './ai/aiClient';
import { AudioInputState, audioInputManager } from './audio/pitchDetector';
import { AcademyView } from './components/AcademyView';
import { AgentSidebar } from './components/AgentSidebar';
import { BassHeroGame } from './components/BassHeroGame';
import { AppNav, AppTab } from './components/AppNav';
import { MinigameHub } from './components/games/MinigameHub';
import { WorkspaceLayout } from './components/layout/WorkspaceLayout';
import { ProfileDialog } from './components/ProfileDialog';
import { LibrarySidebar } from './components/LibrarySidebar';
import { SimulatorView } from './components/SimulatorView';
import { SongImporterView } from './components/SongImporterView';
import { TechniquesView } from './components/TechniquesView';
import { TopBar } from './components/TopBar';
import { TunerView } from './components/TunerView';
import { VideoLessonView } from './components/videoLesson/VideoLessonView';
import { YouTubeStudioView } from './components/YouTubeStudioView';
import { ACADEMIC_CURRICULUM, AcademicLesson } from './curriculum/academicCurriculum';
import {
  AppThemeId,
  BassLabStore,
  loadStore,
  recordLessonResult,
  recordSongGameScore,
  updatePreferences,
  updateProfile,
} from './curriculum/progressStore';
import { remapSongToTuning } from './music/fingering';
import { BASS_TUNINGS } from './music/tuning';
import { BassConfigId, PlayableSong } from './music/types';
import { rememberFacts, StudentProfile, teacherDisplayName } from './profile/studentProfile';
import { DEFAULT_TEACHER_AVATAR } from './profile/teacherAvatars';
import { TeacherAvatarContext, TeacherNameContext } from './profile/TeacherNameContext';

export const App: React.FC = () => {
  const [store, setStore] = useState<BassLabStore>(() => loadStore());
  const [activeTab, setActiveTab] = useState<AppTab>('simulator');
  const [audioState, setAudioState] = useState<AudioInputState>(() => audioInputManager.getState());
  const [aiConfig, setAiConfig] = useState<AIConfigState>(() => loadAIConfig());

  // Desktop window layout state
  const [leftOpen, setLeftOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );
  const [agentOpen, setAgentOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1600 : false
  );
  /** Vídeo-aula em tela cheia: só partitura, baixista e player */
  const [immersive, setImmersive] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [openConfigSignal, setOpenConfigSignal] = useState<number>(0);
  const [pendingAIPrompt, setPendingAIPrompt] = useState<{ id: number; text: string } | null>(null);

  /** Vídeo pedido pela conversa, até a aba YouTube abrir. */
  const [requestedVideoId, setRequestedVideoId] = useState<string | null>(null);

  // Active study / song
  const [rawSong, setRawSong] = useState<PlayableSong>(ACADEMIC_CURRICULUM[0].song);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(ACADEMIC_CURRICULUM[0].id);

  const activeTheme: AppThemeId = store.preferences.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = activeTheme;
    // Barra do navegador/sistema acompanha o fundo do tema
    const canvasColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvasColor);
  }, [activeTheme]);
  const [simTelemetry, setSimTelemetry] = useState<{
    hits: number;
    mistakes: number;
    accuracy: number;
    currentNoteLabel?: string;
    lastFeedback?: string;
  }>({ hits: 0, mistakes: 0, accuracy: 100 });

  const latencyMsPref = store.preferences.latencyMs;
  useEffect(() => {
    audioInputManager.setLatencyCompensation(latencyMsPref === null ? null : latencyMsPref / 1000);
  }, [latencyMsPref]);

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

  const handleSelectLessonFromSidebar = useCallback((lesson: AcademicLesson) => {
    setRawSong(lesson.song);
    setActiveLessonId(lesson.id);
    setActiveTab((prev) => (prev === 'importer' || prev === 'techniques' ? 'simulator' : prev));
  }, []);

  const handleSelectPresetFromSidebar = useCallback((song: PlayableSong) => {
    setRawSong(song);
    setActiveLessonId(null);
    setActiveTab((prev) => (prev === 'lesson' ? prev : 'simulator'));
  }, []);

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

  /** Minigames sem música: guardam recorde, mas não contam como prática da lição aberta. */
  const handleMinigameFinished = useCallback(
    (scoreKey: string, title: string, score: number, accuracy: number) => {
      setStore((prev) => recordSongGameScore(prev, scoreKey, title, score, accuracy));
    },
    []
  );

  const handleOpenAIConfig = useCallback(() => {
    setAgentOpen(true);
    setOpenConfigSignal((n) => n + 1);
  }, []);

  const handleOpenProfile = useCallback(() => setProfileOpen(true), []);

  const handleSaveProfile = useCallback((patch: Partial<StudentProfile>) => {
    setStore((prev) => updateProfile(prev, patch));
  }, []);

  const handleRememberFacts = useCallback((facts: string[]) => {
    setStore((prev) => updateProfile(prev, rememberFacts(prev.profile, facts)));
  }, []);

  const handleAskContextualAI = useCallback((prompt: string) => {
    setAgentOpen(true);
    setPendingAIPrompt({ id: Date.now() + Math.floor(Math.random() * 1000), text: prompt });
  }, []);

  const handleOpenVideo = useCallback((videoId: string) => {
    setRequestedVideoId(videoId);
    setActiveTab('youtube');
    // Em tela estreita a conversa cobre a área de estudo e esconderia o vídeo
    if (window.innerWidth < 1024) setAgentOpen(false);
  }, []);

  const handleVideoRequestHandled = useCallback(() => setRequestedVideoId(null), []);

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
    <TeacherNameContext.Provider value={teacherDisplayName(store.profile)}>
    <TeacherAvatarContext.Provider value={store.profile.teacherAvatar || DEFAULT_TEACHER_AVATAR}>
    <div className="desk-shell flex h-dvh w-screen flex-col overflow-hidden">
      {!immersive && <TopBar
        songTitle={adaptedSong.title}
        songBpm={adaptedSong.bpm}
        tuningId={store.preferences.tuningId}
        onChangeTuning={handleChangeTuning}
        audioState={audioState}
        octaveTolerant={store.preferences.octaveTolerant}
        onToggleOctaveTolerant={handleToggleOctaveTolerant}
        orientation={store.preferences.orientation}
        onToggleOrientation={handleToggleOrientation}
        showNoteNames={store.preferences.showNoteNames}
        onToggleShowNoteNames={handleToggleShowNoteNames}
        leftOpen={leftOpen}
        onToggleLeft={() => setLeftOpen((o) => !o)}
        agentOpen={agentOpen}
        onToggleAgent={() => setAgentOpen((o) => !o)}
        onOpenAIConfig={handleOpenAIConfig}
        onOpenProfile={handleOpenProfile}
        aiConfigured={isAIConfigured(aiConfig)}
        teacherAvatar={store.profile.teacherAvatar || DEFAULT_TEACHER_AVATAR}
        theme={activeTheme}
        onChangeTheme={(theme) => setStore((prev) => updatePreferences(prev, { theme }))}
      />}

      {/* Trilho de navegação + Biblioteca + área de estudo + Professor IA, com divisores ajustáveis */}
      <WorkspaceLayout
        nav={!immersive && <AppNav variant="rail" activeTab={activeTab} onSelectTab={setActiveTab} />}
        libraryOpen={leftOpen && !immersive}
        library={
          <LibrarySidebar
            isOpen={leftOpen && !immersive}
            onClose={() => setLeftOpen(false)}
            tuning={tuning}
            store={store}
            activeLessonId={activeLessonId}
            activeSongTitle={adaptedSong.title}
            onSelectLesson={handleSelectLessonFromSidebar}
            onSelectPresetSong={handleSelectPresetFromSidebar}
          />
        }
        agentOpen={agentOpen && !immersive}
        agent={
          <AgentSidebar
            isOpen={agentOpen && !immersive}
            onClose={() => setAgentOpen(false)}
            openConfigSignal={openConfigSignal}
            tuning={tuning}
            telemetry={teacherTelemetry}
            profile={store.profile}
            onOpenProfile={handleOpenProfile}
            onRememberFacts={handleRememberFacts}
            onLoadExercise={handleLoadImportedSong}
            onOpenVideo={handleOpenVideo}
            onConfigChanged={setAiConfig}
            pendingPrompt={pendingAIPrompt}
          />
        }
      >
        {/* Independently Scrollable Center Workspace */}
        <main className="min-w-0 flex-1 overflow-y-auto px-3 pb-3 pt-1 sm:px-4">
          <div className="@container mx-auto max-w-[1320px]">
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
                isolatedInput={store.preferences.isolatedInput}
                onChangeIsolatedInput={(isolatedInput) => setStore((prev) => updatePreferences(prev, { isolatedInput }))}
                latencyCalibrated={store.preferences.latencyMs !== null}
                activeLessonMeta={activeLessonMeta}
                onLaunchMinigame={() => setActiveTab('minigame')}
                onOpenVideoLesson={() => setActiveTab('lesson')}
                onOpenImporter={() => setActiveTab('importer')}
                onPracticeCompleted={handlePracticeCompleted}
                onTelemetryChange={setSimTelemetry}
                onAskAI={handleAskContextualAI}
              />
            )}

            {activeTab === 'lesson' && (
              <VideoLessonView
                song={adaptedSong}
                tuning={tuning}
                orientation={store.preferences.orientation}
                showNoteNames={store.preferences.showNoteNames}
                libraryOpen={leftOpen}
                onOpenLibrary={() => setLeftOpen(true)}
                immersive={immersive}
                onChangeImmersive={setImmersive}
              />
            )}

            {activeTab === 'tuner' && (
              <TunerView
                tuning={tuning}
                audioState={audioState}
                a4Hz={store.preferences.a4Hz}
                onChangeA4={(a4Hz) => setStore((prev) => updatePreferences(prev, { a4Hz }))}
                latencyMs={store.preferences.latencyMs}
                onChangeLatency={(latencyMs) => setStore((prev) => updatePreferences(prev, { latencyMs }))}
              />
            )}

            {activeTab === 'importer' && (
              <SongImporterView
                tuning={tuning}
                onLoadSong={handleLoadImportedSong}
                onAskAI={handleAskContextualAI}
              />
            )}

            {activeTab === 'youtube' && (
              <YouTubeStudioView
                tuning={tuning}
                orientation={store.preferences.orientation}
                showNoteNames={store.preferences.showNoteNames}
                audioState={audioState}
                onLoadCifraSong={handleLoadImportedSong}
                onAskAI={handleAskContextualAI}
                requestedVideoId={requestedVideoId}
                onRequestHandled={handleVideoRequestHandled}
              />
            )}

            {activeTab === 'minigame' && (
              <MinigameHub
                songId={rawSong.id}
                tuning={tuning}
                orientation={store.preferences.orientation}
                showNoteNames={store.preferences.showNoteNames}
                audioState={audioState}
                octaveTolerant={store.preferences.octaveTolerant}
                scores={store.songScores}
                onFinished={handleMinigameFinished}
                hero={
                  <BassHeroGame
                    song={adaptedSong}
                    tuning={tuning}
                    audioState={audioState}
                    octaveTolerant={store.preferences.octaveTolerant}
                    isolatedInput={store.preferences.isolatedInput}
                    onChangeIsolatedInput={(isolatedInput) => setStore((prev) => updatePreferences(prev, { isolatedInput }))}
                    onSelectSong={handleSelectLessonSongFromGame}
                    onBackToSimulator={() => setActiveTab('simulator')}
                    onGameFinished={handleGameFinished}
                    onAskAI={handleAskContextualAI}
                  />
                }
              />
            )}

            {activeTab === 'techniques' && (
              <TechniquesView
                tuning={tuning}
                orientation={store.preferences.orientation}
                showNoteNames={store.preferences.showNoteNames}
                audioState={audioState}
                octaveTolerant={store.preferences.octaveTolerant}
                store={store}
                onChangeStore={setStore}
                onOpenInSimulator={(song) => handleLoadImportedSong(song, 'simulator')}
                onAskAI={handleAskContextualAI}
              />
            )}

            {activeTab === 'academy' && (
              <AcademyView
                tuning={tuning}
                store={store}
                activeLessonId={activeLessonId}
                onStartLesson={handleStartLesson}
                onAskAI={handleAskContextualAI}
                onReplaceStore={setStore}
              />
            )}
          </div>
        </main>

      </WorkspaceLayout>

      {!immersive && <AppNav variant="bar" activeTab={activeTab} onSelectTab={setActiveTab} />}
      {profileOpen && (
        <ProfileDialog
          profile={store.profile}
          onSave={handleSaveProfile}
          onClose={() => setProfileOpen(false)}
        />
      )}
    </div>
    </TeacherAvatarContext.Provider>
    </TeacherNameContext.Provider>
  );
};

export default App;
