/** Trecho tocado, em compassos a partir de 0; `to` é exclusivo. */
export interface Region {
  from: number;
  to: number;
}

/** Trecho digitado (compassos a partir de 1, inclusivos) dentro dos limites da música. */
export function parseRegion(first: number, last: number, totalBars: number): Region {
  const from = Math.max(1, Math.min(Math.floor(first) || 1, totalBars));
  const to = Math.max(from, Math.min(Math.floor(last) || from, totalBars));
  return { from: from - 1, to };
}

/**
 * Última nota que já começou em `beat`, sem passar para antes de `from`.
 * Antes da primeira nota do trecho devolve -1.
 */
export function noteIndexAt(notes: readonly { startBeat: number }[], beat: number, from: number): number {
  let low = 0;
  let high = notes.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (notes[mid].startBeat <= beat + 1e-6) low = mid + 1;
    else high = mid;
  }
  const index = low - 1;
  return index >= 0 && notes[index].startBeat >= from - 1e-6 ? index : -1;
}

/**
 * Compasso desenhado em cada lugar da fita. No loop o trecho se repete para a frente; sem
 * loop, só a volta atual aparece.
 */
export function barIndexAt(slot: number, region: Region, loop: boolean, lap: number): number | null {
  const count = region.to - region.from;
  if (loop) return slot < 0 ? null : region.from + (slot % count);
  const local = slot - lap * count;
  return local >= 0 && local < count ? region.from + local : null;
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
