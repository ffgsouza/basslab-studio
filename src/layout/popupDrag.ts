import { clamp } from './splitSizes';

/** Pedaço do cabeçalho que nunca sai da tela: cabe o botão de fechar e sobra lugar para o dedo. */
export const MIN_VISIBLE_PX = 120;

export interface Offset {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Limita o deslocamento de um popup, medido a partir da posição original dele (`base`).
 * Na tela, o popup pode passar da borda, mas o cabeçalho continua ao alcance para puxar de volta.
 * Com `contain`, o popup inteiro fica dentro da área; se não couber nela, não anda naquele eixo.
 */
export function clampOffset(offset: Offset, base: Box, area: Box, headerHeight: number, contain = false): Offset {
  const right = area.left + area.width;
  const bottom = area.top + area.height;
  if (contain) {
    return {
      x: base.width > area.width ? 0 : clamp(offset.x, area.left - base.left, right - base.width - base.left),
      y: base.height > area.height ? 0 : clamp(offset.y, area.top - base.top, bottom - base.height - base.top),
    };
  }
  const visible = Math.min(MIN_VISIBLE_PX, base.width);
  return {
    x: clamp(offset.x, area.left + visible - base.width - base.left, right - visible - base.left),
    y: clamp(offset.y, area.top - base.top, bottom - headerHeight - base.top),
  };
}
