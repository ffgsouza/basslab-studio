import { describe, expect, it } from 'vitest';
import { clampOffset, MIN_VISIBLE_PX } from '../popupDrag';

const screen = { left: 0, top: 0, width: 1000, height: 700 };
const popup = { left: 240, top: 100, width: 520, height: 500 };

describe('clampOffset', () => {
  it('não mexe em deslocamento que cabe na tela', () => {
    expect(clampOffset({ x: 50, y: -40 }, popup, screen, 60)).toEqual({ x: 50, y: -40 });
  });

  it('mantém o cabeçalho ao alcance nas quatro bordas', () => {
    const start = clampOffset({ x: -9999, y: -9999 }, popup, screen, 60);
    expect(popup.left + start.x + popup.width).toBe(MIN_VISIBLE_PX);
    expect(popup.top + start.y).toBe(0);
    const end = clampOffset({ x: 9999, y: 9999 }, popup, screen, 60);
    expect(popup.left + end.x).toBe(screen.width - MIN_VISIBLE_PX);
    expect(popup.top + end.y + 60).toBe(screen.height);
  });

  it('traz o popup de volta quando a tela encolhe', () => {
    const phone = { left: 0, top: 0, width: 390, height: 700 };
    const base = { left: 16, top: 100, width: 358, height: 500 };
    expect(clampOffset({ x: 600, y: 0 }, base, phone, 60).x).toBe(390 - MIN_VISIBLE_PX - 16);
  });

  it('com contain, o popup inteiro fica na área', () => {
    const area = { left: 100, top: 50, width: 700, height: 400 };
    const card = { left: 250, top: 100, width: 400, height: 300 };
    expect(clampOffset({ x: 999, y: 999 }, card, area, 60, true)).toEqual({ x: 150, y: 50 });
    expect(clampOffset({ x: -999, y: -999 }, card, area, 60, true)).toEqual({ x: -150, y: -50 });
  });

  it('com contain, não anda no eixo em que não cabe', () => {
    const area = { left: 100, top: 50, width: 700, height: 200 };
    const card = { left: 250, top: 50, width: 400, height: 300 };
    expect(clampOffset({ x: 10, y: 30 }, card, area, 60, true)).toEqual({ x: 10, y: 0 });
  });
});
