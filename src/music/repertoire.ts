import { assignFingers, optimizeBassFingering } from './fingering';
import { BASS_TUNINGS } from './tuning';
import { NoteTechnique, PlayableSong, SongNote } from './types';

export type RepertoireCategory =
  | 'Pop & Soul'
  | 'Rock & Metal'
  | 'Cinema & TV'
  | 'Brasil'
  | 'Natal'
  | 'Clássicos & Tradicionais';

export const REPERTOIRE_CATEGORIES: RepertoireCategory[] = [
  'Pop & Soul',
  'Rock & Metal',
  'Cinema & TV',
  'Brasil',
  'Natal',
  'Clássicos & Tradicionais',
];

/**
 * O que o aluno está tocando de fato:
 * - riff: frase principal transcrita nota a nota
 * - aproximado: frase reconhecível, mas com ritmo ou notas de passagem simplificados
 * - harmonia: fundamentais dos acordes da música; NÃO é a linha de baixo gravada
 * - melodia: tema cantado/solado adaptado para o baixo
 */
export type RepertoireKind = 'riff' | 'aproximado' | 'harmonia' | 'melodia';

export const REPERTOIRE_KIND_LABEL: Record<RepertoireKind, string> = {
  riff: 'Riff',
  aproximado: 'Riff aproximado',
  harmonia: 'Base harmônica',
  melodia: 'Melodia',
};

type HarmonyPattern = 'colcheias' | 'quinta' | 'bossa';

/** [cifra, nota fundamental, duração em batidas] */
type HarmonyStep = [string, string, number];

export interface RepertoireItem {
  id: string;
  title: string;
  artist: string;
  category: RepertoireCategory;
  kind: RepertoireKind;
  bpm: number;
  timeSignature?: [number, number];
  /** Quantas vezes a frase é escrita em sequência. */
  repeat?: number;
  /** Posições no braço (4 cordas padrão): "A7/1.5" = corda A, casa 7, 1,5 batida. "r/1" = pausa. */
  tab?: string;
  /** Alturas: "F#2/1" = Fá# 2, 1 batida. A digitação é calculada para a afinação ativa. */
  melody?: string;
  harmony?: { pattern: HarmonyPattern; steps: HarmonyStep[] };
}

/*
 * Músicas protegidas por direito autoral entram só com a frase curta do riff ou com a sequência
 * de acordes. Melodia completa é exclusiva de obras em domínio público (ver docs/repertorio.md).
 */
