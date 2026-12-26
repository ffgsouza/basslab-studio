import { PlayableSong } from '../music/types';

/**
 * Grafia das notas (Fá# ou Solb) pelo ciclo das quintas: cada altura recebe o nome mais próximo
 * da tonalidade estimada. A partitura não mostra armadura, porque a estimativa pode errar;
 * todos os acidentes saem escritos junto da nota.
 */
export interface SpelledPitch {
  /** Posição diatônica: oitava * 7 + letra (Dó = 0). */
  step: number;
  /** Semitons em relação à letra natural: -2 a 2. */
  alter: number;
}

/** Perfis de Krumhansl: peso de cada grau cromático a partir da tônica. */
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

/** Letras no ciclo das quintas a partir de Fá (-1). */
const FIFTH_LETTERS = [3, 0, 4, 1, 5, 2, 6];
const LETTER_SEMITONES = [0, 2, 4, 5, 7, 9, 11];

export interface EstimatedKey {
  /** Acidentes da armadura equivalente: positivo = sustenidos, negativo = bemóis. */
  fifths: number;
  minor: boolean;
}

function correlation(weights: number[], profile: number[], tonic: number): number {
  const meanW = weights.reduce((a, b) => a + b, 0) / 12;
  const meanP = profile.reduce((a, b) => a + b, 0) / 12;
  let num = 0;
  let sw = 0;
  let sp = 0;
  for (let pc = 0; pc < 12; pc++) {
    const w = weights[pc] - meanW;
    const p = profile[(pc - tonic + 12) % 12] - meanP;
    num += w * p;
    sw += w * w;
    sp += p * p;
  }
  return sw > 0 ? num / Math.sqrt(sw * sp) : 0;
}

export function estimateKey(notes: PlayableSong['notes']): EstimatedKey {
  const weights = new Array<number>(12).fill(0);
  for (const n of notes) weights[n.midi % 12] += Math.max(0.1, n.durationBeats);
  let best: EstimatedKey = { fifths: 0, minor: false };
  let bestScore = -Infinity;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const minor of [false, true]) {
      const major = minor ? (tonic + 3) % 12 : tonic;
      const turns = (major * 7) % 12;
      const fifths = turns > 6 ? turns - 12 : turns;
      // Com poucas notas várias tonalidades empatam: vale a de menos acidentes
      const score = correlation(weights, minor ? MINOR : MAJOR, tonic) - Math.abs(fifths) * 0.02;
      if (score <= bestScore + 1e-9) continue;
      bestScore = score;
      best = { fifths, minor };
    }
  }
  return best;
}

/** Tonalidade da fundamental de uma cifra com acidente (Gb7, C#m); null nas demais. */
export function chordKey(symbol: string): EstimatedKey | null {
  const root = /^([A-G])([#b])/.exec(symbol);
  if (!root) return null;
  return { fifths: 'FCGDAEB'.indexOf(root[1]) - 1 + (root[2] === '#' ? 7 : -7), minor: false };
}

export function spellPitch(midi: number, key: EstimatedKey): SpelledPitch {
  const pc = ((midi % 12) + 12) % 12;
  // Maior: da sexta abaixada à tônica elevada. Menor: até a sensível, que é elevada
  const lowest = key.fifths - (key.minor ? 3 : 4);
  let fifth = (pc * 7) % 12;
  while (fifth < lowest) fifth += 12;
  while (fifth >= lowest + 12) fifth -= 12;
  // Dobrado sustenido e dobrado bemol só atrapalham a leitura
  if (fifth > 12) fifth -= 12;
  if (fifth < -7) fifth += 12;
  const index = fifth + 1;
  const letter = FIFTH_LETTERS[((index % 7) + 7) % 7];
  const alter = Math.floor(index / 7);
  const octave = Math.round((midi - alter - LETTER_SEMITONES[letter]) / 12) - 1;
  return { step: octave * 7 + letter, alter };
}
