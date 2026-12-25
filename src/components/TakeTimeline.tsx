import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { midiToNoteName } from '../music/tuning';
import { NoteOutcome, outcomeOf, Take, TakeNote, waveformPeaks } from '../takes/take';

const HEIGHT = 196;
const RULER = 24;
const REF_TOP = 34;
const LANE = 40;
const MINE_TOP = 96;
const MINE_H = 76;
const PEAK_SEC = 0.01;
/** Diferença aceita entre o ataque julgado ao vivo e o mesmo ataque relido na gravação inteira. */
const SAME_ATTACK_SEC = 0.05;

const OUTCOME_COLOR: Record<NoteOutcome, string> = {
  ok: '--success',
  early: '--warning',
  late: '--warning',
  wrong: '--danger',
  held: '--danger',
  missed: '--danger',
  skipped: '--text-dim',
};

export interface TakeTimelineHandle {
  setPosition: (sec: number, follow: boolean) => void;
  /** Põe o cursor em `sec`, na borda esquerda. */
  showFrom: (sec: number) => void;
}

interface TakeTimelineProps {
  take: Take;
  pxPerSec: number;
  onSeek: (sec: number) => void;
  ref?: React.Ref<TakeTimelineHandle>;
}

/** Nota que cada som ouvido respondeu, para pintar o som com o veredito dela. */
function matchSounds(take: Take): (TakeNote | null)[] {
  return take.sounds.map(
    (s) =>
      take.notes.find((n) => {
        if (n.result === 'hit') return n.offsetSec !== null && Math.abs(n.time + n.offsetSec - s.time) < SAME_ATTACK_SEC;
        return n.result === 'wrong' && n.playedMidi === s.midi && Math.abs(n.time - s.time) <= n.durSec / 2 + SAME_ATTACK_SEC;
      }) ?? null
  );
}

