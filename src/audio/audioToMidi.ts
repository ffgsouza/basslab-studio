import { Midi } from '@tonejs/midi';
import { ParsedMusicFile, parseMidiFileBuffer } from '../music/fileImporter';

export type AudioToMidiEngine = 'basic-pitch' | 'dsp-yin';

export interface ExtractedBassNote {
  midi: number;
  startSec: number;
  durationSec: number;
  velocity: number;
}

export interface AudioToMidiOptions {
  engine?: AudioToMidiEngine;
  isolateBassFilter?: boolean;
  sensitivity?: number; // 0.1 to 0.9
  bpmOverride?: number;
  onProgress?: (pct: number, stage: string) => void;
}

export interface AudioToMidiResult {
  parsedFile: ParsedMusicFile;
  midiBuffer: ArrayBuffer;
  fileName: string;
  bpm: number;
  noteCount: number;
  durationSec: number;
  engineUsed: AudioToMidiEngine;
  fallbackReason?: string;
}

const TARGET_SAMPLE_RATE = 22050;

export interface BassTranscriptionRange {
  minFreqHz: number;
  maxFreqHz: number;
  minMidi: number;
  maxMidi: number;
}

/**
 * Faixa de transcrição do contrabaixo.
 * - Com filtro de graves (mix completo): foca na fundamental até ~350 Hz (MIDI 60, C4), coerente
 *   com o passa-baixas de 280 Hz; acima disso entram guitarra, teclado e voz.
 * - Sem filtro (áudio já só de baixo, ex.: stem isolado): cobre o braço inteiro até a casa 24 do
 *   C agudo de 6 cordas (C6 = 1046,5 Hz, MIDI 84). Num 4 cordas, a casa 24 da corda G é G4 = 392 Hz.
 * O piso de 30 Hz preserva o B0 (30,87 Hz) do 5 e 6 cordas.
 */
export function getBassTranscriptionRange(isolateBassFilter: boolean): BassTranscriptionRange {
  return isolateBassFilter
    ? { minFreqHz: 30, maxFreqHz: 350, minMidi: 23, maxMidi: 60 }
    : { minFreqHz: 30, maxFreqHz: 1100, minMidi: 23, maxMidi: 84 };
}

export function filterAndMonophonizeBassNotes(
  rawNotes: ExtractedBassNote[],
  minMidi = 23,
  maxMidi = 60
): ExtractedBassNote[] {
  const valid = rawNotes
    .filter(
      (n) =>
        Number.isFinite(n.midi) &&
        n.midi >= minMidi &&
        n.midi <= maxMidi &&
        n.durationSec >= 0.055 &&
        n.startSec >= 0
    )
    .map((n) => ({
      midi: Math.round(n.midi),
      startSec: n.startSec,
      durationSec: n.durationSec,
      velocity: Math.max(0.15, Math.min(1, n.velocity || 0.75)),
    }))
    .sort((a, b) => a.startSec - b.startSec || a.midi - b.midi);

  if (valid.length === 0) return [];

  // Resolve simultaneous overlaps by preferring the lowest strong bass note
  const mono: ExtractedBassNote[] = [];
  for (const n of valid) {
    const prev = mono[mono.length - 1];
    if (!prev) {
      mono.push({ ...n });
      continue;
    }

    const gap = n.startSec - prev.startSec;
    if (gap < 0.055) {
      // Simultaneous chordal hit: keep the lower bass pitch (or higher velocity if same pitch)
      if (n.midi < prev.midi || (n.midi === prev.midi && n.velocity > prev.velocity)) {
        prev.midi = n.midi;
        prev.durationSec = Math.max(prev.durationSec, n.durationSec);
        prev.velocity = Math.max(prev.velocity, n.velocity);
      }
      continue;
    }

    // Merge tiny gaps of the exact same pitch
    const prevEnd = prev.startSec + prev.durationSec;
    if (n.midi === prev.midi && n.startSec - prevEnd < 0.045) {
      prev.durationSec = Math.max(prev.durationSec, n.startSec + n.durationSec - prev.startSec);
      prev.velocity = Math.max(prev.velocity, n.velocity);
      continue;
    }

    // Trim overlap of previous note so output stays cleanly monophonic for electric bass
    if (prevEnd > n.startSec) {
      const trimmed = n.startSec - prev.startSec;
      if (trimmed >= 0.055) {
        prev.durationSec = trimmed;
      } else {
        mono.pop();
      }
    }

    mono.push({ ...n });
  }

  return mono.filter((n) => n.durationSec >= 0.055);
}

