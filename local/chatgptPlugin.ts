/**
 * Rotas /api/chatgpt/* e /auth/callback, servidas pelo Vite (dev e preview) na máquina do
 * usuário. Não existem no GitHub Pages nem no Cloudflare. Ver local/chatgptAccount.ts.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { SERVER_DEFAULT_MODEL_TOKEN } from '../src/ai/aiClient';
import { parseMessages } from '../src/ai/serverProxy';
import { ChatGPTAccount, ChatGPTError } from './chatgptAccount';

const MAX_BODY_BYTES = 256 * 1024;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function sendPage(res: ServerResponse, status: number, title: string, text: string): void {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(
    `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width">` +
      `<title>${escape(title)}</title><body style="font:16px system-ui;max-width:32rem;margin:15vh auto;padding:0 1rem">` +
      `<h1 style="font-size:1.4rem">${escape(title)}</h1><p>${escape(text)}</p></body></html>`
  );
}

/**
 * Só o próprio computador pode usar a conta: conexão de loopback, Host local (contra DNS
 * rebinding) e, quando o navegador manda Origin, a mesma origem do app.
 */
export function isLocalRequest(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? '';
  if (!/^(127\.|::1$|::ffff:127\.)/.test(address)) return false;
  const host = req.headers.host ?? '';
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return false;
  const origin = req.headers.origin;
  return origin === undefined ? req.method === 'GET' : origin === `http://${host}`;
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new ChatGPTError('Conversa grande demais.', 413);
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new ChatGPTError('Corpo da requisição inválido (JSON esperado).', 400);
  }
}

export function createChatGPTHandler(account: ChatGPTAccount) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void): Promise<void> => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const isCallback = url.pathname === '/auth/callback';
    if (!isCallback && !url.pathname.startsWith('/api/chatgpt/')) return next();
    if (!isLocalRequest(req)) {
      return sendJson(res, 403, {
        error: { message: 'O login do ChatGPT só funciona no próprio computador (127.0.0.1).' },
      });
    }

    try {
      switch (`${req.method} ${url.pathname}`) {
        case 'GET /api/chatgpt/status':
          return sendJson(res, 200, await account.status());
        case 'GET /api/chatgpt/login': {
          // A OpenAI só aceita 127.0.0.1 no retorno, com qualquer porta e este caminho exato.
          const redirectUri = `http://127.0.0.1:${req.socket.localPort}/auth/callback`;
          const target = await account.startLogin(redirectUri, url.searchParams.has('outra-conta'));
          res.writeHead(302, { Location: target, 'Cache-Control': 'no-store' });
          res.end();
          return;
        }
        case 'GET /auth/callback':
          await account.finishLogin(url.searchParams);
          return sendPage(
            res,
            200,
            'Você está usando seu plano do ChatGPT',
            'Conta conectada ao BassLab Studio. Feche esta aba e volte para o app.'
          );
        case 'POST /api/chatgpt/logout':
          return sendJson(res, 200, { revoked: await account.logout() });
        case 'GET /api/chatgpt/models':
          return sendJson(res, 200, { models: await account.listModels() });
        case 'POST /api/chatgpt/respond': {
          const body = await readJson(req);
          const messages = parseMessages(body.messages);
          if (!messages) throw new ChatGPTError('Mensagens inválidas.', 400);
          const model = typeof body.model === 'string' ? body.model.trim() : '';
          const reply = await account.respond(
            model && model !== SERVER_DEFAULT_MODEL_TOKEN ? model : null,
            typeof body.system === 'string' ? body.system : '',
            messages
          );
          return sendJson(res, 200, reply);
        }
        default:
          return sendJson(res, 404, { error: { message: 'Rota inexistente.' } });
      }
    } catch (err) {
      const known = err instanceof ChatGPTError;
      if (!known) console.error('[chatgpt]', err instanceof Error ? err.message : err);
      const status = known ? err.status : 502;
      const message = known ? err.message : 'Falha ao falar com a OpenAI. Verifique a conexão.';
      if (isCallback) return sendPage(res, status, 'Login não concluído', message);
      return sendJson(res, status, { error: { message } });
    }
  };
}

export function chatgptLocalPlugin(): Plugin {
  const handler = createChatGPTHandler(
    new ChatGPTAccount(join(homedir(), '.basslab-studio', 'chatgpt.json'))
  );
  return {
    name: 'basslab-chatgpt-local',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}
