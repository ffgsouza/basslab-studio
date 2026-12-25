/**
 * Catálogo de técnicas. Textos e exercícios próprios do BassLab Studio.
 * Os exercícios são escritos na afinação padrão (E-A-D-G) e adaptados em exercise.ts.
 */
import { Articulation, ExerciseStep, Finger, StringName, Technique, TechniqueStep } from './types';

const n = (
  string: StringName,
  fret: number,
  finger: Finger,
  beats: number,
  art: Articulation,
  hand?: string,
  bendCents?: number
): TechniqueStep => ({ string, fret, finger, beats, art, hand, bendCents });

/** Nota morta: a mão esquerda abafa a corda, então casa e dedo não se aplicam. */
const x = (string: StringName, beats: number, art: Articulation, hand: string): TechniqueStep =>
  n(string, 0, 0, beats, art, hand);

const rest = (beats: number): ExerciseStep => ({ rest: beats });

const times = (count: number, make: (i: number) => ExerciseStep | ExerciseStep[]): ExerciseStep[] =>
  Array.from({ length: count }, (_, i) => make(i)).flat();

const im = (i: number) => (i % 2 === 0 ? 'i' : 'm');
const pick = (i: number) => (i % 2 === 0 ? '↓' : '↑');

const PITCH_AND_TIME = 'Se a altura de cada nota está certa e se ela entrou no tempo.';