export function estimateBpmFromNotes(notes: ExtractedBassNote[]): number {
  if (notes.length < 4) return 100;

  const intervals: number[] = [];
  for (let i = 1; i < notes.length; i++) {
    const dt = notes[i].startSec - notes[i - 1].startSec;
    if (dt >= 0.22 && dt <= 1.2) {
      intervals.push(dt);
    }
  }
  if (intervals.length < 3) return 100;

  // Build histogram of candidate BPMs folded into [60, 170]
  const bins = new Map<number, number>();
  for (const dt of intervals) {
    let bpm = 60 / dt;
    while (bpm < 65) bpm *= 2;
    while (bpm > 165) bpm /= 2;
    const rounded = Math.round(bpm / 2) * 2;
    bins.set(rounded, (bins.get(rounded) ?? 0) + 1);
  }

  let bestBpm = 100;
  let bestCount = -1;
  bins.forEach((count, bpm) => {
    if (count > bestCount) {
      bestCount = count;
      bestBpm = bpm;
    }
  });

  return Math.max(60, Math.min(170, bestBpm));
}

function detectPitchYinBass(
  frame: Float32Array,
  sampleRate: number,
  minFreq = 32,
  maxFreq = 320
): { freq: number; clarity: number } | null {
  const size = frame.length;
  const maxLag = Math.min(Math.floor(size * 0.6), Math.floor(sampleRate / minFreq));
  const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
  if (maxLag <= minLag + 2) return null;

  const diff = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    const limit = size - tau;
    for (let i = 0; i < limit; i++) {
      const d = frame[i] - frame[i + tau];
      sum += d * d;
    }
    diff[tau] = sum;
  }

  const cmndf = new Float32Array(maxLag + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Absolute threshold search
  const threshold = 0.2;
  let bestTau = -1;
  for (let tau = minLag; tau < maxLag; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 < maxLag && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = Infinity;
    for (let tau = minLag; tau < maxLag; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (minVal > 0.38) return null;
  }

  if (bestTau <= 0) return null;

  // Parabolic interpolation
  let refinedTau = bestTau;
  if (bestTau > 1 && bestTau < maxLag) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      const shift = (s2 - s0) / denom;
      if (Math.abs(shift) < 1) {
        refinedTau = bestTau + shift;
      }
    }
  }

  const freq = sampleRate / refinedTau;
  const clarity = Math.max(0, Math.min(1, 1 - cmndf[bestTau]));
  return { freq, clarity };
}

