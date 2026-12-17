import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Gamepad2,
  Guitar,
  Loader2,
  Send,
  Settings2,
  Sparkles,
  Trash2,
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
  GeneratedBassExercise,
  PracticeTelemetry,
  stripExerciseBlocksForSpeech,
} from '../ai/bassTeacher';
import { BassTuning, PlayableSong } from '../music/types';
import { AIConfigPanel } from './AIConfigPanel';

interface AITeacherViewProps {
  tuning: BassTuning;
  telemetry: PracticeTelemetry;
  onLoadExercise: (song: PlayableSong, destination: 'simulator' | 'minigame') => void;
}

interface UIMessage extends ChatMessage {
  id: string;
  exercises?: GeneratedBassExercise[];
}

const QUICK_PROMPTS = [
  'Analise meu desempenho atual e me dê dicas práticas para evoluir.',
  'Crie um groove cifrado de Worship/Pop em Sol para eu praticar agora.',
  'Crie um exercício de digitação e salto de cordas em tablatura ASCII.',
  'Explique as escalas, arpejos e notas mais importantes da música atual.',
  'Monte um plano de treino de 20 minutos para Bossa Nova e Samba no baixo.',
];

export const AITeacherView: React.FC<AITeacherViewProps> = ({
  tuning,
  telemetry,
  onLoadExercise,
}) => {
  const [config, setConfig] = useState<AIConfigState>(() => loadAIConfig());
  const configured = isAIConfigured(config);
  const [showConfig, setShowConfig] = useState<boolean>(() => !configured);
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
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
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    if (!isAIConfigured(config)) {
      setShowConfig(true);
      setErrorMsg('Configure primeiro o provedor, modelo e chave da API acima.');
      return;
    }

    setErrorMsg(null);
    const userMsg: UIMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const updatedUsageCfg = checkAndRecordDailyUsage(config);
      setConfig(updatedUsageCfg);

      const systemPrompt = buildBassTeacherSystemPrompt(telemetry);
      const apiMessages: ChatMessage[] = nextHistory.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const reply = await callAI(updatedUsageCfg, systemPrompt, apiMessages);
      const exercises = extractGeneratedExercises(reply, tuning);

      const assistantMsg: UIMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: reply,
        exercises,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (updatedUsageCfg.autoSpeak) {
        speakText(reply);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao consultar o Professor IA.');
    } finally {
      setLoading(false);
    }
  };

  const toggleAutoSpeak = () => {
    const nextVal = !config.autoSpeak;
    if (!nextVal) stopSpeech();
    const updated = saveAIConfig({ autoSpeak: nextVal });
    setConfig(updated);
  };

  return (
    <div className="space-y-4">
      {/* Top Professor Header */}
      <div className="rounded-2xl border border-stone-800 bg-stone-900/75 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
            <Bot className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-stone-100">Professor IA de Contrabaixo</h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                  configured
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                }`}
              >
                {configured
                  ? `${PROVIDER_NAMES[config.provider].split(' ')[0]} • ${config.model}`
                  : 'Não configurado'}
              </span>
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              Acompanha seu estudo em tempo real, tira dúvidas de teoria/técnica e cria novos grooves e
              tablaturas para o Simulador e Minigame.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleAutoSpeak}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
              config.autoSpeak
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-stone-700 bg-stone-950 text-stone-300 hover:bg-stone-800'
            }`}
          >
            {config.autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Voz Auto
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeech}
              className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300 cursor-pointer"
            >
              Parar Voz
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setMessages([]);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-300 hover:bg-stone-800 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar Chat
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowConfig((s) => !s)}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              showConfig
                ? 'border-amber-500 bg-amber-500 text-stone-950'
                : 'border-stone-700 bg-stone-800 text-stone-100 hover:bg-stone-700'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Configurar IA / Modelos
          </button>
        </div>
      </div>

      {/* Collapsible IgrejaLife-style AI Configuration */}
      {showConfig && (
        <AIConfigPanel
          config={config}
          onConfigUpdated={(next) => {
            setConfig(next);
            setErrorMsg(null);
          }}
          onClose={() => setShowConfig(false)}
        />
      )}

      {/* Live Student Telemetry Strip */}
      <div className="rounded-xl border border-stone-800 bg-stone-900/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-stone-300">
          <span className="font-semibold text-amber-400">Contexto ao Vivo:</span>
          <span>
            Baixo: <strong className="text-stone-100">{tuning.shortLabel}</strong>
          </span>
          <span>
            Estudo: <strong className="text-stone-100">{telemetry.songTitle}</strong>
          </span>
          {telemetry.currentNoteLabel && (
            <span>
              Alvo: <strong className="font-mono text-amber-300">{telemetry.currentNoteLabel}</strong>
            </span>
          )}
          {telemetry.detectedNote && (
            <span>
              Mic: <strong className="font-mono text-emerald-400">{telemetry.detectedNote}</strong>
            </span>
          )}
        </div>
        <span className="font-mono text-stone-400">
          Sessão: {telemetry.hits} acertos • {telemetry.mistakes} erros ({telemetry.accuracy}%)
        </span>
      </div>

      {/* Quick Academic Prompts */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => void sendPrompt(q)}
            className="flex items-center gap-1.5 rounded-xl border border-stone-800 bg-stone-900/80 px-3 py-1.5 text-xs text-stone-200 hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Sparkles className="h-3 w-3 text-amber-400 shrink-0" />
            <span>{q}</span>
          </button>
        ))}
      </div>

      {/* Chat Container */}
      <div className="rounded-2xl border border-stone-800 bg-stone-900/60 flex flex-col h-[460px]">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-2">
              <Bot className="h-10 w-10 text-amber-400/80" />
              <h3 className="text-sm font-bold text-stone-200">
                Pronto para sua aula personalizada de contrabaixo
              </h3>
              <p className="text-xs text-stone-400 leading-relaxed">
                Pergunte sobre digitação, escalas, ritmos brasileiros, teoria ou peça para criar uma
                progressão cifrada ou tablatura — ela já aparece pronta para tocar no Simulador e no Minigame.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-amber-500 text-stone-950 font-medium'
                      : 'border border-stone-800 bg-stone-950 text-stone-200'
                  }`}
                >
                  {msg.content}

                  {msg.role === 'assistant' && (
                    <div className="mt-2 pt-2 border-t border-stone-800/80 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => speakText(msg.content)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-700 bg-stone-900 px-2.5 py-1 text-[11px] text-stone-300 hover:text-amber-300 cursor-pointer"
                      >
                        <Volume2 className="h-3 w-3" />
                        Ouvir explicação
                      </button>
                    </div>
                  )}
                </div>

                {/* Executable Exercises Extracted from AI Reply */}
                {msg.exercises && msg.exercises.length > 0 && (
                  <div className="mt-2 w-full max-w-[92%] sm:max-w-[82%] space-y-2">
                    {msg.exercises.map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            Exercício Gerado ({ex.kind === 'cifra' ? 'Cifra' : 'Tablatura'})
                          </span>
                          <h4 className="text-sm font-bold text-stone-100">{ex.title}</h4>
                          <p className="text-[11px] text-stone-300 font-mono">
                            {ex.song.notes.length} notas • {ex.song.bpm} BPM • {tuning.shortLabel}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => onLoadExercise(ex.song, 'simulator')}
                            className="flex items-center gap-1.5 rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-xs font-bold text-stone-100 hover:bg-stone-800 cursor-pointer"
                          >
                            <Guitar className="h-3.5 w-3.5 text-amber-400" />
                            Estudar no Simulador
                          </button>
                          <button
                            type="button"
                            onClick={() => onLoadExercise(ex.song, 'minigame')}
                            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
                          >
                            <Gamepad2 className="h-3.5 w-3.5" />
                            Jogar no Minigame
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
            <div className="flex items-center gap-2 text-xs text-amber-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Professor IA analisando seu baixo e preparando a resposta...</span>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {errorMsg && (
          <div className="mx-4 mb-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="border-t border-stone-800 p-3 flex items-end gap-2 bg-stone-950/60 rounded-b-2xl"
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
            placeholder="Pergunte sobre teoria, técnica, ritmos ou peça um groove para treinar..."
            className="flex-1 resize-none rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-xs sm:text-sm text-stone-100 outline-none focus:border-amber-500"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-bold text-stone-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="h-4 w-4" />
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
};
