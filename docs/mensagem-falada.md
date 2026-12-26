# Mensagem falada para o professor

O aluno toca no microfone ao lado do campo de texto, fala por até 2 minutos e envia. A fala vira texto
e segue na conversa como uma mensagem comum, marcada com um microfone.

## Caminho do áudio

Os modelos Claude não recebem áudio, então a transcrição é um passo anterior, com a mesma chave:

| Provedor configurado | Quem transcreve | Modelo |
|---|---|---|
| OpenRouter | OpenRouter | `openai/whisper-large-v3` (US$ 0,000008 por segundo em 2026-12-25, cerca de US$ 0,0005 por minuto) |
| OpenAI | OpenAI | `gpt-transcribe` |
| Gemini | Gemini | o mesmo modelo da conversa |
| Servidor BassLab | o provedor do servidor, por `/api/transcribe` | conforme acima |
| Anthropic, MiniMax, proxy local | ninguém | o app avisa e sugere o ditado do teclado |

- O áudio sai do aparelho em WAV mono de 16 kHz. O app não grava em disco: fica na memória até a
  transcrição dar certo ou o aluno descartar. Se o envio falhar, dá para tentar de novo.
- Gravação sem voz é recusada no aparelho, porque modelos de transcrição inventam texto em silêncio.
- O reconhecimento de fala do navegador não foi usado: o suporte é parcial no Chrome Android e no
  Safari, e o áudio iria para o fabricante do navegador.

## Convivência com o baixo

- Ao começar a gravar, músicas, exercícios e minigames pausam (`usePauseForVoice`). Tela nova que toca
  som deve registrar a sua pausa. O aluno retoma quando quiser.
- `audioInputManager.hold()` solta o microfone do baixo e `release()` o religa no fim. A fala nunca
  chega à avaliação de notas.
- Com mais de um microfone, a barra de gravação deixa escolher o da voz. Serve para quem usa interface
  USB no baixo. A escolha fica salva e não muda a entrada do baixo.
