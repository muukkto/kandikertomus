import type { ReactNode } from "react";
import type { FigureId, Stroke } from "../engine/types";
import { FIGURES, pointsOf, strokesOf } from "../figures/figures";

const pts = (p: [number, number][]) => p.map(([x, y]) => `${x},${y}`).join(" ");

/** Kuvan ääriviivat (KEN-20). */
export function FigureOutline({ figure }: { figure: FigureId }) {
  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {FIGURES[figure].shapes.map((s, i) =>
        s.closed ? (
          <polygon key={i} points={pts(s.points)} strokeWidth={s.guide ? 0.3 : 0.6} strokeDasharray={s.guide ? "1.5 1.5" : undefined} opacity={s.guide ? 0.5 : 0.75} />
        ) : (
          <polyline key={i} points={pts(s.points)} strokeWidth={s.guide ? 0.3 : 0.6} strokeDasharray={s.guide ? "1.5 1.5" : undefined} opacity={s.guide ? 0.5 : 0.75} />
        ),
      )}
    </g>
  );
}

/** Käyttäjän piirtämät viivat; yhden pisteen viiva on piste. */
export function StrokeMarks({ strokes }: { strokes: Stroke[] }) {
  return (
    <g fill="none" stroke="currentColor" strokeWidth={1} strokeLinecap="round" strokeLinejoin="round" className="figure-marks">
      {strokesOf(strokes).map((s, i) => {
        const p = pointsOf(s);
        return p.length === 1 ? <circle key={i} cx={p[0]![0]} cy={p[0]![1]} r={1.1} fill="currentColor" stroke="none" /> : <polyline key={i} points={pts(p)} />;
      })}
    </g>
  );
}

/** Pelkkä näyttö: kuva ja siihen piirretyt viivat (esikatselu). */
export function FigureSvg({ figure, strokes, label, children, ...rest }: { figure: FigureId; strokes: Stroke[]; label?: string; children?: ReactNode } & Omit<React.SVGProps<SVGSVGElement>, "children">) {
  const def = FIGURES[figure];
  return (
    <svg viewBox={`0 0 ${def.width} ${def.height}`} role="img" aria-label={label ?? figure} {...rest}>
      <FigureOutline figure={figure} />
      <StrokeMarks strokes={strokes} />
      {children}
    </svg>
  );
}
