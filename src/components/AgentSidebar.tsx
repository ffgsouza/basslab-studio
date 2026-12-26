import React, { useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  Guitar,
  Loader2,
  Mic,
  PanelRightClose,
  Send,
  Settings2,
  Sparkles,
  SquarePlay,
  Trash2,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AIConfigState,
  callAI,
  ChatMessage,
  checkAndRecordDailyUsage,
  isAIConfigured,
  loadAIConfig,
  PROVIDER_NAMES,
  saveAIConfig,
} from '../ai/aiClient';
import {
  buildBassTeacherSystemPrompt,
  extractGeneratedExercises,
  extractTeacherMemories,
  GeneratedBassExercise,
  PracticeTelemetry,
  stripExerciseBlocksForSpeech,
} from '../ai/bassTeacher';
import { SPEECH_DESTINATION } from '../ai/speechToText';
import { BassTuning, PlayableSong } from '../music/types';
import { rememberFacts, StudentProfile, teacherDisplayName, toTeacher } from '../profile/studentProfile';
import { DEFAULT_TEACHER_AVATAR } from '../profile/teacherAvatars';
import { findYouTubeVideoIds, getYouTubeThumbnailUrl } from '../utils/youtube';
import { AIConfigPanel } from './AIConfigPanel';
import { HelpButton } from './HelpButton';
import { TeacherAvatar, TeacherMood } from './teacher/TeacherAvatar';
import { useVoiceMessage } from './teacher/useVoiceMessage';
import { VoiceBar } from './teacher/VoiceBar';

interface AgentSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  openConfigSignal: number;
  tuning: BassTuning;
  telemetry: PracticeTelemetry;
  profile: StudentProfile;
  onOpenProfile: () => void;
  onRememberFacts: (facts: string[]) => void;
  onLoadExercise: (song: PlayableSong, destination: 'simulator' | 'minigame') => void;
  /** Toca no player do app um vídeo citado na conversa. */
  onOpenVideo: (videoId: string) => void;
  onConfigChanged?: (cfg: AIConfigState) => void;
  pendingPrompt?: { id: number; text: string } | null;
}

interface UIMessage extends ChatMessage {
  id: string;
  /** Falada pelo aluno e transcrita. */
  spoken?: boolean;
  exercises?: GeneratedBassExercise[];
  /** Fatos sobre o aluno anotados no perfil por esta resposta. */
  remembered?: string[];
}

const QUICK_PROMPTS = [
  'Analise meu desempenho atual e me dê dicas.',
  'Crie um groove cifrado de Worship/Pop em Sol.',
  'Crie um exercício de digitação em tablatura ASCII.',
  'Explique as escalas e notas desta música.',
  'Monte um treino de 20 min de Bossa e Samba.',
];

