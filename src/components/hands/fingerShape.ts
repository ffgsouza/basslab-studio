export interface Point {
  x: number;
  y: number;
}

export interface FingerShape {
  outline: string;
  /** Dobras das articulações */
  creases: string[];
  /** Centro da unha e ângulo do dedo na ponta, em graus */
  nail: Point & { angle: number; size: number };
  /** Ponto ao longo do dedo (0 = base, 1 = ponta) */
  at: (t: number) => Point;
}

const SAMPLES = 18;
const fmt = (n: number) => n.toFixed(1);

/** Contorno de um dedo que sai da base, dobra em `bend` com base e ponta arredondadas. */
export function fingerShape(base: Point, bend: Point, tip: Point, baseWidth: number, tipWidth: number): FingerShape {
  const at = (t: number): Point => ({
    x: (1 - t) ** 2 * base.x + 2 * t * (1 - t) * bend.x + t ** 2 * tip.x,
    y: (1 - t) ** 2 * base.y + 2 * t * (1 - t) * bend.y + t ** 2 * tip.y,
  });
  const direction = (t: number): Point => {
    const dx = 2 * (1 - t) * (bend.x - base.x) + 2 * t * (tip.x - bend.x);
    const dy = 2 * (1 - t) * (bend.y - base.y) + 2 * t * (tip.y - bend.y);
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  };
  const halfWidth = (t: number) => {
    const taper = baseWidth + (tipWidth - baseWidth) * t;
    const joint = Math.exp(-(((t - 0.36) / 0.08) ** 2)) + Math.exp(-(((t - 0.7) / 0.07) ** 2));
    return (taper / 2) * (1 + 0.07 * joint);
  };
  const edge = (t: number, side: 1 | -1): Point => {
    const p = at(t);
    const d = direction(t);
    const w = halfWidth(t) * side;
    return { x: p.x - d.y * w, y: p.y + d.x * w };
  };

  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const l = edge(t, 1);
    const r = edge(t, -1);
    left.push(`${fmt(l.x)} ${fmt(l.y)}`);
    right.unshift(`${fmt(r.x)} ${fmt(r.y)}`);
  }
  const radius = fmt(tipWidth / 2);
  const outline = `M${left.join('L')}A${radius} ${radius} 0 0 0 ${right.join('L')}A${fmt(baseWidth / 2)} ${fmt(baseWidth / 2)} 0 0 0 ${left[0]}Z`;

  const creases = [0.33, 0.39, 0.7].map((t) => {
    const a = edge(t, 1);
    const b = edge(t, -1);
    const c = at(t + 0.035);
    const inset = (p: Point, q: Point) => ({ x: p.x + (q.x - p.x) * 0.2, y: p.y + (q.y - p.y) * 0.2 });
    const from = inset(a, b);
    const to = inset(b, a);
    return `M${fmt(from.x)} ${fmt(from.y)}Q${fmt(c.x)} ${fmt(c.y)} ${fmt(to.x)} ${fmt(to.y)}`;
  });

  const end = direction(1);
  return {
    outline,
    creases,
    nail: {
      x: tip.x + end.x * tipWidth * 0.08,
      y: tip.y + end.y * tipWidth * 0.08,
      angle: (Math.atan2(end.y, end.x) * 180) / Math.PI,
      size: tipWidth,
    },
    at,
  };
}
