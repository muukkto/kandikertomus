import { useRef, useState } from "react";
import { Eraser, Undo2 } from "lucide-react";
import type { Field } from "../../engine/types";
import { compactStroke, FIGURES, strokesOf, type Pt } from "../../figures/figures";
import { FigureOutline, StrokeMarks } from "../FigureSvg";
import { tr } from "../../i18n";

/** Viivojen enimmäismäärä kuvassa; pitää kertomuksen koon kohtuullisena. */
const MAX_STROKES = 200;

/**
 * Piirrettävä kuva (KEN-20): sormella, kynällä tai hiirellä piirretyt viivat ja pisteet tallentuvat kuvan koordinaatistossa.
 * Viiva tallennetaan vasta, kun piirto päättyy, joten yksittäinen piirto on yksi kumoamisaskel.
 */
export function FigureField({ field, value, onChange, readOnly }: { field: Field; value: unknown; onChange(v: unknown): void; readOnly?: boolean }) {
  const def = FIGURES[field.figure ?? "thorax"];
  const strokes = strokesOf(value);
  const svg = useRef<SVGSVGElement>(null);
  const [live, setLive] = useState<Pt[] | null>(null);
  const liveRef = useRef<Pt[] | null>(null);

  const at = (e: React.PointerEvent): Pt => {
    const r = svg.current!.getBoundingClientRect();
    const x = r.width ? ((e.clientX - r.left) / r.width) * def.width : e.clientX;
    const y = r.height ? ((e.clientY - r.top) / r.height) * def.height : e.clientY;
    return [Math.min(def.width, Math.max(0, x)), Math.min(def.height, Math.max(0, y))];
  };
  const begin = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly || strokes.length >= MAX_STROKES || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    svg.current?.setPointerCapture?.(e.pointerId);
    liveRef.current = [at(e)];
    setLive(liveRef.current);
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!liveRef.current) return;
    liveRef.current = [...liveRef.current, at(e)];
    setLive(liveRef.current);
  };
  const end = () => {
    const pts = liveRef.current;
    liveRef.current = null;
    setLive(null);
    if (pts?.length) onChange([...strokes, compactStroke(pts)]);
  };
  const undo = () => onChange(strokes.length > 1 ? strokes.slice(0, -1) : undefined);

  const label = field.label ?? tr("fields.kuva");
  return (
    <div className="figure-field">
      <svg
        ref={svg}
        className={"figure-pad" + (readOnly ? " readonly" : "")}
        viewBox={`0 0 ${def.width} ${def.height}`}
        role="img"
        aria-label={tr("fields.piirtoalue", { label })}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <FigureOutline figure={def.id} />
        <StrokeMarks strokes={live ? [...strokes, compactStroke(live)] : strokes} />
      </svg>
      <div className="figure-actions">
        <p className="hint">{tr("fields.kuvaOhje")}</p>
        <div className="figure-btns">
          <button type="button" className="btn btn-secondary btn-sm" onClick={undo} disabled={readOnly || !strokes.length}>
            <Undo2 size={14} aria-hidden /> {tr("fields.kumoaViiva")}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(undefined)} disabled={readOnly || !strokes.length}>
            <Eraser size={14} aria-hidden /> {tr("fields.tyhjennaKuva")}
          </button>
        </div>
      </div>
    </div>
  );
}
