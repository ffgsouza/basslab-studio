import { describe, expect, it, vi } from 'vitest';
import { callAI, listProviderModels, OPENROUTER_REASONING_HEADROOM, SERVER_DEFAULT_MODEL_TOKEN } from '../aiClient';
import { AIProxyEnv, handleAIProxyInfo, handleAIProxyRequest } from '../serverProxy';

const ENV: AIProxyEnv = {
  AI_PROVIDER: 'openrouter',
  AI_API_KEY: 'sk-servidor-secreta',
  AI_MODEL: 'anthropic/claude-haiku-5.5',
};

function post(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://basslab.pages.dev/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function okUpstream(text = 'Resposta do servidor') {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 })
  );
}

describe('Intermediário de IA (Cloudflare Pages Function)', () => {
  it('chama o provedor com a chave do servidor e devolve só o texto', async () => {
    const upstream = okUpstream();
    const res = await handleAIProxyRequest(
      post({ model: SERVER_DEFAULT_MODEL_TOKEN, system: 'sys', messages: [{ role: 'user', content: 'Oi' }] }),
      ENV,
      upstream as unknown as typeof fetch
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.text).toBe('Resposta do servidor');
    expect(JSON.stringify(body)).not.toContain('sk-servidor-secreta');

    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(init.headers.Authorization).toBe('Bearer sk-servidor-secreta');
    expect(JSON.parse(init.body).model).toBe('anthropic/claude-haiku-5.5');
  });

  it('ignora o modelo do front, salvo se AI_ALLOW_CLIENT_MODEL=true', async () => {
    const msg = { model: 'openai/gpt-4o', messages: [{ role: 'user', content: 'x' }] };
    const locked = okUpstream();
    await handleAIProxyRequest(post(msg), ENV, locked as unknown as typeof fetch);
    expect(JSON.parse(locked.mock.calls[0][1].body).model).toBe('anthropic/claude-haiku-5.5');

    const open = okUpstream();
    await handleAIProxyRequest(post(msg), { ...ENV, AI_ALLOW_CLIENT_MODEL: 'true' }, open as unknown as typeof fetch);
    expect(JSON.parse(open.mock.calls[0][1].body).model).toBe('openai/gpt-4o');
  });

  it('limita max_tokens ao teto do servidor, mais a folga do raciocínio', async () => {
    const upstream = okUpstream();
    await handleAIProxyRequest(
      post({ messages: [{ role: 'user', content: 'x' }], maxTokens: 99999 }),
      { ...ENV, AI_MAX_TOKENS: '800' },
      upstream as unknown as typeof fetch
    );
    expect(JSON.parse(upstream.mock.calls[0][1].body).max_tokens).toBe(800 + OPENROUTER_REASONING_HEADROOM);
  });

  it('exige o código de acesso quando BASSLAB_ACCESS_TOKEN está definido', async () => {
    const env = { ...ENV, BASSLAB_ACCESS_TOKEN: 'grave123' };
    const upstream = okUpstream();
    const body = { messages: [{ role: 'user', content: 'x' }] };
    expect((await handleAIProxyRequest(post(body), env, upstream as unknown as typeof fetch)).status).toBe(401);
    expect(
      (await handleAIProxyRequest(post(body, { 'X-BassLab-Token': 'errado' }), env, upstream as unknown as typeof fetch))
        .status
    ).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
    const ok = await handleAIProxyRequest(
      post(body, { 'X-BassLab-Token': 'grave123' }),
      env,
      upstream as unknown as typeof fetch
    );
    expect(ok.status).toBe(200);
  });

  it('rejeita payload inválido e servidor sem chave', async () => {
    const upstream = okUpstream();
    const f = upstream as unknown as typeof fetch;
    expect((await handleAIProxyRequest(post({ messages: [] }), ENV, f)).status).toBe(400);
    expect((await handleAIProxyRequest(post({ messages: [{ role: 'system', content: 'x' }] }), ENV, f)).status).toBe(400);
    expect(
      (await handleAIProxyRequest(post({ messages: [{ role: 'user', content: 'x'.repeat(70_000) }] }), ENV, f)).status
    ).toBe(413);
    expect((await handleAIProxyRequest(post({ messages: [{ role: 'user', content: 'x' }] }), { AI_PROVIDER: 'openrouter' }, f)).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('chave do servidor recusada vira 502, sem confundir com código de acesso', async () => {
    const upstream = vi.fn().mockResolvedValue(new Response('{"error":{"message":"bad key"}}', { status: 401 }));
    const res = await handleAIProxyRequest(
      post({ messages: [{ role: 'user', content: 'x' }] }),
      ENV,
      upstream as unknown as typeof fetch
    );
    expect(res.status).toBe(502);
  });

  it('GET informa provedor e modelo sem expor a chave', async () => {
    const res = handleAIProxyInfo(new Request('https://basslab.pages.dev/api/ai'), ENV);
    const body = await res.json();
    expect(body).toEqual({ provider: 'openrouter', model: 'anthropic/claude-haiku-5.5', clientModelAllowed: false });
  });
});

describe('Provedor "server" no front', () => {
  it('envia a conversa para /api/ai sem nenhuma chave de provedor', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ text: 'OK do servidor' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    const text = await callAI(
      { provider: 'server', model: SERVER_DEFAULT_MODEL_TOKEN, apiKey: 'codigo', baseUrl: '' },
      'sys',
      [{ role: 'user', content: 'Oi' }],
      {},
      fetchMock as unknown as typeof fetch
    );
    expect(text).toBe('OK do servidor');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/ai');
    expect(init.headers['X-BassLab-Token']).toBe('codigo');
    expect(init.headers.Authorization).toBeUndefined();
  });

  it('avisa quando o endereço não tem a função (GitHub Pages / dev)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('<html>', { status: 404 }));
    await expect(
      listProviderModels({ provider: 'server', apiKey: '', baseUrl: '' }, fetchMock as unknown as typeof fetch)
    ).rejects.toThrow(/só existe no site publicado no Cloudflare Pages/);
  });
});
