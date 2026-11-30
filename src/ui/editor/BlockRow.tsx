import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Check, ListChecks, Redo2, Undo2 } from "lucide-react";
import { appendSnippet, commitText, hideBlock, keepOwnText, restoreGenerated, setSkipReason, skipBlock, toggleNormal, toggleReview, unskipBlock } from "../../engine/actions";
import { combineText, type BlockView } from "../../engine/evaluate";
import type { Scalar } from "../../engine/types";
import { HETU_WARNING, looksLikeHetu } from "../../lib/hetu";
import { useApp } from "../AppContext";
import { Menu, type MenuItem } from "../Menu";
import { HintText } from "./HintText";
import { fillParams } from "./fillParams";
import { useDraftHistory } from "./localHistory";
import { QueryBody } from "./QueryBody";
import type { EditorApi } from "./useEditor";
import { tr } from "../../i18n";

export { fillParams };

/**
 * Tallentamattomat tekstiluonnokset polun mukaan. Editori pitää ne, joten luonnos säilyy, kun tekstieditori
 * suljetaan ilman tallennusta tai näkymä (teksti / haastattelu) vaihtuu. Valmis ja Peru poistavat luonnoksen.
 */
export const DraftStoreContext = createContext<Map<string, string> | null>(null);

const hasTable = (bv: BlockView) => !!bv.block.query?.some((f) => f.type === "table");

/** Taulukkona esitettävän lohkon oma teksti on taulukon alla (suffix); muuten koko teksti. */
function tableStyle(bv: BlockView): boolean {
  return bv.outputStyle === "table" && bv.state !== "skipped" && !(bv.block.finding && bv.finding === "normal" && !!bv.generated);
}
export const draftOf = (bv: BlockView): string => (tableStyle(bv) ? bv.suffix.trim() : bv.text);

// ---- Tekstieditori ----

