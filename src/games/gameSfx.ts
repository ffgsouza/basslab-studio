import { bassSynth } from '../audio/bassSynth';

/**
 * Efeitos sonoros dos minigames. São só ruído filtrado em agudos: o detector de pitch corta
 * acima de 380 Hz e não acha período em ruído, então o efeito não vira "nota" no microfone.
 */
function noiseBurst(fromHz: number, toHz: number, durationSec: number, gainPeak: number): void {
  if (bassSynth.isMuted()) return;
  const ctx = bassSynth.getContext();
  const t = ctx.currentTime;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * durationSec), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(2.5, t);
  filter.frequency.setValueAtTime(fromHz, t);
  filter.frequency.exponentialRampToValueAtTime(toHz, t + durationSec);
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(1500, t);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + durationSec);

  source.connect(filter);
  filter.connect(highpass);
  highpass.connect(gain);
  gain.connect(ctx.destination);
  source.start(t);
}

export const gameSfx = {
  hit: () => noiseBurst(6500, 2600, 0.16, 0.3),
  success: () => noiseBurst(2800, 8000, 0.28, 0.28),
  fail: () => noiseBurst(3200, 1900, 0.32, 0.34),
};