export const REPERTOIRE: RepertoireItem[] = [
  // ===================== POP & SOUL =====================
  {
    id: 'billie-jean',
    title: 'Billie Jean',
    artist: 'Michael Jackson',
    category: 'Pop & Soul',
    kind: 'riff',
    bpm: 117,
    repeat: 4,
    tab: 'E2/.5 A4/.5 D2/.5 D4/.5 D2/.5 A4/.5 A2/.5 A4/.5',
  },
  {
    id: 'smooth-criminal',
    title: 'Smooth Criminal',
    artist: 'Michael Jackson',
    category: 'Pop & Soul',
    kind: 'aproximado',
    bpm: 118,
    repeat: 4,
    tab: 'A0/1 A0/.25 A0/.25 E3/.25 A0/.25 A2/1 r/.25 A2/.25 A0/.25 A2/.25 A3/1 r/.5 A3/.25 A3/.25 A2/1 E3/1',
  },
  {
    id: 'beat-it',
    title: 'Beat It',
    artist: 'Michael Jackson',
    category: 'Pop & Soul',
    kind: 'harmonia',
    bpm: 139,
    repeat: 2,
    harmony: { pattern: 'colcheias', steps: [['Em', 'E1', 4], ['D', 'D2', 4], ['Em', 'E1', 4], ['D', 'D2', 4]] },
  },
  {
    id: 'stand-by-me',
    title: 'Stand By Me',
    artist: 'Ben E. King',
    category: 'Pop & Soul',
    kind: 'aproximado',
    bpm: 118,
    tab: `E5/1.5 E5/1.5 E2/.5 E4/.5 E5/1.5 E5/1.5 E5/.5 E4/.5
      E2/1.5 E2/1.5 E0/.5 E2/.5 E2/1.5 E2/1.5 E2/.5 E0/.5
      A5/1.5 A5/1.5 A5/.5 D4/.5 A7/1.5 A7/1.5 E2/.5 E4/.5
      E5/1.5 E5/1.5 E2/.5 E4/.5 E5/1.5 E5/1.5 r/1`,
  },
  {
    id: 'every-breath-you-take',
    title: 'Every Breath You Take',
    artist: 'The Police',
    category: 'Pop & Soul',
    kind: 'harmonia',
    bpm: 117,
    harmony: {
      pattern: 'colcheias',
      steps: [['Ab', 'G#1', 8], ['Fm', 'F1', 8], ['Db', 'C#2', 4], ['Eb', 'D#2', 4], ['Ab', 'G#1', 8]],
    },
  },
  {
    id: 'no-woman-no-cry',
    title: 'No Woman, No Cry',
    artist: 'Bob Marley',
    category: 'Pop & Soul',
    kind: 'harmonia',
    bpm: 78,
    repeat: 4,
    harmony: { pattern: 'colcheias', steps: [['Db', 'C#2', 2], ['Ab/C', 'C2', 2], ['Bbm', 'A#1', 2], ['Gb', 'F#1', 2]] },
  },
  {
    id: 'viva-la-vida',
    title: 'Viva la Vida',
    artist: 'Coldplay',
    category: 'Pop & Soul',
    kind: 'harmonia',
    bpm: 138,
    repeat: 2,
    harmony: { pattern: 'colcheias', steps: [['Db', 'C#2', 4], ['Eb', 'D#2', 4], ['Ab', 'G#1', 4], ['Fm', 'F1', 4]] },
  },
  {
    id: 'let-it-be',
    title: 'Let It Be',
    artist: 'The Beatles',
    category: 'Pop & Soul',
    kind: 'harmonia',
    bpm: 72,
    repeat: 2,
    harmony: {
      pattern: 'colcheias',
      steps: [
        ['C', 'C2', 2], ['G', 'G1', 2], ['Am', 'A1', 2], ['F', 'F1', 2],
        ['C', 'C2', 2], ['G', 'G1', 2], ['F', 'F1', 2], ['C', 'C2', 2],
      ],
    },
  },

  // ===================== ROCK & METAL =====================
  {
    id: 'seven-nation-army',
    title: 'Seven Nation Army',
    artist: 'The White Stripes',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 124,
    repeat: 4,
    tab: 'A7/1.5 A7/.5 A10/.75 A7/.75 A5/.5 A3/2 A2/2',
  },
  {
    id: 'another-one-bites-the-dust',
    title: 'Another One Bites the Dust',
    artist: 'Queen',
    category: 'Rock & Metal',
    kind: 'aproximado',
    bpm: 110,
    repeat: 4,
    tab: 'E0/1 E0/1 E0/1 r/.5 E0/.5 E0/.5 E0/.5 E3/.25 E0/.5 A0/.75 r/1.5',
  },
  {
    id: 'under-pressure',
    title: 'Under Pressure',
    artist: 'Queen & David Bowie',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 113,
    repeat: 4,
    tab: 'A5/.5 A5/.5 A5/.5 A5/.25 A5/.25 A5/.5 E5/.5 r/1',
  },
  {
    id: 'money',
    title: 'Money',
    artist: 'Pink Floyd',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 120,
    timeSignature: [7, 4],
    repeat: 4,
    tab: 'A2/1 G4/.5 D4/.5 A2/1 E2/1 E5/1 A2/1 A5/1',
  },
  {
    id: 'smoke-on-the-water',
    title: 'Smoke on the Water',
    artist: 'Deep Purple',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 112,
    repeat: 2,
    tab: 'E3/1 A1/1 A3/1.5 E3/1 A1/1 A4/.5 A3/2 E3/1 A1/1 A3/1.5 A1/1 E3/3.5',
  },
  {
    id: 'day-tripper',
    title: 'Day Tripper',
    artist: 'The Beatles',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 138,
    repeat: 4,
    tab: 'E0/1.5 E3/.5 E4/.5 A2/.5 D2/.5 D0/1.5 A2/.5 D4/1 A2/.5 D0/.5 D2/.5',
  },
  {
    id: 'oh-pretty-woman',
    title: 'Oh, Pretty Woman',
    artist: 'Roy Orbison',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 127,
    repeat: 4,
    tab: 'E0/.5 E0/.5 E4/.5 A2/.5 D0/2 E0/.5 E0/.5 E4/.5 A2/.5 D0/.5 D4/.5 D2/.5 D0/.5',
  },
  {
    id: 'iron-man',
    title: 'Iron Man',
    artist: 'Black Sabbath',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 76,
    repeat: 4,
    tab: 'A2/1 A5/1 A5/.5 A7/.5 A7/1 A10/.25 A9/.25 A10/.25 A9/.25 A10/.25 A9/.25 A5/.5 A5/.5 A7/.5 A7/1',
  },
  {
    id: 'crazy-train',
    title: 'Crazy Train',
    artist: 'Ozzy Osbourne',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 138,
    repeat: 4,
    tab: `E2/.5 E2/.5 A4/.5 E2/.5 A5/.5 E2/.5 A4/.5 E2/.5
      A2/.5 E5/.5 E4/.5 E5/.5 A2/.5 E5/.5 E4/.5 E0/.5`,
  },
  {
    id: 'with-or-without-you',
    title: 'With or Without You',
    artist: 'U2',
    category: 'Rock & Metal',
    kind: 'riff',
    bpm: 110,
    repeat: 2,
    tab: `${'A5/.5 '.repeat(8)}${'E5/.5 '.repeat(8)}${'E7/.5 '.repeat(8)}${'E3/.5 '.repeat(8)}`,
  },
  {
    id: 'zombie',
    title: 'Zombie',
    artist: 'The Cranberries',
    category: 'Rock & Metal',
    kind: 'harmonia',
    bpm: 84,
    repeat: 2,
    harmony: { pattern: 'colcheias', steps: [['Em', 'E1', 4], ['C', 'C2', 4], ['G', 'G1', 4], ['D/F#', 'F#1', 4]] },
  },
  {
    id: 'smells-like-teen-spirit',
    title: 'Smells Like Teen Spirit',
    artist: 'Nirvana',
    category: 'Rock & Metal',
    kind: 'harmonia',
    bpm: 117,
    repeat: 4,
    harmony: { pattern: 'colcheias', steps: [['F5', 'F1', 2], ['Bb5', 'A#1', 2], ['Ab5', 'G#1', 2], ['Db5', 'C#2', 2]] },
  },
  {
    id: 'hotel-california',
    title: 'Hotel California',
    artist: 'Eagles',
    category: 'Rock & Metal',
    kind: 'harmonia',
    bpm: 74,
    harmony: {
      pattern: 'colcheias',
      steps: [
        ['Bm', 'B1', 4], ['F#', 'F#1', 4], ['A', 'A1', 4], ['E', 'E1', 4],
        ['G', 'G1', 4], ['D', 'D2', 4], ['Em', 'E1', 4], ['F#', 'F#1', 4],
      ],
    },
  },
  {
    id: 'dont-stop-believin',
    title: "Don't Stop Believin'",
    artist: 'Journey',
    category: 'Rock & Metal',
    kind: 'harmonia',
    bpm: 119,
    harmony: {
      pattern: 'colcheias',
      steps: [
        ['E', 'E1', 4], ['B', 'B1', 4], ['C#m', 'C#2', 4], ['A', 'A1', 4],
        ['E', 'E1', 4], ['B', 'B1', 4], ['G#m', 'G#1', 4], ['A', 'A1', 4],
      ],
    },
  },
  {
    id: 'creep',
    title: 'Creep',
    artist: 'Radiohead',
    category: 'Rock & Metal',
    kind: 'harmonia',
    bpm: 92,
    harmony: { pattern: 'colcheias', steps: [['G', 'G1', 8], ['B', 'B1', 8], ['C', 'C2', 8], ['Cm', 'C2', 8]] },
  },
  {
    id: 'knockin-on-heavens-door',
    title: "Knockin' on Heaven's Door",
    artist: 'Bob Dylan',
    category: 'Rock & Metal',
    kind: 'harmonia',
    bpm: 70,
    repeat: 2,
    harmony: {
      pattern: 'colcheias',
      steps: [['G', 'G1', 2], ['D', 'D2', 2], ['Am', 'A1', 4], ['G', 'G1', 2], ['D', 'D2', 2], ['C', 'C2', 4]],
    },
  },

  // ===================== CINEMA & TV =====================
  {
    id: 'peter-gunn',
    title: 'Peter Gunn',
    artist: 'Henry Mancini',
    category: 'Cinema & TV',
    kind: 'riff',
    bpm: 120,
    repeat: 4,
    tab: 'E0/.5 E0/.5 E2/.5 E0/.5 E3/.5 E0/.5 E5/.5 E4/.5',
  },
  {
    id: 'james-bond',
    title: 'James Bond Theme',
    artist: 'Monty Norman',
    category: 'Cinema & TV',
    kind: 'riff',
    bpm: 132,
    repeat: 4,
    tab: `E0/.5 E2/.25 E2/.25 E2/.5 E2/1 E0/.5 E0/.5 E0/.5
      E0/.5 E3/.25 E3/.25 E3/.5 E3/1 E2/.5 E2/.5 E2/.5`,
  },
  {
    id: 'missao-impossivel',
    title: 'Missão Impossível',
    artist: 'Lalo Schifrin',
    category: 'Cinema & TV',
    kind: 'riff',
    bpm: 168,
    timeSignature: [5, 4],
    repeat: 4,
    tab: 'E3/1.5 E3/1.5 A1/1 A3/1 E3/1.5 E3/1.5 E1/1 E2/1',
  },
  {
    id: 'marcha-imperial',
    title: 'Marcha Imperial (Star Wars)',
    artist: 'John Williams',
    category: 'Cinema & TV',
    kind: 'riff',
    bpm: 104,
    repeat: 2,
    melody: `G2/1 G2/1 G2/1 D#2/.75 A#2/.25 G2/1 D#2/.75 A#2/.25 G2/2
      D3/1 D3/1 D3/1 D#3/.75 A#2/.25 F#2/1 D#2/.75 A#2/.25 G2/2`,
  },
  {
    id: 'axel-f',
    title: 'Axel F (Um Tira da Pesada)',
    artist: 'Harold Faltermeyer',
    category: 'Cinema & TV',
    kind: 'aproximado',
    bpm: 117,
    repeat: 2,
    melody: `F2/1 G#2/.75 F2/.5 F2/.25 A#2/.5 F2/.5 D#2/.5
      F2/1 C3/.75 F2/.5 F2/.25 C#3/.5 C3/.5 G#2/.5
      F2/.5 C3/.5 F3/.5 F2/.25 D#2/.5 D#2/.25 C2/.5 G2/.5 F2/4.5`,
  },

  // ===================== BRASIL =====================
  {
    id: 'garota-de-ipanema',
    title: 'Garota de Ipanema',
    artist: 'Tom Jobim & Vinicius de Moraes',
    category: 'Brasil',
    kind: 'harmonia',
    bpm: 126,
    repeat: 2,
    harmony: {
      pattern: 'bossa',
      steps: [['F7M', 'F1', 8], ['G7', 'G1', 8], ['Gm7', 'G1', 4], ['Gb7', 'F#1', 4], ['F7M', 'F1', 8]],
    },
  },
  {
    id: 'que-pais-e-este',
    title: 'Que País É Este',
    artist: 'Legião Urbana',
    category: 'Brasil',
    kind: 'harmonia',
    bpm: 140,
    repeat: 4,
    harmony: { pattern: 'colcheias', steps: [['Em', 'E1', 4], ['C', 'C2', 2], ['D', 'D2', 2]] },
  },
  {
    id: 'tempo-perdido',
    title: 'Tempo Perdido',
    artist: 'Legião Urbana',
    category: 'Brasil',
    kind: 'harmonia',
    bpm: 120,
    repeat: 2,
    harmony: { pattern: 'colcheias', steps: [['C', 'C2', 4], ['Am7', 'A1', 4], ['Bm', 'B1', 4], ['Em', 'E1', 4]] },
  },

  // ===================== NATAL =====================
  {
    id: 'jingle-bells',
    title: 'Jingle Bells (Bate o Sino)',
    artist: 'James Lord Pierpont',
    category: 'Natal',
    kind: 'melodia',
    bpm: 120,
    melody: `B2/1 B2/1 B2/2 B2/1 B2/1 B2/2 B2/1 D3/1 G2/1.5 A2/.5 B2/4
      C3/1 C3/1 C3/1.5 C3/.5 C3/1 B2/1 B2/1 B2/.5 B2/.5 B2/1 A2/1 A2/1 B2/1 A2/2 D3/2
      B2/1 B2/1 B2/2 B2/1 B2/1 B2/2 B2/1 D3/1 G2/1.5 A2/.5 B2/4
      C3/1 C3/1 C3/1.5 C3/.5 C3/1 B2/1 B2/1 B2/.5 B2/.5 D3/1 D3/1 C3/1 A2/1 G2/4`,
  },
  {
    id: 'noite-feliz',
    title: 'Noite Feliz (Silent Night)',
    artist: 'Franz Xaver Gruber',
    category: 'Natal',
    kind: 'melodia',
    bpm: 90,
    timeSignature: [3, 4],
    melody: `G2/1.5 A2/.5 G2/1 E2/3 G2/1.5 A2/.5 G2/1 E2/3 D3/2 D3/1 B2/3 C3/2 C3/1 G2/3
      A2/2 A2/1 C3/1.5 B2/.5 A2/1 G2/1.5 A2/.5 G2/1 E2/3
      A2/2 A2/1 C3/1.5 B2/.5 A2/1 G2/1.5 A2/.5 G2/1 E2/3
      D3/2 D3/1 F3/1.5 D3/.5 B2/1 C3/3 E3/3 C3/1 G2/1 E2/1 G2/1.5 F2/.5 D2/1 C2/6`,
  },
  {
    id: 'joy-to-the-world',
    title: 'Joy to the World',
    artist: 'Lowell Mason (tradicional)',
    category: 'Natal',
    kind: 'melodia',
    bpm: 84,
    timeSignature: [2, 4],
    melody: `D3/1 C#3/.75 B2/.25 A2/1.5 G2/.5 F#2/1 E2/1 D2/1.5 A2/.5 B2/1.5 B2/.5 C#3/1.5 C#3/.5 D3/1.5
      D3/.5 D3/.5 C#3/.5 B2/.5 A2/.5 A2/.75 G2/.25 F#2/.5 D3/.5 D3/.5 C#3/.5 B2/.5 A2/.5 A2/.75 G2/.25 F#2/.5
      F#2/.5 F#2/.5 F#2/.5 F#2/.5 F#2/.25 G2/.25 A2/1.5 G2/.25 F#2/.25
      E2/.5 E2/.5 E2/.5 E2/.25 F#2/.25 G2/1.5 F#2/.25 E2/.25
      D2/.5 D3/1 B2/.5 A2/.75 G2/.25 F#2/.5 G2/.5 F#2/1 E2/1 D2/2`,
  },
  {
    id: 'deck-the-halls',
    title: 'Deck the Halls',
    artist: 'Tradicional galesa',
    category: 'Natal',
    kind: 'melodia',
    bpm: 132,
    melody: `C3/1.5 A#2/.5 A2/1 G2/1 F2/1 G2/1 A2/1 F2/1 G2/.5 A2/.5 A#2/.5 G2/.5 A2/1.5 G2/.5 F2/1 E2/1 F2/2
      C3/1.5 A#2/.5 A2/1 G2/1 F2/1 G2/1 A2/1 F2/1 G2/.5 A2/.5 A#2/.5 G2/.5 A2/1.5 G2/.5 F2/1 E2/1 F2/2
      G2/1.5 A2/.5 A#2/1 G2/1 A2/1.5 A#2/.5 C3/1 G2/1 A2/.5 B2/.5 C3/1 D3/.5 E3/.5 F3/1 E3/1 D3/1 C3/2
      C3/1.5 A#2/.5 A2/1 G2/1 F2/1 G2/1 A2/1 F2/1 D3/.5 D3/.5 D3/.5 D3/.5 C3/1.5 A#2/.5 A2/1 G2/1 F2/2`,
  },
  {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    artist: 'Tradicional inglesa',
    category: 'Natal',
    kind: 'melodia',
    bpm: 144,
    timeSignature: [3, 4],
    melody: `r/2 D2/1 G2/1 G2/.5 A2/.5 G2/.5 F#2/.5 E2/1 E2/1 E2/1 A2/1 A2/.5 B2/.5 A2/.5 G2/.5 F#2/1 D2/1 D2/1
      B2/1 B2/.5 C3/.5 B2/.5 A2/.5 G2/1 E2/1 D2/.5 D2/.5 E2/1 A2/1 F#2/1 G2/2
      D2/1 G2/1 G2/1 G2/1 F#2/2 F#2/1 G2/1 F#2/1 E2/1 D2/2 A2/1 B2/1 A2/1 G2/1 D3/1 D2/1 D2/.5 D2/.5
      E2/1 A2/1 F#2/1 G2/3`,
  },
  {
    id: 'adeste-fideles',
    title: 'Adeste Fideles (O Come, All Ye Faithful)',
    artist: 'John Francis Wade',
    category: 'Natal',
    kind: 'melodia',
    bpm: 108,
    melody: `r/3 G2/1 G2/2 D2/1 G2/1 A2/2 D2/2 B2/1 A2/1 B2/1 C3/1 B2/2 A2/1 G2/1
      G2/2 F#2/1 E2/1 F#2/1 G2/1 A2/1 B2/1 F#2/2 E2/1.5 D2/.5 D2/4
      D3/2 C3/1 B2/1 C3/2 B2/2 A2/1 B2/1 G2/1 A2/1 F#2/1.5 E2/.5 D2/1
      G2/1 G2/1 F#2/1 G2/1 A2/1 G2/2 D2/1 B2/1 B2/1 A2/1 B2/1 C3/1 B2/2 A2/1
      B2/1 C3/1 B2/1 A2/1 G2/1 F#2/2 G2/1 C3/1 B2/2 A2/1.5 G2/.5 G2/4`,
  },
  {
    id: 'god-rest-ye',
    title: 'God Rest Ye Merry, Gentlemen',
    artist: 'Tradicional inglesa',
    category: 'Natal',
    kind: 'melodia',
    bpm: 132,
    melody: `r/3 E2/1 E2/1 B2/1 B2/1 A2/1 G2/1 F#2/1 E2/1 D2/1 E2/1 F#2/1 G2/1 A2/1 B2/3
      E2/1 E2/1 B2/1 B2/1 A2/1 G2/1 F#2/1 E2/1 D2/1 E2/1 F#2/1 G2/1 A2/1 B2/3
      B2/1 C3/1 A2/1 B2/1 C3/1 D3/1 E3/1 B2/1 A2/1 G2/1 E2/1 F#2/1 G2/1 A2/2 G2/1 A2/1
      B2/2 C3/1 B2/1 B2/1 A2/1 G2/1 F#2/1 E2/2 G2/.5 F#2/.5 E2/1 A2/2 G2/1 A2/1
      B2/1 C3/1 D3/1 E3/1 B2/1 A2/1 G2/1 F#2/1 E2/4`,
  },
  {
    id: 'first-noel',
    title: 'The First Noel',
    artist: 'Tradicional inglesa',
    category: 'Natal',
    kind: 'melodia',
    bpm: 100,
    timeSignature: [3, 4],
    melody: `r/2 F#2/.5 E2/.5 D2/1.5 E2/.5 F#2/.5 G2/.5 A2/2 B2/.5 C#3/.5 D3/1 C#3/1 B2/1 A2/2 B2/.5 C#3/.5
      D3/1 C#3/1 B2/1 A2/1 B2/1 C#3/1 D3/1 A2/1 G2/1 F#2/2
      F#2/.5 E2/.5 D2/1.5 E2/.5 F#2/.5 G2/.5 A2/2 B2/.5 C#3/.5 D3/1 C#3/1 B2/1 A2/2 B2/.5 C#3/.5
      D3/1 C#3/1 B2/1 A2/1 B2/1 C#3/1 D3/1 A2/1 G2/1 F#2/2
      F#2/.5 E2/.5 D2/1.5 E2/.5 F#2/.5 G2/.5 A2/2 D3/.5 C#3/.5 B2/2 B2/1 A2/3
      D3/1 C#3/1 B2/1 A2/1 B2/1 C#3/1 D3/1 A2/1 G2/1 F#2/3`,
  },
  {
    id: 'o-tannenbaum',
    title: 'O Tannenbaum (Pinheirinho de Natal)',
    artist: 'Tradicional alemã',
    category: 'Natal',
    kind: 'melodia',
    bpm: 100,
    timeSignature: [3, 4],
    melody: `r/2 C2/1 F2/.75 F2/.25 F2/1.5 G2/.5 A2/.75 A2/.25 A2/1.5 A2/.5 G2/.5 A2/.5 A#2/1 E2/1 G2/1 F2/1
      C2/1 F2/.75 F2/.25 F2/1.5 G2/.5 A2/.75 A2/.25 A2/1.5 A2/.5 G2/.5 A2/.5 A#2/1 E2/1 G2/1 F2/1
      r/.5 C3/.5 C3/.5 A2/.5 D3/1.5 C3/.5 C3/.5 A#2/.5 A#2/1.5 A#2/.5 A#2/.5 G2/.5 C3/1.5 A#2/.5 A#2/.5 A2/.5 A2/1
      C2/1 F2/.75 F2/.25 F2/1.5 G2/.5 A2/.75 A2/.25 A2/1.5 A2/.5 G2/.5 A2/.5 A#2/1 E2/1 G2/1 F2/2`,
  },
  {
    id: 'angels-we-have-heard',
    title: 'Angels We Have Heard on High (Gloria)',
    artist: 'Tradicional francesa',
    category: 'Natal',
    kind: 'melodia',
    bpm: 112,
    melody: `A2/1 A2/1 A2/1 C3/1 C3/1.5 A#2/.5 A2/2 A2/1 G2/1 A2/1 C3/1 A2/1.5 G2/.5 F2/2
      A2/1 A2/1 A2/1 C3/1 C3/1.5 A#2/.5 A2/2 A2/1 G2/1 A2/1 C3/1 A2/1.5 G2/.5 F2/2
      C3/2 D3/.5 C3/.5 A#2/.5 A2/.5 A#2/2 C3/.5 A#2/.5 A2/.5 G2/.5 A2/2 A#2/.5 A2/.5 G2/.5 F2/.5 G2/1.5 C2/.5 C2/2
      F2/1 G2/1 A2/1 A#2/1 A2/2 G2/2
      C3/2 D3/.5 C3/.5 A#2/.5 A2/.5 A#2/2 C3/.5 A#2/.5 A2/.5 G2/.5 A2/2 A#2/.5 A2/.5 G2/.5 F2/.5 G2/1.5 C2/.5 C2/2
      F2/1 G2/1 A2/1 A#2/1 A2/2 G2/2 F2/4`,
  },
  {
    id: 'good-king-wenceslas',
    title: 'Good King Wenceslas',
    artist: 'Tradicional (Tempus adest floridum)',
    category: 'Natal',
    kind: 'melodia',
    bpm: 126,
    melody: `G2/1 G2/1 G2/1 A2/1 G2/1 G2/1 D2/2 E2/1 D2/1 E2/1 F#2/1 G2/2 G2/2
      G2/1 G2/1 G2/1 A2/1 G2/1 G2/1 D2/2 E2/1 D2/1 E2/1 F#2/1 G2/2 G2/2
      D3/1 C3/1 B2/1 A2/1 B2/1 A2/1 G2/2 E2/1 D2/1 E2/1 F#2/1 G2/2 G2/2
      D2/1 D2/1 E2/1 F#2/1 G2/1 G2/1 A2/2 D3/1 C3/1 B2/1 A2/1 G2/2 C3/2 G2/4`,
  },
  {
    id: 'carol-of-the-bells',
    title: 'Carol of the Bells (Shchedryk)',
    artist: 'Mykola Leontovych',
    category: 'Natal',
    kind: 'riff',
    bpm: 150,
    timeSignature: [3, 4],
    repeat: 8,
    melody: 'A#2/1 A2/.5 A#2/.5 G2/1',
  },
  {
    id: 'hark-the-herald',
    title: 'Hark! The Herald Angels Sing',
    artist: 'Felix Mendelssohn',
    category: 'Natal',
    kind: 'melodia',
    bpm: 116,
    melody: `C2/1 F2/1 F2/1.5 E2/.5 F2/1 A2/1 A2/1 G2/1 C3/1 C3/1 C3/1.5 A#2/.5 A2/1 G2/1 A2/2
      C2/1 F2/1 F2/1.5 E2/.5 F2/1 A2/1 A2/1 G2/1 C3/1 G2/1 G2/1.5 E2/.5 E2/1 D2/1 C2/2
      C3/1 C3/1 C3/1 F2/1 A#2/1 A2/1 A2/1 G2/1 C3/1 C3/1 C3/1 F2/1 A#2/1 A2/1 A2/1 G2/1
      D3/1 D3/1 D3/1 C3/1 A#2/1 A2/1 A#2/2 G2/1 A2/.5 A#2/.5 C3/1.5 F2/.5 F2/1 G2/1 A2/2
      D3/1.5 D3/.5 D3/1 C3/1 A#2/1 A2/1 A#2/2 G2/1 A2/.5 A#2/.5 C3/1.5 F2/.5 F2/1 G2/1 F2/2`,
  },
  {
    id: 'greensleeves',
    title: 'What Child Is This (Greensleeves)',
    artist: 'Tradicional inglesa',
    category: 'Natal',
    kind: 'melodia',
    bpm: 120,
    timeSignature: [3, 4],
    melody: `r/2 A2/1 C3/2 D3/1 E3/1.5 F3/.5 E3/1 D3/2 B2/1 G2/1.5 A2/.5 B2/1 C3/2 A2/1 A2/1.5 G#2/.5 A2/1 B2/2 G#2/1 E2/2
      A2/1 C3/2 D3/1 E3/1.5 F3/.5 E3/1 D3/2 B2/1 G2/1.5 A2/.5 B2/1 C3/1.5 B2/.5 A2/1 G#2/1.5 F#2/.5 G#2/1 A2/3 A2/3
      G3/3 G3/1.5 F#3/.5 E3/1 D3/2 B2/1 G2/1.5 A2/.5 B2/1 C3/2 A2/1 A2/1.5 G#2/.5 A2/1 B2/2 G#2/1 E2/3
      G3/3 G3/1.5 F#3/.5 E3/1 D3/2 B2/1 G2/1.5 A2/.5 B2/1 C3/1.5 B2/.5 A2/1 G#2/1.5 F#2/.5 G#2/1 A2/3 A2/3`,
  },
  {
    id: 'last-christmas',
    title: 'Last Christmas',
    artist: 'Wham!',
    category: 'Natal',
    kind: 'harmonia',
    bpm: 108,
    harmony: { pattern: 'colcheias', steps: [['D', 'D2', 8], ['Bm', 'B1', 8], ['Em', 'E1', 8], ['A', 'A1', 8]] },
  },
  {
    id: 'feliz-navidad',
    title: 'Feliz Navidad',
    artist: 'José Feliciano',
    category: 'Natal',
    kind: 'harmonia',
    bpm: 148,
    repeat: 3,
    harmony: { pattern: 'quinta', steps: [['G6', 'G1', 4], ['A', 'A1', 4], ['D', 'D2', 8]] },
  },
  {
    id: 'happy-xmas',
    title: 'Happy Xmas (War Is Over)',
    artist: 'John Lennon & Yoko Ono',
    category: 'Natal',
    kind: 'harmonia',
    bpm: 148,
    timeSignature: [3, 4],
    harmony: { pattern: 'quinta', steps: [['A', 'A1', 12], ['Bm', 'B1', 12], ['E', 'E1', 12], ['A', 'A1', 12]] },
  },

  // ===================== CLÁSSICOS & TRADICIONAIS =====================
  {
    id: 'ode-a-alegria',
    title: 'Ode à Alegria (9ª Sinfonia)',
    artist: 'Ludwig van Beethoven',
    category: 'Clássicos & Tradicionais',
    kind: 'melodia',
    bpm: 112,
    melody: `F#2/1 F#2/1 G2/1 A2/1 A2/1 G2/1 F#2/1 E2/1 D2/1 D2/1 E2/1 F#2/1 F#2/1.5 E2/.5 E2/2
      F#2/1 F#2/1 G2/1 A2/1 A2/1 G2/1 F#2/1 E2/1 D2/1 D2/1 E2/1 F#2/1 E2/1.5 D2/.5 D2/2`,
  },
  {
    id: 'quinta-sinfonia',
    title: '5ª Sinfonia (tema de abertura)',
    artist: 'Ludwig van Beethoven',
    category: 'Clássicos & Tradicionais',
    kind: 'melodia',
    bpm: 108,
    timeSignature: [2, 4],
    repeat: 2,
    melody: 'r/.5 G2/.5 G2/.5 G2/.5 D#2/2 r/.5 F2/.5 F2/.5 F2/.5 D2/4',
  },
  {
    id: 'canon-pachelbel',
    title: 'Cânon em Ré (linha de baixo)',
    artist: 'Johann Pachelbel',
    category: 'Clássicos & Tradicionais',
    kind: 'riff',
    bpm: 60,
    repeat: 4,
    melody: 'D3/1 A2/1 B2/1 F#2/1 G2/1 D2/1 G2/1 A2/1',
  },
  {
    id: 'rei-da-montanha',
    title: 'Na Gruta do Rei da Montanha',
    artist: 'Edvard Grieg',
    category: 'Clássicos & Tradicionais',
    kind: 'melodia',
    bpm: 120,
    repeat: 2,
    tab: `A2/.5 A4/.5 D0/.5 D2/.5 D4/.5 D0/.5 D4/1 D3/.5 A4/.5 D3/1 D2/.5 A3/.5 D2/1
      A2/.5 A4/.5 D0/.5 D2/.5 D4/.5 D0/.5 D4/.5 G4/.5 G2/.5 D4/.5 D0/.5 D4/.5 G2/2`,
  },
  {
    id: 'habanera',
    title: 'Habanera, da ópera Carmen (linha de baixo)',
    artist: 'Georges Bizet',
    category: 'Clássicos & Tradicionais',
    kind: 'riff',
    bpm: 66,
    timeSignature: [2, 4],
    repeat: 8,
    melody: 'D2/.75 A2/.25 F2/.5 A2/.5',
  },
  {
    id: 'when-the-saints',
    title: 'When the Saints Go Marching In',
    artist: 'Tradicional americana',
    category: 'Clássicos & Tradicionais',
    kind: 'melodia',
    bpm: 160,
    melody: `r/1 C2/1 E2/1 F2/1 G2/4 r/1 C2/1 E2/1 F2/1 G2/4 r/1 C2/1 E2/1 F2/1 G2/2 E2/2 C2/2 E2/2 D2/4
      r/1 E2/1 E2/1 D2/1 C2/3 C2/1 E2/2 G2/1 G2/1 F2/4 r/2 E2/1 F2/1 G2/2 E2/2 C2/2 D2/2 C2/4`,
  },
  {
    id: 'amazing-grace',
    title: 'Amazing Grace',
    artist: 'Tradicional (New Britain)',
    category: 'Clássicos & Tradicionais',
    kind: 'melodia',
    bpm: 84,
    timeSignature: [3, 4],
    melody: `r/2 D2/1 G2/2 B2/.5 G2/.5 B2/2 A2/1 G2/2 E2/1 D2/2 D2/1 G2/2 B2/.5 G2/.5 B2/2 A2/1 D3/3
      D3/2 B2/1 D3/2 B2/.5 G2/.5 B2/2 A2/1 G2/2 E2/1 D2/2 D2/1 G2/2 B2/.5 G2/.5 B2/2 A2/1 G2/3`,
  },
  {
    id: 'korobeiniki',
    title: 'Korobeiniki (tema do Tetris)',
    artist: 'Tradicional russa',
    category: 'Clássicos & Tradicionais',
    kind: 'melodia',
    bpm: 140,
    repeat: 2,
    melody: `E3/1 B2/.5 C3/.5 D3/1 C3/.5 B2/.5 A2/1 A2/.5 C3/.5 E3/1 D3/.5 C3/.5
      B2/1.5 C3/.5 D3/1 E3/1 C3/1 A2/1 A2/2`,
  },
  {
    id: 'parabens',
    title: 'Parabéns pra Você',
    artist: 'Patty & Mildred Hill',
    category: 'Clássicos & Tradicionais',
    kind: 'melodia',
    bpm: 110,
    timeSignature: [3, 4],
    melody: `r/2 C2/.75 C2/.25 D2/1 C2/1 F2/1 E2/2 C2/.75 C2/.25 D2/1 C2/1 G2/1 F2/2
      C2/.75 C2/.25 C3/1 A2/1 F2/1 E2/1 D2/1 A#2/.75 A#2/.25 A2/1 F2/1 G2/1 F2/3`,
  },
];

