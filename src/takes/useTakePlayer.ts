import { useCallback, useEffect, useRef, useState } from 'react';
import { bassSynth } from '../audio/bassSynth';
import { SCHEDULE_AHEAD_SEC, START_DELAY_SEC } from '../audio/transport';
import { usePauseForVoice } from '../audio/voiceFocus';
import { Take } from './take';

export type TakeMix = 'both' | 'mine' | 'reference';

/** Nível de pico da gravação ao tocar: microfone e interface chegam com níveis muito diferentes. */
const TARGET_PEAK = 0.7;
const MAX_GAIN = 40;

interface Playback {
  stop: () => void;
  setMix: (mix: TakeMix) => void;
}

function createBuffer(ctx: AudioContext, take: Take): { buffer: AudioBuffer; gain: number } {
  const { samples, sampleRate } = take.audio;
  const buffer = ctx.createBuffer(1, Math.max(1, samples.length), sampleRate);
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    data[i] = samples[i] / 32768;
    peak = Math.max(peak, Math.abs(data[i]));
  }
  return { buffer, gain: Math.min(MAX_GAIN, TARGET_PEAK / Math.max(peak, 1e-4)) };
}

/** Toca a gravação e a referência sintetizada no mesmo relógio. */
export function useTakePlayer(take: Take, onPosition: (sec: number) => void) {
  const [playing, setPlaying] = useState(false);
  const [mix, setMixState] = useState<TakeMix>('both');
  const mixRef = useRef(mix);
  const playbackRef = useRef<Playback | null>(null);
  const bufferRef = useRef<{ take: Take; buffer: AudioBuffer; gain: number } | null>(null);
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;

  const stop = useCallback(() => {
    playbackRef.current?.stop();
    playbackRef.current = null;
    setPlaying(false);
  }, []);

  const play = useCallback(
    (from: number) => {
      playbackRef.current?.stop();
      const ctx = bassSynth.getContext();
      if (bufferRef.current?.take !== take) bufferRef.current = { take, ...createBuffer(ctx, take) };
      const { buffer, gain } = bufferRef.current;

      const mine = ctx.createGain();
      const reference = ctx.createGain();
      // A gravação não passa pelo "Baixo mudo" do app, que cala só o som sintetizado
      mine.connect(ctx.destination);
      reference.connect(bassSynth.getInputNode());
      const setMix = (m: TakeMix) => {
        mine.gain.setTargetAtTime(m === 'reference' ? 0 : gain, ctx.currentTime, 0.01);
        reference.gain.setTargetAtTime(m === 'mine' ? 0 : 1, ctx.currentTime, 0.01);
      };
      mine.gain.value = 0;
      reference.gain.value = 0;
      setMix(mixRef.current);

      const startAt = ctx.currentTime + START_DELAY_SEC;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(mine);
      source.start(startAt + Math.max(0, take.audio.offset - from), Math.max(0, from - take.audio.offset));

      let next = take.notes.findIndex((n) => n.time >= from - 0.01);
      if (next === -1) next = take.notes.length;
      let raf = 0;
      const tick = () => {
        const position = from + Math.max(0, ctx.currentTime - startAt);
        while (next < take.notes.length && take.notes[next].time < position + SCHEDULE_AHEAD_SEC) {
          const n = take.notes[next++];
          bassSynth.playNoteAtTime(n.midi, startAt + n.time - from, Math.max(0.12, n.durSec), 0.8, n.technique, reference);
        }
        onPositionRef.current(Math.min(position, take.durationSec));
        if (position >= take.durationSec) {
          stop();
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);

      playbackRef.current = {
        setMix,
        stop: () => {
          cancelAnimationFrame(raf);
          const now = ctx.currentTime;
          mine.gain.setTargetAtTime(0, now, 0.01);
          reference.gain.setTargetAtTime(0, now, 0.01);
          source.stop(now + 0.08);
          window.setTimeout(() => {
            mine.disconnect();
            reference.disconnect();
          }, 120);
        },
      };
      setPlaying(true);
    },
    [take, stop]
  );

  const setMix = useCallback((m: TakeMix) => {
    mixRef.current = m;
    setMixState(m);
    playbackRef.current?.setMix(m);
  }, []);

  usePauseForVoice(stop);

  // Trocar de gravação ou sair da tela interrompe o som
  useEffect(() => stop, [take, stop]);

  return { playing, play, stop, mix, setMix };
}
