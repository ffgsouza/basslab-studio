import { StringCount } from '../../music/types';

/**
 * Medidas do baixo em metros. Origem no rastilho da ponte: X vai para a pestana,
 * Y para a corda grave, Z para fora do tampo. Z = 0 é a superfície da escala.
 */
export const SCALE_LENGTH = 0.8636; // 34 polegadas
export const FRET_COUNT = 20;
export const STRING_Z = 0.0042;
export const NECK_BACK_Z = -0.021;

const SPACING: Record<StringCount, { nut: number; bridge: number }> = {
  4: { nut: 0.0102, bridge: 0.019 },
  5: { nut: 0.0092, bridge: 0.0175 },
  6: { nut: 0.0086, bridge: 0.0165 },
};
const EDGE_MARGIN = 0.0045;

/** Distância da ponte até um traste (0 = pestana). */
export function fretX(fret: number): number {
  return SCALE_LENGTH * 2 ** (-fret / 12);
}

/** Onde o dedo aperta: logo atrás do traste, do lado da pestana. */
export function pressX(fret: number): number {
  const front = fretX(fret);
  return front + (fretX(fret - 1) - front) * 0.28;
}

export function stringY(index: number, x: number, count: StringCount): number {
  const { nut, bridge } = SPACING[count];
  const spacing = bridge + (nut - bridge) * (x / SCALE_LENGTH);
  return (index - (count - 1) / 2) * -spacing;
}

/** Metade da largura do braço em x. */
export function neckHalfWidth(x: number, count: StringCount): number {
  return stringY(0, x, count) + EDGE_MARGIN;
}