export const TECHNIQUES: Technique[] = [
  // ===================== MÃO DIREITA =====================
  {
    id: 'pizzicato',
    name: 'Pizzicato',
    aka: 'Fingerstyle, toque com os dedos',
    group: 'Mão direita',
    summary: 'Indicador e médio alternados puxando a corda. É o toque de base, e as outras técnicas partem do controle que ele dá.',
    symbol: 'i = indicador, m = médio',
    rightHand: [
      'Apoie o polegar no captador ou na corda E. Ao tocar as cordas D e G, leve o polegar para a corda E ou A, que assim já fica abafada.',
      'Puxe a corda com a polpa do dedo, em direção à corda mais grave ao lado, e deixe o dedo descansar nela (toque com apoio).',
      'Alterne i e m sem repetir dedo na mesma corda.',
      'Ao descer de uma corda aguda para a grave vizinha, use o mesmo dedo: ele já está apoiado nela. Esse movimento se chama rake.',
    ],
    leftHand: [
      'Pressione logo atrás do traste, não no meio da casa.',
      'Encoste de leve os dedos livres nas cordas agudas que não estão soando, para abafá-las.',
    ],
    sound: 'Ataque redondo e volume igual entre indicador e médio. Perto do braço o som fica mais cheio; perto da ponte, mais definido.',
    mistakes: [
      'Um dedo soa mais forte que o outro. Toque só com o mais fraco por alguns minutos e depois volte a alternar.',
      'Punho muito dobrado. Mantenha o pulso o mais reto possível.',
      'Cordas soltas soando por simpatia. Confira o apoio do polegar.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: PITCH_AND_TIME,
      cannot: 'Qual dedo você usou e se o volume dos dois está igual.',
    },
    exercises: [
      {
        id: 'pizz-1',
        title: 'Alternância nas quatro cordas',
        goal: 'Manter i-m estrito ao trocar de corda subindo.',
        bpm: 70,
        targetBpm: 120,
        steps: (['E', 'A', 'D', 'G'] as const).flatMap((s) => times(4, (i) => n(s, 0, 0, 0.5, 'finger', im(i)))),
      },
      {
        id: 'pizz-2',
        title: 'Rake no arpejo de Lá menor',
        goal: 'Descer três cordas com o mesmo dedo e voltar alternando. O segundo compasso começa com o médio.',
        bpm: 60,
        targetBpm: 100,
        steps: [
          ['i', 'm'],
          ['m', 'i'],
        ].flatMap(([a, b]) => [
          n('G', 2, 1, 0.5, 'finger', a),
          n('D', 2, 1, 0.5, 'finger', a),
          n('A', 3, 2, 0.5, 'finger', a),
          n('A', 0, 0, 0.5, 'finger', b),
          n('A', 3, 2, 0.5, 'finger', a),
          n('D', 2, 1, 0.5, 'finger', b),
          n('G', 2, 1, 1, 'finger', a),
        ]),
      },
    ],
  },
  {
    id: 'palheta',
    name: 'Palheta',
    group: 'Mão direita',
    summary: 'Ataque definido e constante, comum em rock, punk e metal. O desafio no baixo é abafar o que não deve soar.',
    symbol: '↓ = para baixo, ↑ = para cima',
    rightHand: [
      'Segure a palheta entre o polegar e a lateral do indicador, com pouca ponta para fora. Palhetas de 0,8 mm ou mais costumam dobrar menos nas cordas do baixo.',
      'O movimento sai do pulso, não do cotovelo.',
      'Incline a palheta de leve em relação à corda, para ela deslizar em vez de enroscar.',
      'Apoie a lateral da mão nas cordas mais graves que não estão sendo tocadas.',
    ],
    leftHand: [
      'O abafamento das cordas agudas fica com a mão esquerda: deite de leve os dedos sobre elas.',
    ],
    sound: 'Um estalo curto no início da nota e mais agudos que no pizzicato. Só palhetadas para baixo dão um som mais pesado e uniforme; a alternada ganha velocidade.',
    mistakes: [
      'Palhetada para cima mais fraca que a para baixo.',
      'Inverter o sentido ao trocar de corda. Na alternada, os tempos fortes ficam sempre para baixo.',
      'Apertar demais a palheta e travar o pulso.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: PITCH_AND_TIME,
      cannot: 'O sentido da palhetada, nem se foi palheta ou dedo.',
    },
    exercises: [
      {
        id: 'palheta-1',
        title: 'Só para baixo e alternada',
        goal: 'Fazer os dois compassos soarem com o mesmo volume.',
        bpm: 80,
        targetBpm: 150,
        steps: [...times(8, () => n('A', 3, 1, 0.5, 'pick', '↓')), ...times(8, (i) => n('A', 3, 1, 0.5, 'pick', pick(i)))],
      },
      {
        id: 'palheta-2',
        title: 'Alternada em semicolcheias na pentatônica de Sol menor',
        goal: 'Trocar de nota e de corda sem inverter o sentido.',
        bpm: 60,
        targetBpm: 105,
        steps: (
          [
            ['E', 3, 1], ['E', 6, 4], ['A', 3, 1], ['A', 5, 3],
            ['D', 3, 1], ['D', 5, 3], ['A', 5, 3], ['A', 3, 1],
          ] as [StringName, number, Finger][]
        ).flatMap(([s, f, d]) => times(4, (i) => n(s, f, d, 0.25, 'pick', pick(i)))),
      },
    ],
  },
  {
    id: 'palm-mute',
    name: 'Palm mute',
    aka: 'Abafamento com a palma',
    group: 'Mão direita',
    summary: 'A lateral da mão direita encosta nas cordas junto à ponte e encurta a nota sem tirar a altura.',
    symbol: 'P.M.',
    rightHand: [
      'Encoste a lateral da palma (lado do mindinho) nas cordas, em cima da ponte.',
      'Toque com o polegar nas cordas graves e com indicador e médio nas agudas. Também funciona com palheta.',
      'Ajuste em milímetros: avançar da ponte para o braço abafa mais, recuar abafa menos.',
    ],
    leftHand: ['Pressione normalmente. A altura precisa continuar clara; quem encurta a nota é a mão direita.'],
    sound: 'Nota curta e grave, com altura reconhecível, próxima de um contrabaixo acústico.',
    mistakes: [
      'Mão longe demais da ponte: a altura some e vira ghost note.',
      'Peso demais na palma. O contato é leve.',
      'Abafamento diferente entre as cordas. Confira o ângulo da mão.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: PITCH_AND_TIME,
      cannot: 'O grau de abafamento. A duração captada muda com o ganho e com a sala.',
    },
    exercises: [
      {
        id: 'pm-1',
        title: 'Nota aberta e nota abafada',
        goal: 'Comparar os dois sons na mesma nota e achar o ponto da palma.',
        bpm: 70,
        targetBpm: 110,
        steps: [...times(4, (i) => n('A', 3, 1, 1, 'finger', im(i))), ...times(4, () => n('A', 3, 1, 1, 'palm-mute', 'p'))],
      },
      {
        id: 'pm-2',
        title: 'Levada abafada em Sol e Dó',
        goal: 'Manter o mesmo abafamento ao trocar de corda.',
        bpm: 80,
        targetBpm: 125,
        steps: (
          [
            ['E', 'A', 'D'],
            ['A', 'D', 'G'],
          ] as [StringName, StringName, StringName][]
        ).flatMap(([root, fifth, octave]) => [
          n(root, 3, 1, 0.5, 'palm-mute', 'p'),
          n(root, 3, 1, 0.5, 'palm-mute', 'p'),
          n(octave, 5, 3, 0.5, 'palm-mute', 'm'),
          n(root, 3, 1, 0.5, 'palm-mute', 'p'),
          n(fifth, 5, 3, 0.5, 'palm-mute', 'i'),
          n(root, 3, 1, 0.5, 'palm-mute', 'p'),
          n(octave, 5, 3, 0.5, 'palm-mute', 'm'),
          n(fifth, 5, 3, 0.5, 'palm-mute', 'i'),
        ]),
      },
    ],
  },
  {
    id: 'slap',
    name: 'Slap',
    aka: 'Batida com o polegar, thumb',
    group: 'Mão direita',
    summary: 'O polegar bate na corda contra os últimos trastes. O estalo metálico vem da corda tocando o traste.',
    symbol: 'T = polegar (thumb)',
    rightHand: [
      'Feche a mão sem força, com o polegar para fora, mais ou menos paralelo às cordas.',
      'Bata com a lateral óssea da primeira articulação do polegar, na altura dos últimos trastes.',
      'O movimento é a rotação do antebraço, como girar uma chave. O polegar não bate sozinho.',
      'Saia da corda no mesmo instante. Se o polegar ficar encostado, ele abafa a nota.',
    ],
    leftHand: [
      'Abafe as cordas que não tocam. No slap qualquer corda solta vibra com a batida.',
      'Solte a pressão, sem tirar o dedo da corda, para encurtar a nota.',
    ],
    sound: 'Ataque percussivo e brilhante, seguido da nota clara. Se só sai o estalo, o polegar está demorando a sair.',
    mistakes: [
      'Bater em cima do captador, longe do braço: falta traste para a corda bater.',
      'Usar força no lugar de velocidade.',
      'Acertar duas cordas juntas. Pratique devagar, mirando uma corda de cada vez.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: PITCH_AND_TIME,
      cannot: 'Se a nota saiu de slap. O filtro do detector corta os agudos, que é onde está o estalo.',
    },
    exercises: [
      {
        id: 'slap-1',
        title: 'Polegar nas cordas E e A',
        goal: 'Tirar som limpo e igual em todas as batidas.',
        bpm: 60,
        targetBpm: 110,
        steps: [...times(4, () => n('E', 0, 0, 1, 'slap', 'T')), ...times(4, () => n('A', 0, 0, 1, 'slap', 'T'))],
      },
      {
        id: 'slap-2',
        title: 'Corda solta e nota presa',
        goal: 'Manter o polegar constante enquanto a mão esquerda se move.',
        bpm: 65,
        targetBpm: 110,
        steps: (['E', 'A'] as const).flatMap((s) =>
          (
            [
              [0, 0], [0, 0], [3, 1], [0, 0], [5, 3], [0, 0], [3, 1], [0, 0],
            ] as [number, Finger][]
          ).map(([f, d]) => n(s, f, d, 0.5, 'slap', 'T'))
        ),
      },
    ],
  },
  {
    id: 'pop',
    name: 'Pop',
    aka: 'Puxada, pluck',
    group: 'Mão direita',
    summary: 'O indicador ou o médio puxa a corda para fora e a solta contra os trastes. É o par do slap, quase sempre nas cordas D e G.',
    symbol: 'P = puxada (pop)',
    rightHand: [
      'Encaixe só a ponta do dedo por baixo da corda. Dedo muito enfiado trava a mão.',
      'Puxe para longe do corpo do baixo e solte. A corda volta e bate no traste.',
      'Aproveite a volta da rotação do slap: o polegar desce, o antebraço gira de volta e o dedo puxa.',
    ],
    leftHand: [
      'Nas oitavas, use os dedos 1 e 3 ou 1 e 4. Nas casas graves, onde os trastes são mais largos, 1 e 4 cansa menos.',
      'Encoste o indicador nas cordas entre o slap e o pop para elas não soarem.',
    ],
    sound: 'Estalo mais agudo e seco que o do slap. O volume deve ficar parecido com o do polegar.',
    mistakes: [
      'Pop muito mais alto que o slap. É o erro mais comum; puxe com menos força.',
      'Afastar a mão das cordas depois de puxar.',
      'Puxar de lado, paralelo ao corpo do baixo: a corda não bate no traste e o estalo não aparece.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: PITCH_AND_TIME,
      cannot: 'Se foi pop ou toque comum, nem o equilíbrio de volume entre polegar e puxada.',
    },
    exercises: [
      {
        id: 'pop-1',
        title: 'Puxada isolada',
        goal: 'Controlar a força da puxada antes de juntar com o polegar.',
        bpm: 65,
        targetBpm: 100,
        steps: (['D', 'G'] as const).flatMap((s) => times(2, () => [n(s, 2, 1, 1, 'pop', 'P'), rest(1)])),
      },
      {
        id: 'pop-2',
        title: 'Oitavas com slap e pop',
        goal: 'Igualar o volume do polegar e da puxada.',
        bpm: 70,
        targetBpm: 120,
        steps: (
          [
            ['E', 0, 0, 'D', 2, 1],
            ['A', 0, 0, 'G', 2, 1],
            ['E', 3, 1, 'D', 5, 3],
            ['A', 3, 1, 'G', 5, 3],
          ] as [StringName, number, Finger, StringName, number, Finger][]
        ).flatMap(([lo, lf, ld, hi, hf, hd]) =>
          times(4, () => [n(lo, lf, ld, 0.5, 'slap', 'T'), n(hi, hf, hd, 0.5, 'pop', 'P')])
        ),
      },
      {
        id: 'pop-3',
        title: 'Slap, hammer-on e pop',
        goal: 'Encaixar uma nota da mão esquerda entre o polegar e a puxada.',
        bpm: 65,
        targetBpm: 110,
        steps: (
          [
            ['E', 'D'],
            ['A', 'G'],
          ] as [StringName, StringName][]
        ).flatMap(([lo, hi]) =>
          times(2, () => [n(lo, 3, 1, 0.5, 'slap', 'T'), n(lo, 5, 3, 0.5, 'hammer'), n(hi, 5, 4, 0.5, 'pop', 'P'), rest(0.5)])
        ),
      },
    ],
  },
  {
    id: 'ghost-notes',
    name: 'Ghost notes',
    aka: 'Notas mortas, notas fantasma',
    group: 'Duas mãos',
    summary: 'Notas percussivas, sem altura definida, que preenchem o ritmo entre as notas reais.',
    symbol: 'X no lugar da casa',
    rightHand: [
      'Toque igual às outras notas, só que mais leve. O movimento da mão não para: é ele que segura o pulso.',
      'No pizzicato, continue alternando i e m, contando as ghost notes.',
      'No slap, o polegar bate na corda já abafada.',
    ],
    leftHand: [
      'Relaxe os dedos até a corda sair do traste, sem perder o contato com ela.',
      'Abafe com dois dedos ou mais. Um dedo só, em cima das casas 5, 7 ou 12, solta um harmônico no lugar do X.',
      'Variação da mão esquerda: bata os dedos esticados sobre as cordas abafadas. O som sai sem a mão direita (marcada como ME nos exercícios).',
    ],
    sound: 'Um toque seco e curto, mais baixo que as notas reais, sem nota reconhecível.',
    mistakes: [
      'A ghost sai com altura: a mão esquerda ainda está pressionando.',
      'Ghost mais alta que a nota real. Ela é tempero do ritmo.',
      'Atrasar a nota real depois de uma sequência de ghosts. Pratique com metrônomo em semicolcheias.',
    ],
    mic: {
      level: 'parcial',
      measures: 'Só as notas reais do exercício, em altura e tempo.',
      cannot: 'As ghost notes. Elas não têm altura definida, e o detector depende dela. No exercício elas aparecem como não avaliadas.',
    },
    exercises: [
      {
        id: 'ghost-1',
        title: 'Uma nota, três ghosts',
        goal: 'Relaxar e pressionar a mão esquerda sem interromper as semicolcheias da direita.',
        bpm: 60,
        targetBpm: 95,
        steps: times(4, () => [
          n('A', 3, 1, 0.25, 'finger', 'i'),
          x('A', 0.25, 'ghost', 'm'),
          x('A', 0.25, 'ghost', 'i'),
          x('A', 0.25, 'ghost', 'm'),
        ]),
      },
      {
        id: 'ghost-2',
        title: 'Levada em Dó com ghosts no pizzicato',
        goal: 'Deixar as notas reais saltarem por cima de um tapete regular de ghosts.',
        bpm: 65,
        targetBpm: 100,
        steps: [
          n('A', 3, 1, 0.25, 'finger', 'i'), x('A', 0.25, 'ghost', 'm'), x('A', 0.25, 'ghost', 'i'), n('A', 3, 1, 0.25, 'finger', 'm'),
          x('A', 0.25, 'ghost', 'i'), n('D', 5, 3, 0.25, 'finger', 'm'), x('D', 0.25, 'ghost', 'i'), n('D', 3, 1, 0.25, 'finger', 'm'),
          n('A', 3, 1, 0.25, 'finger', 'i'), x('A', 0.25, 'ghost', 'm'), x('A', 0.25, 'ghost', 'i'), n('A', 3, 1, 0.25, 'finger', 'm'),
          x('A', 0.25, 'ghost', 'i'), n('D', 3, 1, 0.25, 'finger', 'm'), n('D', 5, 3, 0.25, 'finger', 'i'), x('D', 0.25, 'ghost', 'm'),
        ],
      },
      {
        id: 'ghost-3',
        title: 'Slap com ghost do polegar',
        goal: 'Bater duas vezes com o polegar, a segunda abafada, antes da puxada.',
        bpm: 70,
        targetBpm: 110,
        steps: (
          [
            ['E', 'D'],
            ['A', 'G'],
          ] as [StringName, StringName][]
        ).flatMap(([lo, hi]) =>
          times(4, () => [n(lo, 0, 0, 0.25, 'slap', 'T'), x(lo, 0.25, 'ghost-slap', 'T'), n(hi, 2, 1, 0.5, 'pop', 'P')])
        ),
      },
      {
        id: 'ghost-4',
        title: 'Direita, esquerda, direita, puxada',
        goal: 'Incluir a batida da mão esquerda (ME) para fechar as quatro semicolcheias.',
        bpm: 55,
        targetBpm: 90,
        steps: (
          [
            ['E', 'D'],
            ['A', 'G'],
          ] as [StringName, StringName][]
        ).flatMap(([lo, hi]) =>
          times(4, () => [
            n(lo, 0, 0, 0.25, 'slap', 'T'),
            x(lo, 0.25, 'ghost-left', 'ME'),
            x(lo, 0.25, 'ghost-slap', 'T'),
            n(hi, 2, 1, 0.25, 'pop', 'P'),
          ])
        ),
      },
    ],
  },

  // ===================== MÃO ESQUERDA =====================
  {
    id: 'hammer-on',
    name: 'Hammer-on',
    aka: 'Ligado ascendente',
    group: 'Mão esquerda',
    summary: 'A mão direita toca a primeira nota; a segunda sai da batida de um dedo da esquerda numa casa mais aguda da mesma corda.',
    symbol: 'H, com ligadura',
    rightHand: ['Toque só a primeira nota e deixe a corda soar. Não toque de novo na segunda.'],
    leftHand: [
      'Mantenha o primeiro dedo pressionado durante toda a ligadura.',
      'Desça o outro dedo rápido e perpendicular ao braço, logo atrás do traste.',
      'O que dá volume é a velocidade do dedo, com a mão relaxada.',
    ],
    sound: 'Segunda nota ligada, sem ataque da mão direita e com volume próximo ao da primeira.',
    mistakes: [
      'Descer o dedo devagar: a corda para e a segunda nota some.',
      'Cair no meio da casa em vez de perto do traste.',
      'Adiantar o hammer. As duas notas têm a duração escrita.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: 'Se as duas notas soaram na altura certa e no tempo.',
      cannot: 'Se a segunda nota foi ligada ou tocada de novo pela mão direita.',
    },
    exercises: [
      {
        id: 'hammer-1',
        title: 'Dedos 1 e 3',
        goal: 'Igualar o volume das duas notas.',
        bpm: 65,
        targetBpm: 110,
        steps: (['A', 'D'] as const).flatMap((s) =>
          times(4, (i) => [n(s, 3, 1, 0.5, 'finger', im(i)), n(s, 5, 3, 0.5, 'hammer')])
        ),
      },
      {
        id: 'hammer-2',
        title: 'Quatro dedos por corda',
        goal: 'Tirar quatro notas com um só toque da mão direita. Se o punho doer, pare e descanse.',
        bpm: 50,
        targetBpm: 85,
        steps: (['A', 'D', 'G', 'G', 'D', 'A', 'E', 'E'] as const).flatMap((s, i) => [
          n(s, 5, 1, 0.25, 'finger', im(i)),
          n(s, 6, 2, 0.25, 'hammer'),
          n(s, 7, 3, 0.25, 'hammer'),
          n(s, 8, 4, 0.25, 'hammer'),
        ]),
      },
      {
        id: 'hammer-3',
        title: 'Levada em Dó com ligados',
        goal: 'Usar o hammer-on como enfeite sem empurrar o tempo.',
        bpm: 75,
        targetBpm: 110,
        steps: [
          n('A', 3, 1, 0.5, 'finger', 'i'), n('A', 3, 1, 0.5, 'finger', 'm'),
          n('D', 3, 1, 0.25, 'finger', 'i'), n('D', 5, 3, 0.25, 'hammer'), n('A', 3, 1, 0.5, 'finger', 'm'),
          n('A', 3, 1, 0.5, 'finger', 'i'), n('A', 3, 1, 0.5, 'finger', 'm'),
          n('G', 3, 1, 0.25, 'finger', 'i'), n('G', 5, 3, 0.25, 'hammer'), n('D', 5, 3, 0.5, 'finger', 'm'),
        ],
      },
    ],
  },
  {
    id: 'pull-off',
    name: 'Pull-off',
    aka: 'Ligado descendente',
    group: 'Mão esquerda',
    summary: 'O dedo que segura a nota aguda sai puxando a corda de lado, e soa a nota mais grave que já estava presa.',
    symbol: 'PO, com ligadura',
    rightHand: ['Toque só a primeira nota da ligadura.'],
    leftHand: [
      'Prenda as duas casas antes de tocar, ou use a corda solta como nota de chegada.',
      'Puxe o dedo de leve para baixo, em direção ao chão. Só levantar não faz a corda vibrar de novo.',
      'Segure firme o dedo da nota de chegada, para a corda não sair do lugar.',
    ],
    sound: 'Segunda nota clara, sem estalo e sem a corda vizinha soando.',
    mistakes: [
      'Levantar o dedo na vertical: a nota de chegada quase não soa.',
      'Puxar demais e esbarrar na corda ao lado.',
      'Desafinar a nota aguda, puxando a corda antes da hora.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: 'Se as duas notas soaram na altura certa e no tempo.',
      cannot: 'Se a segunda nota foi ligada ou tocada de novo pela mão direita.',
    },
    exercises: [
      {
        id: 'pull-1',
        title: 'Dedos 3 e 1',
        goal: 'Fazer a nota de chegada soar tão clara quanto a primeira.',
        bpm: 65,
        targetBpm: 110,
        steps: (['A', 'D'] as const).flatMap((s) =>
          times(4, (i) => [n(s, 5, 3, 0.5, 'finger', im(i)), n(s, 3, 1, 0.5, 'pull')])
        ),
      },
      {
        id: 'pull-2',
        title: 'Descida em Ré maior até a corda solta',
        goal: 'Encadear dois pull-offs, o último para a corda solta.',
        bpm: 60,
        targetBpm: 95,
        steps: [
          ...(['G', 'D', 'A'] as const).flatMap((s, i) => [
            n(s, 4, 3, 0.25, 'finger', im(i)),
            n(s, 2, 1, 0.25, 'pull'),
            n(s, 0, 0, 0.5, 'pull'),
          ]),
          n('D', 0, 0, 1, 'finger', 'm'),
        ],
      },
      {
        id: 'pull-3',
        title: 'Trinado com um toque a cada dois tempos',
        goal: 'Sustentar o som alternando hammer-on e pull-off.',
        bpm: 55,
        targetBpm: 90,
        steps: (['D', 'D', 'G', 'G'] as const).flatMap((s, g) =>
          times(4, (i) => [
            i === 0 ? n(s, 3, 1, 0.25, 'finger', im(g)) : n(s, 3, 1, 0.25, 'pull'),
            n(s, 5, 3, 0.25, 'hammer'),
          ])
        ),
      },
    ],
  },
  {
    id: 'slide',
    name: 'Slide',
    aka: 'Glissando, arraste',
    group: 'Mão esquerda',
    summary: 'O mesmo dedo desliza de uma casa a outra sem soltar a corda. Serve de efeito e para mudar de posição.',
    symbol: '/ subindo, \\ descendo',
    rightHand: ['Toque só a nota de partida. No slide ligado, a de chegada soa pela vibração que resta.'],
    leftHand: [
      'Mantenha a pressão durante todo o caminho. Se aliviar, a nota morre antes de chegar.',
      'Mova o braço inteiro. O polegar acompanha atrás do braço do baixo.',
      'Olhe para a casa de destino, não para o dedo.',
    ],
    sound: 'Os semitons do caminho passam rápido e a nota de chegada fica firme, afinada e no tempo.',
    mistakes: [
      'Passar da casa ou parar antes dela.',
      'Sair cedo demais e chegar adiantado. A nota de partida vale a duração dela.',
      'Polegar preso, que torce o punho no meio do caminho.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: 'A altura e o tempo das notas de partida e de chegada.',
      cannot: 'A qualidade do arraste entre as duas, nem se a chegada foi tocada de novo.',
    },
    exercises: [
      {
        id: 'slide-1',
        title: 'Dois trastes, ida',
        goal: 'Chegar exatamente no tempo 2 e no tempo 4.',
        bpm: 65,
        targetBpm: 110,
        steps: (['A', 'D'] as const).flatMap((s) =>
          times(2, (i) => [n(s, 3, 1, 1, 'finger', im(i)), n(s, 5, 1, 1, 'slide')])
        ),
      },
      {
        id: 'slide-2',
        title: 'Um toque, quatro notas',
        goal: 'Manter pressão suficiente para a última nota ainda soar.',
        bpm: 75,
        targetBpm: 110,
        steps: (['A', 'D'] as const).flatMap((s, i) => [
          n(s, 3, 1, 1, 'finger', im(i)),
          n(s, 7, 1, 1, 'slide'),
          n(s, 5, 1, 1, 'slide'),
          n(s, 3, 1, 1, 'slide'),
        ]),
      },
      {
        id: 'slide-3',
        title: 'Mudança de posição na pentatônica de Dó maior',
        goal: 'Subir da casa 3 à casa 10 usando o slide como ponte entre as posições.',
        bpm: 65,
        targetBpm: 100,
        steps: [
          n('A', 3, 1, 0.5, 'finger', 'i'), n('A', 5, 3, 0.5, 'finger', 'm'), n('A', 7, 3, 0.5, 'slide'),
          n('D', 5, 1, 0.5, 'finger', 'i'), n('D', 7, 3, 0.5, 'finger', 'm'), n('D', 10, 3, 0.5, 'slide'),
          n('G', 9, 2, 0.5, 'finger', 'i'), n('D', 10, 3, 0.5, 'finger', 'i'),
          n('G', 9, 2, 0.5, 'finger', 'm'), n('D', 10, 3, 0.5, 'finger', 'm'), n('D', 7, 3, 0.5, 'slide'),
          n('D', 5, 1, 0.5, 'finger', 'i'), n('A', 7, 3, 0.5, 'finger', 'i'), n('A', 5, 3, 0.5, 'slide'),
          n('A', 3, 1, 1, 'finger', 'm'),
        ],
      },
    ],
  },
  {
    id: 'bend',
    name: 'Bend',
    aka: 'Esticada da corda',
    group: 'Mão esquerda',
    summary: 'O dedo empurra ou puxa a corda de lado e a nota sobe. No baixo, com cordas mais grossas, o comum é de um quarto de tom a um semitom.',
    symbol: '¼ = 50 cents, ½ = 1 semitom',
    rightHand: ['Toque uma vez e deixe soar. Abafe as cordas vizinhas, que o dedo vai encostar.'],
    leftHand: [
      'Use o dedo 3 com o 1 e o 2 ajudando atrás dele, na mesma corda.',
      'Na corda G, empurre para cima, em direção à corda D. Nas cordas E e A, puxe para baixo. Assim a corda não escapa do braço.',
      'A força vem do giro do punho, com o indicador apoiado na borda do braço.',
      'Memorize a nota de destino antes. O bend tem altura certa para chegar.',
    ],
    sound: 'A nota sobe de forma contínua, chega à altura escolhida e fica parada nela.',
    mistakes: [
      'Bend sem alvo, que para entre uma nota e outra sem intenção.',
      'Empurrar só com um dedo.',
      'Escolher as primeiras casas, onde a corda está mais dura. Da casa 7 em diante fica mais fácil.',
    ],
    mic: {
      level: 'medidor',
      measures: 'Quantos cents a nota subiu, a partir da altura em que ela começou. Use o medidor desta página.',
      cannot: 'Bends rápidos: a nota precisa soar por pelo menos meio segundo. No exercício corrido, só a nota de partida é avaliada.',
    },
    meter: 'bend',
    exercises: [
      {
        id: 'bend-1',
        title: 'Nota reta, quarto de tom, semitom',
        goal: 'Ouvir o alvo (casa 8) e depois chegar nele esticando a partir da casa 7.',
        bpm: 60,
        targetBpm: 80,
        steps: [
          n('G', 7, 3, 2, 'finger', 'i'),
          n('G', 7, 3, 2, 'bend', 'm', 50),
          n('G', 8, 4, 2, 'finger', 'i'),
          n('G', 7, 3, 2, 'bend', 'm', 100),
        ],
      },
      {
        id: 'bend-2',
        title: 'Frase de blues em Lá menor',
        goal: 'Colocar o quarto de tom dentro de uma frase.',
        bpm: 65,
        targetBpm: 95,
        steps: [
          n('G', 7, 3, 1, 'bend', 'i', 50),
          n('G', 5, 1, 0.5, 'finger', 'm'),
          n('D', 7, 3, 0.5, 'finger', 'm'),
          n('D', 5, 1, 0.5, 'finger', 'i'),
          n('D', 7, 3, 1.5, 'finger', 'm'),
        ],
      },
    ],
  },
  {
    id: 'vibrato',
    name: 'Vibrato',
    group: 'Mão esquerda',
    summary: 'Oscilação regular da altura numa nota longa. Dá sustentação e expressão ao fim das frases.',
    symbol: '∿∿∿ sobre a nota',
    rightHand: ['Toque uma vez, com ataque suficiente para a nota durar.'],
    leftHand: [
      'Transversal: pequenos bends repetidos, esticando a corda e voltando. A altura só sobe a partir da nota. É o mais usado em baixo com trastes.',
      'Longitudinal: o dedo rola ao longo da corda, como no violoncelo. Com trastes, o efeito é sutil.',
      'Comece com a nota reta e só depois oscile.',
      'Volte sempre à altura original em cada ciclo.',
    ],
    sound: 'Oscilação regular. Como ponto de partida para estudo, busque perto de 4 a 6 ciclos por segundo e 20 a 40 cents. Não é regra: varia com o estilo.',
    mistakes: [
      'Vibrato nervoso, rápido e irregular. Pratique contando ciclos com o metrônomo.',
      'Não voltar à nota: ela fica alta o tempo todo.',
      'Vibrar em todas as notas longas.',
    ],
    mic: {
      level: 'medidor',
      measures: 'Velocidade, profundidade aproximada e regularidade da oscilação. Use o medidor desta página.',
      cannot: 'Oscilações abaixo de 8 cents, que se confundem com a variação natural da nota. A profundidade é estimada, porque a análise suaviza a oscilação.',
    },
    meter: 'vibrato',
    exercises: [
      {
        id: 'vibrato-1',
        title: 'Nota reta e nota com vibrato',
        goal: 'Sentir a diferença: um compasso parado, um compasso oscilando.',
        bpm: 60,
        targetBpm: 60,
        steps: [n('D', 7, 3, 4, 'finger', 'i'), n('D', 7, 3, 4, 'vibrato', 'm')],
      },
      {
        id: 'vibrato-2',
        title: 'Fim de frase',
        goal: 'Entrar com o vibrato só na nota longa.',
        bpm: 70,
        targetBpm: 90,
        steps: [
          n('D', 5, 1, 0.5, 'finger', 'i'), n('D', 7, 3, 0.5, 'finger', 'm'), n('G', 5, 1, 3, 'vibrato', 'i'),
          n('G', 7, 3, 0.5, 'finger', 'm'), n('G', 5, 1, 0.5, 'finger', 'i'), n('D', 7, 3, 3, 'vibrato', 'i'),
        ],
      },
    ],
  },

  // ===================== DUAS MÃOS =====================
  {
    id: 'tapping',
    name: 'Tapping',
    aka: 'Toque com as duas mãos no braço',
    group: 'Duas mãos',
    summary: 'A mão direita também martela casas no braço. Permite saltos grandes na mesma corda e arpejos rápidos.',
    symbol: '+ sobre a nota',
    rightHand: [
      'Bata com a ponta do indicador ou do médio logo atrás do traste, como num hammer-on.',
      'Ao sair, puxe de leve para o lado: é um pull-off da mão direita, e faz soar a nota presa pela esquerda.',
      'Apoie o polegar na borda do braço para dar estabilidade.',
    ],
    leftHand: [
      'Prenda a nota de chegada antes de o dedo da direita sair.',
      'Use hammer-ons para as notas do meio.',
      'Abafe as cordas soltas com os dedos livres.',
    ],
    sound: 'Todas as notas ligadas, com volume parecido. Compressão moderada e cordas baixas ajudam.',
    mistakes: [
      'Cordas soltas zumbindo atrás dos dedos. Uma espuma ou fita perto da pestana resolve no estudo.',
      'Bater forte e sair fraco: a nota puxada some.',
      'Acelerar no trecho mais fácil. Grupos de quatro notas pedem metrônomo.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: PITCH_AND_TIME,
      cannot: 'Qual mão tocou a nota. Em andamento alto as notas ficam curtas demais e saem da avaliação.',
    },
    exercises: [
      {
        id: 'tap-1',
        title: 'Tap na casa 12 e pull-off na 5',
        goal: 'Igualar o volume do tap e da nota puxada.',
        bpm: 60,
        targetBpm: 110,
        steps: (['D', 'G'] as const).flatMap((s) =>
          times(4, () => [n(s, 12, 0, 0.5, 'tap', '+i'), n(s, 5, 1, 0.5, 'pull')])
        ),
      },
      {
        id: 'tap-2',
        title: 'Arpejos de Sol menor e Dó menor',
        goal: 'Manter as semicolcheias iguais entre tap, pull-off e hammer-on.',
        bpm: 50,
        targetBpm: 90,
        steps: (['D', 'G'] as const).flatMap((s) =>
          times(4, () => [
            n(s, 12, 0, 0.25, 'tap', '+i'),
            n(s, 5, 1, 0.25, 'pull'),
            n(s, 8, 4, 0.25, 'hammer'),
            n(s, 5, 1, 0.25, 'pull'),
          ])
        ),
      },
    ],
  },
  {
    id: 'harmonicos',
    name: 'Harmônicos naturais',
    group: 'Duas mãos',
    summary: 'O dedo só encosta na corda solta num ponto exato e isola um harmônico, com som de sino.',
    symbol: '<12>, <7>, <5>',
    rightHand: [
      'Toque mais perto da ponte: os harmônicos saem com mais força.',
      'Ataque firme e curto.',
    ],
    leftHand: [
      'Encoste a polpa do dedo sem pressionar, exatamente em cima do traste, e não atrás dele.',
      'Tire o dedo assim que a nota soar, para a corda vibrar livre.',
      'Casa 12: uma oitava acima da corda solta. Casa 7: uma oitava e uma quinta. Casa 5: duas oitavas.',
    ],
    sound: 'Nota limpa, aguda e longa, que continua soando depois que o dedo sai.',
    mistakes: [
      'Encostar no meio da casa: a corda abafa e sai uma ghost note.',
      'Pressionar a corda até o traste.',
      'Demorar a tirar o dedo.',
    ],
    mic: {
      level: 'altura-tempo',
      measures: 'Altura e tempo. Nas casas 7 e 5 a altura confirma o harmônico, porque a nota presa nessas casas é outra.',
      cannot: 'Se na casa 12 foi harmônico ou nota presa: as duas têm a mesma altura.',
    },
    exercises: [
      {
        id: 'harm-1',
        title: 'Casas 12, 7 e 5',
        goal: 'Achar o ponto exato em cada casa. A 5 exige mais precisão.',
        bpm: 60,
        targetBpm: 90,
        steps: [12, 7, 5].flatMap((f) => [
          ...(['G', 'D', 'A'] as const).map((s, i) => n(s, f, 3, 1, 'harmonic', im(i))),
          rest(1),
        ]),
      },
      {
        id: 'harm-2',
        title: 'Afinar por harmônicos',
        goal: 'A casa 5 de uma corda e a casa 7 da corda seguinte dão a mesma nota. Se houver batimento entre elas, ajuste. O método deixa cerca de 2 cents de diferença por corda em relação ao afinador.',
        bpm: 60,
        targetBpm: 60,
        steps: [
          n('A', 5, 3, 2, 'harmonic', 'i'),
          n('D', 7, 3, 2, 'harmonic', 'm'),
          n('D', 5, 3, 2, 'harmonic', 'i'),
          n('G', 7, 3, 2, 'harmonic', 'm'),
        ],
      },
    ],
  },
];

export function findTechnique(id: string): Technique | undefined {
  return TECHNIQUES.find((t) => t.id === id);
}
