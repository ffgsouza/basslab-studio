import { midiToFreq } from '../music/tuning';
import { NoteTechnique } from '../music/types';

class BassSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private muted = false;
  private volume = 0.85;

  public getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** Entrada do barramento do app: quem conecta aqui respeita volume, mudo e compressor. */
  public getInputNode(): AudioNode {
    const ctx = this.getContext();
    return this.compressor ?? ctx.destination;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public playNote(
    midi: number,
    durationSec = 0.65,
    velocity = 0.85,
    technique: NoteTechnique = 'normal'
  ): void {
    const ctx = this.getContext();
    this.playNoteAtTime(midi, ctx.currentTime + 0.005, durationSec, velocity, technique);
  }

  public playNoteAtTime(
    midi: number,
    startTime: number,
    durationSec = 0.6,
    velocity = 0.85,
    technique: NoteTechnique = 'normal',
    /** Destino próprio, para quem precisa calar o que já foi agendado. */
    destination?: AudioNode
  ): void {
    const ctx = this.getContext();
    const output = destination ?? this.compressor;
    if (!output) return;

    const freq = midiToFreq(midi);
    const dur = Math.max(0.08, Math.min(4.0, durationSec));
    const amp = Math.max(0.05, Math.min(1, velocity));

    if (technique === 'ghost') {
      this.triggerGhostNote(ctx, freq, startTime, amp, output);
      return;
    }

    // Fundamental body oscillator (warm triangle) + rich harmonic oscillator (sawtooth)
    const oscFund = ctx.createOscillator();
    oscFund.type = 'triangle';
    oscFund.frequency.setValueAtTime(freq, startTime);

    const oscHarm = ctx.createOscillator();
    oscHarm.type = 'sawtooth';
    oscHarm.frequency.setValueAtTime(freq, startTime);
    oscHarm.detune.setValueAtTime(3.5, startTime);

    // Subtle sub-octave warmth only for notes A1+ so E1/B0 stay crisp on laptop speakers
    const fundGain = ctx.createGain();
    fundGain.gain.setValueAtTime(0.78, startTime);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(technique === 'slap' || technique === 'pop' ? 0.65 : 0.42, startTime);

    // Lowpass pluck filter simulating finger/pick attack & woody decay
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff =
      technique === 'slap' || technique === 'pop'
        ? Math.min(4800, freq * 14)
        : Math.min(2600, Math.max(550, freq * 8.5));
    const sustainCutoff = Math.min(720, Math.max(220, freq * 3.1));

    filter.Q.setValueAtTime(technique === 'slap' || technique === 'pop' ? 3.2 : 1.6, startTime);
    filter.frequency.setValueAtTime(peakCutoff, startTime);
    filter.frequency.exponentialRampToValueAtTime(sustainCutoff, startTime + Math.min(0.28, dur * 0.65));

    // Amplitude envelope
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.68 * amp, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.38 * amp, startTime + Math.min(0.14, dur * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.07);

    oscFund.connect(fundGain);
    oscHarm.connect(harmGain);
    fundGain.connect(filter);
    harmGain.connect(filter);
    filter.connect(env);
    env.connect(output);

    oscFund.start(startTime);
    oscHarm.start(startTime);
    oscFund.stop(startTime + dur + 0.1);
    oscHarm.stop(startTime + dur + 0.1);

    // Short finger/string click transient
    if (technique === 'slap' || technique === 'pop' || technique === 'normal') {
      const clickOsc = ctx.createOscillator();
      clickOsc.type = 'sine';
      clickOsc.frequency.setValueAtTime(technique === 'slap' ? 190 : 125, startTime);
      clickOsc.frequency.exponentialRampToValueAtTime(48, startTime + 0.032);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime((technique === 'slap' ? 0.35 : 0.14) * amp, startTime);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.038);
      clickOsc.connect(clickGain);
      clickGain.connect(output);
      clickOsc.start(startTime);
      clickOsc.stop(startTime + 0.045);
    }
  }

  private triggerGhostNote(ctx: AudioContext, freq: number, startTime: number, amp: number, output: AudioNode): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.15, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.7), startTime + 0.055);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, startTime);
    filter.Q.setValueAtTime(1.8, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(0.32 * amp, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.065);

    osc.connect(filter);
    filter.connect(env);
    env.connect(output);
    osc.start(startTime);
    osc.stop(startTime + 0.075);
  }

  public playMetronomeClick(accent: boolean, startTime?: number): void {
    const ctx = this.getContext();
    if (!this.compressor) return;
    const t = startTime ?? ctx.currentTime + 0.002;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(accent ? 0.24 : 0.14, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  /**
   * Warm electric-piano/pad chord voicing in mid register (C3-B4) so harmony
   * sits clearly above the electric bass without muddying low frequencies.
   */
  public playChord(
    rootPc: number,
    intervals: number[],
    durationSec = 1.4,
    velocity = 0.55,
    startTime?: number
  ): void {
    const ctx = this.getContext();
    if (!this.compressor) return;

    const now = Math.max(ctx.currentTime, startTime ?? ctx.currentTime + 0.006);
    const dur = Math.max(0.15, Math.min(4.5, durationSec));
    const amp = Math.max(0.05, Math.min(1, velocity));

    // Place chord root in C3 (48) .. B3 (59)
    const rootMidi = 48 + ((rootPc % 12) + 12) % 12;
    const uniqueIntervals = Array.from(new Set([0, ...intervals])).slice(0, 5);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, now);
    filter.Q.setValueAtTime(0.8, now);
    filter.connect(this.compressor);

    const perVoiceAmp = (0.22 * amp) / Math.max(1, Math.sqrt(uniqueIntervals.length));

    uniqueIntervals.forEach((iv, idx) => {
      const noteStart = now + idx * 0.012;
      const midi = rootMidi + iv;
      const freq = midiToFreq(midi);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, noteStart);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, noteStart);
      env.gain.linearRampToValueAtTime(perVoiceAmp, noteStart + 0.02);
      env.gain.exponentialRampToValueAtTime(perVoiceAmp * 0.65, noteStart + Math.min(0.3, dur * 0.45));
      env.gain.exponentialRampToValueAtTime(0.0001, noteStart + dur + 0.08);

      osc.connect(env);
      env.connect(filter);
      osc.start(noteStart);
      osc.stop(noteStart + dur + 0.12);
    });
  }
}

export const bassSynth = new BassSynthEngine();
