import { afterEach, describe, expect, it, vi } from 'vitest';
import { callAI, loadAIConfig, OPENROUTER_DEFAULT_MODEL, testAIConnection } from '../aiClient';
import {
  buildBassTeacherSystemPrompt,
  extractGeneratedExercises,
  extractTeacherMemories,
  stripExerciseBlocksForSpeech,
} from '../bassTeacher';
import { BASS_TUNINGS } from '../../music/tuning';

describe('AI Client & Bass Teacher Engine', () => {
  it('calls Gemini, OpenRouter, Anthropic, and Custom providers with expected payloads', async () => {
    const geminiFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Resposta Gemini OK' }] } }],
        }),
        { status: 200 }
      )
    );
    const geminiRes = await callAI(
      { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'g-key', baseUrl: '' },
      'System prompt',
      [{ role: 'user', content: 'Ola' }],
      {},
      geminiFetch as unknown as typeof fetch
    );
    expect(geminiRes).toBe('Resposta Gemini OK');
    expect(geminiFetch).toHaveBeenCalledTimes(1);

    const openrouterFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Resposta OpenRouter OK' } }],
        }),
        { status: 200 }
      )
    );
    const orRes = await callAI(
      { provider: 'openrouter', model: 'google/gemini-3.8-flash', apiKey: 'or-key', baseUrl: '' },
      'System prompt',
      [{ role: 'user', content: 'Ola' }],
      {},
      openrouterFetch as unknown as typeof fetch
    );
    expect(orRes).toBe('Resposta OpenRouter OK');
    expect(openrouterFetch.mock.calls[0][0]).toBe('https://openrouter.ai/api/v1/chat/completions');

    const anthropicFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'Resposta Claude OK' }],
        }),
        { status: 200 }
      )
    );
    const claudeRes = await callAI(
      { provider: 'anthropic', model: 'claude-sonnet-4-20250514', apiKey: 'sk-ant', baseUrl: '' },
      'System prompt',
      [{ role: 'user', content: 'Ola' }],
      {},
      anthropicFetch as unknown as typeof fetch
    );
    expect(claudeRes).toBe('Resposta Claude OK');
    expect(anthropicFetch.mock.calls[0][0]).toBe('https://api.anthropic.com/v1/messages');

    const customFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Resposta Local OK' } }],
        }),
        { status: 200 }
      )
    );
    const localRes = await callAI(
      { provider: 'custom', model: 'llama3.2', apiKey: '', baseUrl: 'http://localhost:11434/v1' },
      'System prompt',
      [{ role: 'user', content: 'Ola' }],
      {},
      customFetch as unknown as typeof fetch
    );
    expect(localRes).toBe('Resposta Local OK');
    expect(customFetch.mock.calls[0][0]).toBe('http://localhost:11434/v1/chat/completions');
  });

  it('injects live student telemetry into the bass teacher system prompt', () => {
    const prompt = buildBassTeacherSystemPrompt({
      activeTab: 'simulator',
      songTitle: 'Lição 21: Worship em Sol',
      songSource: 'lesson',
      bpm: 76,
      tuningName: '4 Cordas Padrão (E-A-D-G)',
      stringCount: 4,
      currentNoteLabel: 'G1 (Corda E • Casa 3)',
      hits: 12,
      mistakes: 2,
      accuracy: 86,
      detectedNote: 'G1 (49.0 Hz)',
      completedLessonsCount: 5,
      totalLessonsCount: 30,
    });

    expect(prompt).toContain('Lição 21: Worship em Sol');
    expect(prompt).toContain('12 acertos, 2 erros (precisão: 86%)');
    expect(prompt).toContain('basslab-cifra');
    expect(prompt).toContain('basslab-tab');
  });

  it('extracts playable cifra and tab exercises from AI markdown responses', () => {
    const reply = `Vamos treinar uma progressão de Worship e um riff em tablatura!

\`\`\`basslab-cifra
{
  "title": "Groove Worship IA",
  "bpm": 80,
  "style": "root-fifth",
  "beatsPerChord": 4,
  "cifraText": "[Refrão]\\nG   D/F#   Em7   C9"
}
\`\`\`

\`\`\`basslab-tab
{
  "title": "Riff Groove IA",
  "bpm": 100,
  "beatsPerColumn": 0.5,
  "tabText": "G|----------------|\\nD|----5h7-5-------|\\nA|--7-------7-5---|\\nE|0-------------7-|"
}
\`\`\``;

    const exercises = extractGeneratedExercises(reply, BASS_TUNINGS['4-standard']);
    expect(exercises).toHaveLength(2);
    expect(exercises[0].kind).toBe('cifra');
    expect(exercises[0].title).toBe('Groove Worship IA');
    expect(exercises[0].song.notes.length).toBeGreaterThanOrEqual(8);
    expect(exercises[1].kind).toBe('tab');
    expect(exercises[1].title).toBe('Riff Groove IA');
    expect(exercises[1].song.notes.length).toBeGreaterThanOrEqual(6);

    const speech = stripExerciseBlocksForSpeech(reply);
    expect(speech).not.toContain('cifraText');
    expect(speech).toContain('exercício interativo');
  });
});

