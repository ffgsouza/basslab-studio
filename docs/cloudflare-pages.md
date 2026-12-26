# Publicação no Cloudflare Pages

O GitHub Pages continua publicando a `main` como antes. O Cloudflare Pages entra em paralelo
para dar **um link de prévia por pull request** e a rota `/api/ai`, que guarda a chave da IA no servidor.

## 1. Conectar o repositório (uma vez)

1. Painel Cloudflare > **Workers & Pages** > **Create** > aba **Pages** > **Connect to Git**.
2. Autorize o GitHub e escolha `ffgsouza/basslab-studio`.
3. Configuração do build:
   - **Production branch:** `main`
   - **Framework preset:** `Vite` (ou `None`)
   - **Build command:** `npm run test && npm run build`
   - **Build output directory:** `dist`
   - **Root directory:** vazio
4. Não precisa de variável de build: o Node 22 vem do arquivo `.node-version` e o `base` do Vite
   já fica `/` fora do GitHub Actions.
5. **Save and Deploy**.

Prévias: em **Settings > Builds > Branch control**, deixe *Preview branches* em **All non-Production branches**.
Cada PR ganha um link `https://<hash>.<projeto>.pages.dev` e um comentário do bot da Cloudflare no PR.
Cada branch também tem um alias fixo: `https://<branch>.<projeto>.pages.dev`.

## 2. Variáveis da IA do servidor

**Settings > Variables and Secrets**, uma vez em **Production** e outra em **Preview**
(os dois ambientes são separados):

| Nome | Tipo | Exemplo | Para quê |
|---|---|---|---|
| `AI_API_KEY` | Secret | `sk-or-...` | Chave do provedor. Nunca vai para o navegador. |
| `AI_PROVIDER` | Text | `openrouter` | `openrouter`, `gemini`, `openai`, `anthropic` ou `minimax`. |
| `AI_MODEL` | Text | `anthropic/claude-haiku-5.5` | Modelo padrão do servidor. |
| `BASSLAB_ACCESS_TOKEN` | Secret | uma senha qualquer | Recomendado: sem ele, quem achar o link gasta sua cota. |
| `AI_ALLOW_CLIENT_MODEL` | Text | `false` | `true` deixa o app escolher o modelo. |
| `AI_MAX_TOKENS` | Text | `1400` | Teto de tokens do texto por chamada. No OpenRouter, o app soma até 4096 para o raciocínio do modelo. |

Depois de salvar variáveis, faça um novo deploy (**Deployments > ... > Retry deployment**) para valerem.

No app: **Configurar IA > Provedor: Servidor BassLab**, cole o código de acesso (se definiu) e salve.

## 3. Teste local da função (opcional)

```bash
npm run build
printf 'AI_API_KEY=sk-...\nAI_PROVIDER=openrouter\n' > .dev.vars   # já está no .gitignore
npx wrangler pages dev dist
```

`npm run dev` sozinho não tem as rotas `/api/ai` e `/api/transcribe`; lá use um provedor com chave própria.

## Observações

- `functions/api/ai.ts` é só o ponto de entrada; a lógica e os limites estão em `src/ai/serverProxy.ts`
  (testes em `src/ai/__tests__/serverProxy.test.ts`).
- `/api/transcribe` transforma a mensagem falada em texto com as mesmas variáveis. Funciona com
  `AI_PROVIDER` igual a `openrouter`, `openai` ou `gemini`; `anthropic` e `minimax` não recebem áudio.
- Os provedores com chave própria continuam disponíveis. Nesses, a chave fica no `localStorage`
  do navegador de quem a digitou e vai direto do navegador ao provedor.
- Login de usuários (Supabase) fica para depois; quando entrar, o código de acesso dá lugar à sessão do usuário.

## Testar uma prévia no tablet

1. Cada push numa branch com PR gera uma prévia `https://<branch>.<projeto>.pages.dev`; o link
   aparece no check do Cloudflare no PR.
2. Abra no tablet, vá em **Afinador > Calibrar** com o mesmo fone/caixa e a mesma entrada de áudio
   do estudo. Sem calibrar, o app assume 100 ms de latência.
3. O app é um PWA: depois da primeira visita funciona offline. Para pegar uma versão nova, feche e
   abra a aba (o service worker atualiza sozinho). `sw.js` e o manifest são servidos sem cache
   (ver `public/_headers`).

## Projeto criado como Worker (Workers Builds)

Se o projeto no painel foi criado em **Workers** (o check no PR se chama "Workers Builds"), o
`wrangler.jsonc` da raiz cuida de tudo: roda `npm run build`, publica `dist/` como arquivos
estáticos e passa só `/api/*` pelo Worker de `worker/index.ts`, que usa a mesma lógica da Pages
Function (`src/ai/serverProxy.ts`). As variáveis e segredos (`AI_API_KEY`, `AI_PROVIDER`,
`AI_MODEL`, `BASSLAB_ACCESS_TOKEN`) vão em **Workers > basslab-studio > Settings > Variables and
Secrets**. Prévias de PR saem em `https://<versão>-basslab-studio.<subdomínio>.workers.dev`.
