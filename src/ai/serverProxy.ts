import {
  AIError,
  AIProviderId,
  callAI,
  ChatMessage,
  OPENROUTER_DEFAULT_MODEL,
  SERVER_ACCESS_TOKEN_HEADER,
  SERVER_DEFAULT_MODEL_TOKEN,
} from './aiClient';
import { SPEECH_DESTINATION, transcribeAudio } from './speechToText';

/**
 * Lógica do intermediário de IA que roda no servidor (Cloudflare Pages Function
 * em functions/api/ai.ts). A chave do provedor fica só no ambiente do servidor
 * (variável secreta AI_API_KEY) e nunca chega ao navegador.
 *
 * Mantida em src/ para ser testada com Vitest sem depender do runtime da Cloudflare.
 */
export interface AIProxyEnv {
  /** Provedor real chamado pelo servidor: openrouter (padrão), gemini, openai, anthropic, minimax. */
  AI_PROVIDER?: string;
  /** Chave secreta do provedor. Cadastrar como "Secret" no painel da Cloudflare. */
  AI_API_KEY?: string;
  /** Modelo padrão usado pelo servidor. */
  AI_MODEL?: string;
  /** "true" permite que o front escolha o modelo; senão o servidor usa sempre AI_MODEL. */
  AI_ALLOW_CLIENT_MODEL?: string;
  /** Teto de tokens do texto por chamada (padrão 1400). No OpenRouter soma-se a folga do raciocínio. */
  AI_MAX_TOKENS?: string;
  /** Código de acesso opcional. Se definido, o front precisa enviar o mesmo valor. */
  BASSLAB_ACCESS_TOKEN?: string;
}

const UPSTREAM_PROVIDERS: AIProviderId[] = ['openrouter', 'gemini', 'openai', 'anthropic', 'minimax'];
const MAX_MESSAGES = 40;
const MAX_TOTAL_CHARS = 60_000;
const MAX_SYSTEM_CHARS = 20_000;
/** O app envia até 2 min em WAV de 16 kHz (3,9 MB). */
const MAX_AUDIO_BYTES = 5_000_000;

type FetchFn = typeof fetch;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function resolveUpstream(env: AIProxyEnv): { provider: AIProviderId; model: string } | null {
  const provider = (env.AI_PROVIDER?.trim().toLowerCase() || 'openrouter') as AIProviderId;
  if (!UPSTREAM_PROVIDERS.includes(provider)) return null;
  if (!env.AI_API_KEY?.trim()) return null;
  return { provider, model: env.AI_MODEL?.trim() || OPENROUTER_DEFAULT_MODEL };
}

/** Comparação em tempo constante para não vazar o token por tempo de resposta. */
function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function checkAccess(request: Request, env: AIProxyEnv): Response | null {
  const expected = env.BASSLAB_ACCESS_TOKEN?.trim();
  if (!expected) return null;
  const sent = request.headers.get(SERVER_ACCESS_TOKEN_HEADER)?.trim() ?? '';
  if (!safeEqual(sent, expected)) {
    return json({ error: { message: 'Código de acesso do servidor inválido.' } }, 401);
  }
  return null;
}

/** GET /api/ai: informa se o servidor está configurado e qual modelo usa. Não expõe a chave. */
export function handleAIProxyInfo(request: Request, env: AIProxyEnv): Response {
  const denied = checkAccess(request, env);
  if (denied) return denied;
  const upstream = resolveUpstream(env);
  if (!upstream) {
    return json({ error: { message: 'IA do servidor não configurada (AI_PROVIDER/AI_API_KEY).' } }, 503);
  }
  return json({
    provider: upstream.provider,
    model: upstream.model,
    clientModelAllowed: env.AI_ALLOW_CLIENT_MODEL === 'true',
  });
}

interface ProxyRequestBody {
  model?: unknown;
  system?: unknown;
  messages?: unknown;
  temperature?: unknown;
  maxTokens?: unknown;
}

function parseMessages(raw: unknown): ChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) return null;
  const out: ChatMessage[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null;
    out.push({ role, content });
  }
  return out;
}

