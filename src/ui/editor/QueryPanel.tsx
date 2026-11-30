import { X } from "lucide-react";
import type { BlockView } from "../../engine/evaluate";
import { QueryBody } from "./QueryBody";
import type { EditorApi } from "./useEditor";
import { tr } from "../../i18n";

const hasTable = (bv: BlockView) => !!bv.block.query?.some((f) => f.type === "table");

/** Kysely- ja taulukkopaneeli (HANDOFF: 4). Desktopissa oikea sarake, mobiilissa bottom sheet (ulkoasun hoitaa Editor). */
export function QueryPanel({ bv, api, sectionTitle, groupTitle, onClose }: { bv: BlockView; api: EditorApi; sectionTitle: string; groupTitle: string; onClose(): void }) {
  const { block } = bv;

  const preview = bv.text || (bv.table ? bv.table.rows.map((r) => r.filter(Boolean).join(" ")).join("; ") : "");
  const kind = block.finding ? tr("queryPanel.loydos") : hasTable(bv) ? tr("queryPanel.taulukko") : tr("queryPanel.kysely");

  return (
    <aside className="panel" aria-label={`${kind}: ${block.label}`}>
      <div className="panel-top">
        <div className="panel-head">
          <div>
            <div className="kicker">
              {groupTitle ? `${groupTitle} · ` : ""}
              {sectionTitle} · {kind}
            </div>
            <h3 className="panel-title">{block.label}</h3>
          </div>
          <button className="btn btn-ghost btn-icon" aria-label={tr("queryPanel.suljeKysely")} onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="live-preview" aria-live="polite" data-testid="live-preview">
          {preview || <span className="hint">{tr("queryPanel.tekstiMuodostuuVastauksista")}</span>}
        </div>
      </div>

      <div className="panel-body">
        <QueryBody bv={bv} api={api} autoFocus />
      </div>

      <div className="panel-bottom">
        <button className="btn btn-primary btn-block" onClick={onClose}>{tr("queryPanel.valmis")}</button>
      </div>
    </aside>
  );
}
