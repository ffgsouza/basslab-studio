/**
 * Login "Continue with ChatGPT" (plano Plus/Pro, o mesmo usado pelo Codex) para o BassLab
 * rodando no computador do próprio usuário. Fluxo oficial da OpenAI para apps abertos/locais:
 * https://developers.openai.com/siwc/token-sharing-open-source
 *
 * Os termos exigem runtime e tokens sob controle só do usuário. Por isso este código roda
 * apenas no Node local (npm run local) e nunca no Worker do Cloudflare nem no navegador.
 */
import {
  createHash,
  createPublicKey,
  type JsonWebKey,
  randomBytes,
  randomUUID,
  verify,
} from 'node:crypto';
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ChatMessage } from '../src/ai/aiClient';

const ISSUER = 'https://auth.openai.com';
const AUTHORIZE_URL = `${ISSUER}/api/accounts/authorize`;
const TOKEN_URL = `${ISSUER}/api/accounts/oauth/token`;
const DISCOVERY_URL = `${ISSUER}/.well-known/openid-configuration`;
const API_BASE = 'https://api.openai.com/v1';
const REGISTRATION_CLIENT_ID = 'dynamic_agent_client';
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const SCOPES = `openid profile email offline_access resource.invoke ${PLAN_SCOPE}`;
const LOGIN_TTL_MS = 10 * 60_000;
const REFRESH_MARGIN_MS = 60_000;

/** Erros de renovação que invalidam a sessão de vez. Os demais são temporários. */
const TERMINAL_REFRESH_ERRORS = new Set([
  'invalid_grant',
  'invalid_refresh_token',
  'token_expired',
  'refresh_token_expired',
  'refresh_token_invalidated',
  'refresh_token_reused',
]);

const PLAN_ERRORS: Record<string, string> = {
  subscription_sharing_user_not_eligible:
    'Esta conta ou workspace do ChatGPT não permite usar o plano em outros apps.',
  subscription_sharing_usage_limit_exceeded:
    'Limite do plano do ChatGPT para este app atingido. Veja em https://chatgpt.com/settings/usage.',
  subscription_sharing_usage_unavailable:
    'A OpenAI não conseguiu consultar o uso do plano agora. Tente de novo em alguns minutos.',
  subscription_sharing_unsupported_capability:
    'O modelo escolhido não aceita este pedido pelo plano do ChatGPT. Escolha outro modelo.',
};

interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

interface StoredAccount {
  /** Identificador estável e opaco desta máquina, exigido pela OpenAI. Não é credencial. */
  hostId: string;
  /** Client ID emitido no primeiro login. Reutilizado nos próximos. */
  clientId?: string;
  email?: string;
  tokens?: StoredTokens;
}

interface PendingLogin {
  verifier: string;
  nonce: string;
  clientId: string;
  redirectUri: string;
  createdAt: number;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  scope?: string;
}

export interface AccountStatus {
  connected: boolean;
  email: string | null;
  /** Há um registro anterior, então dá para reconectar a mesma conta ou escolher outra. */
  canReconnect: boolean;
}

export class ChatGPTError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

const SIGN_IN_AGAIN = 'Sessão do ChatGPT encerrada. Entre de novo em Config. IA.';

function base64url(bytes: Buffer): string {
  return bytes.toString('base64url');
}

function hasPlanScope(scope: string | undefined): boolean {
  return (scope ?? '').split(/\s+/).includes(PLAN_SCOPE);
}

function errorCode(body: unknown): string {
  const error = (body as { error?: unknown } | null)?.error;
  if (typeof error === 'string') return error;
  const code = (error as { code?: unknown } | null | undefined)?.code;
  return typeof code === 'string' ? code : '';
}

function planError(code: string, status: number): ChatGPTError {
  return new ChatGPTError(
    PLAN_ERRORS[code] ?? `O ChatGPT recusou o pedido (${code || `HTTP ${status}`}).`,
    status
  );
}

export class ChatGPTAccount {
  private readonly pending = new Map<string, PendingLogin>();
  private refreshing: Promise<string> | null = null;

  constructor(
    private readonly file: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly now: () => number = Date.now
  ) {}

  async status(): Promise<AccountStatus> {
    const saved = await this.load();
    return {
      connected: Boolean(saved.tokens),
      email: saved.email ?? null,
      canReconnect: Boolean(saved.clientId),
    };
  }

  /** Monta a URL de autorização. `otherAccount` faz um registro novo, para trocar de conta. */
  async startLogin(redirectUri: string, otherAccount = false): Promise<string> {
    const saved = await this.load();
    await this.save(saved); // garante que o hostId fique gravado antes do primeiro login
    const knownClient = otherAccount ? undefined : saved.clientId;

    for (const [state, login] of this.pending) {
      if (this.now() - login.createdAt > LOGIN_TTL_MS) this.pending.delete(state);
    }

    const state = base64url(randomBytes(32));
    const login: PendingLogin = {
      verifier: base64url(randomBytes(48)),
      nonce: base64url(randomBytes(32)),
      clientId: knownClient ?? REGISTRATION_CLIENT_ID,
      redirectUri,
      createdAt: this.now(),
    };
    this.pending.set(state, login);

    const params = new URLSearchParams({
      client_id: login.clientId,
      ext_agent_host_id: saved.hostId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: SCOPES,
      resource: API_BASE,
      state,
      nonce: login.nonce,
      code_challenge_method: 'S256',
      code_challenge: base64url(createHash('sha256').update(login.verifier).digest()),
    });
    if (!knownClient) params.set('agent_name_hint', 'BassLab Studio');
    else if (saved.email) params.set('login_hint', saved.email);
    return `${AUTHORIZE_URL}?${params}`;
  }

