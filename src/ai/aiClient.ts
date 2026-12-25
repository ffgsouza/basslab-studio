export type AIProviderId =
  | 'server'
  | 'chatgpt'
  | 'gemini'
  | 'openrouter'
  | 'openai'
  | 'anthropic'
  | 'minimax'
  | 'custom';

export const AI_PROVIDERS: AIProviderId[] = [
  'server',
  'chatgpt',
  'gemini',
  'openrouter',
  'openai',
  'anthropic',
  'minimax',
  'custom',
];

export const PROVIDER_NAMES: Record<AIProviderId, string> = {
  server: 'Servidor BassLab (chave protegida no Cloudflare)',
  chatgpt: 'ChatGPT / Codex (login da conta, no PC)',
  gemini: 'Google Gemini (AI Studio)',
  openrouter: 'OpenRouter (Claude, GPT, Gemini, Grátis)',
  openai: 'OpenAI (ChatGPT API)',
  anthropic: 'Anthropic (Claude API)',
  minimax: 'MiniMax',
  custom: 'Proxy Local / Ollama (OpenAI-compatível)',
};

/** Provedores que não exigem chave de API digitada no app. */
export const KEYLESS_PROVIDERS: AIProviderId[] = ['server', 'chatgpt', 'custom'];

/** Valor de modelo que pede ao servidor o modelo padrão dele (AI_MODEL). */
export const SERVER_DEFAULT_MODEL_TOKEN = 'padrao-do-servidor';
/** Cabeçalho com o código de acesso opcional do servidor (BASSLAB_ACCESS_TOKEN). */
export const SERVER_ACCESS_TOKEN_HEADER = 'X-BassLab-Token';

export const SUGGESTED_MODELS: Record<AIProviderId, string> = {
  server: SERVER_DEFAULT_MODEL_TOKEN,
  chatgpt: SERVER_DEFAULT_MODEL_TOKEN,
  gemini: 'gemini-2.5-flash',
  openrouter: 'google/gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-5-6',
  minimax: 'MiniMax-M2.5',
  custom: 'llama3.2',
};

export const PROVIDER_KEY_LINKS: Record<AIProviderId, { url: string; label: string } | null> = {
  server: null,
  chatgpt: null,
  gemini: { url: 'https://aistudio.google.com/apikey', label: 'Google AI Studio › Get API key' },
  openrouter: { url: 'https://openrouter.ai/settings/keys', label: 'OpenRouter › Settings › Keys' },
  openai: { url: 'https://platform.openai.com/api-keys', label: 'OpenAI Platform › API Keys' },
  anthropic: { url: 'https://console.anthropic.com/settings/keys', label: 'Anthropic Console › API Keys' },
  minimax: { url: 'https://platform.minimax.io', label: 'MiniMax Platform › API Keys' },
  custom: null,
};

export const PROVIDER_HINTS: Record<AIProviderId, string> = {
  server:
    'A chave fica guardada no servidor (Cloudflare Pages) e não passa pelo navegador. Só funciona no endereço do Cloudflare, não no GitHub Pages.',
  chatgpt:
    'Usa o seu plano Plus ou Pro do ChatGPT (o mesmo do Codex), sem chave de API. Funciona só no app aberto pelo seu PC.',
  gemini:
    'Funciona direto no tablet e no PC, com a cota da chave do AI Studio. O Google não permite usar a assinatura Google AI Pro/Ultra em outros apps.',
  openrouter:
    'Acesso unificado a centenas de modelos (Claude, GPT-4o, Gemini, DeepSeek e modelos ":free").',
  openai: 'Uso direto com sua chave de API da OpenAI (GPT-4o, GPT-4o-mini, o3-mini).',
  anthropic:
    'A Anthropic não permite login do Claude em outros apps. Quem assina Max, Ultra ou Team tem créditos mensais de API: vincule a organização em claude.ai › Settings › Billing e crie uma chave nela.',
  minimax: 'Modelos MiniMax (ex.: MiniMax-M2.5) via endpoint compatível.',
  custom:
    'Para usar Ollama, LM Studio ou outro servidor compatível com a API da OpenAI no PC.',
};

