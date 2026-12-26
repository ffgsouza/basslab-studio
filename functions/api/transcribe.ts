/**
 * Cloudflare Pages Function: rota /api/transcribe.
 * Transforma a mensagem falada do aluno em texto, com as mesmas variáveis de /api/ai.
 */
import { AIProxyEnv, handleTranscribeRequest } from '../../src/ai/serverProxy';

export const onRequestPost = ({ request, env }: { request: Request; env: AIProxyEnv }): Promise<Response> =>
  handleTranscribeRequest(request, env);