const STD4 = BASS_TUNINGS['4-standard'];
const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
/** Folga entre notas para repetições da mesma altura soarem separadas. */
const ARTICULATION = 0.92;

interface TimedPitch {
  midi: number;
  start: number;
  dur: number;
  pos?: { stringIndex: number; fret: number };
  chord?: string;
}

function pitchToMidi(name: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  const pc = m ? PITCH_CLASSES.indexOf(m[1]) : -1;
  if (!m || pc < 0) throw new Error(`Nota inválida no repertório: "${name}"`);
  return (Number(m[2]) + 1) * 12 + pc;
}

/** Lê "símbolo/duração" em sequência; devolve as notas e a duração total com pausas. */
function parseTokens(
  text: string,
  toPitch: (symbol: string) => Pick<TimedPitch, 'midi' | 'pos'>
): { events: TimedPitch[]; beats: number } {
  const events: TimedPitch[] = [];
  let beat = 0;
  for (const token of text.trim().split(/\s+/)) {
    const [symbol, durText] = token.split('/');
    const dur = Number(durText);
    if (!(dur > 0)) throw new Error(`Duração inválida no repertório: "${token}"`);
    if (symbol !== 'r') events.push({ ...toPitch(symbol), start: beat, dur });
    beat += dur;
  }
  return { events, beats: beat };
}

