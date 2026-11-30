import type { SectionView } from "../../engine/evaluate";
import { tr } from "../../i18n";

/** Osion laajuuden valinta (suppea, laaja…): näkyy vain, kun osiolla on variantteja. */
export function VariantSelect({ s, onChange }: { s: SectionView; onChange(variant: string): void }) {
  if (!s.variants || s.variants.length < 2) return null;
  return (
    <select className="input select variant-select" aria-label={tr("editor.laajuus", { title: s.section.title })} value={s.variant} onChange={(e) => onChange(e.target.value)}>
      {s.variants.map((v) => (
        <option key={v.id} value={v.id}>
          {v.label}
        </option>
      ))}
    </select>
  );
}
