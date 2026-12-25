// @vitest-environment node
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChatGPTAccount } from '../chatgptAccount';
import { createChatGPTHandler } from '../chatgptPlugin';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const CLIENT = 'oaiapp_teste';

function idToken(claims: Record<string, unknown>): string {
  const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const data = `${part({ alg: 'RS256', kid: 'k1' })}.${part(claims)}`;
  return `${data}.${sign('sha256', Buffer.from(data), privateKey).toString('base64url')}`;
}

function sse(...events: unknown[]): Response {
  return new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''));
}

/** Simula auth.openai.com e api.openai.com conforme a documentação. */
class FakeOpenAI {
  nonce = '';
  audience = CLIENT;
  scope = 'openid resource.invoke chatgpt.tokens.use.direct';
  refreshes = 0;
  refreshError: string | null = null;
  forms: URLSearchParams[] = [];
  requests: { url: string; auth: string | null; body: Record<string, unknown> | null }[] = [];
  reply: () => Response = () =>
    sse(
      { type: 'response.output_text.delta', delta: 'Toque ' },
      { type: 'response.output_text.delta', delta: 'devagar' },
      { type: 'response.completed' }
    );

  fetch = (async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    if (url.endsWith('/.well-known/openid-configuration')) {
      return Response.json({ jwks_uri: 'https://auth/jwks', revocation_endpoint: 'https://auth/revoke' });
    }
    if (url === 'https://auth/jwks') {
      return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] });
    }
    if (url === 'https://auth/revoke') {
      this.forms.push(init.body as URLSearchParams);
      return new Response(null, { status: 200 });
    }
    if (url === 'https://auth.openai.com/api/accounts/oauth/token') {
      const form = init.body as URLSearchParams;
      this.forms.push(form);
      if (form.get('grant_type') === 'refresh_token') {
        if (this.refreshError) return Response.json({ error: this.refreshError }, { status: 400 });
        this.refreshes += 1;
        await new Promise((r) => setTimeout(r, 5));
        return Response.json({ access_token: `at-r${this.refreshes}`, refresh_token: `rt-r${this.refreshes}`, expires_in: 3600 });
      }
      return Response.json({
        access_token: 'at-1',
        refresh_token: 'rt-1',
        expires_in: 3600,
        scope: this.scope,
        id_token: idToken({
          iss: 'https://auth.openai.com',
          aud: this.audience,
          nonce: this.nonce,
          exp: Date.now() / 1000 + 3600,
          email: 'baixista@example.com',
        }),
      });
    }
    this.requests.push({
      url,
      auth: new Headers(init.headers).get('Authorization'),
      body: init.body ? JSON.parse(init.body as string) : null,
    });
    if (url === 'https://api.openai.com/v1/models') {
      return Response.json({
        models: [
          { slug: 'interno', visibility: 'hide' },
          { slug: 'gpt-lista', visibility: 'list' },
        ],
      });
    }
    return this.reply();
  }) as unknown as typeof fetch;
}

let dir: string;
let file: string;
let clock: number;
let openai: FakeOpenAI;
let account: ChatGPTAccount;
let server: Server;
let base: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'basslab-'));
  file = join(dir, 'conta', 'chatgpt.json');
  clock = Date.now();
  openai = new FakeOpenAI();
  account = new ChatGPTAccount(file, openai.fetch, () => clock);
  const handler = createChatGPTHandler(account);
  server = createServer((req, res) => void handler(req, res, () => res.writeHead(204).end()));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  await rm(dir, { recursive: true, force: true });
});

async function startLogin(path = '/api/chatgpt/login'): Promise<URLSearchParams> {
  const res = await fetch(base + path, { redirect: 'manual' });
  expect(res.status).toBe(302);
  const params = new URL(res.headers.get('Location') ?? '').searchParams;
  openai.nonce = params.get('nonce') ?? '';
  return params;
}

async function login(): Promise<URLSearchParams> {
  const params = await startLogin();
  const res = await fetch(`${base}/auth/callback?code=c1&client_id=${CLIENT}&state=${params.get('state')}`);
  expect(res.status).toBe(200);
  return params;
}

