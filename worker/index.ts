/**
 * Cloudflare Worker (Workers Builds): serve o app estático de dist/ e as rotas /api/ai e /api/transcribe.
 * Equivale à Pages Function em functions/api/ai.ts, para o projeto criado como Worker.
 * Variáveis e segredos: painel Cloudflare > Workers > basslab-studio > Settings > Variables and Secrets.
 */
import { AIProxyEnv, handleAIProxyInfo, handleAIProxyRequest, handleTranscribeRequest } from '../src/ai/serverProxy';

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
    if (url.pathname === '/api/transcribe') {
      if (request.method === 'POST') return handleTranscribeRequest(request, env);
      return new Response('Método não permitido', { status: 405, headers: { Allow: 'POST' } });
    }
    return env.ASSETS.fetch(request);
  },
};
