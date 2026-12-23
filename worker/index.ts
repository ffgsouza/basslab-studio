/**
 * Cloudflare Worker (Workers Builds): serve o app estático de dist/ e a rota /api/ai.
 * Equivale à Pages Function em functions/api/ai.ts, para o projeto criado como Worker.
 * Variáveis e segredos: painel Cloudflare > Workers > basslab-studio > Settings > Variables and Secrets.
 */
import { AIProxyEnv, handleAIProxyInfo, handleAIProxyRequest } from '../src/ai/serverProxy';

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv extends AIProxyEnv {
  ASSETS: AssetsBinding;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/ai') {
      if (request.method === 'GET') return handleAIProxyInfo(request, env);
      if (request.method === 'POST') return handleAIProxyRequest(request, env);
      return new Response('Método não permitido', { status: 405, headers: { Allow: 'GET, POST' } });
    }
    return env.ASSETS.fetch(request);
  },
};
