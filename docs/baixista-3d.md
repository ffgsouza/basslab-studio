# Baixista 3D

O botão **Mostrar mãos** (Simulador, Cifra ao vivo e Técnicas) abre um baixista 3D que toca a nota atual.

- Contêiner com 640 px ou mais: baixista com braços à mostra e closes das duas mãos. Abaixo disso, só os closes.
- **Visão de quem toca** põe a câmera nos olhos do músico.
- Sem WebGL, ou se o modelo não carregar, voltam as mãos desenhadas sobre o braço.

## Onde mexer

| Arquivo | Papel |
| --- | --- |
| `src/music/handPlan.ts` | Decide qual dedo toca. O 3D só obedece. |
| `src/components/avatar/handPlacement.ts` | Onde ficam a mão e cada polpa, nas medidas do baixo (escala de 34"). |
| `src/components/avatar/handRig.ts` | Dobra braço e dedos até o alvo, dentro dos limites das articulações. |
| `src/components/avatar/bassModel.ts` | Baixo desenhado em código, com 4, 5 ou 6 cordas. |
| `src/components/avatar/BassistStage.tsx` | Enquadramento, desempenho e carregamento. |

`handPlacement.test.ts` falha se o dedo que toca ficar a mais de 3 mm da corda ou da casa.

## Gerar o modelo de novo

```bash
npm pack makehuman-data@0.0.2   # extrair em uma pasta fora do repositório
python3 tools/avatar/build_avatar.py <pasta>/package public/models/bassist/bassist.glb
npx vitest run --config tools/avatar/vitest.config.ts   # reajusta a posição das mãos (cerca de 90 s)
```

## Licença do modelo

Corpo, roupa, cabelo e texturas vêm dos recursos básicos do MakeHuman. O pacote do npm, de 2015, declara AGPL3 nos
metadados. Desde 2020 o projeto MakeHuman declara a malha base, os alvos e os recursos próprios como
[CC0](https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html), e é essa a
licença adotada aqui. Antes de vender o app, vale confirmar esse ponto. O baixo é desenho próprio.

## Movimento

`src/components/avatar/handMotion.ts` monta uma trilha de posições por dedo a partir da sequência inteira de notas. O
preparo vem antes da nota e o contato cai no instante dela. Para testar, use notas presas: em corda solta a mão da
escala só descansa.