function TextEditor({ bv, initial, snippets, showGenerated, onCommit, onCancel }: { bv: BlockView; initial: string; snippets: string[]; showGenerated: boolean; onCommit(text: string): void; onCancel(): void }) {
  const drafts = useContext(DraftStoreContext);
  const { draft, set, undo, redo, canUndo, canRedo } = useDraftHistory(drafts?.get(bv.path) ?? initial); // GEN-10: luonnoksen oma kumoa-historia
  useEffect(() => {
    if (!drafts) return;
    if (draft !== initial) drafts.set(bv.path, draft);
    else drafts.delete(bv.path);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);
  const commitDraft = () => {
    drafts?.delete(bv.path);
    onCommit(draft);
  };
  const cancel = () => {
    drafts?.delete(bv.path);
    onCancel();
  };
  const ref = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);

  useEffect(() => {
    const t = ref.current;
    if (t) {
      t.focus();
      t.setSelectionRange(t.value.length, t.value.length);
    }
  }, []);
  useLayoutEffect(() => {
    if (caret.current !== null && ref.current) {
      ref.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  const insert = (s: string) => {
    const r = appendSnippet(draft, s, ref.current?.selectionStart ?? undefined);
    caret.current = r.caret;
    set(r.text, false);
    ref.current?.focus();
  };

  return (
    <div className="editor-box">
      <textarea
        ref={ref}
        className="input textarea"
        aria-label={tr("blockRow.teksti", { label: bv.block.label })}
        value={draft}
        onChange={(e) => set(e.target.value, true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            e.preventDefault();
            cancel();
          } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            commitDraft();
          } else if (e.altKey && /^[1-9]$/.test(e.key) && snippets[Number(e.key) - 1]) {
            e.preventDefault();
            insert(snippets[Number(e.key) - 1]!); // NOP-13: pikalause pikanäppäimellä
          }
        }}
      />
      {looksLikeHetu(draft) && (
        <p className="warn-box" role="alert">
          {HETU_WARNING}
        </p>
      )}
      {showGenerated && bv.generated && <p className="hint">{tr("blockRow.muodostettuOsa")}{bv.generated}</p>}
      {snippets.length > 0 && (
        <div className="snippets">
          {snippets.map((s, i) => (
            <button type="button" className="btn btn-secondary btn-sm snippet" key={s} onClick={() => insert(s)} title={i < 9 ? tr("blockRow.alt", { key: i + 1 }) : undefined}>
              + {s}
            </button>
          ))}
        </div>
      )}
      <div className="editor-actions">
        <button className="btn btn-primary" title={tr("blockRow.valmisPikanappain")} onClick={commitDraft}>{tr("blockRow.valmis")}</button>
        <button className="btn btn-secondary" title={tr("blockRow.peruPikanappain")} onClick={cancel}>{tr("blockRow.peru")}</button>
        {/* GEN-10: mousedown-oletustoiminto estetty, jotta kenttä pysyy aktiivisena painikkeen napautuksessa */}
        <div className="history-btns" role="group" aria-label={tr("blockRow.muokkauksenHistoria")}>
          <button type="button" className="btn btn-ghost btn-icon" disabled={!canUndo} aria-label={tr("blockRow.kumoaKirjoitus")} title={tr("blockRow.kumoaPikanappain")} onMouseDown={(e) => e.preventDefault()} onClick={undo}>
            <Undo2 size={18} aria-hidden />
          </button>
          <button type="button" className="btn btn-ghost btn-icon" disabled={!canRedo} aria-label={tr("blockRow.teeUudelleen")} title={tr("blockRow.teeUudelleenPikanappain")} onMouseDown={(e) => e.preventDefault()} onClick={redo}>
            <Redo2 size={18} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- Lohkorivi ----

export interface BlockRowProps {
  bv: BlockView;
  api: EditorApi;
  /** Statusosion tiivis tila (NOP-07). */
  compact: boolean;
  /** Kapea asettelu: otsikko ja toiminnot ylärivillä, sisältö koko leveydellä. */
  narrow: boolean;
  desktop: boolean;
  editing: boolean;
  panelOpen: boolean;
  onEdit(path: string | null): void;
  onOpenPanel(path: string): void;
  /** Haastattelunäkymä (NOP-16): kysely on kortissa auki rivin alla, eikä paneelia käytetä. */
  inlineQuery?: boolean;
}

/** Yhtenäinen lohkorivi kaikille lohkotyypeille (HANDOFF: Lohkorivi). */
export function BlockRow({ bv, api, compact, narrow, editing, panelOpen, onEdit, onOpenPanel, inlineQuery = false }: BlockRowProps) {
  const { toast } = useApp();
  const [diff, setDiff] = useState(false);
  const { block } = bv;
  const isStatic = bv.state === "static";
  const params = bv.section.params as Record<string, Scalar> | undefined;
  const tbl = tableStyle(bv);
  const finding = !!block.finding;

  const warn = !isStatic && (bv.state === "missing" || bv.review || bv.textState === "stale" || (bv.state === "abnormal" && !bv.text.trim() && !bv.table));
  /** Käsitellyn lohkon merkin napautus merkitsee lohkon tarkistettavaksi, ja uusi napautus tarkistetuksi. */
  const canReview = !isStatic && bv.state !== "missing" && (bv.review || !warn);
  const tags: { label: string; cls: string }[] = [];
  if (bv.state === "skipped") tags.push({ label: bv.skipLabel, cls: "tag tag-outline" });
  if (bv.state === "abnormal") tags.push({ label: tr("blockRow.poikkeava"), cls: "tag tag-accent" });
  if (bv.textState === "edited") tags.push({ label: tr("blockRow.muokattu"), cls: "tag tag-neutral" });
  if (bv.textState === "stale") tags.push({ label: tr("blockRow.vanhentunut"), cls: "tag tag-accent" });
  if (bv.overridesRule) tags.push({ label: tr("blockRow.ohittaaSaannon"), cls: "tag tag-neutral" });

  const menu: MenuItem[] = [];
  if (!isStatic) {
    menu.push(
      bv.state === "skipped"
        ? { label: tr("blockRow.peruMerkinta", { label: bv.skipLabel.toLowerCase() }), onSelect: () => api.mutate((t, s) => unskipBlock(t, s, bv.path)) }
        : { label: bv.skipLabel, onSelect: () => api.mutate((t, s) => skipBlock(t, s, bv.path)) },
    );
    if (bv.textState !== "synced") menu.push({ label: tr("blockRow.palautaMuodostettuTeksti"), onSelect: () => api.mutate((t, s) => restoreGenerated(t, s, bv.path)) });
    if (block.hideable !== false)
      menu.push({
        label: tr("blockRow.piilotaTastaKertomuksesta"),
        onSelect: () => {
          api.mutate((t, s) => hideBlock(t, s, bv.path));
          toast({ msg: tr("blockRow.piilotettu", { label: block.label }) });
        },
      });
  }

  const empty = !bv.text.trim();
  const own = tbl ? bv.suffix.trim() : "";
  const placeholder = bv.hasQuery ? (inlineQuery ? tr("blockRow.eiKasiteltyVastaaAlla") : tr("blockRow.eiKasiteltyMerkitseNormaaliksi")) : finding ? tr("blockRow.eiKasiteltyMerkitseNormaaliksi2") : tr("blockRow.eiKasiteltyKirjoitaTai");
  const shown = tbl && bv.table ? own || tr("blockRow.lisaaOmaTeksti") : bv.state === "skipped" ? bv.text : bv.text || placeholder;
  const dim = tbl && bv.table ? !own : empty;
  const compactRow = compact && bv.section.layout === "status" && finding;
  const snippets = (block.snippets ?? []).map((s) => fillParams(s, params)).filter(Boolean);
  const showGenerated = !finding && !tbl && bv.textState === "synced" && !!bv.generated;

  const commit = (text: string) => {
    api.mutate((t, s) => commitText(t, s, bv.path, text));
    onEdit(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === "k" && bv.hasQuery) {
      e.preventDefault();
      onOpenPanel(bv.path); // NOP-13: pikanäppäin avaa lohkon kyselyn
    }
  };

  return (
    <div
      className={"block-row" + (narrow ? " narrow" : "") + (compactRow ? " compact" : "") + (bv.state === "missing" ? " missing" : "") + (api.flash.has(bv.path) ? " flash" : "") + (panelOpen ? " panel-open" : "")}
      data-block={bv.path}
      role="group"
      aria-label={block.label}
      onKeyDown={onKeyDown}
    >
      <div className="block-label">
        {inlineQuery && bv.section.title && <span className="block-section">{bv.section.title}</span>}
        <div className="block-title">
          {!isStatic &&
            (canReview ? (
              <button type="button" className="status-btn" aria-pressed={bv.review} title={bv.review ? tr("blockRow.merkitseTarkistetuksi") : tr("blockRow.merkitseTarkistettavaksi")} aria-label={bv.review ? tr("blockRow.merkitseTarkistetuksi") : tr("blockRow.merkitseTarkistettavaksi")} onClick={() => api.mutate((t, s) => toggleReview(t, s, bv.path))}>
                {bv.review ? <AlertCircle size={16} className="ico warn" aria-hidden /> : <Check size={16} className="ico ok" aria-hidden />}
              </button>
            ) : warn ? (
              <AlertCircle size={16} className="ico warn" aria-label={tr("blockRow.kasittelematta")} />
            ) : (
              <Check size={16} className="ico ok" aria-label={tr("blockRow.kasitelty")} />
            ))}
          <span>{block.label}</span>
        </div>
        {tags.length > 0 && (
          <div className="block-tags">
            {tags.map((t) => (
              <span className={t.cls} key={t.label}>
                {t.label}
              </span>
            ))}
          </div>
        )}
        {block.hint && !compactRow && !isStatic && <HintText text={block.hint} title={block.label} />}
      </div>

      {!isStatic && (
        <div className="block-actions">
          {finding && (
            <button className={"btn " + (bv.finding === "normal" && bv.state !== "skipped" ? "btn-primary" : "btn-secondary")} aria-pressed={bv.finding === "normal" && bv.state !== "skipped"} onClick={() => api.mutate((t, s) => toggleNormal(t, s, bv.path))}>{tr("blockRow.normaali")}</button>
          )}
          {bv.hasQuery && !inlineQuery && (
            <button className="btn btn-secondary" onClick={() => onOpenPanel(bv.path)} title={tr("blockRow.pikanappainK")}>
              <ListChecks size={16} aria-hidden />
              {hasTable(bv) ? tr("blockRow.taulukko") : tr("blockRow.kysely")}
            </button>
          )}
          <Menu items={menu} label={tr("blockRow.valikko", { label: block.label })} />
        </div>
      )}

      <div className="block-content">
        {isStatic ? (
          <p className="hint">{tr("blockRow.taytetaanTulosteeseenKasin")}</p>
        ) : editing ? (
          <TextEditor bv={bv} initial={draftOf(bv)} snippets={snippets} showGenerated={showGenerated} onCommit={commit} onCancel={() => onEdit(null)} />
        ) : (
          <>
            {tbl && bv.table && !inlineQuery && (
              <button className="table-btn" onClick={() => onOpenPanel(bv.path)} aria-label={tr("blockRow.avaaTaulukko", { label: block.label })}>
                <table className="mini-table">
                  <thead>
                    <tr>
                      {bv.table.head.map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bv.table.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => (
                          <td key={j}>{c}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </button>
            )}
            <button className={"block-text" + (dim ? " dim" : "") + (compactRow ? " clamp2" : "")} onClick={() => onEdit(bv.path)} aria-label={tr("blockRow.muokkaaTekstia", { label: block.label })}>
              {shown}
            </button>
          </>
        )}

        {!editing && bv.state === "skipped" && (
          <input className="input reason" aria-label={tr("blockRow.ohituksenSyy")} placeholder={tr("blockRow.syyValinnainenEsimPotilas")} value={bv.skipReason ?? ""} onChange={(e) => api.mutate((t, s) => setSkipReason(t, s, bv.path, e.target.value))} />
        )}

        {!editing && bv.textState === "edited" && (
          <p className="hint inline">{tr("blockRow.muokattuKasinVastaustenMuutokset")}{" "}
            <button className="btn btn-ghost btn-sm" onClick={() => api.mutate((t, s) => restoreGenerated(t, s, bv.path))}>{tr("blockRow.palautaMuodostettuTeksti")}</button>
          </p>
        )}

        {!editing && bv.textState === "stale" && (
          <div className="stale-box" role="alert">
            <p>{tr("blockRow.vastauksiaOnMuutettuKasin")}</p>
            <div className="stale-actions">
              <button className="btn btn-secondary btn-sm" onClick={() => api.mutate((t, s) => keepOwnText(t, s, bv.path))}>{tr("blockRow.sailytaOmaTeksti")}</button>
              <button className="btn btn-primary btn-sm" onClick={() => api.mutate((t, s) => restoreGenerated(t, s, bv.path))}>{tr("blockRow.korvaaUudella")}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setDiff((d) => !d)} aria-expanded={diff}>
                {diff ? tr("blockRow.piilotaErot") : tr("blockRow.naytaErot")}
              </button>
            </div>
            {diff && (
              <div className="diff">
                <div>
                  <div className="kicker">{tr("blockRow.omaTeksti")}</div>
                  <p>{bv.text}</p>
                </div>
                <div>
                  <div className="kicker">{tr("blockRow.uusiMuodostettu")}</div>
                  <p>{combineText("", bv.generated, "")}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {inlineQuery && !isStatic && bv.hasQuery && !editing && (
        <div className="block-inline-query">
          <QueryBody bv={bv} api={api} />
        </div>
      )}
    </div>
  );
}
