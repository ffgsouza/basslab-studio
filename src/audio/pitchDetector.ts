import { freqToMidi, midiToNoteName } from '../music/tuning';
import { bassSynth } from './bassSynth';
import { framesBetween, PlayedNote, recentLevel, segmentNotes } from './evaluation';
import { RecordedAudio, TakeAudioRecorder } from './recorder';
import { DEFAULT_LATENCY_SEC, PitchFrame } from './timing';

/** Tamanho da janela de análise. 4096 a 48 kHz = 85 ms, cobre dois períodos de B0. */
export const ANALYSIS_WINDOW = 4096;
/** Quanto histórico de pitch é mantido. A calibração usa os últimos 7 s de uma vez. */
const HISTORY_SEC = 12;
/** Contexto anterior ao trecho pedido, para um corte no meio da nota não parecer um ataque. */
const SEGMENT_CONTEXT_SEC = 1;

export interface PitchResult {
  frequency: number;
  midi: number;
  exactMidi: number;
  cents: number;
  noteName: string;
  clarity: number;
  rms: number;
}

export interface YinOptions {
  minFreq?: number;
  maxFreq?: number;
  threshold?: number;
  rmsGate?: number;
}

/**
 * Pure YIN pitch detector tuned for electric bass frequencies (B0 30.87 Hz up to G4 ~392 Hz).
 * Includes sub-harmonic verification to prevent octave-doubling errors on E1 (41.2 Hz) & B0 (30.87 Hz)
 * when played through laptop/tablet speakers or pickup harmonics.
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  options: YinOptions = {}
): PitchResult | null {
  const {
    minFreq = 28,
    maxFreq = 450,
    threshold = 0.2,
    rmsGate = 0.012,
  } = options;

  // 1. RMS Energy Gate
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);
  if (rms < rmsGate) {
    return null;
  }

  const maxTau = Math.min(Math.floor(sampleRate / minFreq), Math.floor(buffer.length / 2) - 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));

  if (maxTau <= minTau + 2) {
    return null;
  }

  const yinLen = maxTau + 2;
  const yinBuffer = new Float32Array(yinLen);

  // 2. Difference Function
  for (let tau = 1; tau < yinLen; tau++) {
    let diff = 0;
    const limit = buffer.length - tau;
    for (let i = 0; i < limit; i++) {
      const delta = buffer[i] - buffer[i + tau];
      diff += delta * delta;
    }
    yinBuffer[tau] = diff;
  }

  // 3. Cumulative Mean Normalized Difference Function (CMNDF)
  yinBuffer[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau < yinLen; tau++) {
    runningSum += yinBuffer[tau];
    yinBuffer[tau] = runningSum > 0 ? (yinBuffer[tau] * tau) / runningSum : 1;
  }

  // 4. Absolute Threshold Search
  let tauEstimate = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (yinBuffer[tau] < threshold) {
      while (tau + 1 < maxTau && yinBuffer[tau + 1] < yinBuffer[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback to global minimum if threshold wasn't crossed cleanly
  if (tauEstimate === -1) {
    let bestTau = minTau;
    let bestVal = yinBuffer[minTau];
    for (let tau = minTau + 1; tau < maxTau; tau++) {
      if (yinBuffer[tau] < bestVal) {
        bestVal = yinBuffer[tau];
        bestTau = tau;
      }
    }
    if (bestVal > 0.38) {
      return null;
    }
    tauEstimate = bestTau;
  }

  // 5. Sub-harmonic verification for bass fundamentals (prevents 82.4 Hz locking instead of 41.2 Hz)
  // Only prefer 2*tau when tauEstimate is imperfect (> 0.02) and 2*tau is substantially deeper,
  // avoiding false octave-down jumps on clean single-frequency tones where d(2T) == d(T) == 0.
  const doubleTau = tauEstimate * 2;
  if (yinBuffer[tauEstimate] > 0.02 && doubleTau + 3 < maxTau) {
    let localMinTau = doubleTau;
    let localMinVal = yinBuffer[doubleTau];
    const searchWindow = Math.max(2, Math.round(tauEstimate * 0.05));
    const start = Math.max(minTau, doubleTau - searchWindow);
    const end = Math.min(maxTau - 1, doubleTau + searchWindow);
    for (let t = start; t <= end; t++) {
      if (yinBuffer[t] < localMinVal) {
        localMinVal = yinBuffer[t];
        localMinTau = t;
      }
    }
    if (localMinVal < yinBuffer[tauEstimate] * 0.65 && localMinVal < 0.15) {
      tauEstimate = localMinTau;
    }
  }

  // 6. Parabolic Interpolation for sub-sample frequency precision
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate + 1 < yinLen) {
    const s0 = yinBuffer[tauEstimate - 1];
    const s1 = yinBuffer[tauEstimate];
    const s2 = yinBuffer[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / betterTau;
  if (frequency < minFreq || frequency > maxFreq || !Number.isFinite(frequency)) {
    return null;
  }

  const exactMidi = freqToMidi(frequency);
  const midi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - midi) * 100);
  const clarity = Math.max(0, Math.min(1, 1 - yinBuffer[tauEstimate]));

  return {
    frequency,
    midi,
    exactMidi,
    cents,
    noteName: midiToNoteName(midi),
    clarity,
    rms,
  };
}

/** Taxa alvo da análise depois da decimação. 8 kHz mantém o erro abaixo de 2 cents até C4. */
export const PITCH_ANALYSIS_TARGET_RATE = 8000;

