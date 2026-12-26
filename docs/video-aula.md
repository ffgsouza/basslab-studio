# Vídeo-aula

Aba que toca a música aberta no app como um vídeo de aula: partitura e tablatura rolando em cima, baixista 3D embaixo.
Nada é gravado: tudo é desenhado na hora, a partir das notas da música.

| Arquivo | Papel |
| --- | --- |
| `src/notation/score.ts` | Notas para figuras, pausas, ligaduras, tercinas e barras. Só dados. |
| `src/notation/spelling.ts` | Fá# ou Solb: grafia pela tonalidade estimada. |
| `src/notation/drawScore.ts` | Desenho em canvas, só do trecho visível. |
| `src/components/videoLesson/useLessonPlayer.ts` | Relógio, contagem, loop e salto. |
| `src/components/videoLesson/VideoLessonView.tsx` | A tela e a divisão da altura. |

## Escolhas

- O espaço entre as notas é proporcional ao tempo, para o cursor ter velocidade constante.
- Não há armadura de clave. A tonalidade é estimada e pode errar; por isso cada acidente sai escrito na nota.
- Nota tocada um pouco mais curta que a figura não vira pausa. O limite está em `writtenEnd` e `quantize`.
- Tudo em uma voz só, como é usual no contrabaixo.
- As batidas do app são semínimas. Aqui um compasso 6/8 dura três delas.

Os símbolos musicais são contornos da fonte Bravura (licença OFL, em `docs/licencas/`), extraídos para
`src/notation/glyphs.ts`, para não baixar a fonte inteira.