describe('Claude Haiku 5.5 no OpenRouter', () => {
  const haiku = { provider: 'openrouter' as const, model: OPENROUTER_DEFAULT_MODEL, apiKey: 'or-key', baseUrl: '' };
  const reply = (content: string, finish_reason = 'stop') =>
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ finish_reason, message: { content } }] }), { status: 200 })
    );
  const sentBody = (mock: ReturnType<typeof reply>) => JSON.parse(mock.mock.calls[0][1].body);

  afterEach(() => vi.unstubAllGlobals());

  it('não envia temperature e deixa folga para o raciocínio, inclusive no teste de conexão', async () => {
    const mock = reply('OK');
    await expect(testAIConnection(haiku, mock as unknown as typeof fetch)).resolves.toBe('OK');
    expect(sentBody(mock)).not.toHaveProperty('temperature');
    expect(sentBody(mock).max_tokens).toBeGreaterThan(4000);
  });

  it('mantém temperature nos modelos que a aceitam', async () => {
    const mock = reply('OK');
    await callAI({ ...haiku, model: 'google/gemini-3.8-flash' }, 's', [{ role: 'user', content: 'x' }], {}, mock as unknown as typeof fetch);
    expect(sentBody(mock).temperature).toBe(0.45);
  });

  it('explica quando o raciocínio consome todo o limite', async () => {
    await expect(
      callAI(haiku, 's', [{ role: 'user', content: 'x' }], {}, reply('', 'length') as unknown as typeof fetch)
    ).rejects.toThrow(/raciocinando/);
  });

  it('troca só a sugestão antiga salva no navegador e preserva a chave', () => {
    const load = (saved: object) => {
      vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) });
      return loadAIConfig();
    };
    const old = load({ provider: 'openrouter', model: 'google/gemini-2.5-flash', apiKey: 'k' });
    expect([old.model, old.apiKey]).toEqual([OPENROUTER_DEFAULT_MODEL, 'k']);
    expect(load({ provider: 'openrouter', model: 'openai/gpt-4o' }).model).toBe('openai/gpt-4o');
  });
});

describe('professor com nome e memória do aluno', () => {
  const telemetry = {
    activeTab: 'simulator',
    songTitle: 'Lição 1',
    songSource: 'lesson',
    bpm: 70,
    tuningName: '4 Cordas Padrão (E-A-D-G)',
    stringCount: 4 as const,
    hits: 0,
    mistakes: 0,
    accuracy: 100,
    completedLessonsCount: 0,
    totalLessonsCount: 20,
  };

  it('leva nome do professor, nome, história e anotações para o prompt', () => {
    const prompt = buildBassTeacherSystemPrompt(telemetry, {
      teacherName: 'Nina',
      teacherAvatar: '',
      studentName: 'Rui',
      story: 'Toco na igreja há 2 anos.',
      memories: ['Tem um baixo de 5 cordas'],
    });
    expect(prompt).toContain('Seu nome é Nina');
    expect(prompt).toContain('- Nome: Rui');
    expect(prompt).toContain('Toco na igreja há 2 anos.');
    expect(prompt).toContain('- Tem um baixo de 5 cordas');
  });

  it('sem perfil, mantém a identidade padrão e pede o nome do aluno', () => {
    const prompt = buildBassTeacherSystemPrompt(telemetry);
    expect(prompt).toContain('Você é o Professor Virtual do BassLab Studio');
    expect(prompt).toContain('- Nome: não informado');
  });

  it('separa o bloco de memória do texto da resposta', () => {
    const { text, facts } = extractTeacherMemories('Boa, Rui!\n\n```basslab-memoria\n["Toca há 2 anos", 3]\n```');
    expect(text).toBe('Boa, Rui!');
    expect(facts).toEqual(['Toca há 2 anos']);
  });

  it('esconde bloco cortado e não devolve mensagem vazia', () => {
    expect(extractTeacherMemories('Boa!\n```basslab-memoria\n["Toca há')).toEqual({ text: 'Boa!', facts: [] });
    expect(extractTeacherMemories('```basslab-memoria\n["Toca há 2 anos"]\n```').text).toBe('Certo.');
    const exercise = '```basslab-tab\n{}\n```';
    expect(extractTeacherMemories(exercise).text).toBe(exercise);
  });
});