/** POST /api/ai: recebe a conversa do front e chama o provedor com a chave do servidor. */
export async function handleAIProxyRequest(
  request: Request,
  env: AIProxyEnv,
  fetchImpl: FetchFn = fetch
): Promise<Response> {
  const denied = checkAccess(request, env);
  if (denied) return denied;

  const upstream = resolveUpstream(env);
  if (!upstream) {
    return json({ error: { message: 'IA do servidor não configurada (AI_PROVIDER/AI_API_KEY).' } }, 503);
  }

  let body: ProxyRequestBody;
  try {
    body = (await request.json()) as ProxyRequestBody;
  } catch {
    return json({ error: { message: 'Corpo da requisição inválido (JSON esperado).' } }, 400);
  }

  const messages = parseMessages(body.messages);
  if (!messages) {
    return json({ error: { message: `Mensagens inválidas (1 a ${MAX_MESSAGES}, papéis user/assistant).` } }, 400);
  }
  const system = typeof body.system === 'string' ? body.system : '';
  if (system.length > MAX_SYSTEM_CHARS) {
    return json({ error: { message: 'Prompt de sistema grande demais.' } }, 413);
  }
  const totalChars = messages.reduce((n, m) => n + m.content.length, 0);
  if (totalChars > MAX_TOTAL_CHARS) {
    return json({ error: { message: 'Conversa grande demais. Limpe o histórico e tente de novo.' } }, 413);
  }

  const clientModel = typeof body.model === 'string' ? body.model.trim() : '';
  const model =
    env.AI_ALLOW_CLIENT_MODEL === 'true' && clientModel && clientModel !== SERVER_DEFAULT_MODEL_TOKEN
      ? clientModel
      : upstream.model;

  const ceiling = Math.max(1, Number(env.AI_MAX_TOKENS) || 1400);
  const requested = typeof body.maxTokens === 'number' ? body.maxTokens : ceiling;
  const maxTokens = Math.min(Math.max(1, Math.floor(requested)), ceiling);
  const temperature =
    typeof body.temperature === 'number' ? Math.min(Math.max(body.temperature, 0), 1.5) : undefined;

  try {
    const text = await callAI(
      { provider: upstream.provider, model, apiKey: env.AI_API_KEY ?? '', baseUrl: '' },
      system,
      messages,
      { temperature, maxTokens },
      fetchImpl
    );
    return json({ text, model });
  } catch (err) {
    return upstreamError(err);
  }
}

/** POST /api/transcribe: recebe um WAV e devolve o texto falado, com a chave do servidor. */
export async function handleTranscribeRequest(
  request: Request,
  env: AIProxyEnv,
  fetchImpl: FetchFn = fetch
): Promise<Response> {
  const denied = checkAccess(request, env);
  if (denied) return denied;

  const upstream = resolveUpstream(env);
  if (!upstream) {
    return json({ error: { message: 'IA do servidor não configurada (AI_PROVIDER/AI_API_KEY).' } }, 503);
  }
  if (!SPEECH_DESTINATION[upstream.provider]) {
    return json({ error: { message: `O provedor do servidor (${upstream.provider}) não transcreve áudio.` } }, 501);
  }
  if (Number(request.headers.get('Content-Length')) > MAX_AUDIO_BYTES) {
    return json({ error: { message: 'Áudio grande demais.' } }, 413);
  }
  const wav = await request.arrayBuffer();
  if (wav.byteLength > MAX_AUDIO_BYTES) {
    return json({ error: { message: 'Áudio grande demais.' } }, 413);
  }
  if (new TextDecoder().decode(wav.slice(0, 4)) !== 'RIFF') {
    return json({ error: { message: 'Áudio inválido (WAV esperado).' } }, 400);
  }

  try {
    const text = await transcribeAudio({ ...upstream, apiKey: env.AI_API_KEY ?? '' }, wav, fetchImpl);
    return json({ text });
  } catch (err) {
    return upstreamError(err);
  }
}

function upstreamError(err: unknown): Response {
  const status = err instanceof AIError && err.status ? err.status : 502;
  // 401/403 do provedor significam chave do SERVIDOR errada; não confundir com o código de acesso.
  const mapped = status === 401 || status === 403 ? 502 : status;
  const message = err instanceof Error ? err.message : 'Falha ao chamar o provedor de IA.';
  return json({ error: { message } }, mapped);
}
