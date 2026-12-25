# Usar assinaturas de IA no BassLab

Regras conferidas em 2026-12-25 nas páginas oficiais. As chaves de API continuam funcionando em todos os provedores.

| Conta | Login da assinatura no BassLab | Caminho no app |
|---|---|---|
| ChatGPT Plus/Pro (Codex) | Sim, no app aberto pelo próprio PC | **ChatGPT / Codex (login da conta, no PC)** |
| Claude | Não. A Anthropic [proíbe](https://code.claude.com/docs/en/legal-and-compliance) login do Claude.ai em apps de terceiros | Chave de API. Max, Ultra e Team têm [créditos mensais de API](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers) |
| Gemini (Google AI Pro/Ultra) | Não. O Google [proíbe](https://github.com/google-gemini/gemini-cli/blob/main/docs/resources/faq.md) usar o login do Gemini CLI em outros programas | Chave do [Google AI Studio](https://aistudio.google.com/apikey) |

## ChatGPT / Codex

Na pasta do projeto, com Node 22:

```bash
npm install
npm run local
```

O app abre em `http://127.0.0.1:1455`. Em **Config. IA**:

1. escolha **ChatGPT / Codex (login da conta, no PC)** e clique em **Continuar com o ChatGPT**;
2. aceite a permissão **Use your ChatGPT plan** na página da OpenAI;
3. volte ao app, clique em **Salvar Configuração** e em **Testar Conexão**.

O modelo `padrao-do-servidor` usa o primeiro modelo da sua conta. **Buscar modelos** lista os demais.

- **Por que não funciona no site nem no tablet:** os [termos](https://openai.com/policies/sign-in-with-chatgpt-terms/)
  exigem que a sessão fique em um ambiente que só o dono da conta controla. Apps hospedados precisam de
  [aprovação da OpenAI](https://openai.com/form/sign-in-with-chatgpt-interest/). As rotas recusam conexões de fora do próprio PC.
- **Onde fica a sessão:** `~/.basslab-studio/chatgpt.json`, fora do repositório. O navegador nunca recebe os tokens.
  **Sair** revoga a sessão na OpenAI e apaga os tokens do arquivo.
- **Progresso:** o navegador guarda o progresso por endereço, então o app local começa vazio. Use o backup de progresso
  para levar o histórico do site.
- **Porta 1455 ocupada:** `npx vite preview --host 127.0.0.1 --port 1460`, depois do `npm run build`.

## Claude com os créditos da assinatura

Vale para Max, Ultra e Team, a partir de 7 dias de plano. Pro não tem.

1. Em claude.ai, **Settings > Billing > API credits > Link organization** e escolha a organização do Claude Console.
   A escolha só pode ser trocada pelo suporte.
2. Em [Claude Console > API Keys](https://console.anthropic.com/settings/keys), crie uma chave nessa organização.
3. No BassLab, escolha **Anthropic (Claude API)** e cole a chave. Funciona também no site e no tablet.

Os créditos vencem a cada ciclo e não acumulam.

## Código

`local/chatgptAccount.ts` (OAuth, renovação e chamadas) e `local/chatgptPlugin.ts` (rotas `/api/chatgpt/*` e
`/auth/callback` no servidor do Vite). Nada disso entra no bundle do site nem no Worker.