/** Fator inteiro de decimação para chegar perto de PITCH_ANALYSIS_TARGET_RATE. */
export function pitchDecimationFactor(sampleRate: number): number {
  return Math.max(1, Math.floor(sampleRate / PITCH_ANALYSIS_TARGET_RATE));
}

/**
 * Decima o sinal por média de blocos (filtro boxcar + subamostragem). O sinal já chega
 * aqui com passa-baixa em 380 Hz, então o boxcar basta como anti-alias. Reduz o custo
 * do YIN (quadrático no tamanho da janela) por ~factor².
 */
export function decimateBuffer(
  input: Float32Array,
  factor: number,
  output?: Float32Array
): Float32Array {
  const f = Math.max(1, Math.floor(factor));
  const outLen = Math.floor(input.length / f);
  const out = output && output.length === outLen ? output : new Float32Array(outLen);
  if (f === 1) {
    out.set(input.subarray(0, outLen));
    return out;
  }
  const inv = 1 / f;
  for (let i = 0; i < outLen; i++) {
    let sum = 0;
    const base = i * f;
    for (let k = 0; k < f; k++) sum += input[base + k];
    out[i] = sum * inv;
  }
  return out;
}

/** Intervalo mínimo entre notificações de estado quando a nota não mudou (~20 Hz). */
const EMIT_INTERVAL_MS = 50;

export interface AudioInputState {
  isListening: boolean;
  pitch: PitchResult | null;
  rms: number;
  devices: MediaDeviceInfo[];
  selectedDeviceId: string;
  gain: number;
  rmsGate: number;
  error: string | null;
}

type AudioListener = (state: AudioInputState) => void;

export class AudioInputManager {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: Float32Array | null = null;
  private decimated: Float32Array | null = null;
  private lastEmitMs = 0;
  private lastEmittedMidi: number | null = null;
  private rafId: number | null = null;
  private midiHistory: PitchResult[] = [];
  private pitchFrames: PitchFrame[] = [];
  private recorder: TakeAudioRecorder | null = null;
  private recordedFrames: PitchFrame[] | null = null;
  private latencySec = DEFAULT_LATENCY_SEC;
  private listeners = new Set<AudioListener>();
  /** Microfone cedido à mensagem falada para o professor. */
  private held = false;
  private resumeOnRelease = false;

  private state: AudioInputState = {
    isListening: false,
    pitch: null,
    rms: 0,
    devices: [],
    selectedDeviceId: '',
    gain: 1.6,
    rmsGate: 0.012,
    error: null,
  };