function fromTabSymbol(symbol: string): Pick<TimedPitch, 'midi' | 'pos'> {
  const str = STD4.strings.find((s) => s.shortName === symbol[0]);
  const fret = Number(symbol.slice(1));
  if (!str || symbol.length < 2 || !Number.isInteger(fret)) {
    throw new Error(`Posição inválida no repertório: "${symbol}"`);
  }
  return { midi: str.midi + fret, pos: { stringIndex: str.index, fret } };
}

/** Célula rítmica por compasso: [duração, é a quinta?] */
const HARMONY_CELLS: Record<Exclude<HarmonyPattern, 'colcheias'>, Record<number, [number, boolean][]>> = {
  quinta: {
    4: [[2, false], [2, true]],
    3: [[2, false], [1, true]],
  },
  bossa: {
    4: [[1.5, false], [0.5, true], [1.5, true], [0.5, false]],
  },
};

function expandHarmony(
  harmony: NonNullable<RepertoireItem['harmony']>,
  beatsPerBar: number
): { events: TimedPitch[]; beats: number } {
  const events: TimedPitch[] = [];
  let beat = 0;
  for (const [chord, rootName, length] of harmony.steps) {
    const root = pitchToMidi(rootName);
    const cell: [number, boolean][] =
      harmony.pattern === 'colcheias' ? [[0.5, false]] : HARMONY_CELLS[harmony.pattern][beatsPerBar];
    const end = beat + length;
    for (let i = 0; beat < end; i++) {
      const [dur, isFifth] = cell[i % cell.length];
      events.push({ midi: root + (isFifth ? 7 : 0), start: beat, dur, chord: i === 0 ? chord : undefined });
      beat += dur;
    }
  }
  return { events, beats: beat };
}