export function transcribePcmWithYinBass(
  samples: Float32Array,
  sampleRate: number,
  sensitivity = 0.5
): ExtractedBassNote[] {
  const frameSize = sampleRate >= 32000 ? 4096 : 2048;
  const hopSize = Math.floor(sampleRate * 0.045); // ~45ms hop
  const rmsGate = 0.055 - Math.max(0.1, Math.min(0.9, sensitivity)) * 0.042; // ~0.017..0.05
  const clarityGate = 0.72 - Math.max(0.1, Math.min(0.9, sensitivity)) * 0.14;

  const frameMidis: { time: number; midi: number | null; rms: number }[] = [];
  const frameBuf = new Float32Array(frameSize);

  for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
    let sumSq = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = samples[start + i];
      frameBuf[i] = s;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / frameSize);
    if (rms < rmsGate) {
      frameMidis.push({ time: start / sampleRate, midi: null, rms });
      continue;
    }

    const res = detectPitchYinBass(frameBuf, sampleRate);
    if (!res || res.clarity < clarityGate) {
      frameMidis.push({ time: start / sampleRate, midi: null, rms });
      continue;
    }

    const midi = Math.round(69 + 12 * Math.log2(res.freq / 440));
    if (midi >= 23 && midi <= 60) {
      frameMidis.push({ time: start / sampleRate, midi, rms });
    } else {
      frameMidis.push({ time: start / sampleRate, midi: null, rms });
    }
  }

  // Group contiguous frames with identical MIDI pitch into note events
  const hopSec = hopSize / sampleRate;
  const rawNotes: ExtractedBassNote[] = [];
  let activeMidi: number | null = null;
  let activeStart = 0;
  let activePeakRms = 0;

  const flush = (endSec: number) => {
    if (activeMidi !== null) {
      rawNotes.push({
        midi: activeMidi,
        startSec: activeStart,
        durationSec: Math.max(0, endSec - activeStart),
        velocity: Math.min(1, Math.max(0.35, activePeakRms * 3.5)),
      });
    }
    activeMidi = null;
    activePeakRms = 0;
  };

  for (let i = 0; i < frameMidis.length; i++) {
    const f = frameMidis[i];
    if (f.midi === activeMidi) {
      activePeakRms = Math.max(activePeakRms, f.rms);
      continue;
    }
    flush(f.time);
    if (f.midi !== null) {
      activeMidi = f.midi;
      activeStart = f.time;
      activePeakRms = f.rms;
    }
  }
  if (frameMidis.length > 0) {
    flush(frameMidis[frameMidis.length - 1].time + hopSec);
  }

  return filterAndMonophonizeBassNotes(rawNotes);
}

export function buildMidiBufferFromExtractedNotes(
  notes: ExtractedBassNote[],
  bpm: number,
  title: string
): ArrayBuffer {
  const safeBpm = Math.max(40, Math.min(220, Math.round(bpm || 100)));
  const midi = new Midi();
  midi.name = title;
  midi.header.setTempo(safeBpm);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [4, 4] });

  const track = midi.addTrack();
  track.name = 'Electric Bass (Finger)';
  track.channel = 1;
  track.instrument.number = 33;

  notes.forEach((n) => {
    track.addNote({
      midi: Math.round(n.midi),
      time: Math.max(0, n.startSec),
      duration: Math.max(0.06, n.durationSec),
      velocity: Math.max(0.2, Math.min(1, n.velocity || 0.8)),
    });
  });

  const bytes = midi.toArray();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function decodeAndFilterToMono(
  file: File,
  isolateBassFilter: boolean
): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrayBuffer);
  } finally {
    await ctx.close().catch(() => {});
  }

  const targetLength = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
  const offline = new OfflineAudioContext(1, targetLength, TARGET_SAMPLE_RATE);
  const src = offline.createBufferSource();
  src.buffer = decoded;

  if (isolateBassFilter) {
    // 2-stage High-Pass (~28 Hz, preserva o B0 de 30,87 Hz) + 2-stage Low-Pass (~280 Hz) to emphasize bass fundamentals
    const hp1 = offline.createBiquadFilter();
    hp1.type = 'highpass';
    hp1.frequency.value = 28;
    hp1.Q.value = 0.7;

    const hp2 = offline.createBiquadFilter();
    hp2.type = 'highpass';
    hp2.frequency.value = 28;
    hp2.Q.value = 0.7;

    const lp1 = offline.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 280;
    lp1.Q.value = 0.7;

    const lp2 = offline.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 280;
    lp2.Q.value = 0.7;

    const gain = offline.createGain();
    gain.gain.value = 1.65;

    src.connect(hp1);
    hp1.connect(hp2);
    hp2.connect(lp1);
    lp1.connect(lp2);
    lp2.connect(gain);
    gain.connect(offline.destination);
  } else {
    src.connect(offline.destination);
  }

  src.start(0);
  return await offline.startRendering();
}