  async finishLogin(query: URLSearchParams): Promise<void> {
    const state = query.get('state') ?? '';
    const login = this.pending.get(state);
    this.pending.delete(state);
    if (!login || this.now() - login.createdAt > LOGIN_TTL_MS) {
      throw new ChatGPTError('Login expirado ou desconhecido. Comece de novo pelo BassLab.', 400);
    }
    if (query.get('error')) {
      throw new ChatGPTError(
        query.get('error') === 'access_denied'
          ? 'Autorização cancelada no ChatGPT.'
          : 'O ChatGPT não concluiu a autorização.',
        400
      );
    }
    const code = query.get('code');
    const isRegistration = login.clientId === REGISTRATION_CLIENT_ID;
    const clientId = query.get('client_id') || (isRegistration ? '' : login.clientId);
    if (!code || !clientId || (!isRegistration && clientId !== login.clientId)) {
      throw new ChatGPTError('Resposta de login incompleta do ChatGPT.', 400);
    }

    const { ok, body } = await this.postToken({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      code_verifier: login.verifier,
      redirect_uri: login.redirectUri,
      resource: API_BASE,
    });
    if (!ok || !body.access_token || !body.refresh_token || !body.id_token) {
      throw new ChatGPTError('A OpenAI não aceitou o código de login. Tente entrar de novo.', 502);
    }
    const claims = await this.verifyIdToken(body.id_token, clientId, login.nonce);
    if (!hasPlanScope(body.scope ?? query.get('scope') ?? undefined)) {
      throw new ChatGPTError(
        'O login funcionou, mas a permissão "Use your ChatGPT plan" não foi concedida. Entre de novo e aceite essa permissão.',
        403
      );
    }

    const saved = await this.load();
    await this.save({
      hostId: saved.hostId,
      clientId,
      email: typeof claims.email === 'string' ? claims.email : undefined,
      tokens: this.toTokens(body, body.refresh_token),
    });
  }