export const AgentSidebar: React.FC<AgentSidebarProps> = ({
  isOpen,
  onClose,
  openConfigSignal,
  tuning,
  telemetry,
  profile,
  onOpenProfile,
  onRememberFacts,
  onLoadExercise,
  onOpenVideo,
  onConfigChanged,
  pendingPrompt,
}) => {
  const [config, setConfig] = useState<AIConfigState>(() => loadAIConfig());
  const configured = isAIConfigured(config);
  const teacherName = teacherDisplayName(profile);
  const [showConfig, setShowConfig] = useState<boolean>(() => !configured);
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  /** Fala em curso: o fim de uma leitura interrompida chega depois do início da seguinte. */
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastConfigSignalRef = useRef(openConfigSignal);
  const lastPromptIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (openConfigSignal !== lastConfigSignalRef.current) {
      lastConfigSignalRef.current = openConfigSignal;
      setShowConfig(true);
    }
  }, [openConfigSignal]);

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (!pendingPrompt || pendingPrompt.id === lastPromptIdRef.current) return;
    lastPromptIdRef.current = pendingPrompt.id;
    if (isAIConfigured(config) && !loading) {
      void sendPrompt(pendingPrompt.text);
    } else {
      setShowConfig(true);
      setInput(pendingPrompt.text);
    }
  }, [pendingPrompt, config, loading]);

  const speechDestination = SPEECH_DESTINATION[config.provider];
  const voice = useVoiceMessage({
    config,
    active: isOpen,
    onText: (text) => void sendPrompt([input.trim(), text].filter(Boolean).join('\n'), true),
    onError: setErrorMsg,
  });

  if (!isOpen) return null;

  const startVoice = () => {
    if (!configured) {
      setShowConfig(true);
      setErrorMsg('Configure primeiro o provedor, modelo e chave da API.');
      return;
    }
    if (!speechDestination) {
      setErrorMsg(
        `${PROVIDER_NAMES[config.provider]} não recebe áudio. Use o ditado do teclado do aparelho ou troque o provedor para OpenRouter, Gemini ou OpenAI.`
      );
      return;
    }
    stopSpeech();
    void voice.start();
  };

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    utteranceRef.current = null;
    setIsSpeaking(false);
  };

  const speakText = (rawMarkdown: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = stripExerciseBlocksForSpeech(rawMarkdown);
    if (!clean) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'pt-BR';
    utter.rate = 1.03;
    const finish = () => {
      if (utteranceRef.current === utter) setIsSpeaking(false);
    };
    utter.onend = finish;
    utter.onerror = finish;
    utteranceRef.current = utter;
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const sendPrompt = async (promptText: string, spoken = false) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    if (!isAIConfigured(config)) {
      setShowConfig(true);
      setErrorMsg('Configure primeiro o provedor, modelo e chave da API.');
      return;
    }

    setErrorMsg(null);
    const userMsg: UIMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      spoken,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const updatedUsageCfg = checkAndRecordDailyUsage(config);
      setConfig(updatedUsageCfg);
      onConfigChanged?.(updatedUsageCfg);

      const systemPrompt = buildBassTeacherSystemPrompt(telemetry, profile);
      const apiMessages: ChatMessage[] = nextHistory.map((m) => ({
        role: m.role,
        // O professor precisa saber que um termo estranho pode ser erro de transcrição
        content: m.spoken ? `(mensagem falada, transcrita automaticamente)\n${m.content}` : m.content,
      }));

      const reply = await callAI(updatedUsageCfg, systemPrompt, apiMessages);
      const { text, facts } = extractTeacherMemories(reply);
      const exercises = extractGeneratedExercises(text, tuning, teacherName);
      const remembered = rememberFacts(profile, facts).memories.filter((m) => !profile.memories.includes(m));
      if (remembered.length > 0) onRememberFacts(remembered);

      const assistantMsg: UIMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: text,
        exercises,
        remembered,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (updatedUsageCfg.autoSpeak) {
        speakText(text);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar o professor.');
    } finally {
      setLoading(false);
    }
  };

  const toggleAutoSpeak = () => {
    const nextVal = !config.autoSpeak;
    if (!nextVal) stopSpeech();
    const updated = saveAIConfig({ autoSpeak: nextVal });
    setConfig(updated);
    onConfigChanged?.(updated);
  };

  const mood: TeacherMood = loading ? 'thinking' : isSpeaking ? 'speaking' : 'idle';

  const renderSidebar = (mobile: boolean) => (
    <aside
      aria-label={`Conversa com ${teacherName}`}
      className={`desk-surface flex h-full shrink-0 flex-col border-l ${
        mobile ? 'w-[360px] max-w-[92vw]' : 'w-[var(--agent-w)]'
      }`}
    >
      {/* Header */}
      <div className="desk-panel-header flex h-9 shrink-0 items-center justify-between px-3">
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
          <span className="truncate" title={teacherName}>
            {teacherName}
          </span>
          <HelpButton title="Professor de Contrabaixo ao Vivo">
            <p>
              O professor acompanha sua afinação, os acertos e erros no braço e a música aberta agora. Peça uma
              análise, a explicação de uma escala ou um novo groove para praticar.
            </p>
            <h3>Falar em vez de escrever</h3>
            <p>
              Toque no microfone, fale por até 2 minutos e envie. A música pausa e a captura do baixo espera você
              terminar.
            </p>
            <p>
              {speechDestination
                ? `O áudio é enviado para: ${speechDestination}, que o transforma em texto. O app não guarda a gravação.`
                : 'O provedor configurado agora não recebe áudio. OpenRouter, Gemini e OpenAI recebem.'}
            </p>
          </HelpButton>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenProfile}
            title="Escolher professor e editar perfil"
            aria-label="Escolher professor e editar perfil"
            className="desk-btn p-1"
          >
            <UserRound className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleAutoSpeak}
            title={config.autoSpeak ? 'Leitura automática ativada' : 'Ativar leitura automática'}
            className="desk-btn p-1"
            style={config.autoSpeak ? { color: 'var(--accent)', borderColor: 'var(--accent)' } : undefined}
          >
            {isSpeaking ? <Volume2 className="h-3.5 w-3.5 animate-pulse" /> : config.autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 desk-muted" />}
          </button>

          <button
            type="button"
            onClick={() => setMessages([])}
            title="Limpar conversa"
            className="desk-btn p-1 desk-muted"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowConfig((v) => !v)}
            title="Configurar modelo e chave API"
            className={`desk-btn p-1 ${showConfig ? 'desk-btn-soft-accent' : ''}`}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Recolher conversa com o professor"
            className="desk-btn p-1 desk-muted"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Professor em cena, com o modelo em uso e o contexto que ele acompanha */}
      <div className="flex shrink-0 items-start gap-3 border-b desk-border-subtle p-2.5">
        <button
          type="button"
          onClick={onOpenProfile}
          title="Trocar a aparência do professor"
          aria-label="Trocar a aparência do professor"
          className="shrink-0 overflow-hidden rounded-xl"
        >
          <TeacherAvatar
            id={profile.teacherAvatar || DEFAULT_TEACHER_AVATAR}
            mood={mood}
            className="h-28 w-28"
          />
        </button>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center text-[11px] desk-muted">
            <span className="truncate">
              {configured ? (
                <>
                  <span
                    className="mr-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                  >
                    ATIVO
                  </span>
                  <span className="font-mono">
                    {PROVIDER_NAMES[config.provider].split(' ')[0]} · {config.model}
                  </span>
                </>
              ) : (
                <span style={{ color: 'var(--warning)' }} className="font-medium">
                  Configure uma chave API ou proxy local para conversar
                </span>
              )}
            </span>
          </div>
          <div className="flex flex-wrap gap-1 text-[10.5px]">
            <span className="desk-card-muted px-2 py-0.5">{tuning.shortLabel}</span>
            <span
              className="desk-card-muted px-2 py-0.5 truncate max-w-[165px]"
              style={{ color: 'var(--accent)' }}
            >
              {telemetry.songTitle}
            </span>
            {telemetry.currentNoteLabel && (
              <span className="desk-card-muted px-2 py-0.5 font-mono">
                Alvo: {telemetry.currentNoteLabel.split(' ')[0]}
              </span>
            )}
            <span className="desk-card-muted px-2 py-0.5 font-mono desk-muted">
              {telemetry.accuracy}% ({telemetry.hits}/{telemetry.hits + telemetry.mistakes})
            </span>
          </div>
        </div>
      </div>

      {/* Collapsible Config Panel */}
      {showConfig && (
        <div className="max-h-[62%] overflow-y-auto border-b desk-border p-2.5">
          <AIConfigPanel
            config={config}
            onConfigUpdated={(next) => {
              setConfig(next);
              onConfigChanged?.(next);
              setErrorMsg(null);
            }}
            onClose={() => setShowConfig(false)}
          />
        </div>
      )}

      {/* Scrollable Chat Feed */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.length === 0 ? (
          <div className="space-y-3 pt-1">
            {!profile.story && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="desk-btn-soft-accent flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs font-semibold"
              >
                <UserRound className="h-3.5 w-3.5 shrink-0" />
                <span>Conte sua história {toTeacher(teacherName)}</span>
              </button>
            )}
            <div className="space-y-1.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider desk-dim">
                Sugestões rápidas
              </span>
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(q)}
                  className="desk-btn flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>{q}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className="max-w-[94%] rounded-lg border px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap"
                style={
                  msg.role === 'user'
                    ? {
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-text)',
                        borderColor: 'transparent',
                      }
                    : {
                        backgroundColor: 'var(--surface-2)',
                        color: 'var(--text)',
                        borderColor: 'var(--border)',
                      }
                }
              >
                {msg.spoken && (
                  <Mic aria-label="Mensagem falada" className="mr-1.5 inline-block h-3 w-3 align-[-1px] opacity-80" />
                )}
                {msg.content}

                {msg.role === 'assistant' && (
                  <div className="mt-2 pt-1.5 border-t desk-border-subtle flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => speakText(msg.content)}
                      className="desk-btn inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px]"
                    >
                      <Volume2 className="h-3 w-3" />
                      Ouvir
                    </button>
                  </div>
                )}
              </div>

              {msg.remembered && msg.remembered.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenProfile}
                  title="Ver ou apagar no seu perfil"
                  className="desk-card-muted desk-hover mt-1.5 flex max-w-[94%] items-start gap-1.5 px-2.5 py-1.5 text-left text-[11px] desk-muted"
                >
                  <UserRound className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>Anotado no seu perfil: {msg.remembered.join('; ')}</span>
                </button>
              )}

              {findYouTubeVideoIds(msg.content).map((videoId) => (
                <button
                  key={videoId}
                  type="button"
                  onClick={() => onOpenVideo(videoId)}
                  className="desk-card desk-hover mt-1.5 flex max-w-[94%] items-center gap-2 p-1.5 pr-3 text-left text-xs font-medium"
                >
                  <img
                    src={getYouTubeThumbnailUrl(videoId)}
                    alt=""
                    className="h-9 w-16 shrink-0 rounded object-cover"
                  />
                  <SquarePlay className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>Assistir no app</span>
                </button>
              ))}

              {msg.exercises && msg.exercises.length > 0 && (
                <div className="mt-1.5 w-[94%] space-y-1.5">
                  {msg.exercises.map((ex) => (
                    <div key={ex.id} className="desk-card p-2.5 space-y-2">
                      <div>
                        <span
                          className="text-[9.5px] font-semibold uppercase tracking-wider"
                          style={{ color: 'var(--accent)' }}
                        >
                          {ex.kind === 'cifra' ? 'Cifra Gerada' : 'Tablatura Gerada'}
                        </span>
                        <h4 className="text-xs font-semibold">{ex.title}</h4>
                        <p className="font-mono text-[10.5px] desk-muted">
                          {ex.song.notes.length} notas · {ex.song.bpm} BPM
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadExercise(ex.song, 'simulator')}
                          className="desk-btn flex items-center justify-center gap-1 py-1 text-[11px] font-medium"
                        >
                          <Guitar className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                          Simulador
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadExercise(ex.song, 'minigame')}
                          className="desk-btn-primary flex items-center justify-center gap-1 py-1 text-[11px] font-semibold"
                        >
                          <Gamepad2 className="h-3 w-3" />
                          Minigame
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--accent)' }}>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Analisando e preparando resposta...</span>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {errorMsg && (
        <div
          className="mx-2.5 mb-2 rounded-md border px-2.5 py-1.5 text-[11px]"
          style={{
            backgroundColor: 'var(--danger-soft)',
            borderColor: 'var(--danger)',
            color: 'var(--danger)',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Composer */}
      {voice.phase !== 'idle' ? (
        <VoiceBar
          phase={voice.phase}
          recorder={voice.recorder}
          destination={speechDestination ?? ''}
          onSend={() => void voice.send()}
          onCancel={() => {
            voice.cancel();
            setErrorMsg(null);
          }}
          onChooseDevice={voice.chooseDevice}
        />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="flex items-end gap-1.5 border-t desk-border p-2.5"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            placeholder={`Pergunte ${toTeacher(teacherName)}...`}
            className="desk-input flex-1 resize-none px-2.5 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={startVoice}
            onKeyDown={(e) => e.stopPropagation()}
            disabled={loading}
            className="desk-btn flex h-9 w-9 shrink-0 items-center justify-center disabled:opacity-40"
            title="Falar com o professor"
            aria-label="Falar com o professor"
          >
            <Mic className="h-4 w-4" />
          </button>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="desk-btn-accent flex h-9 w-9 shrink-0 items-center justify-center disabled:opacity-40"
            title="Enviar mensagem"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      )}
    </aside>
  );

  return (
    <>
      <div className="hidden lg:flex h-full shrink-0">{renderSidebar(false)}</div>
      <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
        <div className="fixed inset-0 bg-black/50" onClick={onClose} />
        <div className="relative z-10 h-full max-w-[92vw]">{renderSidebar(true)}</div>
      </div>
    </>
  );
};
