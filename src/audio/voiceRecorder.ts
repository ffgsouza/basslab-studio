import { encodeWav } from '../takes/take';
import { bassSynth } from './bassSynth';
import { audioInputManager } from './pitchDetector';
import { RecordedAudio, TakeAudioRecorder, toInt16 } from './recorder';

export const MAX_VOICE_SEC = 120;
/** Suficiente para fala, e o que os modelos de transcrição usam por dentro. */
const VOICE_SAMPLE_RATE = 16000;
/** Abaixo disso no trecho mais alto não há fala, e o modelo de transcrição inventaria texto. */
const SILENCE_RMS = 0.006;
const DEVICE_KEY = 'basslab.voice.device.v1';

export function loadVoiceDevice(): string {
  try {
    return localStorage.getItem(DEVICE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveVoiceDevice(deviceId: string): void {
  try {
    localStorage.setItem(DEVICE_KEY, deviceId);
  } catch {
    // sem armazenamento, a escolha vale só nesta visita
  }
}

/** Nível RMS do trecho de 100 ms mais alto (0 a 1). */
export function loudestLevel(samples: Int16Array, sampleRate: number): number {
  const size = Math.max(1, Math.round(sampleRate / 10));
  let loudest = 0;
  for (let from = 0; from < samples.length; from += size) {
    const to = Math.min(samples.length, from + size);
    let sum = 0;
    for (let i = from; i < to; i++) sum += (samples[i] / 32768) ** 2;
    loudest = Math.max(loudest, Math.sqrt(sum / (to - from)));
  }
  return loudest;
}

async function toVoiceWav(audio: RecordedAudio): Promise<ArrayBuffer> {
  const length = Math.max(1, Math.ceil((audio.samples.length / audio.sampleRate) * VOICE_SAMPLE_RATE));
  const offline = new OfflineAudioContext(1, length, VOICE_SAMPLE_RATE);
  const buffer = offline.createBuffer(1, Math.max(1, audio.samples.length), audio.sampleRate);
  buffer.getChannelData(0).set(Float32Array.from(audio.samples, (v) => v / 32768));
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return encodeWav(toInt16(rendered.getChannelData(0)), VOICE_SAMPLE_RATE);
}

function describeMicError(err: unknown): Error {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError') {
    return new Error('O navegador bloqueou o microfone. Libere nas permissões deste site e tente de novo.');
  }
  if (name === 'NotFoundError') return new Error('Nenhum microfone encontrado neste aparelho.');
  if (name === 'NotReadableError') return new Error('O microfone está em uso por outro aplicativo.');
  return err instanceof Error ? err : new Error('Não consegui abrir o microfone.');
}

async function openMicrophone(deviceId: string): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Este navegador não grava áudio aqui. Abra o app por HTTPS em um navegador atual.');
  }
  // Ao contrário da captura do baixo, aqui os filtros de voz do navegador ajudam
  const voice: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: deviceId ? { ...voice, deviceId: { exact: deviceId } } : voice,
    });
  } catch (err) {
    // O microfone escolhido antes pode ter sido desconectado
    if (deviceId && err instanceof DOMException && ['OverconstrainedError', 'NotFoundError'].includes(err.name)) {
      return navigator.mediaDevices.getUserMedia({ audio: voice });
    }
    throw err;
  }
}

/**
 * Grava uma mensagem falada. Enquanto existe, a captura do baixo fica suspensa: no iPad a segunda
 * captura silencia a primeira, e a fala contaria como nota errada.
 */
export class VoiceRecorder {
  private closed = false;

  private constructor(
    private readonly stream: MediaStream,
    private readonly source: MediaStreamAudioSourceNode,
    private readonly analyser: AnalyserNode,
    private readonly recorder: TakeAudioRecorder,
    private readonly startedAt: number,
    readonly deviceId: string,
    readonly devices: MediaDeviceInfo[]
  ) {}

  public static async start(deviceId: string): Promise<VoiceRecorder> {
    audioInputManager.hold();
    let stream: MediaStream | null = null;
    try {
      stream = await openMicrophone(deviceId);
      const ctx = bassSynth.getContext();
      if (ctx.state !== 'running') await ctx.resume();
      const recorder = await TakeAudioRecorder.create(ctx);
      const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      recorder.start(source);
      return new VoiceRecorder(
        stream,
        source,
        analyser,
        recorder,
        performance.now(),
        stream.getAudioTracks()[0]?.getSettings().deviceId ?? '',
        all.filter((d) => d.kind === 'audioinput' && d.deviceId)
      );
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop());
      void audioInputManager.release();
      throw describeMicError(err);
    }
  }

  public elapsedSec(): number {
    return (performance.now() - this.startedAt) / 1000;
  }

  /** Nível atual (0 a 1), para o medidor. */
  public level(): number {
    const data = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(data);
    return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
  }

  /** Encerra e devolve o WAV da fala. */
  public async stop(): Promise<ArrayBuffer> {
    if (this.closed) throw new Error('A gravação já foi encerrada.');
    this.closed = true;
    let audio: RecordedAudio | null;
    try {
      audio = await this.recorder.stop();
    } finally {
      this.close();
    }
    if (!audio || loudestLevel(audio.samples, audio.sampleRate) < SILENCE_RMS) {
      throw new Error('Não ouvi sua voz. Confira qual microfone está escolhido e grave de novo.');
    }
    return toVoiceWav(audio);
  }

  public cancel(): void {
    if (this.closed) return;
    this.closed = true;
    this.recorder.cancel();
    this.close();
  }

  private close(): void {
    this.source.disconnect();
    this.stream.getTracks().forEach((t) => t.stop());
    void audioInputManager.release();
  }
}
