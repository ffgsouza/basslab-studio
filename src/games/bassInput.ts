import { bassSynth } from '../audio/bassSynth';
import { audioInputManager } from '../audio/pitchDetector';
import { NoteTracker, NoteTrackerOptions, PlayedNote } from './noteTracker';

/** Pitch detectado há menos que isso quer dizer que algo ainda soa (o quadro já vem ~45 ms atrás). */
const RINGING_LOOKBACK_SEC = 0.1;

/**
 * Lê as notas do baixo real para os minigames. O jogo chama `poll()` a cada quadro.
 * Sem microfone ligado, `poll()` só devolve lista vazia.
 */
export class BassInput {
  private readonly tracker: NoteTracker;
  private cursor = 0;
  private mutedUntil = 0;

  constructor(options?: NoteTrackerOptions) {
    this.tracker = new NoteTracker(options);
  }

  /** Começa a escutar agora, ignorando o que já estiver soando. */
  public arm(): void {
    this.cursor = bassSynth.getContext().currentTime;
    this.mutedUntil = 0;
    const ringing = audioInputManager.getFramesSince(this.cursor - RINGING_LOOKBACK_SEC).length > 0;
    this.tracker.arm(this.cursor, ringing);
  }

  /** Ignora o microfone por um tempo: o app vai tocar um som que o microfone ouviria. */
  public suppress(sec: number): void {
    this.mutedUntil = Math.max(this.mutedUntil, bassSynth.getContext().currentTime + sec);
  }

  public poll(): PlayedNote[] {
    const now = audioInputManager.getContextTime();
    if (this.mutedUntil > 0) {
      if (now < this.mutedUntil) return [];
      this.arm();
    }
    const out: PlayedNote[] = [];
    for (const frame of audioInputManager.getFramesSince(this.cursor)) {
      this.cursor = frame.time;
      const note = this.tracker.push(frame);
      if (note) out.push(note);
    }
    return out;
  }
}