export interface AIConfigState {
  provider: AIProviderId;
  model: string;
  apiKey: string;
  baseUrl: string;
  dailyLimit: number | null;
  autoSpeak: boolean;
  usageDate: string;
  usageCount: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const STORAGE_KEY = 'basslab.ai.config.v1';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Padrão para quem ainda não configurou: o servidor BassLab (chave guardada no Cloudflare)
 * quando o app roda na raiz do domínio; no GitHub Pages (/basslab-studio/) não existe a
 * função /api/ai, então lá continua OpenRouter.
 */
function defaultProvider(): AIProviderId {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return base === '/' ? 'server' : 'openrouter';
}

const DEFAULT_PROVIDER = defaultProvider();

const DEFAULT_CONFIG: AIConfigState = {
  provider: DEFAULT_PROVIDER,
  model: SUGGESTED_MODELS[DEFAULT_PROVIDER],
  apiKey: '',
  baseUrl: 'http://localhost:11434/v1',
  dailyLimit: 80,
  autoSpeak: false,
  usageDate: todayIsoDate(),
  usageCount: 0,
};

export function loadAIConfig(): AIConfigState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG, usageDate: todayIsoDate() };
    const parsed = JSON.parse(raw) as Partial<AIConfigState>;
    const today = todayIsoDate();
    const sameDay = parsed.usageDate === today;
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      usageDate: today,
      usageCount: sameDay ? parsed.usageCount ?? 0 : 0,
    };
  } catch {
    return { ...DEFAULT_CONFIG, usageDate: todayIsoDate() };
  }
}

export function saveAIConfig(patch: Partial<AIConfigState>): AIConfigState {
  const current = loadAIConfig();
  const next: AIConfigState = {
    ...current,
    ...patch,
    model: (patch.model ?? current.model).trim(),
    apiKey: patch.apiKey !== undefined ? patch.apiKey.trim() : current.apiKey,
    baseUrl: (patch.baseUrl ?? current.baseUrl).trim(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function getMaskedKeySuffix(apiKey: string): string | null {
  const trimmed = apiKey.trim();
  if (!trimmed) return null;
  return trimmed.length <= 4 ? '••••' : `…${trimmed.slice(-4)}`;
}

export function isAIConfigured(cfg: AIConfigState): boolean {
  if (!cfg.model.trim()) return false;
  if (cfg.provider === 'server' || cfg.provider === 'chatgpt') return true;
  if (cfg.provider === 'custom') return Boolean(cfg.baseUrl.trim());
  return Boolean(cfg.apiKey.trim());
}

export function checkAndRecordDailyUsage(cfg: AIConfigState): AIConfigState {
  const today = todayIsoDate();
  const countToday = cfg.usageDate === today ? cfg.usageCount : 0;
  if (cfg.dailyLimit !== null && countToday >= cfg.dailyLimit) {
    throw new AIError(
      `Limite diário configurado (${cfg.dailyLimit} interações) atingido. Você pode ajustar em Configurar IA.`
    );
  }
  return saveAIConfig({
    usageDate: today,
    usageCount: countToday + 1,
  });
}

export class AIError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
  }
}

type FetchFn = typeof fetch;

/** URL do intermediário /api/ai respeitando o base do Vite. Seguro fora do Vite (Pages Function). */
function serverProxyUrl(): string {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  return `${base.endsWith('/') ? base : `${base}/`}api/ai`;
}

function serverHeaders(accessToken: string, withJson: boolean): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) headers['Content-Type'] = 'application/json';
  if (accessToken.trim()) headers[SERVER_ACCESS_TOKEN_HEADER] = accessToken.trim();
  return headers;
}

async function serverFetch(fetchImpl: FetchFn, init: RequestInit): Promise<Response> {
  try {
    return await fetchImpl(serverProxyUrl(), init);
  } catch {
    throw new AIError('Não foi possível falar com o servidor BassLab. Verifique a conexão.');
  }
}

