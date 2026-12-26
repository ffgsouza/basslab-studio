import { describe, expect, it } from 'vitest';
import {
  describePlayerError,
  extractYouTubeVideoId,
  findYouTubeVideoIds,
  formatSeconds,
  getYouTubeThumbnailUrl,
} from '../youtube';

describe('YouTube utilities', () => {
  it('extracts video IDs from common YouTube URL formats and raw IDs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/abc123DEF45')).toBe('abc123DEF45');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/hwZNL7QVJjE')).toBe('hwZNL7QVJjE');
    expect(extractYouTubeVideoId('https://music.youtube.com/watch?v=hwZNL7QVJjE&feature=share')).toBe('hwZNL7QVJjE');
    expect(extractYouTubeVideoId('hwZNL7QVJjE')).toBe('hwZNL7QVJjE');
    expect(extractYouTubeVideoId('not a youtube link')).toBeNull();
    expect(extractYouTubeVideoId('')).toBeNull();
  });

  it('formats durations and builds thumbnail URLs', () => {
    expect(formatSeconds(0)).toBe('0:00');
    expect(formatSeconds(65)).toBe('1:05');
    expect(formatSeconds(183.9)).toBe('3:03');
    expect(formatSeconds(-5)).toBe('0:00');
    expect(getYouTubeThumbnailUrl('hwZNL7QVJjE')).toBe('https://i.ytimg.com/vi/hwZNL7QVJjE/hqdefault.jpg');
  });

  it('não confunde uma palavra de 11 letras com um ID', () => {
    expect(extractYouTubeVideoId('contrabaixo')).toBeNull();
  });

  it('acha o link no meio do texto que o app do YouTube compartilha', () => {
    expect(extractYouTubeVideoId('Stand By Me https://youtu.be/hwZNL7QVJjE?si=AbCdEfGhIjK')).toBe('hwZNL7QVJjE');
  });

  it('acha os vídeos citados numa mensagem, sem repetir', () => {
    const text =
      'Veja [esta aula](https://www.youtube.com/watch?v=hwZNL7QVJjE), **https://youtu.be/dQw4w9WgXcQ**. ' +
      'De novo: youtu.be/hwZNL7QVJjE. Canal: https://www.youtube.com/@canal e https://exemplo.com/watch?v=abc123DEF45';
    expect(findYouTubeVideoIds(text)).toEqual(['hwZNL7QVJjE', 'dQw4w9WgXcQ']);
    expect(findYouTubeVideoIds('sem vídeo aqui')).toEqual([]);
  });

  it('explica o bloqueio de incorporação pelo dono', () => {
    expect(describePlayerError(101)).toBe(describePlayerError(150));
    expect(describePlayerError(150)).toContain('dono');
    expect(describePlayerError(100)).toContain('privado');
  });
});
