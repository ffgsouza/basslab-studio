import workletUrl from './recorder.worklet.js?url&no-inline';

/** 10 minutos: em 16 bits mono, cerca de 58 MB de memória. */
export const MAX_RECORDING_SEC = 600;

export interface RecordedAudio {
  samples: Int16Array;
  sampleRate: number;
  /** Instante da primeira amostra no relógio do AudioContext. */
  startTime: number;
}

export interface RecordedBlock {
  /** Posição da primeira amostra, em amostras desde o início do AudioContext. */
  start: number;
  samples: Int16Array;
}

export function toInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) out[i] = Math.round(Math.max(-1, Math.min(1, input[i])) * 32767);
  return out;
}

/** Junta os blocos pela posição de cada um: se algum se perder, fica silêncio e o resto não anda. */
export function joinBlocks(blocks: readonly RecordedBlock[], sampleRate: number): RecordedAudio | null {
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  if (!first) return null;
  const samples = new Int16Array(last.start + last.samples.length - first.start);
  for (const b of blocks) samples.set(b.samples, b.start - first.start);
  return { samples, sampleRate, startTime: first.start / sampleRate };
}

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

/** Grava a entrada na memória do aparelho. Nada é enviado para servidor. */
export class TakeAudioRecorder {
  private blocks: RecordedBlock[] = [];
  private source: AudioNode | null = null;
  private onEnd: (() => void) | null = null;

  private constructor(private readonly node: AudioWorkletNode) {
    node.port.onmessage = (e: MessageEvent<{ start: number; samples: Float32Array } | { end: true }>) => {
      if ('end' in e.data) {
        this.onEnd?.();
        return;
      }
      const first = this.blocks[0]?.start ?? e.data.start;
      if (e.data.start - first > MAX_RECORDING_SEC * node.context.sampleRate) return;
      this.blocks.push({ start: e.data.start, samples: toInt16(e.data.samples) });
    };
  }

  public static async create(ctx: AudioContext): Promise<TakeAudioRecorder> {
    if (!ctx.audioWorklet) throw new Error('Este navegador não grava áudio aqui. Abra o app por HTTPS em um navegador atual.');
    let ready = loaded.get(ctx);
    if (!ready) {
      ready = ctx.audioWorklet.addModule(workletUrl);
      loaded.set(ctx, ready);
      ready.catch(() => loaded.delete(ctx));
    }
    await ready;
    return new TakeAudioRecorder(new AudioWorkletNode(ctx, 'take-recorder', { numberOfInputs: 1, numberOfOutputs: 1 }));
  }

  public start(source: AudioNode): void {
    this.source = source;
    source.connect(this.node);
    // A saída é silêncio; a ligação só garante que o navegador processe o nó
    this.node.connect(this.node.context.destination);
  }

  public cancel(): void {
    // Se a entrada foi desligada antes, a ligação já não existe
    try {
      this.source?.disconnect(this.node);
    } catch {
      // já desconectada
    }
    this.source = null;
    this.node.disconnect();
  }

  public async stop(): Promise<RecordedAudio | null> {
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 500);
      this.onEnd = () => {
        window.clearTimeout(timer);
        resolve();
      };
      this.node.port.postMessage('stop');
    });
    this.cancel();
    return joinBlocks(this.blocks, this.node.context.sampleRate);
  }
}
