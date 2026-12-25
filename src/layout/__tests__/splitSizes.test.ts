import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstWidth, fitSidePanels, fitsSideBySide, HANDLE_PX, loadSplit, MAIN_MIN_PX, saveSplit } from '../splitSizes';

const LIMITS = { minFirst: 400, minSecond: 200 };

describe('duas seções lado a lado', () => {
  it('empilha quando as larguras mínimas não cabem', () => {
    expect(fitsSideBySide(600 + HANDLE_PX, LIMITS)).toBe(true);
    expect(fitsSideBySide(599 + HANDLE_PX, LIMITS)).toBe(false);
  });

  it('respeita a proporção e os mínimos dos dois lados', () => {
    const total = 1000 + HANDLE_PX;
    expect(firstWidth(total, 0.6, LIMITS)).toBe(600);
    expect(firstWidth(total, 0.1, LIMITS)).toBe(400);
    expect(firstWidth(total, 0.95, LIMITS)).toBe(800);
  });
});

describe('painéis laterais', () => {
  const library = { open: true, width: 264, min: 200 };
  const agent = { open: true, width: 390, min: 300 };

  it('mantém as larguras escolhidas quando há espaço', () => {
    expect(fitSidePanels(1500, library, agent)).toEqual({ library: 264, agent: 390 });
  });

  it('no tablet deitado encolhe o Professor IA antes da Biblioteca e preserva a área de estudo', () => {
    const available = 936; // 1024 menos o trilho
    const fit = fitSidePanels(available, library, agent);
    expect(fit.agent).toBe(300);
    expect(fit.library).toBeLessThanOrEqual(264);
    expect(available - fit.library - fit.agent - 2 * HANDLE_PX).toBeGreaterThanOrEqual(MAIN_MIN_PX);
  });

  it('painel fechado não ocupa espaço', () => {
    expect(fitSidePanels(936, library, { ...agent, open: false }).library).toBe(264);
  });
});

describe('preferência guardada', () => {
  let data: Record<string, string>;
  beforeEach(() => {
    data = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data[k] ?? null,
      setItem: (k: string, v: string) => {
        data[k] = v;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('guarda por divisor e volta ao padrão com null', () => {
    saveSplit('library', 320);
    saveSplit('academy', 0.5);
    expect(loadSplit('library')).toBe(320);
    saveSplit('library', null);
    expect(loadSplit('library')).toBeNull();
    expect(loadSplit('academy')).toBe(0.5);
  });

  it('ignora conteúdo corrompido', () => {
    data['basslab-layout-v1'] = '{"library":"larga"';
    expect(loadSplit('library')).toBeNull();
    data['basslab-layout-v1'] = '{"library":"larga"}';
    expect(loadSplit('library')).toBeNull();
  });
});
