import { PitchFrame } from '../audio/timing';

/** Nota tocada no baixo, já confirmada (uma por ataque, não uma por quadro). */
export interface PlayedNote {
  time: number;
  midi: number;
  exactMidi: number;
}

export interface NoteTrackerOptions {
  /** Tempo com a mesma altura para confirmar a nota. Filtra o transiente do ataque. */
  stableSec?: number;
  minFrames?: number;
}

/** Sem pitch por mais que isso, a nota acabou. */
const RELEASE_SEC = 0.12;
/** Depois de confirmar uma nota, a janela de análise ainda está enchendo: o nível sobe sozinho. */
const SETTLE_SEC = 0.15;
/** Subida de nível, em relação ao mínimo desde a última nota, que indica novo ataque. */
const REATTACK_RATIO = 1.5;
/** O mesmo para um salto de oitava, que sem ataque é erro do detector: o nível só decai. */
const HARMONIC_ATTACK_RATIO = 1.15;
/** Abaixo desta fração do pico recente é corda solta ressoando ou ruído de mão. */
const QUIET_RATIO = 0.2;
const PEAK_DECAY_SEC = 1;
/** Nota confirmada até aqui, com som já soando na abertura, é a que vinha de antes. */
const ARM_GUARD_SEC = 0.08;

/** Oitava, oitava + quinta e duas oitavas: erros típicos do detector quando a fundamental decai. */
function isHarmonicJump(a: number, b: number): boolean {
  const d = Math.abs(a - b);
  return d === 12 || d === 19 || d === 24;
}

/** Transforma os quadros de pitch do microfone em notas tocadas. */
export class NoteTracker {
  private readonly stableSec: number;
  private readonly minFrames: number;

  private armTime = -Infinity;
  private lastTime = -Infinity;
  private candidateMidi: number | null = null;
  private candidateStart = 0;
  private candidateExact: number[] = [];
  private activeMidi: number | null = null;
  private activeSince = 0;
  private floorRms = Infinity;
  private peakRms = 0;

  constructor({ stableSec = 0.05, minFrames = 3 }: NoteTrackerOptions = {}) {
    this.stableSec = stableSec;
    this.minFrames = minFrames;
  }

  /**
   * Zera a escuta a partir de `time`. Se `ringing`, a nota que já estava soando é ignorada até
   * um novo ataque; sem isso, uma nota tocada bem na abertura vale.
   */
  public arm(time: number, ringing: boolean): void {
    this.armTime = ringing ? time : -Infinity;
    this.lastTime = -Infinity;
    this.candidateMidi = null;
    this.candidateExact = [];
    this.activeMidi = null;
    this.floorRms = Infinity;
    this.peakRms = 0;
  }

  public push(frame: PitchFrame): PlayedNote | null {
    const gap = frame.time - this.lastTime;
    if (gap > RELEASE_SEC) {
      this.candidateMidi = null;
      this.activeMidi = null;
      this.floorRms = Infinity;
    }
    const rms = frame.rms;
    if (rms !== undefined) {
      const decay = Number.isFinite(gap) ? Math.exp(-Math.max(0, gap) / PEAK_DECAY_SEC) : 0;
      this.peakRms = Math.max(rms, this.peakRms * decay);
    }
    this.lastTime = frame.time;

    const midi = Math.round(frame.exactMidi);
    if (midi !== this.candidateMidi) {
      this.candidateMidi = midi;
      this.candidateStart = frame.time;
      this.candidateExact = [];
    }
    this.candidateExact.push(frame.exactMidi);

    const settled = frame.time - this.activeSince > SETTLE_SEC;
    const reattacked =
      this.activeMidi !== null && settled && rms !== undefined && rms > this.floorRms * REATTACK_RATIO;
    if (this.activeMidi !== null && settled && rms !== undefined && !reattacked) {
      this.floorRms = Math.min(this.floorRms, rms);
    }

    const stable =
      this.candidateExact.length >= this.minFrames &&
      frame.time - this.candidateStart >= this.stableSec - 1e-6;
    if (!stable) return null;
    if (midi === this.activeMidi && !reattacked) return null;
    if (rms !== undefined && rms < this.peakRms * QUIET_RATIO) return null;

    const harmonic = this.activeMidi !== null && isHarmonicJump(midi, this.activeMidi);
    const swallow =
      (harmonic && rms !== undefined && !(settled && rms > this.floorRms * HARMONIC_ATTACK_RATIO)) ||
      (this.activeMidi === null && this.candidateStart - this.armTime < ARM_GUARD_SEC);

    this.activeMidi = midi;
    if (swallow) {
      // Continua sendo a mesma nota: mantém o piso de nível e não avisa ninguém
      if (!harmonic) this.activeSince = frame.time;
      return null;
    }
    this.activeSince = frame.time;
    this.floorRms = Infinity;

    const sorted = this.candidateExact.slice(-9).sort((a, b) => a - b);
    return {
      time: this.candidateStart,
      midi,
      exactMidi: sorted[Math.floor(sorted.length / 2)],
    };
  }
}
