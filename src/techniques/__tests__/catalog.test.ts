import { describe, expect, it } from 'vitest';
import { remapSongToTuning } from '../../music/fingering';
import { planFrettingHand } from '../../music/handPlan';
import { BASS_TUNINGS } from '../../music/tuning';
import { TECHNIQUES } from '../catalog';
import { BEATS_PER_BAR, exerciseToSong, harmonicSemitones, isLegato, resolveExercise } from '../exercise';
import { exerciseHands } from '../hands';
import { TechniqueExercise } from '../types';

const tunings = Object.values(BASS_TUNINGS);
const all: { tech: string; ex: TechniqueExercise }[] = TECHNIQUES.flatMap((t) => t.exercises.map((ex) => ({ tech: t.name, ex })));

describe('catálogo de técnicas', () => {
  it('tem ids únicos e exercícios em toda técnica', () => {
    const ids = [...TECHNIQUES.map((t) => t.id), ...all.map((a) => a.ex.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(TECHNIQUES.every((t) => t.exercises.length >= 2)).toBe(true);
  });

  it('todo exercício fecha em compassos inteiros', () => {
    for (const { ex } of all) {
      const beats = ex.steps.reduce((sum, s) => sum + ('rest' in s ? s.rest : s.beats), 0);
      expect(beats % BEATS_PER_BAR, ex.id).toBeCloseTo(0, 6);
    }
  });

  it('notas ligadas são fisicamente possíveis em todas as afinações', () => {
    for (const tuning of tunings) {
      for (const { ex } of all) {
        const { notes } = resolveExercise(ex, tuning);
        notes.forEach((note, i) => {
          const label = `${ex.id} nota ${i} em ${tuning.id}`;
          expect(note.fret, label).toBeLessThanOrEqual(15);
          if (note.art !== 'tap') expect(note.finger === 0, label).toBe(note.fret === 0);
          if (!isLegato(note.art) || (note.art === 'tap' && i === 0)) return;
          const prev = notes[i - 1];
          if (note.art === 'tap' && prev.stringIndex !== note.stringIndex) return;
          expect(prev.stringIndex, label).toBe(note.stringIndex);
          expect(prev.startBeat + prev.beats, label).toBeCloseTo(note.startBeat, 6);
          if (note.art === 'hammer') expect(note.fret, label).toBeGreaterThan(prev.fret);
          if (note.art === 'pull') expect(note.fret, label).toBeLessThan(prev.fret);
          if (note.art === 'slide') expect(note.finger, label).toBe(prev.finger);
          else if (prev.art !== 'tap' && note.art !== 'tap') expect(note.finger, label).not.toBe(prev.finger);
        });
      }
    }
  });

  it('mantém a altura escrita em 4, 5, 6 cordas e Drop D, e meio tom abaixo em Eb', () => {
    for (const { ex } of all) {
      const ref = resolveExercise(ex, BASS_TUNINGS['4-standard']).notes.map((x) => x.midi);
      for (const id of ['4-drop-d', '5-standard', '6-standard'] as const) {
        expect(resolveExercise(ex, BASS_TUNINGS[id]).notes.map((x) => x.midi), `${ex.id} ${id}`).toEqual(ref);
      }
      expect(resolveExercise(ex, BASS_TUNINGS['4-eb']).notes.map((x) => x.midi + 1)).toEqual(ref);
    }
  });

  it('harmônicos naturais usam a altura do nó, não a da casa', () => {
    expect([12, 7, 5].map(harmonicSemitones)).toEqual([12, 19, 24]);
    const harm = TECHNIQUES.find((t) => t.id === 'harmonicos')!.exercises[1];
    const [a5, d7, d5, g7] = resolveExercise(harm, BASS_TUNINGS['4-standard']).notes.map((x) => x.midi);
    expect(a5).toBe(d7);
    expect(d5).toBe(g7);
    for (const { ex } of all) {
      for (const s of ex.steps) {
        if (!('rest' in s) && s.art === 'harmonic') expect(harmonicSemitones(s.fret), ex.id).not.toBeNull();
      }
    }
  });

  it('o Simulador mantém corda e casa, e só recebe notas com a altura da casa', () => {
    for (const tuning of tunings) {
      for (const { tech, ex } of all) {
        const resolved = resolveExercise(ex, tuning);
        const song = exerciseToSong(resolved, tech);
        const blocked = resolved.notes.some((x) => x.art.startsWith('ghost') || ['harmonic', 'bend', 'vibrato'].includes(x.art));
        expect(song === null, ex.id).toBe(blocked);
        if (song) {
          expect(remapSongToTuning(song, tuning).notes.map((x) => [x.stringIndex, x.fret])).toEqual(
            resolved.notes.map((x) => [x.stringIndex, x.fret])
          );
        }
      }
    }
  });

  it('as mãos animadas seguem o dedilhado escrito', () => {
    for (const { ex } of all) {
      const { notes } = resolveExercise(ex, BASS_TUNINGS['4-standard']);
      const hands = exerciseHands(notes);
      expect(hands === null, ex.id).toBe(notes.some((x) => x.art === 'tap'));
      if (!hands) continue;
      expect(planFrettingHand(hands.notes).map((s) => s.finger), ex.id).toEqual(notes.map((x) => x.finger));
      const label = { T: 'p', P: 'i', i: 'i', m: 'm' } as Record<string, string>;
      hands.plucking?.forEach((s, i) => expect(s.finger, `${ex.id} nota ${i}`).toBe(label[notes[i].hand ?? ''] ?? null));
    }
  });

  it('textos sem travessão', () => {
    expect(JSON.stringify(TECHNIQUES)).not.toMatch(/[—–]/);
  });
});
