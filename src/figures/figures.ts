// Piirrettävät kuvat (KEN-20, PDF-15): rintakehä ja vatsa. Ääriviivat ovat viivajonoja kuvan omassa koordinaatistossa,
// joten sama data piirretään sekä SVG:nä (editori, esikatselu) että pdfmaken canvas-elementteinä (PDF) ilman
// ulkoisia kuvatiedostoja. Käyttäjän merkinnät (`Stroke`) ovat samassa koordinaatistossa.

import type { FigureId, Stroke } from "../engine/types";

export type Pt = [number, number];

export interface FigureShape {
  points: Pt[];
  closed?: boolean;
  /** Tukiviiva: ohuempi ja katkoviivalla. */
  guide?: boolean;
}

export interface FigureDef {
  id: FigureId;
  width: number;
  height: number;
  shapes: FigureShape[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Toisen asteen Bézier-käyrä viivajonoksi. */
function quad(a: Pt, c: Pt, b: Pt, n = 10): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [r1(u * u * a[0] + 2 * u * t * c[0] + t * t * b[0]), r1(u * u * a[1] + 2 * u * t * c[1] + t * t * b[1])] as Pt;
  });
}

const circle = (cx: number, cy: number, r: number, n = 16): Pt[] => Array.from({ length: n }, (_, i) => [r1(cx + r * Math.cos((2 * Math.PI * i) / n)), r1(cy + r * Math.sin((2 * Math.PI * i) / n))] as Pt);
const mirror = (pts: Pt[], width: number): Pt[] => pts.map(([x, y]) => [r1(width - x), y] as Pt);

function thorax(): FigureDef {
  const W = 100;
  const left: Pt[] = [[41, 0], [41, 9], ...quad([41, 9], [24, 11], [7, 21]).slice(1), ...quad([7, 21], [3, 28], [10, 36]).slice(1), [14, 70], [17, 118]];
  const outline = [...left, ...mirror(left, W).reverse()];
  const clavicle = quad([50, 17], [36, 11], [15, 20]);
  const ribs: Pt[][] = [];
  for (let i = 0; i < 5; i++) {
    const y = 30 + i * 9;
    ribs.push(quad([50, y], [30, y - 4], [13 + i * 0.8, y + 10]));
  }
  return {
    id: "thorax",
    width: W,
    height: 120,
    shapes: [
      { points: outline, closed: true },
      { points: clavicle },
      { points: mirror(clavicle, W) },
      { points: [[50, 17], [50, 66]] },
      { points: [[45, 27], [55, 27]] },
      ...ribs.map((p) => ({ points: p, guide: true })),
      ...ribs.map((p) => ({ points: mirror(p, W), guide: true })),
      { points: circle(33, 50, 1.6), closed: true },
      { points: circle(67, 50, 1.6), closed: true },
    ],
  };
}

function abdomen(): FigureDef {
  const W = 100;
  const left: Pt[] = [...quad([50, 4], [33, 6], [14, 28]), [12, 48], [15, 72], ...quad([15, 72], [27, 90], [50, 97]).slice(1)];
  const outline = [...left, ...mirror(left, W).reverse()];
  return {
    id: "abdomen",
    width: W,
    height: 100,
    shapes: [
      { points: outline, closed: true },
      { points: circle(50, 52, 1.8), closed: true },
      { points: [[13, 52], [87, 52]], guide: true },
      { points: [[50, 6], [50, 95]], guide: true },
    ],
  };
}

export const FIGURES: Record<FigureId, FigureDef> = { thorax: thorax(), abdomen: abdomen() };

/** Vastauksesta kelvolliset viivat (jokainen vähintään yksi piste, parillinen määrä lukuja). */
export function strokesOf(v: unknown): Stroke[] {
  if (!Array.isArray(v)) return [];
  return v.filter((s): s is Stroke => Array.isArray(s) && s.length >= 2 && s.length % 2 === 0 && s.every((n) => typeof n === "number" && Number.isFinite(n)));
}

/** Pisteparit lukujonosta. */
export function pointsOf(s: Stroke): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < s.length; i += 2) out.push([s[i]!, s[i + 1]!]);
  return out;
}

/** Pyöristää ja harventaa piirtämisen aikana kertyneet pisteet, jotta tallennettava viiva pysyy pienenä. */
export function compactStroke(points: Pt[], minDistance = 0.8): Stroke {
  const kept: Pt[] = [];
  for (const p of points) {
    const last = kept[kept.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDistance) kept.push([r1(p[0]), r1(p[1])]);
  }
  const lastIn = points[points.length - 1];
  const lastKept = kept[kept.length - 1];
  if (lastIn && lastKept && (r1(lastIn[0]) !== lastKept[0] || r1(lastIn[1]) !== lastKept[1])) kept.push([r1(lastIn[0]), r1(lastIn[1])]);
  return kept.flat();
}