  public subscribe(listener: AudioListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener({ ...this.state });
    }
  }

  /** Tempo atual do relógio compartilhado (o mesmo da síntese e do transporte). */
  public getContextTime(): number {
    return this.ctx?.currentTime ?? 0;
  }

  public setLatencyCompensation(sec: number | null): void {
    this.latencySec = sec === null || !Number.isFinite(sec) ? DEFAULT_LATENCY_SEC : Math.max(0, Math.min(0.6, sec));
  }

  public getLatencySec(): number {
    return this.latencySec;
  }

  /** Quadros de altura entre from e to (relógio do AudioContext), para medir bend e vibrato. */
  public getPitchFrames(from: number, to: number): PitchFrame[] {
    return this.pitchFrames.filter((f) => f.time >= from && f.time <= to);
  }

  /** Notas tocadas (altura estável e ataque) a partir de `from`, incluindo a que já soava ali. */
  public getPlayedNotes(from: number): PlayedNote[] {
    return segmentNotes(framesBetween(this.pitchFrames, from - SEGMENT_CONTEXT_SEC, Infinity)).filter(
      (n) => n.end >= from
    );
  }

  /** Grava o som bruto da entrada, antes dos filtros de análise. Precisa estar ouvindo. */
  public async startRecording(): Promise<void> {
    if (!this.ctx || !this.source) throw new Error('A entrada de áudio está desligada.');
    const source = this.source;
    const recorder = await TakeAudioRecorder.create(this.ctx);
    if (this.source !== source) throw new Error('A entrada de áudio mudou. Tente de novo.');
    this.recorder?.cancel();
    recorder.start(source);
    this.recorder = recorder;
    this.recordedFrames = [];
  }

  public async stopRecording(): Promise<{ audio: RecordedAudio; frames: PitchFrame[] } | null> {
    const recorder = this.recorder;
    const frames = this.recordedFrames ?? [];
    this.recorder = null;
    this.recordedFrames = null;
    const audio = await recorder?.stop();
    return audio ? { audio, frames } : null;
  }

  /** Quadros de pitch posteriores a `time`, em ordem. Usado pelos minigames, que leem cada quadro. */
  public getFramesSince(time: number): PitchFrame[] {
    return this.pitchFrames.filter((f) => f.time > time);
  }

  public getState(): AudioInputState {
    return { ...this.state };
  }

  public async refreshDevices(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const inputs = all.filter((d) => d.kind === 'audioinput');
      this.state.devices = inputs;
      if (!this.state.selectedDeviceId && inputs[0]) {
        this.state.selectedDeviceId = inputs[0].deviceId;
      }
      this.emit();
      return inputs;
    } catch {
      return [];
    }
  }

  public setGain(gain: number): void {
    this.state.gain = Math.max(0.4, Math.min(5.0, gain));
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.state.gain, this.ctx.currentTime, 0.02);
    }
    this.emit();
  }

  public setRmsGate(gate: number): void {
    this.state.rmsGate = Math.max(0.002, Math.min(0.08, gate));
    this.emit();
  }

  public async setDevice(deviceId: string): Promise<void> {
    this.state.selectedDeviceId = deviceId;
    this.emit();
    if (this.state.isListening) {
      await this.start(deviceId);
    }
  }

  /** Solta o microfone para outra gravação. Para a tela, a entrada continua ligada, só que sem som. */
  public hold(): void {
    if (this.held) return;
    this.held = true;
    if (!this.state.isListening) return;
    this.stop(false);
    this.resumeOnRelease = true;
    this.state.isListening = true;
    this.emit();
  }

  /** Volta a ouvir o baixo, se estava ouvindo e o aluno não desligou nesse meio-tempo. */
  public async release(): Promise<void> {
    if (!this.held) return;
    this.held = false;
    if (this.resumeOnRelease) await this.start();
  }

  public async start(deviceId?: string): Promise<void> {
    if (this.held) {
      // Entra em vigor quando a mensagem falada terminar
      this.resumeOnRelease = true;
      return;
    }
    this.stop(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      this.state.error = 'Navegador sem suporte a captura de áudio (getUserMedia).';
      this.emit();
      return;
    }

    try {
      const targetDevice = deviceId ?? this.state.selectedDeviceId;
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        ...(targetDevice ? { deviceId: { exact: targetDevice } } : {}),
      };

      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      if (this.held) {
        stream.getTracks().forEach((t) => t.stop());
        this.resumeOnRelease = true;
        return;
      }
      this.stream = stream;

      // Mesmo contexto da síntese: tempos de entrada e saída no mesmo relógio
      const ctx = bassSynth.getContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.ctx = ctx;

      this.source = ctx.createMediaStreamSource(stream);
      this.gainNode = ctx.createGain();
      this.gainNode.gain.setValueAtTime(this.state.gain, ctx.currentTime);

      this.highpass = ctx.createBiquadFilter();
      this.highpass.type = 'highpass';
      this.highpass.frequency.setValueAtTime(24, ctx.currentTime);

      this.lowpass = ctx.createBiquadFilter();
      this.lowpass.type = 'lowpass';
      this.lowpass.frequency.setValueAtTime(380, ctx.currentTime);

      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = ANALYSIS_WINDOW;
      this.buffer = new Float32Array(this.analyser.fftSize);

      this.source.connect(this.gainNode);
      this.gainNode.connect(this.highpass);
      this.highpass.connect(this.lowpass);
      this.lowpass.connect(this.analyser);

      this.state.isListening = true;
      this.state.error = null;
      await this.refreshDevices();

      const activeTrack = stream.getAudioTracks()[0];
      const settingsId = activeTrack?.getSettings()?.deviceId;
      if (settingsId) {
        this.state.selectedDeviceId = settingsId;
      }

      this.emit();
      this.loop();
    } catch (err) {
      this.state.isListening = false;
      this.state.error =
        err instanceof Error
          ? `Erro ao acessar microfone/interface: ${err.message}`
          : 'Permissão de áudio negada ou dispositivo indisponível.';
      this.emit();
    }
  }

  public stop(emitChange = true): void {
    this.resumeOnRelease = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.source?.disconnect();
    this.gainNode?.disconnect();
    this.highpass?.disconnect();
    this.lowpass?.disconnect();
    this.analyser?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    // O contexto é compartilhado com a síntese: não fechar
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.gainNode = null;
    this.highpass = null;
    this.lowpass = null;
    this.analyser = null;
    this.buffer = null;
    this.decimated = null;
    this.lastEmittedMidi = null;
    this.midiHistory = [];
    this.pitchFrames = [];

    this.state.isListening = false;
    this.state.pitch = null;
    this.state.rms = 0;
    if (emitChange) this.emit();
  }

  private loop = (): void => {
    if (!this.state.isListening || !this.analyser || !this.buffer || !this.ctx) return;

    this.analyser.getFloatTimeDomainData(this.buffer as Float32Array<ArrayBuffer>);

    // Compute raw RMS for VU meter even if pitch isn't locked
    let sumSq = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      sumSq += this.buffer[i] * this.buffer[i];
    }
    const rms = Math.sqrt(sumSq / this.buffer.length);
    this.state.rms = rms;

    const factor = pitchDecimationFactor(this.ctx.sampleRate);
    this.decimated = decimateBuffer(this.buffer, factor, this.decimated ?? undefined);
    const rawPitch = detectPitchYIN(this.decimated, this.ctx.sampleRate / factor, {
      minFreq: 28,
      maxFreq: 450,
      threshold: 0.21,
      rmsGate: this.state.rmsGate,
    });

    // Histórico com tempo: o centro da janela representa o som analisado
    const frameTime = this.ctx.currentTime - this.buffer.length / this.ctx.sampleRate / 2;
    const frame: PitchFrame | null = rawPitch
      ? {
          time: frameTime,
          midi: rawPitch.midi,
          exactMidi: rawPitch.exactMidi,
          clarity: rawPitch.clarity,
          level: recentLevel(this.buffer, this.ctx.sampleRate, rawPitch.frequency),
          rms: rawPitch.rms,
        }
      : null;
    if (frame) {
      this.pitchFrames.push(frame);
      this.recordedFrames?.push(frame);
    }
    const cutoff = frameTime - HISTORY_SEC;
    while (this.pitchFrames.length > 0 && this.pitchFrames[0].time < cutoff) this.pitchFrames.shift();

    if (rawPitch) {
      this.midiHistory.push(rawPitch);
      if (this.midiHistory.length > 3) {
        this.midiHistory.shift();
      }
      // Median smoothing across last 3 detected frames to eliminate pluck transient jumps
      const sorted = [...this.midiHistory].sort((a, b) => a.exactMidi - b.exactMidi);
      this.state.pitch = sorted[Math.floor(sorted.length / 2)];
    } else {
      if (this.midiHistory.length > 0) this.midiHistory.shift();
      this.state.pitch = null;
    }

    // Notifica na hora quando a nota muda (ou some), e no máximo a ~20 Hz no resto.
    // Antes era a cada quadro, o que re-renderizava o app inteiro 60 vezes por segundo.
    const midiNow = this.state.pitch?.midi ?? null;
    const nowMs = performance.now();
    if (midiNow !== this.lastEmittedMidi || nowMs - this.lastEmitMs >= EMIT_INTERVAL_MS) {
      this.lastEmittedMidi = midiNow;
      this.lastEmitMs = nowMs;
      this.emit();
    }
    this.rafId = requestAnimationFrame(this.loop);
  };
}

export const audioInputManager = new AudioInputManager();
