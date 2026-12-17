import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Gamepad2,
  Guitar,
  Loader2,
  PanelRightClose,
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

interface AgentSidebarProps {
  isOpen: boolean;
  width: number;
  onClose: () => void;
  openConfigSignal: number;
  tuning: BassTuning;
  telemetry: PracticeTelemetry;
  onLoadExercise: (song: PlayableSong, destination: 'simulator' | 'minigame') => void;
  onConfigChanged?: (cfg: AIConfigState) => void;
}

interface UIMessage extends ChatMessage {
  id: string;
  exercises?: GeneratedBassExercise[];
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
  width,
  onClose,
  openConfigSignal,
  tuning,
  telemetry,
  onLoadExercise,
  onConfigChanged,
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
  const lastConfigSignalRef = useRef(openConfigSignal);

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

  if (!isOpen) return null;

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
      setErrorMsg('Configure primeiro o provedor, modelo e chave da API.');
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
      onConfigChanged?.(updatedUsageCfg);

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
    onConfigChanged?.(updated);
  };

  const panelBody = (
    <aside
      aria-label="Professor IA de Contrabaixo"
      className="flex h-full w-full flex-col border-l border-stone-800 bg-stone-950/95 text-stone-100"
    >
      {/* Compact Desktop Panel Header (.painel-topo) */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-stone-800 bg-stone-900/80 px-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
            <Bot className="h-3.5 w-3.5" />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-stone-300 truncate">
            Professor IA
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleAutoSpeak}
            title={config.autoSpeak ? 'Desativar voz automática' : 'Ativar voz automática (pt-BR)'}
            className={`flex h-6 w-6 items-center justify-center rounded border cursor-pointer ${
              config.autoSpeak
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-stone-700 bg-stone-900 text-stone-400 hover:text-stone-200'
            }`}
          >
            {config.autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeech}
              className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300 cursor-pointer"
            >
              Parar
            </button>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setMessages([]);
              }}
              title="Limpar conversa"
              className="flex h-6 w-6 items-center justify-center rounded border border-stone-700 bg-stone-900 text-stone-400 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowConfig((s) => !s)}
            title="Configurar provedor e modelo de IA"
            className={`flex h-6 w-6 items-center justify-center rounded border cursor-pointer ${
              showConfig
                ? 'border-amber-500 bg-amber-500 text-stone-950'
                : 'border-stone-700 bg-stone-900 text-stone-300 hover:bg-stone-800'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            title="Recolher painel do Professor IA"
            className="flex h-6 w-6 items-center justify-center rounded border border-stone-700 bg-stone-900 text-stone-400 hover:bg-stone-800 hover:text-white cursor-pointer"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Model Indicator Strip (.agente-modelo) */}
      <div className="flex items-center justify-between gap-2 border-b border-stone-800/80 bg-stone-900/40 px-3 py-1 text-[11px] text-stone-400">
        <span className="truncate">
          {configured ? (
            <>
              <span className="mr-1.5 inline-block rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                ATIVO
              </span>
              <span className="font-mono text-stone-200">
                {PROVIDER_NAMES[config.provider].split(' ')[0]} · {config.model}
              </span>
            </>
          ) : (
            <span className="text-amber-300 font-medium">
              Configure uma chave API ou proxy local para conversar
            </span>
          )}
        </span>
      </div>

      {/* Live Context Chips (.agente-ctx) */}
      <div className="flex flex-wrap gap-1 border-b border-stone-800/80 bg-stone-950 px-2.5 py-1.5 text-[10.5px]">
        <span className="rounded-full border border-stone-700 bg-stone-900 px-2 py-0.5 text-stone-300">
          {tuning.shortLabel}
        </span>
        <span className="rounded-full border border-stone-700 bg-stone-900 px-2 py-0.5 text-amber-300 truncate max-w-[165px]">
          {telemetry.songTitle}
        </span>
        {telemetry.currentNoteLabel && (
          <span className="rounded-full border border-stone-700 bg-stone-900 px-2 py-0.5 font-mono text-sky-300">
            Alvo: {telemetry.currentNoteLabel.split(' ')[0]}
          </span>
        )}
        {telemetry.detectedNote && (
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-emerald-300">
            Mic: {telemetry.detectedNote.split(' ')[0]}
          </span>
        )}
        <span className="rounded-full border border-stone-700 bg-stone-900 px-2 py-0.5 font-mono text-stone-400">
          {telemetry.accuracy}% ({telemetry.hits}/{telemetry.hits + telemetry.mistakes})
        </span>
      </div>

      {/* Collapsible Config Panel Inside Sidebar */}
      {showConfig && (
        <div className="max-h-[62%] overflow-y-auto border-b border-stone-800 bg-stone-900/60 p-2.5">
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
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 ? (
          <div className="space-y-3 pt-2">
            <div className="rounded-xl border border-stone-800 bg-stone-900/60 p-3 text-xs text-stone-300 leading-relaxed">
              <p className="font-bold text-amber-300 mb-1">Professor de Contrabaixo ao Vivo</p>
              <p className="text-stone-400">
                Estou acompanhando sua afinação, acertos/erros no braço e a música aberta agora. Peça uma
                análise, explicação de escala ou um novo groove para praticar!
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                Sugestões rápidas
              </span>
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(q)}
                  className="flex w-full items-center gap-2 rounded-xl border border-stone-800 bg-stone-900/70 px-2.5 py-2 text-left text-xs text-stone-200 hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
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
                className={`max-w-[94%] rounded-2xl px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-amber-500 text-stone-950 font-medium rounded-br-xs'
                    : 'border border-stone-800 bg-stone-900/90 text-stone-200 rounded-bl-xs'
                }`}
              >
                {msg.content}

                {msg.role === 'assistant' && (
                  <div className="mt-2 pt-1.5 border-t border-stone-800 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => speakText(msg.content)}
                      className="inline-flex items-center gap-1 rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 text-[10.5px] text-stone-300 hover:text-amber-300 cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" />
                      Ouvir
                    </button>
                  </div>
                )}
              </div>

              {msg.exercises && msg.exercises.length > 0 && (
                <div className="mt-2 w-[94%] space-y-1.5">
                  {msg.exercises.map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 space-y-2"
                    >
                      <div>
                        <span className="text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                          {ex.kind === 'cifra' ? 'Cifra Gerada' : 'Tablatura Gerada'}
                        </span>
                        <h4 className="text-xs font-bold text-stone-100">{ex.title}</h4>
                        <p className="font-mono text-[10.5px] text-stone-300">
                          {ex.song.notes.length} notas · {ex.song.bpm} BPM
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadExercise(ex.song, 'simulator')}
                          className="flex items-center justify-center gap-1 rounded-lg border border-stone-700 bg-stone-950 py-1.5 text-[11px] font-bold text-stone-100 hover:bg-stone-800 cursor-pointer"
                        >
                          <Guitar className="h-3 w-3 text-amber-400" />
                          Simulador
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadExercise(ex.song, 'minigame')}
                          className="flex items-center justify-center gap-1 rounded-lg bg-amber-500 py-1.5 text-[11px] font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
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
          <div className="flex items-center gap-2 text-xs text-amber-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Analisando e preparando resposta...</span>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {errorMsg && (
        <div className="mx-2.5 mb-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="border-t border-stone-800 bg-stone-900/60 p-2.5 flex items-end gap-1.5"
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
          placeholder="Pergunte ao Professor ou peça um groove..."
          className="flex-1 resize-none rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1.5 text-xs text-stone-100 outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          title="Enviar mensagem"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-stone-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );

  return (
    <>
      {/* Desktop docked right resizable sidebar */}
      <div
        className="hidden lg:flex h-full shrink-0"
        style={{ width: `${width}px` }}
      >
        {panelBody}
      </div>

      {/* Tablet / mobile slide-over right drawer */}
      <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          onClick={onClose}
          aria-hidden="true"
        />
        <div className="relative z-10 h-full w-full max-w-[410px] shadow-2xl">
          {panelBody}
        </div>
      </div>
    </>
  );
};
