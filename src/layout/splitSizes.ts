/**
 * Tamanhos dos divisores ajustáveis. Cada divisor guarda um número por aparelho:
 * a largura em pixels dos painéis laterais, ou a proporção (0 a 1) entre duas seções.
 */

const STORAGE_KEY = 'basslab-layout-v1';

/** Espaço ocupado pelo divisor entre duas seções. */
export const HANDLE_PX = 16;

/** Largura que a área de estudo sempre mantém entre a Biblioteca e o Professor IA. */
export const MAIN_MIN_PX = 340;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(Math.max(min, max), value));
}

function readAll(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? { ...parsed } : {};
  } catch {
    return {};
  }
}

export function loadSplit(id: string): number | null {
  const value = readAll()[id];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** `null` apaga a preferência e volta ao tamanho padrão. */
export function saveSplit(id: string, value: number | null): void {
  const all = readAll();
  if (value === null) delete all[id];
  else all[id] = value;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Navegação privada ou sem espaço: o ajuste vale só até recarregar
  }
}

export interface PairLimits {
  minFirst: number;
  minSecond: number;
}

/** Duas seções só ficam lado a lado se as duas couberem com a largura mínima. */
export function fitsSideBySide(total: number, { minFirst, minSecond }: PairLimits): boolean {
  return total >= minFirst + minSecond + HANDLE_PX;
}

/** Largura da primeira seção, em pixels, para uma proporção do espaço útil. */
export function firstWidth(total: number, ratio: number, { minFirst, minSecond }: PairLimits): number {
  const usable = total - HANDLE_PX;
  return Math.round(clamp(usable * ratio, minFirst, usable - minSecond));
}

export interface SidePanel {
  open: boolean;
  width: number;
  min: number;
}

/**
 * Encolhe os painéis laterais quando a tela não comporta os dois com a largura escolhida.
 * O Professor IA cede primeiro e a Biblioteca depois; a preferência salva não muda.
 */
export function fitSidePanels(
  available: number,
  library: SidePanel,
  agent: SidePanel
): { library: number; agent: number } {
  const room = available - MAIN_MIN_PX - (library.open ? HANDLE_PX : 0) - (agent.open ? HANDLE_PX : 0);
  const agentWidth = agent.open
    ? clamp(agent.width, agent.min, room - (library.open ? library.width : 0))
    : agent.width;
  const libraryWidth = library.open
    ? clamp(library.width, library.min, room - (agent.open ? agentWidth : 0))
    : library.width;
  return { library: libraryWidth, agent: agentWidth };
}