export const TakeTimeline: React.FC<TakeTimelineProps> = ({ take, pxPerSec, onSeek, ref }) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const positionRef = useRef(0);
  const [width, setWidth] = useState(0);
  const peaks = useMemo(() => waveformPeaks(take.audio, PEAK_SEC), [take]);
  const owners = useMemo(() => matchSounds(take), [take]);

  // Só o trecho visível é desenhado: 10 minutos dariam um canvas de 100 mil pixels
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const scroller = scrollRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !scroller || !ctx || width === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
    if (canvas.height !== HEIGHT * dpr) canvas.height = HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, HEIGHT);

    const css = getComputedStyle(canvas);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const left = scroller.scrollLeft;
    const x = (sec: number) => sec * pxPerSec - left;
    const visible = (from: number, to: number) => x(to) >= -60 && x(from) <= width + 60;
    const font = '"Figtree Variable", system-ui, sans-serif';
    ctx.textBaseline = 'middle';

    // Régua: cada clique, com o compasso escrito na nota que o abre
    for (const c of take.clicks) {
      if (!visible(c.time, c.time)) continue;
      ctx.fillStyle = color(c.accent ? '--border' : '--border-subtle');
      ctx.fillRect(Math.round(x(c.time)), RULER, 1, HEIGHT - RULER);
    }
    ctx.font = `600 12px ${font}`;
    ctx.fillStyle = color('--text-muted');
    let lastBar = '';
    let lastLabelX = -Infinity;
    for (const n of take.notes) {
      const bar = `${n.lap}:${n.bar}`;
      if (bar === lastBar) continue;
      lastBar = bar;
      const at = x(n.time - ((n.beat - 1) * 60) / take.bpm);
      if (at - lastLabelX < 34 || !visible(n.time, n.time)) continue;
      lastLabelX = at;
      ctx.fillText(String(n.bar), at + 4, RULER / 2);
    }

    const block = (from: number, to: number, y: number, h: number, name: string, label: string, dashed = false) => {
      const x0 = x(from);
      const w = Math.max(3, x(to) - x0 - 2);
      ctx.beginPath();
      ctx.roundRect(x0, y, w, h, 5);
      if (dashed) {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = color(name);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = color(name);
        ctx.fill();
      }
      ctx.font = `700 12px ${font}`;
      if (label && w > ctx.measureText(label).width + 8) {
        ctx.fillStyle = dashed ? color(name) : color('--bg-canvas');
        ctx.fillText(label, x0 + 5, y + h / 2 + 0.5);
      }
    };

    for (const n of take.notes) {
      if (visible(n.time, n.time + n.durSec)) {
        block(n.time, n.time + n.durSec, REF_TOP, LANE, '--text-muted', midiToNoteName(n.midi));
      }
    }

    ctx.globalAlpha = 0.45;
    ctx.fillStyle = color('--text-dim');
    const mid = MINE_TOP + MINE_H / 2;
    const step = Math.max(PEAK_SEC, 1 / pxPerSec);
    const first = Math.max(take.audio.offset, Math.floor(left / pxPerSec / step) * step);
    for (let t = first; x(t) < width && t < take.durationSec; t += step) {
      const peak = peaks[Math.floor((t - take.audio.offset) / PEAK_SEC)] ?? 0;
      const h = Math.max(1, peak * MINE_H);
      ctx.fillRect(x(t), mid - h / 2, Math.max(1, step * pxPerSec), h);
    }

    ctx.globalAlpha = 1;

    // Onde cada nota deveria começar. Fica atrás do som ouvido, sobrando em cima e embaixo
    ctx.fillStyle = color('--text');
    for (const n of take.notes) {
      if (n.result !== 'skipped' && visible(n.time, n.time)) ctx.fillRect(Math.round(x(n.time)) - 1, MINE_TOP, 2, MINE_H);
    }

    take.sounds.forEach((s, i) => {
      if (!visible(s.time, s.end)) return;
      const owner = owners[i];
      block(s.time, s.end, mid - 14, 28, owner ? OUTCOME_COLOR[outcomeOf(owner)] : '--text-dim', midiToNoteName(s.midi));
    });
    ctx.font = `600 12px ${font}`;
    for (const n of take.notes) {
      if (!visible(n.time, n.time + n.durSec)) continue;
      const outcome = outcomeOf(n);
      if (outcome === 'missed') block(n.time, n.time + n.durSec, mid - 14, 28, '--danger', '?', true);
      if (outcome === 'held') {
        ctx.fillStyle = color('--danger');
        ctx.fillText('sem ataque', x(n.time) + 4, HEIGHT - 10);
      }
      if ((outcome === 'early' || outcome === 'late') && n.offsetSec !== null) {
        const ms = Math.round(n.offsetSec * 1000);
        ctx.fillStyle = color('--warning');
        ctx.fillText(`${ms > 0 ? '+' : '−'}${Math.abs(ms)}`, x(n.time + n.offsetSec), HEIGHT - 10);
      }
    }

    ctx.fillStyle = color('--accent');
    ctx.fillRect(Math.round(x(positionRef.current)) - 1, 0, 2, HEIGHT);
  }, [take, pxPerSec, width, peaks, owners]);

  useEffect(draw, [draw]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setWidth(el.clientWidth));
    resize.observe(el);
    return () => resize.disconnect();
  }, []);

  // O canvas não herda a troca de tema sozinho
  useEffect(() => {
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => theme.disconnect();
  }, [draw]);

  useImperativeHandle(
    ref,
    () => ({
      setPosition: (sec, follow) => {
        positionRef.current = sec;
        const el = scrollRef.current;
        if (el && follow) el.scrollLeft = sec * pxPerSec - el.clientWidth * 0.35;
        draw();
      },
      showFrom: (sec) => {
        positionRef.current = sec;
        if (scrollRef.current) scrollRef.current.scrollLeft = sec * pxPerSec - 12;
        draw();
      },
    }),
    [draw, pxPerSec]
  );

  return (
    <div
      ref={scrollRef}
      onScroll={draw}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        onSeek(Math.max(0, Math.min(take.durationSec, (e.clientX - box.left + e.currentTarget.scrollLeft) / pxPerSec)));
      }}
      className="desk-card-muted relative cursor-pointer overflow-x-auto overflow-y-hidden"
    >
      <div style={{ width: Math.max(width, take.durationSec * pxPerSec), height: HEIGHT }}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="Linha do tempo: referência em cima, sua gravação embaixo. Os erros estão em texto na lista a seguir."
          className="sticky left-0 block"
          style={{ width, height: HEIGHT }}
        />
      </div>
    </div>
  );
};
