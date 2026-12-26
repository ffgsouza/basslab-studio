# BassLab Studio

Simulador acadêmico e interativo de **contrabaixo elétrico (4, 5 e 6 cordas)** em React, TypeScript, Tailwind CSS e Web Audio API.

**Versão Web (HTTPS — pronta para Notebook e Tablet com microfone/interface USB):**  
https://ffgsouza.github.io/basslab-studio/

## Principais Recursos

- **Simulador Interativo no Braço (`4`, `5` e `6` cordas):** suporta `4c Padrão (E-A-D-G)`, `Drop D`, `Eb`, `5c (B-E-A-D-G)` e `6c (B-E-A-D-G-C)`, inversão *Tablatura / Músico POV* e sintetizador Web Audio integrado.
- **Entrada de Áudio Real (Microfone, Caixa ou Interface USB/P10):** detector de pitch **YIN** calibrado para frequências graves (`B0 ~30.9 Hz`, `E1 ~41.2 Hz`), filtro passa-baixa/alta, verificação sub-harmônica e *Modo Microfone (Tolerância de Oitava)*.
- **Importador de Músicas, Cifras e Partituras:**
  - **Colar Cifra (estilo Cifra Club):** reconhece acordes brasileiros (`7M`, `m7(b5)`, `D/F#`, seções `[Intro]`, `[Refrão]`) e gera linhas de baixo em 6 estilos (*Tônicas*, *Tônica + Quinta*, *Arpejos*, *Walking Bass*, *Bossa Nova* e *Samba*).
  - **Tablatura ASCII:** leitura de tablaturas 4/5/6 cordas com técnicas (`h`, `p`, `/`, `x`).
  - **Arquivos `.mid`, `.midi`, `.xml`, `.musicxml`, `.mxl`, `.gp`, `.gp3`, `.gp4`, `.gp5`, `.gpx`.**
- **Minigame "Bass Hero":** pista em perspectiva com suporte simultâneo a áudio real do baixo, teclado (`1–6` ou `A–H`), toque na tela e modo *Demo Auto*.
- **Gravar e comparar:** o botão *Gravar* do Simulador grava seu baixo com contagem de um compasso, toca junto com a referência e mostra numa linha do tempo o que adiantou, atrasou, saiu errado ou não soou. O áudio fica só no aparelho (dá para guardar ali ou baixar em WAV).
- **Técnicas:** 13 páginas (pizzicato, palheta, palm mute, slap, pop, ghost notes, hammer-on, pull-off, slide, bend, vibrato, tapping e harmônicos) com exercícios tocáveis, som próprio de cada técnica, avaliação de altura e tempo pelo microfone e medidores de bend e vibrato.
- **Minigames com o baixo real (aba Minigame):**
  - **Invasores do braço:** cada inimigo desce na raia de uma corda com a nota que o destrói.
  - **Eco:** o app toca uma frase, você repete, e ela ganha uma nota a cada acerto.
  - **Voo do pitch:** a altura da nota pilota a nave por túneis de notas longas, slides e bends, com nível para fretless.
- **YouTube dentro do app:** cole o link do vídeo e ele toca ali mesmo, no player oficial, com velocidade, Loop A-B, braço de apoio e anotações por vídeo. Não usa chave de API. Links do YouTube na conversa com o professor abrem no mesmo player.
- **Academia (20 Lições):** currículo progressivo do Iniciante ao Avançado (incluindo Bossa Nova, Samba, Baião, Walking Bass, Menor Melódica/Alterada e compassos ímpares).
- **Falar com o professor:** o microfone ao lado do campo de texto grava até 2 minutos, transforma a fala em texto pelo provedor de IA configurado (OpenRouter, Gemini, OpenAI ou servidor) e envia ao professor. Detalhes em `docs/mensagem-falada.md`.
- **Professor e perfil:** em *Ajustes > Professor e perfil* você dá nome ao professor e conta sua história. Ele usa esses dados nas respostas e anota no perfil o que você contar na conversa. Fica salvo no aparelho e entra no Exportar/Importar da Academia.

## Desenvolvimento Local

```bash
npm install
npm run dev
```

Outros comandos:

```bash
npm run test   # Executa os testes unitários (Vitest)
npm run build  # Verifica TypeScript e gera o bundle em dist/
```

## Sincronizando alterações entre Tablet/Web e PC

- Ao editar pelo navegador (Claude/ChatGPT conectado ao GitHub, GitHub.dev ou Codespaces), basta fazer commit na branch `main` — o GitHub Actions atualiza automaticamente o link do GitHub Pages.
- De volta ao PC, atualize sua cópia local com:

```powershell
git pull origin main
```

- Para enviar alterações deste PC mantendo a conta global do sistema intacta (`gpecxdev-boop`), alterne temporariamente para `ffgsouza` durante o push:

```powershell
gh auth switch --user ffgsouza; git push; gh auth switch --user gpecxdev-boop
```
