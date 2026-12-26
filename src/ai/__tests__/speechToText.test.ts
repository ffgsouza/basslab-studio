import { describe, expect, it, vi } from 'vitest';
import { encodeWav } from '../../takes/take';
import { AIProviderId } from '../aiClient';
import { AIProxyEnv, handleTranscribeRequest } from '../serverProxy';
import { OPENAI_STT_MODEL, OPENROUTER_STT_MODEL, transcribeAudio } from '../speechToText';

const WAV = encodeWav(new Int16Array([1, 2, 3]), 16000);
const cfg = (provider: AIProviderId) => ({ provider, model: 'modelo-da-conversa', apiKey: 'chave' });

function reply(body: unknown, status = 200) {
  return vi.fn().mockImplementation(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
  );
}

describe('transcrição da mensagem falada', () => {
  it('no OpenRouter manda o WAV para o modelo de transcrição, não para o da conversa', async () => {
    const f = reply({ text: ' Como toco o groove? ' });
    expect(await transcribeAudio(cfg('openrouter'), WAV, f)).toBe('Como toco o groove?');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/audio/transcriptions');
    expect(init.headers.Authorization).toBe('Bearer chave');
    // O navegador precisa definir o Content-Type com o boundary
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(init.body.get('model')).toBe(OPENROUTER_STT_MODEL);
    expect(init.body.get('language')).toBe('pt');
    expect((init.body.get('file') as File).size).toBe(WAV.byteLength);
  });

  it('na OpenAI usa a lista de idiomas, porque o gpt-transcribe recusa language', async () => {
    const f = reply({ text: 'oi' });
    await transcribeAudio(cfg('openai'), WAV, f);
    const form = f.mock.calls[0][1].body as FormData;
    expect(form.get('model')).toBe(OPENAI_STT_MODEL);
    expect(form.get('language')).toBeNull();
    expect(form.get('languages[]')).toBe('pt');
  });

  it('no Gemini manda o áudio em base64 dentro da mensagem', async () => {
    const f = reply({ candidates: [{ content: { parts: [{ text: 'oi' }] } }] });
    expect(await transcribeAudio(cfg('gemini'), WAV, f)).toBe('oi');
    const { inlineData } = JSON.parse(f.mock.calls[0][1].body).contents[0].parts[1];
    expect(inlineData.mimeType).toBe('audio/wav');
    expect(atob(inlineData.data).slice(0, 4)).toBe('RIFF');
  });

  it('recusa transcrição vazia, erro do provedor e provedor sem áudio', async () => {
    await expect(transcribeAudio(cfg('openrouter'), WAV, reply({ text: '  ' }))).rejects.toThrow(/nenhuma fala/);
    await expect(transcribeAudio(cfg('openrouter'), WAV, reply({ error: { message: 'x' } }, 401))).rejects.toThrow(/Chave recusada/);
    const f = reply({ text: 'oi' });
    await expect(transcribeAudio(cfg('anthropic'), WAV, f)).rejects.toThrow(/não transcreve/);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('rota /api/transcribe', () => {
  const ENV: AIProxyEnv = { AI_PROVIDER: 'openrouter', AI_API_KEY: 'sk-servidor', BASSLAB_ACCESS_TOKEN: 'senha' };
  const post = (body: ArrayBuffer, token = 'senha') =>
    new Request('https://basslab.test/api/transcribe', { method: 'POST', headers: { 'X-BassLab-Token': token }, body });

  it('transcreve com a chave do servidor', async () => {
    const f = reply({ text: 'oi' });
    const res = await handleTranscribeRequest(post(WAV), ENV, f);
    expect(await res.json()).toEqual({ text: 'oi' });
    expect(f.mock.calls[0][1].headers.Authorization).toBe('Bearer sk-servidor');
  });

  it('barra código errado, áudio inválido, áudio grande e provedor sem áudio, sem gastar a chave', async () => {
    const f = reply({ text: 'oi' });
    expect((await handleTranscribeRequest(post(WAV, 'errada'), ENV, f)).status).toBe(401);
    expect((await handleTranscribeRequest(post(new ArrayBuffer(10)), ENV, f)).status).toBe(400);
    expect((await handleTranscribeRequest(post(new ArrayBuffer(5_000_001)), ENV, f)).status).toBe(413);
    expect((await handleTranscribeRequest(post(WAV), { ...ENV, AI_PROVIDER: 'anthropic' }, f)).status).toBe(501);
    expect(f).not.toHaveBeenCalled();
  });

  it('chave do servidor recusada não parece código de acesso errado', async () => {
    const res = await handleTranscribeRequest(post(WAV), ENV, reply({ error: { message: 'x' } }, 401));
    expect(res.status).toBe(502);
  });
});
