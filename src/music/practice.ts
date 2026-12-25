import { PlayableSong } from './types';

/** Quantidade de compassos da música (arredonda para cima). */
export function countBars(song: PlayableSong): number {
  const beatsPerBar = song.timeSignature[0] || 4;
  const last = song.notes[song.notes.length - 1];
  if (!last) return 0;
  return Math.max(1, Math.ceil((last.startBeat + last.durationBeats - 1e-6) / beatsPerBar));
}

/**
 * Duração de uma volta do loop, em batidas: sempre compassos inteiros, para a cabeça do
 * compasso não deslocar a cada repetição.
 */
export function loopLengthBeats(song: PlayableSong): number {
  return countBars(song) * (song.timeSignature[0] || 4);
}

/**
 * Recorta a música nos compassos [fromBar, toBar] (1-based, inclusivos) e desloca para
 * começar na batida 0. Notas que atravessam o fim do trecho são encurtadas.
 * Devolve a música original quando o trecho cobre tudo ou é inválido.
 */
export function sliceSongToBars(song: PlayableSong, fromBar: number, toBar: number): PlayableSong {
  const total = countBars(song);
  const from = Math.max(1, Math.min(Math.floor(fromBar), total));
  const to = Math.max(from, Math.min(Math.floor(toBar), total));
  if (total === 0 || (from === 1 && to === total)) return song;

  const beatsPerBar = song.timeSignature[0] || 4;
  const startBeat = (from - 1) * beatsPerBar;
  const endBeat = to * beatsPerBar;

  const notes = song.notes
    .filter((n) => n.startBeat >= startBeat - 1e-6 && n.startBeat < endBeat - 1e-6)
    .map((n) => ({
      ...n,
      startBeat: n.startBeat - startBeat,
      durationBeats: Math.min(n.durationBeats, endBeat - n.startBeat),
    }));

  const chords = song.chords
    ?.filter((c) => c.startBeat < endBeat && c.startBeat + c.durationBeats > startBeat)
    .map((c) => {
      const s = Math.max(c.startBeat, startBeat);
      const e = Math.min(c.startBeat + c.durationBeats, endBeat);
      return { ...c, startBeat: s - startBeat, durationBeats: e - s };
    });

  return {
    ...song,
    id: `${song.id}#c${from}-${to}`,
    title: `${song.title} (compassos ${from}-${to})`,
    notes,
    chords,
  };
}

export interface TempoPoint {
  ticks: number;
  bpm: number;
}

/**
 * Andamento que cobre a maior parte da música (em ticks), em vez do primeiro. Arquivos MIDI
 * costumam ter um andamento de introdução ou um 120 padrão no tick 0 seguido do real.
 */
export function dominantTempo(tempos: readonly TempoPoint[], endTicks: number, fallback = 110): number {
  if (tempos.length === 0) return fallback;
  const sorted = [...tempos].sort((a, b) => a.ticks - b.ticks);
  const weight = new Map<number, number>();
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i].ticks;
    const end = i + 1 < sorted.length ? sorted[i + 1].ticks : Math.max(endTicks, start);
    const span = Math.max(0, end - start);
    const key = Math.round(sorted[i].bpm * 100) / 100;
    weight.set(key, (weight.get(key) ?? 0) + span);
  }
  let best = sorted[0].bpm;
  let bestW = -1;
  for (const [bpm, w] of weight) {
    if (w > bestW) {
      bestW = w;
      best = bpm;
    }
  }
  return best;
}