function serverUnavailable(res: Response): void {
  // GitHub Pages e o `npm run dev` não têm a função /api/ai: respondem 404/405 ou HTML.
  const type = res.headers.get('Content-Type') ?? '';
  if (res.status === 404 || res.status === 405 || (res.ok && !type.includes('application/json'))) {
    throw new AIError(
      'IA do servidor indisponível neste endereço. Ela só existe no site publicado no Cloudflare Pages; aqui use outro provedor com sua própria chave.',
      res.status
    );
  }
}

/** Rotas de local/chatgptPlugin.ts, que só existem no app rodando no PC (npm run local). */
async function chatgptFetch(fetchImpl: FetchFn, path: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetchImpl(`/api/chatgpt/${path}`, init);
  } catch {
    throw new AIError('O BassLab local não respondeu. Confira se o npm run local continua aberto.');
  }
  // Sites publicados respondem HTML ou 404 sem JSON nesse caminho.
  if (!(res.headers.get('Content-Type') ?? '').includes('application/json')) {
    throw new AIError(
      'O login do ChatGPT só funciona no app aberto pelo seu computador. Na pasta do projeto, rode npm run local.',
      404
    );
  }
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new AIError(json?.error?.message ?? `ChatGPT respondeu HTTP ${res.status}.`, res.status);
  }
  return res;
}

export interface ChatGPTStatus {
  connected: boolean;
  email: string | null;
  canReconnect: boolean;
}

/** null quando este endereço não oferece o login local. */
export async function getChatGPTStatus(fetchImpl: FetchFn = fetch): Promise<ChatGPTStatus | null> {
  try {
    return await (await chatgptFetch(fetchImpl, 'status')).json();
  } catch {
    return null;
  }
}

/** Retorna false se a OpenAI não confirmou o encerramento da sessão. */
export async function logoutChatGPT(fetchImpl: FetchFn = fetch): Promise<boolean> {
  const res = await chatgptFetch(fetchImpl, 'logout', { method: 'POST' });
  return Boolean((await res.json()).revoked);
}

async function parseErrorResponse(res: Response, provider: AIProviderId): Promise<never> {
  if (provider === 'server') {
    let detail = '';
    try {
      const json = await res.json();
      detail = json?.error?.message ?? '';
    } catch {
      // corpo não-JSON: mantém vazio
    }
    if (res.status === 401) {
      throw new AIError('Código de acesso do servidor recusado. Confira o campo "Código de acesso".', 401);
    }
    throw new AIError(detail || `Servidor BassLab respondeu HTTP ${res.status}.`, res.status);
  }

  let detail: string;
  try {
    const json = await res.json();
    detail =
      json?.error?.message ??
      json?.message ??
      json?.base_resp?.status_msg ??
      JSON.stringify(json).slice(0, 220);
  } catch {
    detail = await res.text().catch(() => '');
  }

  if (res.status === 401 || res.status === 403) {
    throw new AIError(`Chave recusada pelo ${PROVIDER_NAMES[provider]}. Confira sua chave na configuração.`, res.status);
  }
  if (res.status === 429) {
    throw new AIError(`Limite de uso / cota atingida no ${PROVIDER_NAMES[provider]}. Tente outro modelo ou aguarde.`, res.status);
  }
  if (res.status === 404) {
    throw new AIError(`Modelo não encontrado no ${PROVIDER_NAMES[provider]}. Clique em "Buscar modelos" e escolha outro.`, res.status);
  }
  throw new AIError(`${PROVIDER_NAMES[provider]} respondeu HTTP ${res.status}: ${detail}`.trim(), res.status);
}

