import { describe, expect, it, vi } from 'vitest';
import { callAI } from '../aiClient';
import {
  buildBassTeacherSystemPrompt,
  extractGeneratedExercises,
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
      { provider: 'openrouter', model: 'google/gemini-2.5-flash', apiKey: 'or-key', baseUrl: '' },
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
      { provider: 'anthropic', model: 'claude-sonnet-5-6', apiKey: 'sk-ant', baseUrl: '' },
      'System prompt',
      [{ role: 'user', content: 'Ola' }],
      {},
      anthropicFetch as unknown as typeof fetch
    );
    expect(claudeRes).toBe('Resposta Claude OK');
    expect(anthropicFetch.mock.calls[0][0]).toBe('https://api.anthropic.com/v1/messages');
    expect(JSON.parse(anthropicFetch.mock.calls[0][1].body)).not.toHaveProperty('temperature');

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