export async function convertAudioFileToBassMidi(
  file: File,
  options: AudioToMidiOptions = {}
): Promise<AudioToMidiResult> {
  const {
    engine = 'basic-pitch',
    isolateBassFilter = true,
    sensitivity = 0.55,
    bpmOverride,
    onProgress,
  } = options;

  onProgress?.(8, 'Decodificando áudio e preparando canal mono (22 kHz)...');
  const processedBuffer = await decodeAndFilterToMono(file, isolateBassFilter);
  const baseTitle = file.name.replace(/\.(mp3|wav|m4a|ogg|flac|aac)$/i, '');

  const range = getBassTranscriptionRange(isolateBassFilter);
  let notes: ExtractedBassNote[] = [];
  let engineUsed: AudioToMidiEngine = engine;
  let fallbackReason: string | undefined;

  if (engine === 'basic-pitch') {
    try {
      onProgress?.(22, 'Carregando modelo Spotify Basic Pitch (IA)...');
      const bp = await import('@spotify/basic-pitch');
      const modelUrl = `${import.meta.env.BASE_URL}models/basic-pitch/model.json`;
      const basicPitch = new bp.BasicPitch(modelUrl);

      const frames: number[][] = [];
      const onsets: number[][] = [];
      const contours: number[][] = [];

      await basicPitch.evaluateModel(
        processedBuffer,
        (f: number[][], o: number[][], c: number[][]) => {
          frames.push(...f);
          onsets.push(...o);
          contours.push(...c);
        },
        (p: number) => {
          const pct = Math.min(88, Math.round(25 + p * 60));
          onProgress?.(pct, `Transcrevendo notas com IA (${Math.round(p * 100)}%)...`);
        }
      );

      onProgress?.(90, 'Filtrando faixa de contrabaixo e gerando arquivo MIDI...');
      const onsetThresh = Math.max(0.2, Math.min(0.8, 0.72 - sensitivity * 0.45));
      const frameThresh = Math.max(0.15, Math.min(0.65, 0.55 - sensitivity * 0.35));

      const noteEvents = bp.noteFramesToTime(
        bp.outputToNotesPoly(
          frames,
          onsets,
          onsetThresh,
          frameThresh,
          5,
          true,
          range.maxFreqHz,
          range.minFreqHz
        )
      );

      const rawExtracted: ExtractedBassNote[] = noteEvents.map((ev) => ({
        midi: ev.pitchMidi,
        startSec: ev.startTimeSeconds,
        durationSec: ev.durationSeconds,
        velocity: ev.amplitude,
      }));

      notes = filterAndMonophonizeBassNotes(rawExtracted, range.minMidi, range.maxMidi);
      engineUsed = 'basic-pitch';
    } catch (err) {
      fallbackReason = err instanceof Error ? err.message : 'Falha ao carregar modelo Basic Pitch.';
      engineUsed = 'dsp-yin';
      onProgress?.(60, 'Fallback automático para DSP Rápido (YIN Baixo)...');
      notes = transcribePcmWithYinBass(
        processedBuffer.getChannelData(0),
        processedBuffer.sampleRate,
        sensitivity
      );
    }
  } else {
    onProgress?.(45, 'Analisando frequências graves com DSP Rápido (YIN)...');
    notes = transcribePcmWithYinBass(
      processedBuffer.getChannelData(0),
      processedBuffer.sampleRate,
      sensitivity
    );
    engineUsed = 'dsp-yin';
  }

  if (notes.length === 0) {
    throw new Error(
      'Nenhuma nota de contrabaixo detectada. Tente aumentar a sensibilidade ou desativar o filtro de graves se o áudio já for só baixo.'
    );
  }

  const bpm = bpmOverride && bpmOverride >= 40 && bpmOverride <= 220
    ? Math.round(bpmOverride)
    : estimateBpmFromNotes(notes);

  onProgress?.(95, 'Montando arquivo .MID e mapeando casas do braço...');
  const midiBuffer = buildMidiBufferFromExtractedNotes(notes, bpm, baseTitle);
  const midiFileName = `${baseTitle}-baixo.mid`;
  const parsedFile = parseMidiFileBuffer(midiBuffer, midiFileName);
  onProgress?.(100, 'Conversão concluída!');

  return {
    parsedFile,
    midiBuffer,
    fileName: midiFileName,
    bpm,
    noteCount: notes.length,
    durationSec: processedBuffer.duration,
    engineUsed,
    fallbackReason,
  };
}
