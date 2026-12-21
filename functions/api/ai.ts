/**
 * Cloudflare Pages Function: rota /api/ai.
 * Intermedia as chamadas de IA para a chave do provedor nunca ir para o navegador.
 * Variáveis (painel Cloudflare > Settings > Variables and Secrets):
 *   AI_API_KEY (Secret), AI_PROVIDER, AI_MODEL, AI_ALLOW_CLIENT_MODEL, AI_MAX_TOKENS, BASSLAB_ACCESS_TOKEN (Secret).
 * A lógica fica em src/ai/serverProxy.ts para ser testada com Vitest.
 */
import { AIProxyEnv, handleAIProxyInfo, handleAIProxyRequest } from '../../src/ai/serverProxy';

interface PagesContext {
  request: Request;
  env: AIProxyEnv;
}

export const onRequestGet = ({ request, env }: PagesContext): Response => handleAIProxyInfo(request, env);

export const onRequestPost = ({ request, env }: PagesContext): Promise<Response> =>
  handleAIProxyRequest(request, env);
