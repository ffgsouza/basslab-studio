import { BASS_TUNINGS } from '../music/tuning';
import { NoteTechnique, PlayableSong, SongNote } from '../music/types';

export type CurriculumLevel =
  | 'Iniciante'
  | 'Intermediário'
  | 'Brasileiro & Groove'
  | 'Avançado';

export interface AcademicLesson {
  id: string;
  number: number;
  level: CurriculumLevel;
  category: string;
  title: string;
  subtitle: string;
  referenceMethod: string;
  objective: string;
  theoryNotes: string;
  intervalFormula: string;
  techniqueChecklist: string[];
  scaleOverlay?: {
    rootPc: number;
    scaleId: string;
  };
  song: PlayableSong;
}

interface RawStep {
  stringIndex: number;
  fret: number;
  finger: 0 | 1 | 2 | 3 | 4;
  dur?: number;
  chord?: string;
  tech?: NoteTechnique;
}

const STD4 = BASS_TUNINGS['4-standard'];

function buildLessonSong(
  id: string,
  title: string,
  bpm: number,
  timeSignature: [number, number],
  steps: RawStep[]
): PlayableSong {
  let beat = 0;
  const notes: SongNote[] = steps.map((st, idx) => {
    const str = STD4.strings[st.stringIndex] ?? STD4.strings[0];
    const dur = st.dur ?? 1;
    const note: SongNote = {
      id: `${id}-n-${idx}`,
      midi: str.midi + st.fret,
      stringIndex: st.stringIndex,
      fret: st.fret,
      finger: st.finger,
      startBeat: beat,
      durationBeats: dur * 0.92,
      chordLabel: st.chord,
      technique: st.tech ?? 'normal',
    };
    beat += dur;
    return note;
  });

  return {
    id,
    title,
    artist: 'Academia BassLab',
    source: 'lesson',
    bpm,
    timeSignature,
    stringCount: 4,
    notes,
  };
}

