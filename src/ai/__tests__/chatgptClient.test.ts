import { describe, expect, it, vi } from 'vitest';
import { callAI, getChatGPTStatus, SERVER_DEFAULT_MODEL_TOKEN } from '../aiClient';

const CFG = { provider: 'chatgpt' as const, model: SERVER_DEFAULT_MODEL_TOKEN, apiKey: 'chave-antiga', baseUrl: '' };

describe('Provedor "chatgpt" no front', () => {
  it('usa a rota local sem mandar chave salva de outro provedor', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ text: 'Oi', model: 'gpt' }));
    const text = await callAI(CFG, 'sys', [{ role: 'user', content: 'Oi' }], {}, fetchMock as unknown as typeof fetch);
    expect(text).toBe('Oi');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/chatgpt/respond');
    expect(JSON.stringify(fetchMock.mock.calls[0][1])).not.toContain('chave-antiga');
  });

  it('explica que só funciona no PC quando o site publicado devolve o HTML do app', async () => {
    const html = () =>
      Promise.resolve(new Response('<html>', { headers: { 'Content-Type': 'text/html' } }));
    await expect(
      callAI(CFG, 'sys', [{ role: 'user', content: 'Oi' }], {}, html as unknown as typeof fetch)
    ).rejects.toThrow(/npm run local/);
    expect(await getChatGPTStatus(html as unknown as typeof fetch)).toBeNull();
  });
});