function post(path: string, body: unknown, headers: Record<string, string> = { Origin: base }) {
  return fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

const CHAT = { system: 'Professor', messages: [{ role: 'user', content: 'Oi' }] };

describe('Login do ChatGPT no app local', () => {
  it('registra o app com PKCE e guarda a sessão só em arquivo restrito', async () => {
    const params = await login();
    expect(params.get('client_id')).toBe('dynamic_agent_client');
    expect(params.get('redirect_uri')).toBe(`${base}/auth/callback`);
    expect(params.get('ext_agent_host_id')).toMatch(/^urn:uuid:/);
    const verifier = openai.forms[0].get('code_verifier') ?? '';
    expect(createHash('sha256').update(verifier).digest('base64url')).toBe(params.get('code_challenge'));

    const status = await (await fetch(`${base}/api/chatgpt/status`)).text();
    expect(JSON.parse(status)).toEqual({ connected: true, email: 'baixista@example.com', canReconnect: true });
    expect(status).not.toContain('at-1');
    expect(await readFile(file, 'utf8')).toContain('rt-1');
    if (process.platform !== 'win32') expect((await stat(file)).mode & 0o777).toBe(0o600);
  });

  it('recusa state desconhecido, reutilizado, audiência errada e falta da permissão do plano', async () => {
    expect((await fetch(`${base}/auth/callback?code=c&client_id=x&state=falso`)).status).toBe(400);

    openai.audience = 'outro-app';
    let state = (await startLogin()).get('state');
    const url = `${base}/auth/callback?code=c&client_id=${CLIENT}&state=${state}`;
    expect((await fetch(url)).status).toBe(502);
    expect((await fetch(url)).status).toBe(400);

    openai.audience = CLIENT;
    openai.scope = 'openid profile email';
    state = (await startLogin()).get('state');
    expect((await fetch(`${base}/auth/callback?code=c&client_id=${CLIENT}&state=${state}`)).status).toBe(403);
    expect((await account.status()).connected).toBe(false);
  });

  it('envia a conversa no formato aceito pelo plano e usa o primeiro modelo da conta', async () => {
    await login();
    const res = await post('/api/chatgpt/respond', { ...CHAT, model: 'padrao-do-servidor' });
    expect(await res.json()).toEqual({ text: 'Toque devagar', model: 'gpt-lista' });
    expect(openai.requests.at(-1)).toEqual({
      url: 'https://api.openai.com/v1/responses',
      auth: 'Bearer at-1',
      body: {
        model: 'gpt-lista',
        instructions: 'Professor',
        input: [{ role: 'user', content: 'Oi' }],
        store: false,
        stream: true,
      },
    });
  });

  it('não aceita resposta cortada nem limite do plano como sucesso', async () => {
    await login();
    openai.reply = () => sse({ type: 'response.output_text.delta', delta: 'meia' });
    expect((await post('/api/chatgpt/respond', { ...CHAT, model: 'm' })).status).toBe(502);

    openai.reply = () =>
      sse({ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } });
    const res = await post('/api/chatgpt/respond', { ...CHAT, model: 'm' });
    expect((await res.json()).error.message).toMatch(/Limite do plano/);
  });

  it('renova uma vez só para chamadas simultâneas e guarda o token novo', async () => {
    await login();
    clock += 3600_000;
    await Promise.all([1, 2, 3].map(() => post('/api/chatgpt/respond', { ...CHAT, model: 'm' })));
    expect(openai.refreshes).toBe(1);
    expect(openai.requests.map((r) => r.auth)).toEqual(Array(3).fill('Bearer at-r1'));
    expect(await readFile(file, 'utf8')).toContain('rt-r1');
  });

  it('mantém a sessão em falha temporária e encerra quando o token foi invalidado', async () => {
    await login();
    clock += 3600_000;
    openai.refreshError = 'server_error';
    expect((await post('/api/chatgpt/respond', CHAT)).status).toBe(503);
    expect((await account.status()).connected).toBe(true);
    openai.refreshError = 'invalid_grant';
    expect((await post('/api/chatgpt/respond', CHAT)).status).toBe(401);
    expect(await account.status()).toMatchObject({ connected: false, canReconnect: true });
  });

  it('sai revogando o token e reaproveita o registro no próximo login', async () => {
    await login();
    const res = await post('/api/chatgpt/logout', {});
    expect(await res.json()).toEqual({ revoked: true });
    expect(openai.forms.at(-1)?.get('token')).toBe('rt-1');
    expect(await readFile(file, 'utf8')).not.toContain('rt-1');
    expect((await startLogin()).get('client_id')).toBe(CLIENT);
    expect((await startLogin('/api/chatgpt/login?outra-conta')).get('client_id')).toBe('dynamic_agent_client');
  });

  it('bloqueia outros sites e DNS rebinding', async () => {
    await login();
    expect((await post('/api/chatgpt/respond', CHAT, { Origin: 'https://malicioso.example' })).status).toBe(403);
    expect((await post('/api/chatgpt/respond', CHAT, {})).status).toBe(403);
    const status = await new Promise<number | undefined>((resolve, reject) => {
      request(`${base}/api/chatgpt/status`, { headers: { Host: 'malicioso.example' } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      })
        .on('error', reject)
        .end();
    });
    expect(status).toBe(403);
    expect(openai.requests).toHaveLength(0);
  });
});