export const ACADEMIC_CURRICULUM: AcademicLesson[] = [
  // ===================== NÍVEL 1: INICIANTE =====================
  {
    id: 'lesson-01',
    number: 1,
    level: 'Iniciante',
    category: 'Técnica & Pulso',
    title: 'Cordas Soltas & Alternância i-m',
    subtitle: 'Fundação rítmica e controle de abafamento (E-A-D-G)',
    referenceMethod: 'Hal Leonard Bass Method Vol. 1 / Berklee Bass Lab',
    objective: 'Desenvolver ataque consistente alternando os dedos indicador (i) e médio (m) da mão direita mantendo a mão esquerda relaxada.',
    theoryNotes:
      'No contrabaixo elétrico moderno (pizzicato), alternamos estritamente indicador e médio como se caminhassem sobre as cordas. Ao tocar uma corda aguda (D ou G), apoie o polegar da mão direita na corda mais grave ou no captador, e use a mão esquerda apenas para abafar as cordas que não estão soando.',
    intervalFormula: 'E1 (41.2 Hz) • A1 (55.0 Hz) • D2 (73.4 Hz) • G2 (98.0 Hz)',
    techniqueChecklist: [
      'Alterne indicador (i) e médio (m) em todas as semínimas.',
      'Apoie o dedo que acabou de tocar na corda imediatamente acima (rest stroke).',
      'Evite que duas cordas soltas soem ao mesmo tempo — abafe a anterior.',
    ],
    song: buildLessonSong('lesson-01', 'Lição 1: Cordas Soltas & Pulso', 80, [4, 4], [
      { stringIndex: 0, fret: 0, finger: 0, chord: 'E' },
      { stringIndex: 0, fret: 0, finger: 0 },
      { stringIndex: 0, fret: 0, finger: 0 },
      { stringIndex: 0, fret: 0, finger: 0 },
      { stringIndex: 1, fret: 0, finger: 0, chord: 'A' },
      { stringIndex: 1, fret: 0, finger: 0 },
      { stringIndex: 1, fret: 0, finger: 0 },
      { stringIndex: 1, fret: 0, finger: 0 },
      { stringIndex: 2, fret: 0, finger: 0, chord: 'D' },
      { stringIndex: 2, fret: 0, finger: 0 },
      { stringIndex: 2, fret: 0, finger: 0 },
      { stringIndex: 2, fret: 0, finger: 0 },
      { stringIndex: 3, fret: 0, finger: 0, chord: 'G' },
      { stringIndex: 3, fret: 0, finger: 0 },
      { stringIndex: 2, fret: 0, finger: 0, chord: 'D' },
      { stringIndex: 0, fret: 0, finger: 0, chord: 'E' },
    ]),
  },
  {
    id: 'lesson-02',
    number: 2,
    level: 'Iniciante',
    category: 'Digitação & Ergonomia',
    title: 'Exercício Cromático 1-2-3-4 ("Aranha")',
    subtitle: 'Sistema Um Dedo por Casa (One Finger Per Fret)',
    referenceMethod: 'Ed Friedland — Building Rock Bass Lines / Berklee',
    objective: 'Sincronizar as duas mãos e fortalecer os dedos 3 e 4 (anelar e mínimo) mantendo o polegar posicionado atrás do braço.',
    theoryNotes:
      'Nas primeiras casas do contrabaixo, a distância entre os trastes é maior. Na região entre as casas 1 e 4 você pode usar o método Simandl (1-2-4) ou o One Finger Per Fret (1-2-3-4) da casa 5 em diante. Aqui praticamos o cromatismo 1-2-3-4 a partir da casa 5 para construir independência sem tensão no pulso.',
    intervalFormula: 'Cromático: 1/2 tom por casa (A2 -> B -> C -> C# -> D...)',
    techniqueChecklist: [
      'Pressione a corda bem próximo ao traste metálico (sem pisar em cima dele).',
      'Mantenha os dedos já tocados encostados na corda ao subir (1, depois 1+2, 1+2+3, 1+2+3+4).',
      'Polegar atrás do braço alinhado com o dedo 2.',
    ],
    song: buildLessonSong('lesson-02', 'Lição 2: Cromático 1-2-3-4', 84, [4, 4], [
      { stringIndex: 0, fret: 5, finger: 1, chord: 'A' },
      { stringIndex: 0, fret: 6, finger: 2 },
      { stringIndex: 0, fret: 7, finger: 3 },
      { stringIndex: 0, fret: 8, finger: 4 },
      { stringIndex: 1, fret: 5, finger: 1, chord: 'D' },
      { stringIndex: 1, fret: 6, finger: 2 },
      { stringIndex: 1, fret: 7, finger: 3 },
      { stringIndex: 1, fret: 8, finger: 4 },
      { stringIndex: 2, fret: 5, finger: 1, chord: 'G' },
      { stringIndex: 2, fret: 6, finger: 2 },
      { stringIndex: 2, fret: 7, finger: 3 },
      { stringIndex: 2, fret: 8, finger: 4 },
      { stringIndex: 3, fret: 8, finger: 4, chord: 'C' },
      { stringIndex: 3, fret: 7, finger: 3 },
      { stringIndex: 3, fret: 6, finger: 2 },
      { stringIndex: 3, fret: 5, finger: 1 },
    ]),
  },
  {
    id: 'lesson-03',
    number: 3,
    level: 'Iniciante',
    category: 'Geografia do Braço',
    title: 'Notas Naturais nas Cordas E e A (Casas 0–5)',
    subtitle: 'Leitura e localização instantânea dos tons principais',
    referenceMethod: 'Ariane Cap — Music Theory for the Bass Player',
    objective: 'Memorizar as notas naturais (sem acidentes) nas cordas E e A até a 5ª casa, entendendo onde ficam os semitons naturais (E-F e B-C).',
    theoryNotes:
      'Entre E e F e entre B e C existe apenas 1 semitom (1 casa). Todas as outras notas naturais se separam por 1 tom (2 casas). Dominar as casas 0 a 5 nas cordas E e A já permite tocar a maioria das cifras básicas em qualquer banda.',
    intervalFormula: 'Corda E: E(0)-F(1)-G(3)-A(5) | Corda A: A(0)-B(2)-C(3)-D(5)',
    techniqueChecklist: [
      'Cante ou fale o nome da nota em voz alta ao pressionar cada casa.',
      'Observe a simetria de oitava: Casa 3 na corda E (G1) e Casa 5 na corda D (G2).',
    ],
    song: buildLessonSong('lesson-03', 'Lição 3: Mapa das Notas Naturais', 78, [4, 4], [
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em' },
      { stringIndex: 0, fret: 1, finger: 1, chord: 'F' },
      { stringIndex: 0, fret: 3, finger: 3, chord: 'G' },
      { stringIndex: 0, fret: 5, finger: 4, chord: 'A' },
      { stringIndex: 1, fret: 0, finger: 0, chord: 'Am' },
      { stringIndex: 1, fret: 2, finger: 2, chord: 'B' },
      { stringIndex: 1, fret: 3, finger: 3, chord: 'C' },
      { stringIndex: 1, fret: 5, finger: 4, chord: 'D' },
      { stringIndex: 1, fret: 3, finger: 3, chord: 'C' },
      { stringIndex: 1, fret: 2, finger: 2, chord: 'B' },
      { stringIndex: 1, fret: 0, finger: 0, chord: 'A' },
      { stringIndex: 0, fret: 3, finger: 3, chord: 'G' },
      { stringIndex: 0, fret: 1, finger: 1, chord: 'F' },
      { stringIndex: 0, fret: 0, finger: 0, chord: 'E' },
    ]),
  },
  {
    id: 'lesson-04',
    number: 4,
    level: 'Iniciante',
    category: 'Escalas Fundamentais',
    title: 'Escala Maior em 1 Oitava (Dó Maior)',
    subtitle: 'Shape acadêmico padrão com dedo 2 na tônica',
    referenceMethod: 'Berklee Electric Bass Method / Shape Móvel Universal',
    objective: 'Executar a escala maior em uma oitava usando o padrão universal 2-4 / 1-2-4 / 1-3-4.',
    theoryNotes:
      'A escala maior segue a fórmula T - T - st - T - T - T - st (Tom e Semitom). Começando a tônica com o dedo 2 (médio) na casa 3 da corda A (nota C), você cria um desenho móvel: se deslocar o mesmo shape para a casa 5 da corda E terá Lá Maior!',
    intervalFormula: 'R - 2 - 3 - 4 - 5 - 6 - 7 - 8 (0, 2, 4, 5, 7, 9, 11, 12)',
    techniqueChecklist: [
      'Inicie C (casa 3 da corda A) com o dedo 2 (médio).',
      'Mantenha a mão parada na posição 2 — sem deslizar o braço.',
      'Suba e desça com ritmo firme em semínimas.',
    ],
    scaleOverlay: { rootPc: 0, scaleId: 'major' },
    song: buildLessonSong('lesson-04', 'Lição 4: Escala de Dó Maior (1 Oitava)', 90, [4, 4], [
      { stringIndex: 1, fret: 3, finger: 2, chord: 'C' },
      { stringIndex: 1, fret: 5, finger: 4 },
      { stringIndex: 2, fret: 2, finger: 1 },
      { stringIndex: 2, fret: 3, finger: 2 },
      { stringIndex: 2, fret: 5, finger: 4 },
      { stringIndex: 3, fret: 2, finger: 1 },
      { stringIndex: 3, fret: 4, finger: 3 },
      { stringIndex: 3, fret: 5, finger: 4 },
      { stringIndex: 3, fret: 5, finger: 4, chord: 'C' },
      { stringIndex: 3, fret: 4, finger: 3 },
      { stringIndex: 3, fret: 2, finger: 1 },
      { stringIndex: 2, fret: 5, finger: 4 },
      { stringIndex: 2, fret: 3, finger: 2 },
      { stringIndex: 2, fret: 2, finger: 1 },
      { stringIndex: 1, fret: 5, finger: 4 },
      { stringIndex: 1, fret: 3, finger: 2 },
    ]),
  },
  {
    id: 'lesson-05',
    number: 5,
    level: 'Iniciante',
    category: 'Harmonia & Tríades',
    title: 'Tônica–Quinta–Oitava & Tríades Maiores/Menores',
    subtitle: 'A espinha dorsal de 80% das linhas de baixo populares',
    referenceMethod: 'Hal Leonard Bass Method Vol. 1 & 2',
    objective: 'Visualizar imediatamente no braço a 3ª maior, 3ª menor, 5ª justa e oitava a partir de qualquer tônica.',
    theoryNotes:
      'A quinta justa está sempre 1 corda abaixo (mais aguda) e 2 casas à frente da tônica. A oitava está 2 cordas abaixo e 2 casas à frente. Já a 3ª maior define o acorde maior (1 casa atrás na corda abaixo), e a 3ª menor fica 2 casas atrás na corda abaixo.',
    intervalFormula: 'Tríade Maior: R - 3 - 5 | Tríade Menor: R - b3 - 5',
    techniqueChecklist: [
      'Toque o padrão R–5–8 com firmeza sem deixar as cordas ressoarem juntas.',
      'Compare auditivamente a passagem da tríade de G Maior para Em (menor).',
    ],
    scaleOverlay: { rootPc: 7, scaleId: 'triad-maj' },
    song: buildLessonSong('lesson-05', 'Lição 5: Tríades & Tônica-Quinta (G - Em - C - D)', 92, [4, 4], [
      // G major triad
      { stringIndex: 0, fret: 3, finger: 2, chord: 'G' },
      { stringIndex: 1, fret: 2, finger: 1 },
      { stringIndex: 1, fret: 5, finger: 4 },
      { stringIndex: 2, fret: 5, finger: 4 },
      // Em triad
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em' },
      { stringIndex: 0, fret: 3, finger: 3 },
      { stringIndex: 1, fret: 2, finger: 2 },
      { stringIndex: 2, fret: 2, finger: 2 },
      // C major triad
      { stringIndex: 1, fret: 3, finger: 2, chord: 'C' },
      { stringIndex: 2, fret: 2, finger: 1 },
      { stringIndex: 2, fret: 5, finger: 4 },
      { stringIndex: 3, fret: 5, finger: 4 },
      // D major triad
      { stringIndex: 1, fret: 5, finger: 2, chord: 'D' },
      { stringIndex: 2, fret: 4, finger: 1 },
      { stringIndex: 2, fret: 7, finger: 4 },
      { stringIndex: 1, fret: 5, finger: 2 },
    ]),
  },

  // ===================== NÍVEL 2: INTERMEDIÁRIO =====================
  {
    id: 'lesson-06',
    number: 6,
    level: 'Intermediário',
    category: 'Pentatônicas & Blues',
    title: 'Pentatônica Menor & Escala Blues em Lá',
    subtitle: 'Box móvel com blue note (b5) para grooves e solos',
    referenceMethod: 'Joe Hubbard — Bass Fretboard Workbook',
    objective: 'Dominar o box principal da pentatônica menor e incluir a blue note (b5) como nota de passagem expressiva.',
    theoryNotes:
      'A pentatônica menor elimina os intervalos de 2ª e b6 da escala menor natural, eliminando choques harmônicos e criando frases fortes em rock, blues e funk. Ao adicionar a b5 (Eb sobre Lá), obtemos a Escala Blues de 6 notas.',
    intervalFormula: 'R - b3 - 4 - (b5) - 5 - b7',
    techniqueChecklist: [
      'Atenção ao salto de 3 casas na corda E (casas 5 e 8).',
      'Use a b5 (casa 6 na corda A) como passagem rápida entre D e E.',
    ],
    scaleOverlay: { rootPc: 9, scaleId: 'blues' },
    song: buildLessonSong('lesson-06', 'Lição 6: Escala Blues em Lá (Lá Menor)', 96, [4, 4], [
      { stringIndex: 0, fret: 5, finger: 1, chord: 'Am7', dur: 0.5 },
      { stringIndex: 0, fret: 8, finger: 4, dur: 0.5 },
      { stringIndex: 1, fret: 5, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 6, finger: 2, dur: 0.5, tech: 'slide' },
      { stringIndex: 1, fret: 7, finger: 3, dur: 0.5 },
      { stringIndex: 2, fret: 5, finger: 1, dur: 0.5 },
      { stringIndex: 2, fret: 7, finger: 3, dur: 1 },
      { stringIndex: 2, fret: 7, finger: 3, chord: 'Am7', dur: 0.5 },
      { stringIndex: 2, fret: 5, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 7, finger: 3, dur: 0.5 },
      { stringIndex: 1, fret: 6, finger: 2, dur: 0.5 },
      { stringIndex: 1, fret: 5, finger: 1, dur: 0.5 },
      { stringIndex: 0, fret: 8, finger: 4, dur: 0.5 },
      { stringIndex: 0, fret: 5, finger: 1, dur: 1 },
    ]),
  },
  {
    id: 'lesson-07',
    number: 7,
    level: 'Intermediário',
    category: 'Formas & Repertório',
    title: 'Blues 12 Compassos em Lá (Box Pattern)',
    subtitle: 'Levada clássica R–3–5–6–b7 sobre I7–IV7–V7',
    referenceMethod: 'Hal Leonard Blues Bass',
    objective: 'Tocar a forma completa do Blues em 12 compassos conectando os acordes A7, D7 e E7 com o clichê clássico de contrabaixo.',
    theoryNotes:
      'O padrão R - 3 - 5 - 6 - b7 - 6 - 5 - 3 em colcheias (ou shuffle) é uma das linhas mais importantes da história do contrabaixo (presente de Ray Brown a Tommy Shannon e Duck Dunn). Observe o mesmo desenho geométrico transposto da corda E (A7) para a corda A (D7 e E7).',
    intervalFormula: 'R - 3 - 5 - 6 - b7 - 6 - 5 - 3',
    techniqueChecklist: [
      'Mantenha o pulso constante sem acelerar na troca para D7 e E7.',
      'Garanta duração uniforme entre as notas.',
    ],
    scaleOverlay: { rootPc: 9, scaleId: 'arp-dom7' },
    song: buildLessonSong('lesson-07', 'Lição 7: Blues Box em Lá (A7 - D7 - E7)', 104, [4, 4], [
      // Bar 1: A7
      { stringIndex: 0, fret: 5, finger: 2, chord: 'A7', dur: 0.5 },
      { stringIndex: 1, fret: 4, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 7, finger: 4, dur: 0.5 },
      { stringIndex: 2, fret: 4, finger: 1, dur: 0.5 },
      { stringIndex: 2, fret: 5, finger: 2, dur: 0.5 },
      { stringIndex: 2, fret: 4, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 7, finger: 4, dur: 0.5 },
      { stringIndex: 1, fret: 4, finger: 1, dur: 0.5 },
      // Bar 2: D7
      { stringIndex: 1, fret: 5, finger: 2, chord: 'D7', dur: 0.5 },
      { stringIndex: 2, fret: 4, finger: 1, dur: 0.5 },
      { stringIndex: 2, fret: 7, finger: 4, dur: 0.5 },
      { stringIndex: 3, fret: 4, finger: 1, dur: 0.5 },
      { stringIndex: 3, fret: 5, finger: 2, dur: 0.5 },
      { stringIndex: 3, fret: 4, finger: 1, dur: 0.5 },
      { stringIndex: 2, fret: 7, finger: 4, dur: 0.5 },
      { stringIndex: 2, fret: 4, finger: 1, dur: 0.5 },
      // Turnaround: E7 -> D7 -> A7 -> E7
      { stringIndex: 1, fret: 7, finger: 2, chord: 'E7', dur: 1 },
      { stringIndex: 2, fret: 6, finger: 1, dur: 1 },
      { stringIndex: 1, fret: 5, finger: 2, chord: 'D7', dur: 1 },
      { stringIndex: 2, fret: 4, finger: 1, dur: 1 },
      { stringIndex: 0, fret: 5, finger: 2, chord: 'A7', dur: 1 },
      { stringIndex: 1, fret: 4, finger: 1, dur: 1 },
      { stringIndex: 1, fret: 7, finger: 4, chord: 'E7', dur: 2 },
    ]),
  },
  {
    id: 'lesson-08',
    number: 8,
    level: 'Intermediário',
    category: 'Arpejos de Tétrades',
    title: 'Os 4 Arpejos Essenciais: Maj7, m7, Dom7 e m7b5',
    subtitle: 'Mapeando o campo harmônico maior em tétrades',
    referenceMethod: 'Berklee Bass — Chord Tones & Arpeggios',
    objective: 'Distinguir e tocar de forma fluida os 4 tipos de arpejos de 4 notas que formam 90% das progressões de Jazz, MPB e Pop.',
    theoryNotes:
      'Enquanto as tríades definem maior/menor, é a 7ª (7M ou b7) que define a função harmônica de cada acorde. Aqui tocamos a cadência Dm7 (ii) -> G7 (V) -> Cmaj7 (I) -> Bm7b5 (viiø) usando apenas notas dos arpejos.',
    intervalFormula: 'Maj7 (1-3-5-7) | m7 (1-b3-5-b7) | 7 (1-3-5-b7) | m7b5 (1-b3-b5-b7)',
    techniqueChecklist: [
      'Perceba o movimento de apenas 1 casa entre 7M e b7.',
      'No m7b5, a 5ª diminuta (b5) cria grande tensão que pede resolução.',
    ],
    scaleOverlay: { rootPc: 0, scaleId: 'arp-maj7' },
    song: buildLessonSong('lesson-08', 'Lição 8: Tétrades em Dó (Dm7 - G7 - Cmaj7 - Bm7b5)', 88, [4, 4], [
      // Dm7
      { stringIndex: 1, fret: 5, finger: 1, chord: 'Dm7' },
      { stringIndex: 1, fret: 8, finger: 4 },
      { stringIndex: 2, fret: 7, finger: 3 },
      { stringIndex: 3, fret: 5, finger: 1 },
      // G7
      { stringIndex: 0, fret: 3, finger: 2, chord: 'G7' },
      { stringIndex: 1, fret: 2, finger: 1 },
      { stringIndex: 1, fret: 5, finger: 4 },
      { stringIndex: 2, fret: 3, finger: 2 },
      // Cmaj7
      { stringIndex: 1, fret: 3, finger: 2, chord: 'Cmaj7' },
      { stringIndex: 2, fret: 2, finger: 1 },
      { stringIndex: 2, fret: 5, finger: 4 },
      { stringIndex: 3, fret: 4, finger: 3 },
      // Bm7b5
      { stringIndex: 1, fret: 2, finger: 1, chord: 'Bm7(b5)' },
      { stringIndex: 1, fret: 5, finger: 4 },
      { stringIndex: 2, fret: 3, finger: 2 },
      { stringIndex: 3, fret: 2, finger: 1 },
    ]),
  },
  {
    id: 'lesson-09',
    number: 9,
    level: 'Intermediário',
    category: 'Modos Gregos',
    title: 'Modos na Prática: Dórico & Mixolídio',
    subtitle: 'A sonoridade do Funk, Soul e Rock Modal',
    referenceMethod: 'Gary Willis / Janek Gwizdala — Modal Bass Studies',
    objective: 'Aplicar o modo Dórico (sobre acordes m7) enfatizando a 6ª maior, e o Mixolídio (sobre acordes 7) enfatizando a 7ª menor.',
    theoryNotes:
      'O modo Dórico (E Dórico = escala de D Maior começando em E) possui b3, 6 natural e b7. Essa 6ª maior (C# em E Dórico) dá o tempero inconfundível de faixas como "Chameleon" e "So What". Já o Mixolídio é a escala maior com b7.',
    intervalFormula: 'Dórico: R - 2 - b3 - 4 - 5 - 6 - b7 | Mixolídio: R - 2 - 3 - 4 - 5 - 6 - b7',
    techniqueChecklist: [
      'Destaque o C# (casa 6 da corda G) sobre Em7 para ouvir a cor Dórica.',
      'Mantenha o groove firme na mudança para A7 (Mixolídio).',
    ],
    scaleOverlay: { rootPc: 4, scaleId: 'dorian' },
    song: buildLessonSong('lesson-09', 'Lição 9: Vamp Dórico em Mi (Em7 - A7)', 96, [4, 4], [
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em7', dur: 1 },
      { stringIndex: 2, fret: 2, finger: 1, dur: 0.5 },
      { stringIndex: 3, fret: 4, finger: 3, dur: 0.5 },
      { stringIndex: 3, fret: 6, finger: 4, dur: 1 }, // C# = 6ª maior do E Dórico!
      { stringIndex: 3, fret: 4, finger: 3, dur: 0.5 },
      { stringIndex: 2, fret: 5, finger: 4, dur: 0.5 },
      { stringIndex: 0, fret: 5, finger: 1, chord: 'A7', dur: 1 },
      { stringIndex: 1, fret: 7, finger: 3, dur: 0.5 },
      { stringIndex: 2, fret: 5, finger: 1, dur: 0.5 },
      { stringIndex: 2, fret: 7, finger: 3, dur: 1 },
      { stringIndex: 2, fret: 5, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 7, finger: 3, dur: 0.5 },
    ]),
  },
  {
    id: 'lesson-10',
    number: 10,
    level: 'Intermediário',
    category: 'Técnica & Funk',
    title: 'Groove Funk, Ghost Notes & Slap/Pop Introdutório',
    subtitle: 'Subdivisão em semicolcheias e articulação percussiva',
    referenceMethod: 'Alexis Sklarevski — The Slap Bass Program / Stuart Clayton',
    objective: 'Combinar tônicas graves com notas abafadas (ghost notes) e oitavas em técnica de slap (thumb + pop).',
    theoryNotes:
      'No funk e no slap bass, o silêncio e a percussão têm o mesmo peso que as notas afinadas. Uma ghost note (marcada como "x") é obtida relaxando os dedos da mão esquerda sobre a corda sem pressioná-la ao traste, gerando um som percussivo seco que preenche o groove.',
    intervalFormula: 'Groove em Em7: R - x - 8 - b7 - 5 - x - R',
    techniqueChecklist: [
      'Bata o polegar lateralmente próximo ao final da escala (traste 20) sem prender na corda.',
      'Puxe a corda G no pop usando o indicador direito como um gancho leve.',
    ],
    scaleOverlay: { rootPc: 4, scaleId: 'minor-pentatonic' },
    song: buildLessonSong('lesson-10', 'Lição 10: Funk & Slap em Mi Menor', 94, [4, 4], [
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em7', dur: 0.5, tech: 'slap' },
      { stringIndex: 0, fret: 0, finger: 1, dur: 0.5, tech: 'ghost' },
      { stringIndex: 2, fret: 2, finger: 1, dur: 0.5, tech: 'pop' },
      { stringIndex: 0, fret: 0, finger: 0, dur: 0.5, tech: 'slap' },
      { stringIndex: 1, fret: 5, finger: 1, dur: 0.5, tech: 'slap' },
      { stringIndex: 1, fret: 7, finger: 3, dur: 0.5, tech: 'hammer' },
      { stringIndex: 2, fret: 2, finger: 1, dur: 1, tech: 'pop' },
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em7', dur: 0.5, tech: 'slap' },
      { stringIndex: 0, fret: 0, finger: 1, dur: 0.5, tech: 'ghost' },
      { stringIndex: 2, fret: 2, finger: 1, dur: 0.5, tech: 'pop' },
      { stringIndex: 1, fret: 7, finger: 3, dur: 0.5, tech: 'slap' },
      { stringIndex: 1, fret: 5, finger: 1, dur: 0.5, tech: 'slap' },
      { stringIndex: 0, fret: 3, finger: 2, dur: 0.5, tech: 'slap' },
      { stringIndex: 0, fret: 0, finger: 0, dur: 1, tech: 'slap' },
    ]),
  },

  // ===================== NÍVEL 3: MÚSICA BRASILEIRA & GROOVE =====================
  {
    id: 'lesson-11',
    number: 11,
    level: 'Brasileiro & Groove',
    category: 'Música Brasileira',
    title: 'Bossa Nova: Condução em 2/4 & Antecipações',
    subtitle: 'O balanço de Luizão Maia e Tom Jobim',
    referenceMethod: 'Adriano Giffoni — Música Brasileira para Contrabaixo / UNIRIO',
    objective: 'Executar a célula rítmica fundamental da Bossa Nova (semínima pontuada + colcheia ligada ao tempo forte) sobre progressão ii–V–I.',
    theoryNotes:
      'Na Bossa Nova em 2/4 (ou 4/4 feel partido), o baixo dialoga diretamente com o bumbo da bateria e o polegar do violão. A assinatura estilística é a antecipação da 5ª (ou da próxima tônica) na última semicolcheia/colcheia antes do tempo forte, evitando um toque mecânico "quadrado".',
    intervalFormula: 'Célula Bossa: R (1.5t) -> 5 (0.5t) -> R (1.5t) -> aproxima (0.5t)',
    techniqueChecklist: [
      'Toque com timbre quente e arredondado (pizzicato próximo ao braço).',
      'Sinta a nota da contratempo empurrar suavemente o acorde seguinte.',
    ],
    scaleOverlay: { rootPc: 0, scaleId: 'major' },
    song: buildLessonSong('lesson-11', 'Lição 11: Bossa Nova ii-V-I em Dó', 118, [2, 4], [
      // Dm7
      { stringIndex: 1, fret: 5, finger: 2, chord: 'Dm7', dur: 1.5 },
      { stringIndex: 2, fret: 7, finger: 4, dur: 0.5 },
      // G7
      { stringIndex: 0, fret: 3, finger: 1, chord: 'G7', dur: 1.5 },
      { stringIndex: 1, fret: 5, finger: 3, dur: 0.5 },
      // Cmaj7
      { stringIndex: 1, fret: 3, finger: 2, chord: 'Cmaj7', dur: 1.5 },
      { stringIndex: 0, fret: 3, finger: 2, dur: 0.5 },
      // A7(b9)
      { stringIndex: 0, fret: 5, finger: 2, chord: 'A7(b9)', dur: 1.5 },
      { stringIndex: 1, fret: 4, finger: 1, dur: 0.5 },
      // Dm7 -> G7 -> Cmaj7
      { stringIndex: 1, fret: 5, finger: 2, chord: 'Dm7', dur: 1.5 },
      { stringIndex: 1, fret: 4, finger: 1, dur: 0.5 },
      { stringIndex: 0, fret: 3, finger: 1, chord: 'G7', dur: 1.5 },
      { stringIndex: 1, fret: 2, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 3, finger: 2, chord: 'Cmaj7', dur: 2 },
    ]),
  },
  {
    id: 'lesson-12',
    number: 12,
    level: 'Brasileiro & Groove',
    category: 'Música Brasileira',
    title: 'Samba & Partido-Alto: O Pulso do Surdo no Baixo',
    subtitle: 'Síncopa brasileira, oitavas e acento no tempo 2',
    referenceMethod: 'Pesquisa Acadêmica Samba-Jazz / Arthur Maia & Luizão Maia',
    objective: 'Reproduzir no contrabaixo elétrico a função do surdo de marcação e do surdo de corte, enfatizando o tempo 2 e síncopas de semicolcheia.',
    theoryNotes:
      'No samba tradicional, o surdo responde de forma mais aberta e pesada no tempo 2 do compasso 2/4. No baixo elétrico, frequentemente colocamos uma nota curta ou abafada antes do tempo 2 e damos peso e duração à nota do tempo 2 (ou antecipamos a oitava).',
    intervalFormula: 'Samba 2/4: R (grave) -> 5 -> 8 (acento) -> ghost -> 5',
    techniqueChecklist: [
      'Acentue ligeiramente o tempo 2 para criar o "balanço" de surdo.',
      'Use notas curtas (staccato) nos contratempos para deixar o groove respirar.',
    ],
    scaleOverlay: { rootPc: 2, scaleId: 'dorian' },
    song: buildLessonSong('lesson-12', 'Lição 12: Groove de Samba em Ré Menor (Dm7 - G7)', 96, [2, 4], [
      { stringIndex: 1, fret: 5, finger: 1, chord: 'Dm7', dur: 0.75 },
      { stringIndex: 2, fret: 7, finger: 3, dur: 0.25 },
      { stringIndex: 2, fret: 7, finger: 3, dur: 0.75 },
      { stringIndex: 1, fret: 5, finger: 1, dur: 0.25, tech: 'ghost' },
      { stringIndex: 1, fret: 5, finger: 1, chord: 'G7', dur: 0.5 },
      { stringIndex: 0, fret: 3, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 5, finger: 3, dur: 0.75 },
      { stringIndex: 0, fret: 3, finger: 1, dur: 0.25 },
      { stringIndex: 1, fret: 5, finger: 1, chord: 'Dm7', dur: 0.75 },
      { stringIndex: 2, fret: 7, finger: 3, dur: 0.25 },
      { stringIndex: 3, fret: 7, finger: 3, dur: 0.5 },
      { stringIndex: 2, fret: 5, finger: 1, dur: 0.5 },
      { stringIndex: 1, fret: 5, finger: 1, dur: 1 },
    ]),
  },
  {
    id: 'lesson-13',
    number: 13,
    level: 'Brasileiro & Groove',
    category: 'Música Brasileira',
    title: 'Baião Nordestino: Célula da Zabumba & Lídio b7',
    subtitle: 'Sotaque rítmico do Nordeste brasileiro no contrabaixo',
    referenceMethod: 'Novelli / Zeca Assumpção — Linguagem Nordestina',
    objective: 'Dominar o ostinato sincopado inspirado na zabumba (bumbo + bacalhau) aplicando as cores Mixolídia e Lídio b7.',
    theoryNotes:
      'O baião apoia-se fortemente na subdivisão 3+3+2 (semicolcheia/colcheia pontuada) dentro do compasso binário. Harmonicamente, a música nordestina alterna o modo Mixolídio (com b7) e o modo Lídio b7 (4ª aumentada + 7ª menor), conferindo o som característico de Luiz Gonzaga e Dominguinhos.',
    intervalFormula: 'Célula Zabumba: 3 + 3 + 2 | Modo: R - 2 - 3 - #4 - 5 - 6 - b7',
    techniqueChecklist: [
      'Destaque a pulsação 3+3+2 com ataque firme e definido.',
      'Note a 4ª aumentada (G# em D Lídio b7) na segunda metade do estudo.',
    ],
    scaleOverlay: { rootPc: 2, scaleId: 'lydian-dominant' },
    song: buildLessonSong('lesson-13', 'Lição 13: Baião Nordestino em Ré (D7)', 106, [2, 4], [
      { stringIndex: 1, fret: 5, finger: 2, chord: 'D7', dur: 0.75 },
      { stringIndex: 2, fret: 7, finger: 4, dur: 0.75 },
      { stringIndex: 1, fret: 5, finger: 2, dur: 0.5 },
      { stringIndex: 1, fret: 5, finger: 2, chord: 'D7', dur: 0.75 },
      { stringIndex: 2, fret: 7, finger: 4, dur: 0.75 },
      { stringIndex: 2, fret: 5, finger: 1, dur: 0.5 },
      // Lídio b7 phrase (#4 = G# = fret 6 on D string)
      { stringIndex: 1, fret: 5, finger: 2, chord: 'D7(#11)', dur: 0.75 },
      { stringIndex: 2, fret: 6, finger: 3, dur: 0.75 },
      { stringIndex: 2, fret: 7, finger: 4, dur: 0.5 },
      { stringIndex: 3, fret: 5, finger: 2, dur: 0.75 },
      { stringIndex: 2, fret: 7, finger: 4, dur: 0.75 },
      { stringIndex: 1, fret: 5, finger: 2, dur: 0.5 },
    ]),
  },
  {
    id: 'lesson-14',
    number: 14,
    level: 'Brasileiro & Groove',
    category: 'Walking Bass',
    title: 'Walking Bass Fundacional: Arpejo + Aproximação Cromática',
    subtitle: 'Construindo linhas contínuas de 4 semínimas por compasso',
    referenceMethod: 'Bob Magnusson — The Art of Walking Bass / Berklee',
    objective: 'Conectar acordes em 4/4 colocando notas do acorde nos tempos 1 e 3 e uma nota de aproximação cromática no tempo 4.',
    theoryNotes:
      'A regra de ouro do Walking Bass acadêmico: no tempo 1 toque a tônica (ou inversão clara); nos tempos 2 e 3 caminhe por notas da escala ou arpejo; no tempo 4 escolha uma nota a 1 semitom abaixo ou acima da próxima tônica para criar impulso harmônico irresistível.',
    intervalFormula: 'Tempo 1: R | Tempo 2: 3 | Tempo 3: 5 | Tempo 4: Aprox. Cromática (±1 st)',
    techniqueChecklist: [
      'Toque todas as semínimas totalmente conectadas (legato) — sem buracos entre notas.',
      'Sinta o metrônomo nos tempos 2 e 4 (estilo swing).',
    ],
    scaleOverlay: { rootPc: 5, scaleId: 'major' },
    song: buildLessonSong('lesson-14', 'Lição 14: Walking Bass I-vi-ii-V em Fá (F - Dm7 - Gm7 - C7)', 114, [4, 4], [
      // Fmaj7 -> target D
      { stringIndex: 0, fret: 1, finger: 1, chord: 'Fmaj7' },
      { stringIndex: 1, fret: 0, finger: 0 },
      { stringIndex: 1, fret: 3, finger: 3 },
      { stringIndex: 1, fret: 4, finger: 4 }, // C# -> D
      // Dm7 -> target G
      { stringIndex: 1, fret: 5, finger: 2, chord: 'Dm7' },
      { stringIndex: 1, fret: 8, finger: 4 },
      { stringIndex: 2, fret: 7, finger: 3 },
      { stringIndex: 0, fret: 2, finger: 1 }, // F# -> G
      // Gm7 -> target C
      { stringIndex: 0, fret: 3, finger: 2, chord: 'Gm7' },
      { stringIndex: 0, fret: 6, finger: 4 },
      { stringIndex: 1, fret: 5, finger: 3 },
      { stringIndex: 1, fret: 2, finger: 1 }, // B -> C
      // C7 -> target F
      { stringIndex: 1, fret: 3, finger: 2, chord: 'C7' },
      { stringIndex: 2, fret: 2, finger: 1 },
      { stringIndex: 2, fret: 5, finger: 4 },
      { stringIndex: 0, fret: 2, finger: 1 }, // F# -> F
    ]),
  },
  {
    id: 'lesson-15',
    number: 15,
    level: 'Brasileiro & Groove',
    category: 'Condução de Vozes',
    title: 'Inversões e Baixo Melódico (Voice Leading)',
    subtitle: 'Usando terças e sétimas no baixo como Paul McCartney & James Jamerson',
    referenceMethod: 'Randy Halberstadt — Connecting Chords with Linear Harmony',
    objective: 'Criar linhas de baixo em movimento conjunto (por graus próximos) usando inversões com barra (ex: G/B, D/F#).',
    theoryNotes:
      'O baixista não precisa tocar a tônica em todo tempo 1. Ao tocar a 3ª do acorde no baixo (como D/F# após G, ou G/B entre C e Am), você cria uma linha melódica suave por graus conjuntos (G -> F# -> E -> D -> C -> B -> A) que eleva qualquer arranjo.',
    intervalFormula: 'Linha descendente: G - D/F# - Em7 - G/D - C - G/B - Am7 - D7',
    techniqueChecklist: [
      'Ouça a escala descendente no grave conduzindo toda a harmonia.',
      'Evite saltos desnecessários; deslize suavemente entre as posições.',
    ],
    scaleOverlay: { rootPc: 7, scaleId: 'major' },
    song: buildLessonSong('lesson-15', 'Lição 15: Baixo Invertido em Sol (Linha Descendente)', 86, [4, 4], [
      { stringIndex: 0, fret: 3, finger: 2, chord: 'G', dur: 2 },
      { stringIndex: 0, fret: 2, finger: 1, chord: 'D/F#', dur: 2 },
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em7', dur: 2 },
      { stringIndex: 1, fret: 5, finger: 4, chord: 'G/D', dur: 2 },
      { stringIndex: 1, fret: 3, finger: 3, chord: 'C', dur: 2 },
      { stringIndex: 1, fret: 2, finger: 2, chord: 'G/B', dur: 2 },
      { stringIndex: 1, fret: 0, finger: 0, chord: 'Am7', dur: 2 },
      { stringIndex: 1, fret: 5, finger: 4, chord: 'D7', dur: 2 },
    ]),
  },

  // ===================== NÍVEL 4: AVANÇADO =====================
  {
    id: 'lesson-16',
    number: 16,
    level: 'Avançado',
    category: 'Jazz & Improvisação',
    title: 'Walking Bass Avançado sobre ii–V–I (Ciclo das Quartas)',
    subtitle: 'Alvos de terça/sétima, inversões e aproximações duplas',
    referenceMethod: 'Berklee Online — Jazz Bass Performance',
    objective: 'Navegar por modulações rápidas em ii–V–I ligando Bbmaj7 a Ebmaj7 sem saltos abruptos no braço.',
    theoryNotes:
      'Em progressões rápidas de jazz (como "Tune Up" ou "Autumn Leaves"), o baixista avançado usa inversões no tempo 1, notas-guia (3ª e 7ª) e aproximações diatônicas/cromáticas para manter uma linha contínua em direção ao próximo centro tonal.',
    intervalFormula: 'Cm7 -> F7 -> Bbmaj7 -> Bbm7 -> Eb7 -> Abmaj7',
    techniqueChecklist: [
      'Busque um som acústico encorpado e legatíssimo.',
      'Antecipe mentalmente o acorde seguinte já no tempo 3.',
    ],
    scaleOverlay: { rootPc: 10, scaleId: 'major' },
    song: buildLessonSong('lesson-16', 'Lição 16: Walking Bass Modulação ii-V-I (Bb -> Ab)', 124, [4, 4], [
      // Cm7
      { stringIndex: 1, fret: 3, finger: 1, chord: 'Cm7' },
      { stringIndex: 1, fret: 6, finger: 4 },
      { stringIndex: 2, fret: 5, finger: 3 },
      { stringIndex: 1, fret: 7, finger: 4 }, // E -> F
      // F7
      { stringIndex: 1, fret: 8, finger: 4, chord: 'F7' },
      { stringIndex: 2, fret: 7, finger: 3 },
      { stringIndex: 2, fret: 5, finger: 1 },
      { stringIndex: 1, fret: 5, finger: 1 }, // D -> Bb/Bb
      // Bbmaj7
      { stringIndex: 0, fret: 6, finger: 2, chord: 'Bbmaj7' },
      { stringIndex: 1, fret: 5, finger: 1 },
      { stringIndex: 1, fret: 8, finger: 4 },
      { stringIndex: 0, fret: 5, finger: 1 }, // A -> Bbm7
      // Bbm7 -> Eb7 -> Abmaj7
      { stringIndex: 0, fret: 6, finger: 2, chord: 'Bbm7' },
      { stringIndex: 0, fret: 9, finger: 4 },
      { stringIndex: 1, fret: 6, finger: 2, chord: 'Eb7' },
      { stringIndex: 0, fret: 4, finger: 1, chord: 'Abmaj7', dur: 2 },
    ]),
  },
  {
    id: 'lesson-17',
    number: 17,
    level: 'Avançado',
    category: 'Harmonia Moderna',
    title: 'Menor Melódica & Modo Lídio b7 (SubV7)',
    subtitle: 'Tensões #11 e 13 em dominantes não-resolutivos',
    referenceMethod: 'Mark Levine — The Jazz Theory Book (Adaptado ao Baixo)',
    objective: 'Dominar a digitação da escala Menor Melódica de Jazz e aplicá-la como Lídio b7 sobre acordes 7(#11).',
    theoryNotes:
      'No jazz e na MPB moderna, a escala Menor Melódica sobe e desce idêntica (R-2-b3-4-5-6-7). Ao tocá-la a partir do 4º grau (ex: F Menor Melódica sobre Bb7), obtemos o modo Lídio b7 (R-2-3-#4-5-6-b7), perfeito para o acorde dominante substituto de trítono (subV7).',
    intervalFormula: 'Menor Melódica: R - 2 - b3 - 4 - 5 - 6 - 7',
    techniqueChecklist: [
      'Atenção ao contraste entre a b3 (menor) e a 7ª maior na mesma escala.',
      'Pratique ouvindo a tensão #11 no acorde Bb7(#11).',
    ],
    scaleOverlay: { rootPc: 5, scaleId: 'melodic-minor' },
    song: buildLessonSong('lesson-17', 'Lição 17: Menor Melódica em Fá / Bb7(#11)', 96, [4, 4], [
      { stringIndex: 0, fret: 1, finger: 1, chord: 'Fm(Maj7)' },
      { stringIndex: 0, fret: 3, finger: 3 },
      { stringIndex: 0, fret: 4, finger: 4 },
      { stringIndex: 1, fret: 1, finger: 1 },
      { stringIndex: 1, fret: 3, finger: 3 },
      { stringIndex: 2, fret: 0, finger: 0 }, // D
      { stringIndex: 2, fret: 2, finger: 1 }, // E
      { stringIndex: 2, fret: 3, finger: 2 }, // F
      // Bb7(#11) phrase using F melodic minor notes
      { stringIndex: 1, fret: 1, finger: 1, chord: 'Bb7(#11)' },
      { stringIndex: 2, fret: 0, finger: 0 },
      { stringIndex: 2, fret: 2, finger: 1 }, // E = #11
      { stringIndex: 2, fret: 3, finger: 2 },
      { stringIndex: 3, fret: 0, finger: 0 },
      { stringIndex: 2, fret: 3, finger: 2 },
      { stringIndex: 2, fret: 2, finger: 1 },
      { stringIndex: 1, fret: 1, finger: 1 },
    ]),
  },
  {
    id: 'lesson-18',
    number: 18,
    level: 'Avançado',
    category: 'Harmonia Avançada',
    title: 'Escala Alterada & Substituição de Trítono',
    subtitle: 'Criando máxima tensão dominante (V7alt -> Imaj7)',
    referenceMethod: 'Berklee Advanced Harmony / John Patitucci Studies',
    objective: 'Aplicar a escala Alterada (7º modo da Menor Melódica) sobre G7alt resolvendo em Cmaj7.',
    theoryNotes:
      'A escala Alterada de Sol (G - Ab - Bb - B - Db - Eb - F) é exatamente a escala de Ab Menor Melódica começando em Sol. Ela reúne todas as alterações (b9, #9, b5/#11, #5/b13) e cria uma resolução dramática em direção ao acorde Cmaj7.',
    intervalFormula: 'R - b9 - #9 - 3 - b5 - #5 - b7 (0, 1, 3, 4, 6, 8, 10)',
    techniqueChecklist: [
      'Toque a escala com fluidez e resolva com força na tônica C.',
      'Observe como Db (b5 de G) também funciona como baixo substituto de trítono (Db7 -> Cmaj7).',
    ],
    scaleOverlay: { rootPc: 7, scaleId: 'altered' },
    song: buildLessonSong('lesson-18', 'Lição 18: Escala Alterada em G7alt -> Cmaj7', 92, [4, 4], [
      { stringIndex: 0, fret: 3, finger: 1, chord: 'G7alt' },
      { stringIndex: 0, fret: 4, finger: 2 },
      { stringIndex: 0, fret: 6, finger: 4 },
      { stringIndex: 1, fret: 2, finger: 1 },
      { stringIndex: 1, fret: 4, finger: 3 },
      { stringIndex: 1, fret: 6, finger: 4 },
      { stringIndex: 2, fret: 3, finger: 1 },
      { stringIndex: 2, fret: 5, finger: 3 },
      // Resolution phrase
      { stringIndex: 1, fret: 4, finger: 2, chord: 'Db7(subV)' },
      { stringIndex: 2, fret: 3, finger: 1 },
      { stringIndex: 2, fret: 6, finger: 4 },
      { stringIndex: 1, fret: 4, finger: 2 },
      { stringIndex: 1, fret: 3, finger: 1, chord: 'Cmaj7', dur: 4 },
    ]),
  },
  {
    id: 'lesson-19',
    number: 19,
    level: 'Avançado',
    category: 'Escalas Simétricas & Menores',
    title: 'Menor Harmônica & Arpejo Diminuto Simétrico',
    subtitle: 'Tensão neoclássica e cadência menor iiø–V7(b9)–i',
    referenceMethod: 'Jaco Pastorius / Bach Cello Suites for Electric Bass',
    objective: 'Combinar a escala Menor Harmônica (em Lá menor) com o arpejo diminuto de 4 notas (em terças menores) sobre o dominante E7(b9).',
    theoryNotes:
      'Na tonalidade menor, a 7ª maior (G# em Am) é fundamental para criar o acorde E7. Um segredo de condução avançada é tocar um arpejo diminuto simétrico a partir da 3ª maior do dominante (G#dim7 = G#-B-D-F), pois ele contém exatamente 3, 5, b7 e b9 do acorde E7(b9)!',
    intervalFormula: 'Menor Harmônica: R - 2 - b3 - 4 - 5 - b6 - 7 | Dim7: passos de 3 semitons',
    techniqueChecklist: [
      'Atenção ao salto de 3 semitons entre a b6 (F) e a 7ª maior (G#).',
      'Observe a simetria diagonal do arpejo G#dim7 pelo braço.',
    ],
    scaleOverlay: { rootPc: 9, scaleId: 'harmonic-minor' },
    song: buildLessonSong('lesson-19', 'Lição 19: Menor Harmônica & G#dim7 (Bm7b5 - E7b9 - Am)', 94, [4, 4], [
      // Bm7b5
      { stringIndex: 1, fret: 2, finger: 1, chord: 'Bm7(b5)' },
      { stringIndex: 1, fret: 5, finger: 4 },
      { stringIndex: 2, fret: 3, finger: 2 },
      { stringIndex: 2, fret: 2, finger: 1 },
      // E7(b9) via G#dim7
      { stringIndex: 0, fret: 4, finger: 1, chord: 'E7(b9)' },
      { stringIndex: 1, fret: 2, finger: 1 },
      { stringIndex: 1, fret: 5, finger: 4 },
      { stringIndex: 2, fret: 3, finger: 2 },
      // Am harmonic minor descend
      { stringIndex: 2, fret: 7, finger: 4, chord: 'Am(Maj7)' },
      { stringIndex: 2, fret: 6, finger: 3 },
      { stringIndex: 2, fret: 3, finger: 1 },
      { stringIndex: 1, fret: 7, finger: 4 },
      { stringIndex: 1, fret: 5, finger: 2 },
      { stringIndex: 1, fret: 3, finger: 1 },
      { stringIndex: 0, fret: 7, finger: 4 },
      { stringIndex: 0, fret: 5, finger: 2 },
    ]),
  },
  {
    id: 'lesson-20',
    number: 20,
    level: 'Avançado',
    category: 'Métrica Composta & Ímpar',
    title: 'Compassos Ímpares: Groove em 5/4 e Frases em 7/8',
    subtitle: 'Subdivisões assimétricas (3+2 e 2+2+3) com fluidez',
    referenceMethod: 'Lincoln Goines / Dave Holland — Odd Meter Bass Studies',
    objective: 'Internalizar compassos em 5/4 agrupados como 3+2 sem perder o groove e a naturalidade melódica.',
    theoryNotes:
      'Em vez de contar "1-2-3-4-5" mecanicamente, os músicos avançados agrupam compassos ímpares em células de 2 e 3 pulsos (no 5/4: 1-2-3 / 1-2, como em "Take Five" ou "Mission Impossible"). Isso transforma a métrica ímpar em um groove orgânico e dançante.',
    intervalFormula: '5/4 = (3 + 2) | Agrupamento rítmico ostinato em Mi Dórico',
    techniqueChecklist: [
      'Acentue os pulsos 1 e 4 de cada compasso 5/4 (sentindo 1-2-3 | 1-2).',
      'Mantenha a mão esquerda relaxada durante as trocas rápidas.',
    ],
    scaleOverlay: { rootPc: 4, scaleId: 'dorian' },
    song: buildLessonSong('lesson-20', 'Lição 20: Groove Assimétrico em 5/4 (Em7 - A7)', 132, [5, 4], [
      // Bar 1 (5 beats: 1.5 + 1.5 + 1 + 1)
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em7', dur: 1.5 },
      { stringIndex: 0, fret: 3, finger: 2, dur: 1.5 },
      { stringIndex: 1, fret: 2, finger: 1, dur: 1 },
      { stringIndex: 1, fret: 5, finger: 4, dur: 1 },
      // Bar 2 (5 beats)
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em7', dur: 1.5 },
      { stringIndex: 1, fret: 2, finger: 1, dur: 1.5 },
      { stringIndex: 2, fret: 2, finger: 1, dur: 1 },
      { stringIndex: 2, fret: 0, finger: 0, dur: 1 },
      // Bar 3 (A7)
      { stringIndex: 1, fret: 0, finger: 0, chord: 'A7', dur: 1.5 },
      { stringIndex: 1, fret: 4, finger: 3, dur: 1.5 },
      { stringIndex: 2, fret: 2, finger: 1, dur: 1 },
      { stringIndex: 2, fret: 5, finger: 4, dur: 1 },
      // Bar 4 (Return to Em)
      { stringIndex: 0, fret: 3, finger: 2, chord: 'G/E', dur: 1.5 },
      { stringIndex: 0, fret: 2, finger: 1, dur: 1.5 },
      { stringIndex: 0, fret: 0, finger: 0, chord: 'Em7', dur: 2 },
    ]),
  },
];
