import {
  AIConfigState,
  AIError,
  AIProviderId,
  PROVIDER_NAMES,
  parseErrorResponse,
  serverFetch,
  serverHeaders,
  serverUnavailable,
} from './aiClient';

/**
 * Fala para texto. Os modelos Claude não recebem áudio, então a mensagem falada é transcrita
 * antes, com a mesma chave do provedor, e segue para o professor como texto.
 */

/** Pesos abertos, servido por vários provedores no OpenRouter: não depende do ciclo de vida da OpenAI. */
export const OPENROUTER_STT_MODEL = 'openai/whisper-large-v3';
/** whisper-1 e gpt-4o-transcribe saem do ar na OpenAI em 2027-02-26; este é o substituto indicado. */
export const OPENAI_STT_MODEL = 'gpt-transcribe';

const LANGUAGE = 'pt';

const GEMINI_INSTRUCTION =
  'Transcreva em português do Brasil o que é dito neste áudio de um aluno de contrabaixo. ' +
  'Responda só com a transcrição, sem comentários e sem responder ao que foi dito. ' +
  'Se não houver fala, responda com uma linha vazia.';

/** Para onde o áudio vai, para avisar na tela. null: o provedor não transcreve. */
export const SPEECH_DESTINATION: Record<AIProviderId, string | null> = {
  server: 'Servidor BassLab',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  anthropic: null,
  minimax: null,
  custom: null,
};

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function readText(res: Response, provider: AIProviderId): Promise<string> {
  if (!res.ok) return parseErrorResponse(res, provider);
  const json = await res.json();
  return typeof json?.text === 'string' ? json.text : '';
}

/** Transcreve um WAV. Devolve o texto falado, nunca vazio. */
export async function transcribeAudio(
  cfg: Pick<AIConfigState, 'provider' | 'model' | 'apiKey'>,
  wav: ArrayBuffer,
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const { provider } = cfg;
  const apiKey = cfg.apiKey.trim();
  if (!SPEECH_DESTINATION[provider]) {
    throw new AIError(`${PROVIDER_NAMES[provider]} não transcreve áudio.`, 501);
  }
  if (provider !== 'server' && !apiKey) {
    throw new AIError(`Cole a chave da API do ${PROVIDER_NAMES[provider]} na configuração.`);
  }

  let text: string;
  if (provider === 'server') {
    const res = await serverFetch(
      fetchImpl,
      { method: 'POST', headers: { ...serverHeaders(apiKey, false), 'Content-Type': 'audio/wav' }, body: wav },
      'api/transcribe'
    );
    serverUnavailable(res);
    text = await readText(res, provider);
  } else if (provider === 'gemini') {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model.trim())}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: GEMINI_INSTRUCTION }, { inlineData: { mimeType: 'audio/wav', data: toBase64(wav) } }],
            },
          ],
        }),
      }
    );
    if (!res.ok) return parseErrorResponse(res, provider);
    const json = await res.json();
    text = (json?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  } else {
    const openrouter = provider === 'openrouter';
    const form = new FormData();
    form.append('file', new Blob([wav], { type: 'audio/wav' }), 'mensagem.wav');
    form.append('model', openrouter ? OPENROUTER_STT_MODEL : OPENAI_STT_MODEL);
    // O gpt-transcribe recusa `language` e recebe uma lista
    form.append(openrouter ? 'language' : 'languages[]', LANGUAGE);
    const res = await fetchImpl(
      openrouter
        ? 'https://openrouter.ai/api/v1/audio/transcriptions'
        : 'https://api.openai.com/v1/audio/transcriptions',
      { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form }
    );
    text = await readText(res, provider);
  }

  const spoken = text.trim();
  if (!spoken) throw new AIError('Não entendi nenhuma fala no áudio. Grave de novo, mais perto do microfone.');
  return spoken;
}
