// Roda na thread de áudio. Entrega a entrada em blocos com a posição exata no relógio do
// AudioContext, para a gravação alinhar com a referência por amostra, não por quadro de tela.
class TakeRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(4096);
    this.length = 0;
    this.start = 0;
    this.done = false;
    this.port.onmessage = () => {
      this.flush();
      this.done = true;
      this.port.postMessage({ end: true });
    };
  }

  flush() {
    if (this.length === 0) return;
    const samples = this.block.slice(0, this.length);
    this.port.postMessage({ start: this.start, samples }, [samples.buffer]);
    this.length = 0;
  }

  process(inputs) {
    if (this.done) return false;
    const channels = inputs[0];
    if (channels.length > 0) {
      const n = channels[0].length;
      if (this.length === 0) this.start = currentFrame;
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (const channel of channels) sum += channel[i];
        this.block[this.length + i] = sum / channels.length;
      }
      this.length += n;
      if (this.length + n > this.block.length) this.flush();
    } else {
      this.flush();
    }
    return true;
  }
}

registerProcessor('take-recorder', TakeRecorder);
