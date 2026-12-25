import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AI_PROVIDERS,
  AIConfigState,
  AIProviderId,
  getMaskedKeySuffix,
  KEYLESS_PROVIDERS,
  listProviderModels,
  PROVIDER_HINTS,
  PROVIDER_KEY_LINKS,
  PROVIDER_NAMES,
  saveAIConfig,
  SUGGESTED_MODELS,
  testAIConnection,
} from '../ai/aiClient';
import { ChatGPTAccountBox } from './ChatGPTAccountBox';

interface AIConfigPanelProps {
  config: AIConfigState;
  onConfigUpdated: (next: AIConfigState) => void;
  onClose?: () => void;
}

export const AIConfigPanel: React.FC<AIConfigPanelProps> = ({
  config,
  onConfigUpdated,
  onClose,
}) => {
  const [provider, setProvider] = useState<AIProviderId>(config.provider);
  const [model, setModel] = useState<string>(config.model);
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [baseUrl, setBaseUrl] = useState<string>(config.baseUrl);
  const [dailyLimit, setDailyLimit] = useState<string>(
    config.dailyLimit === null ? '' : String(config.dailyLimit)
  );
  const [autoSpeak, setAutoSpeak] = useState<boolean>(config.autoSpeak);
  const [models, setModels] = useState<string[]>([]);
  const [busyAction, setBusyAction] = useState<'models' | 'save' | 'test' | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: 'ok' | 'error' } | null>(null);

  const sameProviderAsSaved = provider === config.provider;
  const savedKeySuffix = sameProviderAsSaved ? getMaskedKeySuffix(config.apiKey) : null;
  const keyLink = PROVIDER_KEY_LINKS[provider];

  const resolvedKeyForAction = (): string => {
    if (provider === 'chatgpt') return '';
    const typed = apiKeyInput.trim();
    if (typed) return typed;
    if (sameProviderAsSaved) return config.apiKey;
    return '';
  };

  const handleFetchModels = async () => {
    setBusyAction('models');
    setFeedback(null);
    try {
      const list = await listProviderModels({
        provider,
        apiKey: resolvedKeyForAction(),
        baseUrl,
      });
      setModels(list);
      setFeedback({
        type: 'ok',
        text: `${list.length} modelo(s) carregado(s). Escolha no campo "Modelo" acima.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao buscar modelos.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSave = () => {
    setBusyAction('save');
    setFeedback(null);
    try {
      if (!model.trim()) throw new Error('Escolha ou digite um modelo.');
      const effectiveKey = resolvedKeyForAction();
      if (!KEYLESS_PROVIDERS.includes(provider) && !effectiveKey) {
        throw new Error(`Cole a chave da API do ${PROVIDER_NAMES[provider]}.`);
      }
      if (provider === 'custom' && !baseUrl.trim()) {
        throw new Error('Informe a URL Base do proxy local / Ollama.');
      }

      const next = saveAIConfig({
        provider,
        model: model.trim(),
        apiKey: effectiveKey,
        baseUrl: baseUrl.trim(),
        dailyLimit: dailyLimit.trim() === '' ? null : Math.max(1, Number(dailyLimit) || 50),
        autoSpeak,
      });
      onConfigUpdated(next);
      setApiKeyInput('');
      setFeedback({ type: 'ok', text: 'Configuração de IA salva neste navegador.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar configuração.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTest = async () => {
    setBusyAction('test');
    setFeedback(null);
    try {
      const reply = await testAIConnection({
        provider,
        model: model.trim(),
        apiKey: resolvedKeyForAction(),
        baseUrl: baseUrl.trim(),
      });
      setFeedback({
        type: 'ok',
        text: `Conexão funcionando (${PROVIDER_NAMES[provider]} • ${model.trim()}). Resposta: "${reply}"`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao testar conexão.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="desk-card p-4 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b desk-border pb-2.5">
        <div>
          <h3 className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            Provedor e Modelo de IA
          </h3>
          <p className="text-[11px] desk-muted mt-0.5">
            Servidor BassLab (chave protegida), login do ChatGPT, OpenRouter, Gemini, OpenAI, Claude, MiniMax ou Proxy Local/Ollama. Chaves próprias ficam salvas apenas neste navegador.
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="desk-btn px-2.5 py-1 text-xs desk-muted"
          >
            Ocultar
          </button>
        )}
      </div>

      {/* Row 1: Provider & Model + Fetch Models */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5">
          <label htmlFor="ai-provider" className="block text-[11px] font-medium desk-muted mb-1">
            Provedor
          </label>
          <select
            id="ai-provider"
            value={provider}
            onChange={(e) => {
              const p = e.target.value as AIProviderId;
              setProvider(p);
              setModel(p === config.provider ? config.model : SUGGESTED_MODELS[p]);
              setModels([]);
              setFeedback(null);
            }}
            className="desk-input w-full px-2.5 py-1.5 text-xs"
          >
            {AI_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_NAMES[p]}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] desk-muted leading-snug">{PROVIDER_HINTS[provider]}</p>
        </div>

        <div className="md:col-span-7">
          <label htmlFor="ai-model" className="block text-[11px] font-medium desk-muted mb-1">
            Modelo
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="ai-model"
              type="text"
              list="basslab-ai-models"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Ex.: google/gemini-2.5-flash ou claude-sonnet-5-6"
              className="desk-input flex-1 min-w-[10rem] px-2.5 py-1.5 font-mono text-xs"
            />
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleFetchModels()}
              className="desk-btn flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 shrink-0"
            >
              {busyAction === 'models' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              )}
              Buscar modelos
            </button>
          </div>
          <datalist id="basslab-ai-models">
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          {models.length > 0 && (
            <p className="mt-1 text-[11px]" style={{ color: 'var(--success)' }}>
              {models.length} modelos disponíveis para autocompletar no campo acima.
            </p>
          )}
        </div>
      </div>

      {/* Custom Endpoint Row when provider === 'custom' */}
      {provider === 'custom' && (
        <div className="desk-card-muted p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ai-baseurl" className="text-[11px] font-medium">
              URL Base (OpenAI-compatível: Ollama, LM Studio ou outro servidor local)
            </label>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setBaseUrl('http://localhost:11434/v1')}
                className="desk-btn px-2 py-0.5 font-medium"
                style={{ color: 'var(--accent)' }}
              >
                Ollama (:11434)
              </button>
              <button
                type="button"
                onClick={() => setBaseUrl('http://localhost:1234/v1')}
                className="desk-btn px-2 py-0.5 font-medium"
                style={{ color: 'var(--accent)' }}
              >
                LM Studio (:1234)
              </button>
              <button
                type="button"
                onClick={() => setBaseUrl('http://localhost:8317/v1')}
                className="desk-btn px-2 py-0.5 font-medium"
                style={{ color: 'var(--accent)' }}
              >
                Proxy Local (:8317)
              </button>
            </div>
          </div>
          <input
            id="ai-baseurl"
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="http://localhost:11434/v1"
            className="desk-input w-full px-2.5 py-1.5 font-mono text-xs"
          />
        </div>
      )}

      {/* Row 2: API Key & Daily Limit */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {provider === 'chatgpt' ? (
          <div className="md:col-span-8">
            <span className="block text-[11px] font-medium desk-muted mb-1">Conta do ChatGPT</span>
            <ChatGPTAccountBox />
          </div>
        ) : (
        <div className="md:col-span-8">
          <label htmlFor="ai-key" className="block text-[11px] font-medium desk-muted mb-1">
            {provider === 'server'
              ? 'Código de acesso do servidor (se você definiu um)'
              : `Chave da API ${provider === 'custom' ? '(opcional para local)' : ''}`}{' '}
            {savedKeySuffix && (
              <span className="font-mono" style={{ color: 'var(--success)' }}>
                (salva: {savedKeySuffix})
              </span>
            )}
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 desk-dim" />
            <input
              id="ai-key"
              type="password"
              autoComplete="off"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                savedKeySuffix
                  ? 'Deixe em branco para manter a chave salva'
                  : provider === 'server'
                    ? 'Deixe em branco se o servidor não exigir código'
                    : provider === 'custom'
                    ? 'Opcional se o servidor local não exigir token'
                    : 'Cole aqui a sua API key'
              }
              className="desk-input w-full pl-8 pr-3 py-1.5 font-mono text-xs"
            />
          </div>
          {keyLink && (
            <p className="mt-1 text-[11px] desk-muted">
              Onde pegar:{' '}
              <a
                href={keyLink.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                {keyLink.label}
                <ExternalLink className="h-3 w-3" />
              </a>
            </p>
          )}
        </div>
        )}

        <div className="md:col-span-4">
          <label htmlFor="ai-limit" className="block text-[11px] font-medium desk-muted mb-1">
            Limite de usos por dia
          </label>
          <input
            id="ai-limit"
            type="number"
            min={1}
            value={dailyLimit}
            onChange={(e) => setDailyLimit(e.target.value)}
            placeholder="Ex.: 80"
            className="desk-input w-full px-2.5 py-1.5 font-mono text-xs"
          />
          <p className="mt-1 text-[11px] desk-muted">
            Usos hoje: {config.usageCount}
            {config.dailyLimit ? ` / ${config.dailyLimit}` : ' (ilimitado)'}
          </p>
        </div>
      </div>

      {/* Auto-speak TTS option */}
      <label className="desk-card-muted flex items-center gap-2 px-3 py-2 text-xs cursor-pointer">
        <input
          type="checkbox"
          checked={autoSpeak}
          onChange={(e) => setAutoSpeak(e.target.checked)}
          style={{ accentColor: 'var(--accent)' }}
        />
        <span>Ler automaticamente em voz alta (pt-BR) as respostas do Professor IA</span>
      </label>

      {feedback && (
        <div
          className="flex items-start gap-2 rounded-md border p-2.5 text-xs"
          style={
            feedback.type === 'ok'
              ? {
                  backgroundColor: 'var(--success-soft)',
                  borderColor: 'var(--success)',
                  color: 'var(--success)',
                }
              : {
                  backgroundColor: 'var(--danger-soft)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }
          }
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Save & Test Buttons */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleSave}
          className="desk-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {busyAction === 'save' ? 'Salvando…' : 'Salvar Configuração'}
        </button>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() => void handleTest()}
          className="desk-btn flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium disabled:opacity-50"
        >
          {busyAction === 'test' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {busyAction === 'test' ? 'Testando…' : 'Testar Conexão'}
        </button>
      </div>
    </div>
  );
};
