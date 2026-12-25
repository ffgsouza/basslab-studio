import { describe, expect, it } from 'vitest';
import { ACADEMIC_CURRICULUM } from '../../curriculum/academicCurriculum';
import { remapSongToTuning } from '../fingering';
import { HandNote, planFrettingHand, planPluckingHand } from '../handPlan';
import { buildRepertoireSong, REPERTOIRE } from '../repertoire';
import { BASS_TUNINGS } from '../tuning';
import { NoteTechnique } from '../types';

const seq = (...pairs: Array<[number, number, NoteTechnique?]>): HandNote[] =>
  pairs.map(([stringIndex, fret, technique], i) => ({ stringIndex, fret, technique, startBeat: i * 0.5 }));
const fingers = (notes: HandNote[]) => planFrettingHand(notes).map((s) => s.finger);

describe('mão da escala', () => {
  it('usa 1-2-4 nas casas graves e uma casa por dedo a partir da casa 5', () => {
    expect(fingers(seq([0, 1], [0, 3], [0, 1]))).toEqual([1, 4, 1]);
    expect(fingers(seq([0, 5], [0, 6], [0, 7], [0, 8]))).toEqual([1, 2, 3, 4]);
  });

  it('abre para quatro casas quando a frase pede, sem mudar de posição', () => {
    const cMajor = seq([1, 3], [1, 5], [2, 2], [2, 3], [2, 5], [3, 2], [3, 4], [3, 5]);
    const steps = planFrettingHand(cMajor);
    expect(steps.map((s) => s.finger)).toEqual([2, 4, 1, 2, 4, 1, 3, 4]);
    expect(new Set(steps.map((s) => `${s.position}/${s.span}`))).toEqual(new Set(['2/1-2-3-4']));
  });

  it('faz tônica, quinta e oitava com 1, 3 e 4', () => {
    expect(fingers(seq([0, 3], [1, 5], [2, 5]))).toEqual([1, 3, 4]);
    expect(fingers(seq([0, 5], [1, 7], [2, 7]))).toEqual([1, 3, 4]);
  });

  it('desliza com o mesmo dedo', () => {
    const [a, b] = fingers(seq([1, 5], [1, 9, 'slide']));
    expect(b).toBe(a);
  });

  it('aproveita a corda solta para mudar de posição', () => {
    const steps = planFrettingHand(seq([0, 3], [1, 0], [3, 9]));
    expect(steps[1]).toMatchObject({ finger: 0, position: steps[2].position, shift: true });
    expect(steps[2].shift).toBe(false);
  });

  it('todo dedo alcança a sua casa em todo o repertório e nas lições, em 4, 5 e 6 cordas', () => {
    const songs = [...REPERTOIRE.map(buildRepertoireSong), ...ACADEMIC_CURRICULUM.map((l) => l.song)];
    for (const song of songs) {
      for (const id of ['4-standard', '5-standard', '6-standard'] as const) {
        const { notes } = remapSongToTuning(song, BASS_TUNINGS[id]);
        planFrettingHand(notes).forEach((step, i) => {
          const { fret, finger } = notes[i];
          expect(step.finger, `${song.title} nota ${i}`).toBe(finger);
          if (fret === 0) return expect(step.finger).toBe(0);
          const reach = fret - step.position;
          expect(reach).toBeGreaterThanOrEqual(0);
          expect(reach).toBeLessThanOrEqual(step.span === '1-2-4' ? 2 : 3);
        });
      }
    }
  });
});

describe('lições no simulador', () => {
  it('mantêm as casas e os dedos escritos', () => {
    for (const { song } of ACADEMIC_CURRICULUM) {
      const tuning = BASS_TUNINGS[song.stringCount === 5 ? '5-standard' : '4-standard'];
      remapSongToTuning(song, tuning).notes.forEach((n, i) => {
        const original = song.notes[i];
        expect([n.stringIndex, n.fret]).toEqual([original.stringIndex, original.fret]);
        if (original.fret > 0) expect(n.finger).toBe(original.finger);
      });
    }
  });

  it('ficam na mesma corda física no baixo de 5 cordas', () => {
    const { song } = ACADEMIC_CURRICULUM.find((l) => l.song.stringCount === 4)!;
    remapSongToTuning(song, BASS_TUNINGS['5-standard']).notes.forEach((n, i) => {
      expect([n.stringIndex, n.fret]).toEqual([song.notes[i].stringIndex + 1, song.notes[i].fret]);
    });
  });
});

describe('mão do ataque', () => {
  it('alterna indicador e médio e recomeça depois de uma pausa', () => {
    const notes = seq([0, 0], [0, 0], [0, 0]);
    notes.push({ stringIndex: 0, fret: 0, startBeat: 4 });
    expect(planPluckingHand(notes).map((s) => s.finger)).toEqual(['i', 'm', 'i', 'i']);
  });

  it('usa polegar no slap, indicador no pop e não ataca notas ligadas', () => {
    const steps = planPluckingHand(seq([0, 0, 'slap'], [0, 0, 'ghost'], [2, 2, 'pop'], [1, 5, 'slap'], [1, 7, 'hammer']));
    expect(steps.map((s) => s.finger)).toEqual(['p', 'p', 'i', 'p', null]);
    expect(steps[4].kind).toBe('legato');
  });

  it('ataca a ligadura que não tem nota anterior na mesma corda', () => {
    expect(planPluckingHand(seq([0, 3], [1, 5, 'hammer']))[1].kind).toBe('finger');
  });

  it('descansa o polegar no captador nas cordas graves e na corda grave ao tocar as agudas', () => {
    expect(planPluckingHand(seq([0, 0], [1, 0], [2, 0], [3, 0])).map((s) => s.thumbRest)).toEqual([null, null, 0, 0]);
  });
});
