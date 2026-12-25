# Avaliação e gravação

## Como uma nota é julgada

`src/audio/evaluation.ts` serve o Simulador, o Minigame, as Técnicas e a calibração de latência.

1. Os quadros do detector viram **notas tocadas**: altura estável por 40 ms e um ataque. O ataque é silêncio antes, troca de altura ou subida de nível de 20% na mesma altura.
2. Uma nota esperada só é **certa** se houver um ataque dela na janela (até 150 ms antes e 200 ms depois, menos em notas rápidas). Cada ataque responde a uma nota só.
3. Os outros resultados são **errada** (outra nota atacada), **já soava** (a nota certa continuava da anterior, sem ataque novo) e **não ouvida**.
4. Ficam **sem avaliação** ghost notes, notas simultâneas e notas com menos de 110 ms: a captação não separa esses casos.

Até 45 ms de desvio conta como no tempo. Em baixo sintetizado, o instante do ataque foi medido com erro de até 45 ms no pior caso testado (30 quadros por segundo).

## Microfone sem fone

Com a entrada ligada e sem marcar "Estou de fone ou com cabo", som guia e bateria ficam mudos. O microfone os ouviria e contaria como notas tocadas. O metrônomo continua, porque fica acima do filtro de análise, e aparece na gravação.

## Gravação

- `recorder.worklet.js` roda na thread de áudio e marca cada bloco com a posição no relógio do AudioContext. O alinhamento com a referência não depende da tela.
- A latência calibrada é descontada. Sem calibração, a tomada é alinhada pelo desvio mediano das notas: mostra quais saíram do tempo, mas não se a pessoa adianta ou atrasa no geral.
- 16 bits mono, até 10 minutos. Fica na memória e, ao guardar, no IndexedDB do navegador. Nada vai para servidor.