  /** Encerra a sessão. Retorna false se a OpenAI não confirmou a revogação. */
  async logout(): Promise<boolean> {
    await this.refreshing?.catch(() => undefined);
    const saved = await this.load();
    if (!saved.tokens || !saved.clientId) return true;
    let revoked = false;
    try {
      const { revocation_endpoint: endpoint } = await this.discovery();
      const res = await this.fetchImpl(endpoint, {
        method: 'POST',
        body: new URLSearchParams({
          token: saved.tokens.refreshToken,
          token_type_hint: 'refresh_token',
          client_id: saved.clientId,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      revoked = res.ok;
    } catch {
      // Sem rede: apaga localmente e avisa que a revogação não foi confirmada.
    }
    await this.save({ ...saved, tokens: undefined });
    return revoked;
  }

  async listModels(): Promise<string[]> {
    const res = await this.callApi('/models', { method: 'GET' });
    const body = (await res.json()) as { models?: { slug?: string; visibility?: string }[] };
    return (body.models ?? [])
      .filter((m) => m.visibility === 'list' && m.slug)
      .map((m) => m.slug as string);
  }

  /** Envia a conversa. Sem `model`, usa o primeiro da lista da conta. */
  async respond(
    model: string | null,
    instructions: string,
    messages: ChatMessage[]
  ): Promise<{ text: string; model: string }> {
    const chosen = model ?? (await this.listModels())[0];
    if (!chosen) throw new ChatGPTError('Nenhum modelo disponível nesta conta do ChatGPT.', 502);
    // O uso pelo plano exige store:false e stream:true e recusa temperature e max_output_tokens.
    const res = await this.callApi('/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: chosen,
        instructions,
        input: messages.map((m) => ({ role: m.role, content: m.content })),
        store: false,
        stream: true,
      }),
    });
    return { text: await readResponseStream(res), model: chosen };
  }

  private async callApi(path: string, init: RequestInit): Promise<Response> {
    const token = await this.accessToken();
    const res = await this.fetchImpl(`${API_BASE}${path}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(180_000),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw planError(errorCode(body), res.status);
    }
    return res;
  }

  private async accessToken(): Promise<string> {
    // O refresh token muda a cada uso: chamadas simultâneas compartilham a mesma renovação.
    if (this.refreshing) return this.refreshing;
    const saved = await this.load();
    if (!saved.tokens || !saved.clientId) {
      throw new ChatGPTError('Entre com sua conta do ChatGPT em Config. IA.', 401);
    }
    if (saved.tokens.expiresAt - REFRESH_MARGIN_MS > this.now()) return saved.tokens.accessToken;
    this.refreshing ??= this.refresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async refresh(): Promise<string> {
    const saved = await this.load();
    if (!saved.tokens || !saved.clientId) throw new ChatGPTError(SIGN_IN_AGAIN, 401);
    const { ok, status, body } = await this.postToken({
      grant_type: 'refresh_token',
      client_id: saved.clientId,
      refresh_token: saved.tokens.refreshToken,
      resource: API_BASE,
    });
    if (!ok || !body.access_token) {
      if (TERMINAL_REFRESH_ERRORS.has(errorCode(body))) {
        await this.save({ ...saved, tokens: undefined });
        throw new ChatGPTError(SIGN_IN_AGAIN, 401);
      }
      throw new ChatGPTError(`Não foi possível renovar a sessão do ChatGPT (HTTP ${status}).`, 503);
    }
    const tokens = this.toTokens(body, body.refresh_token ?? saved.tokens.refreshToken);
    await this.save({ ...saved, tokens });
    return tokens.accessToken;
  }

  private toTokens(body: TokenResponse, refreshToken: string): StoredTokens {
    return {
      accessToken: body.access_token as string,
      refreshToken,
      expiresAt: this.now() + (body.expires_in ?? 3600) * 1000,
    };
  }

  private async postToken(
    form: Record<string, string>
  ): Promise<{ ok: boolean; status: number; body: TokenResponse }> {
    const res = await this.fetchImpl(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(30_000),
    });
    const body = ((await res.json().catch(() => null)) ?? {}) as TokenResponse;
    return { ok: res.ok, status: res.status, body };
  }

  private async discovery(): Promise<{ jwks_uri: string; revocation_endpoint: string }> {
    const res = await this.fetchImpl(DISCOVERY_URL, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new ChatGPTError('Servidor de login da OpenAI indisponível.', 502);
    return (await res.json()) as { jwks_uri: string; revocation_endpoint: string };
  }

  private async verifyIdToken(
    idToken: string,
    clientId: string,
    nonce: string
  ): Promise<Record<string, unknown>> {
    const invalid = new ChatGPTError('Identidade devolvida pelo ChatGPT não pôde ser validada.', 502);
    const [head, payload, signature] = idToken.split('.');
    if (!head || !payload || !signature) throw invalid;
    const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    const header = decode(head) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' && header.alg !== 'ES256') throw invalid;

    const { jwks_uri: jwksUri } = await this.discovery();
    const res = await this.fetchImpl(jwksUri, { signal: AbortSignal.timeout(15_000) });
    const { keys = [] } = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk || jwk.kty !== (header.alg === 'RS256' ? 'RSA' : 'EC')) throw invalid;
    const signed = verify(
      'sha256',
      Buffer.from(`${head}.${payload}`),
      { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url')
    );

    const claims = decode(payload) as Record<string, unknown>;
    const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const valid =
      signed &&
      claims.iss === ISSUER &&
      audience.includes(clientId) &&
      claims.nonce === nonce &&
      typeof claims.exp === 'number' &&
      claims.exp * 1000 > this.now();
    if (!valid) throw invalid;
    return claims;
  }

  private async load(): Promise<StoredAccount> {
    let raw: string;
    try {
      raw = await readFile(this.file, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      return { hostId: `urn:uuid:${randomUUID()}` };
    }
    return JSON.parse(raw) as StoredAccount;
  }

  private async save(account: StoredAccount): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true, mode: 0o700 });
    const temp = `${this.file}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(account, null, 2), { mode: 0o600 });
    await rename(temp, this.file);
    await chmod(this.file, 0o600);
  }
}

interface StreamEvent {
  type?: string;
  delta?: string;
  code?: string;
  error?: { code?: string };
  response?: { error?: { code?: string } };
}

/** Lê o stream SSE da Responses API. Só `response.completed` significa sucesso. */
async function readResponseStream(res: Response): Promise<string> {
  if (!res.body) throw new ChatGPTError('Resposta vazia do ChatGPT.', 502);
  let text = '';
  let buffer = '';
  const decoder = new TextDecoder();
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() + '\n' : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (!data || data === '[DONE]') continue;
      const event = JSON.parse(data) as StreamEvent;
      if (event.type === 'response.output_text.delta') text += event.delta ?? '';
      if (event.type === 'response.completed') {
        await reader.cancel();
        if (!text) throw new ChatGPTError('O ChatGPT retornou uma resposta vazia.', 502);
        return text;
      }
      if (event.type === 'response.failed' || event.type === 'error') {
        await reader.cancel();
        throw planError(event.response?.error?.code ?? event.error?.code ?? event.code ?? '', 502);
      }
      if (event.type === 'response.incomplete') {
        await reader.cancel();
        throw new ChatGPTError('O ChatGPT interrompeu a resposta antes do fim. Tente de novo.', 502);
      }
    }
    if (done) throw new ChatGPTError('A conexão com o ChatGPT caiu no meio da resposta.', 502);
  }
}