function anthropicHeaders(apiKey: string): Record<string, string> {
  return {
    'x-api-key': apiKey.trim(),
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
}

/** Modelos Claude atuais raciocinam antes de responder, e isso conta em max_tokens. */
const ANTHROPIC_THINKING_HEADROOM = 4096;

export async function listProviderModels(
  cfg: Pick<AIConfigState, 'provider' | 'apiKey' | 'baseUrl'>,
  fetchImpl: FetchFn = fetch
): Promise<string[]> {
  if (cfg.provider === 'server') {
    const res = await serverFetch(fetchImpl, { headers: serverHeaders(cfg.apiKey, false) });
    serverUnavailable(res);
    if (!res.ok) return parseErrorResponse(res, 'server');
    const json = await res.json();
    const list = [SERVER_DEFAULT_MODEL_TOKEN];
    if (json?.clientModelAllowed && typeof json?.model === 'string') list.push(json.model);
    return list;
  }

  if (cfg.provider === 'chatgpt') {
    const json = await (await chatgptFetch(fetchImpl, 'models')).json();
    return [SERVER_DEFAULT_MODEL_TOKEN, ...(json.models ?? [])];
  }

  if (cfg.provider === 'gemini') {
    if (!cfg.apiKey.trim()) {
      throw new AIError('Cole a chave do Google Gemini para listar os modelos disponíveis.');
    }
    const res = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': cfg.apiKey.trim() },
    });
    if (!res.ok) return parseErrorResponse(res, 'gemini');
    const json = await res.json();
    return (json.models ?? [])
      .filter((m: { supportedGenerationMethods?: string[] }) =>
        m.supportedGenerationMethods?.includes('generateContent')
      )
      .map((m: { name: string }) => m.name.replace(/^models\//, ''))
      .sort();
  }

  if (cfg.provider === 'openrouter') {
    const res = await fetchImpl('https://openrouter.ai/api/v1/models');
    if (!res.ok) return parseErrorResponse(res, 'openrouter');
    const json = await res.json();
    return (json.data ?? []).map((m: { id: string }) => m.id).sort();
  }

  if (cfg.provider === 'openai') {
    if (!cfg.apiKey.trim()) {
      throw new AIError('Cole a chave da OpenAI para listar os modelos da sua conta.');
    }
    const res = await fetchImpl('https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${cfg.apiKey.trim()}` },
    });
    if (!res.ok) return parseErrorResponse(res, 'openai');
    const json = await res.json();
    return (json.data ?? [])
      .map((m: { id: string }) => m.id)
      .filter((id: string) => /^(gpt|o1|o3|o4|chatgpt)/i.test(id))
      .sort();
  }

  if (cfg.provider === 'custom') {
    const base = cfg.baseUrl.trim().replace(/\/+$/, '');
    if (!base) throw new AIError('Informe a URL Base do proxy ou servidor local (ex.: http://localhost:11434/v1).');
    const headers: Record<string, string> = {};
    if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
    const res = await fetchImpl(`${base}/models`, { headers });
    if (!res.ok) return parseErrorResponse(res, 'custom');
    const json = await res.json();
    return (json.data ?? []).map((m: { id: string }) => m.id).sort();
  }

  if (cfg.provider === 'anthropic') {
    if (!cfg.apiKey.trim()) {
      throw new AIError('Cole a chave da Anthropic para listar os modelos da sua conta.');
    }
    const res = await fetchImpl('https://api.anthropic.com/v1/models?limit=100', {
      headers: anthropicHeaders(cfg.apiKey),
    });
    if (!res.ok) return parseErrorResponse(res, 'anthropic');
    const json = await res.json();
    return (json.data ?? []).map((m: { id: string }) => m.id);
  }

  return ['MiniMax-M2.5', 'MiniMax-M2.7', 'MiniMax-M2.7-highspeed'];
}

export interface CallAIOptions {
  temperature?: number;
  maxTokens?: number;
}