/** Converte um item do repertório em música tocável (4 cordas padrão; o App adapta à afinação). */
export function buildRepertoireSong(item: RepertoireItem): PlayableSong {
  const timeSignature = item.timeSignature ?? [4, 4];
  const { events, beats } = item.tab
    ? parseTokens(item.tab, fromTabSymbol)
    : item.melody
      ? parseTokens(item.melody, (s) => ({ midi: pitchToMidi(s) }))
      : expandHarmony(item.harmony!, timeSignature[0]);

  const repeat = item.repeat ?? 1;
  const all: TimedPitch[] = [];
  for (let r = 0; r < repeat; r++) {
    for (const e of events) all.push({ ...e, start: e.start + r * beats });
  }

  const positions = item.tab
    ? assignFingers(all.map((e) => ({ ...e.pos!, midi: e.midi, startBeat: e.start })))
    : optimizeBassFingering(all.map((e) => e.midi), STD4);

  const technique: NoteTechnique = 'normal';
  const notes: SongNote[] = all.map((e, i) => ({
    ...positions[i],
    id: `rep-${item.id}-${i}`,
    startBeat: e.start,
    durationBeats: e.dur * ARTICULATION,
    chordLabel: e.chord,
    technique,
  }));

  return {
    id: `rep-${item.id}`,
    title: item.title,
    artist: item.artist,
    // 'tab' faz o remapeamento preservar as casas escritas quando a afinação permite
    source: item.tab ? 'tab' : 'preset',
    bpm: item.bpm,
    timeSignature,
    stringCount: 4,
    notes,
  };
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Busca por título, artista, categoria ou tipo, sem diferenciar acentos. */
export function searchRepertoire(query: string): RepertoireItem[] {
  const q = normalize(query.trim());
  if (!q) return REPERTOIRE;
  return REPERTOIRE.filter((i) =>
    normalize(`${i.title} ${i.artist} ${i.category} ${REPERTOIRE_KIND_LABEL[i.kind]}`).includes(q)
  );
}
