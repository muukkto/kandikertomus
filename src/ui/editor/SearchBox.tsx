import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import type { BlockView, Evaluation } from "../../engine/evaluate";
import { searchBlocks } from "./quickSearch";
import { tr } from "../../i18n";

/**
 * Pikahaku (NOP-17): hakukenttä ja tulosluettelo. Tulokset näytetään kentän alla samassa sarakkeessa;
 * `onSearching` kertoo, kun haku on käynnissä, jotta ympäröivä näkymä voi väistää (sisällys piilottaa osioluettelon).
 */
export function SearchBox({ ev, req, onFound, only, onSearching }: { ev: Evaluation; req: number; onFound(b: BlockView): void; only?: ReadonlySet<string>; onSearching?(on: boolean): void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (req) ref.current?.focus();
  }, [req]);
  const hits = useMemo(() => searchBlocks(ev, q, 10, only), [ev, q, only]);
  const searching = q.trim() !== "";
  useEffect(() => onSearching?.(searching), [searching, onSearching]);
  const pick = (i: number) => {
    const h = hits[i];
    if (!h) return;
    setQ("");
    setActive(0);
    onFound(h.bv);
  };
  return (
    <>
      <div className="toc-search">
        <Search size={16} aria-hidden />
        <input
          ref={ref}
          className="input"
          type="search"
          aria-label={tr("editor.haeKysymysta")}
          aria-controls="toc-search-list"
          aria-activedescendant={searching && hits[active] ? `toc-search-${active}` : undefined}
          placeholder={tr("editor.haeKysymystaPlaceholder")}
          title={tr("editor.haeKysymystaPikanappain")}
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, hits.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && hits.length) {
              e.preventDefault();
              pick(active);
            } else if (e.key === "Escape" && q) {
              e.stopPropagation();
              setQ("");
            }
          }}
        />
      </div>
      {searching && (
        <div className="search-list" id="toc-search-list" role="listbox" aria-label={tr("editor.hakutulokset")}>
          {hits.length === 0 && <p className="hint combo-empty">{tr("editor.eiHakutuloksia")}</p>}
          {hits.map((h, i) => (
            <div key={h.bv.path} id={`toc-search-${i}`} role="option" aria-selected={i === active} className={"combo-opt" + (i === active ? " active" : "")} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(i)}>
              <div className="search-name">{h.bv.block.label}</div>
              <div className="hint">
                {ev.section(h.bv.sectionPath)?.section.title}
                {h.via ? ` · ${h.via}` : ""}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