export async function callAI(
  cfg: Pick<AIConfigState, 'provider' | 'model' | 'apiKey' | 'baseUrl'>,
  systemPrompt: string,
  messages: ChatMessage[],
  options: CallAIOptions = {},
  fetchImpl: FetchFn = fetch
): Promise<string> {
  const model = cfg.model.trim();
  if (!model) throw new AIError('Escolha ou digite um modelo antes de enviar.');
  if (!KEYLESS_PROVIDERS.includes(cfg.provider) && !cfg.apiKey.trim()) {
    throw new AIError(`Cole a chave da API do ${PROVIDER_NAMES[cfg.provider]} na configuração.`);
  }

  const temperature = options.temperature ?? 0.45;
  const maxTokens = options.maxTokens ?? 1400;

  if (cfg.provider === 'server') {
    const res = await serverFetch(fetchImpl, {
      method: 'POST',
      headers: serverHeaders(cfg.apiKey, true),
      body: JSON.stringify({ model, system: systemPrompt, messages, temperature, maxTokens }),
    });
    serverUnavailable(res);
    if (!res.ok) return parseErrorResponse(res, 'server');
    const json = await res.json();
    const text: string = json?.text ?? '';
    if (!text) throw new AIError('O servidor BassLab retornou uma resposta vazia.');
    return text;
  }

  if (cfg.provider === 'chatgpt') {
    const res = await chatgptFetch(fetchImpl, 'respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, system: systemPrompt, messages }),
    });
    const text: string = (await res.json())?.text ?? '';
    if (!text) throw new AIError('O ChatGPT retornou uma resposta vazia.');
    return text;
  }

  if (cfg.provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey.trim(),
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
        },
      }),
    });
    if (!res.ok) return parseErrorResponse(res, 'gemini');
    const json = await res.json();
    const text = (json?.candidates?.[0]?.content?.parts ?? [])
      .map((p: { text?: string }) => p.text ?? '')
      .join('');
    if (!text) {
      throw new AIError('O Google Gemini retornou uma resposta vazia.');
    }
    return text;
  }

  if (cfg.provider === 'anthropic') {
    const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...anthropicHeaders(cfg.apiKey),
      },
      // Sem temperature: os modelos atuais respondem 400 quando ela é enviada.
      body: JSON.stringify({
        model,
        max_tokens: maxTokens + ANTHROPIC_THINKING_HEADROOM,
        system: systemPrompt,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
      }),
    });
    if (!res.ok) return parseErrorResponse(res, 'anthropic');
    const json = await res.json();
    const text = (json?.content ?? [])
      .filter((c: { type?: string }) => c.type === 'text')
      .map((c: { text?: string }) => c.text ?? '')
      .join('');
    if (!text) throw new AIError('A Anthropic retornou uma resposta vazia.');
    return text;
  }

  // OpenRouter, OpenAI, MiniMax & Custom OpenAI-compatible endpoint
  let endpoint = 'https://openrouter.ai/api/v1/chat/completions';
  if (cfg.provider === 'openai') endpoint = 'https://api.openai.com/v1/chat/completions';
  else if (cfg.provider === 'minimax') endpoint = 'https://api.minimax.io/v1/chat/completions';
  else if (cfg.provider === 'custom') {
    const base = cfg.baseUrl.trim().replace(/\/+$/, '');
    if (!base) throw new AIError('Informe a URL Base do servidor/proxy local.');
    endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (cfg.apiKey.trim()) {
    headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  }
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://ffgsouza.github.io';
    headers['X-Title'] = 'BassLab Studio';
  }

  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
  });
  if (!res.ok) return parseErrorResponse(res, cfg.provider);
  const json = await res.json();
  const text: string = json?.choices?.[0]?.message?.content ?? '';
  if (!text) throw new AIError(`${PROVIDER_NAMES[cfg.provider]} retornou uma resposta vazia.`);
  return text;
}

export async function testAIConnection(
  cfg: Pick<AIConfigState, 'provider' | 'model' | 'apiKey' | 'baseUrl'>,
  fetchImpl: FetchFn = fetch
): Promise<string> {
  const reply = await callAI(
    cfg,
    'Responda apenas com a palavra OK.',
    [{ role: 'user', content: 'Teste de conexão do BassLab Studio.' }],
    { temperature: 0, maxTokens: 20 },
    fetchImpl
  );
  return reply.trim().slice(0, 60);
}
