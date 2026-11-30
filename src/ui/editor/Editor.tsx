import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, FileText, ChevronDown, ChevronRight, ClipboardList, EyeOff, Pencil, Search } from "lucide-react";
import { interviewView } from "../../engine/interview";
import { bulkMark, hideSection, restoreBlock, restoreSection, setVariant, skipSection, unskipSection } from "../../engine/actions";
import type { BlockView, Evaluation, SectionView } from "../../engine/evaluate";
import { href } from "../../lib/router";
import { useViewport } from "../../lib/useViewport";
import { getSession, setSession } from "../../storage/records";
import { useApp } from "../AppContext";
import { FinalizeDialog, MetaDialog, SettingsDialog, type MetaValues } from "../dialogs";
import { Menu, type MenuItem } from "../Menu";
import { BlockRow, DraftStoreContext } from "./BlockRow";
import { LocalHistoryContext, type History } from "./localHistory";
import { InterviewScope, InterviewView } from "./Interview";
import { SearchBox } from "./SearchBox";
import { VariantSelect } from "./VariantSelect";
import { QueryPanel } from "./QueryPanel";
import { isTextField, useEditor, type EditorApi } from "./useEditor";
import { tr } from "../../i18n";

/** "Ei tutkittu" → "ei tutkituiksi", "Ei kysytty" → "ei kysytyiksi" (NOP-08). Tuntematon muoto: "ohitetuiksi". */
export function translative(skipLabel: string): string {
  const l = skipLabel.toLowerCase();
  if (/ttu$/.test(l)) return l.replace(/ttu$/, "tuiksi");
  if (/tty$/.test(l)) return l.replace(/tty$/, "tyiksi");
  return tr("editor.ohitetuiksi");
}

/** Editorin osiot: osiot, joissa on lohkoja. Ylätunnisteen osio ei näy (KOT-10); ehdon tai säännön piilottamat jäävät pois. */
export function navSections(ev: Evaluation): SectionView[] {
  return ev.flat.filter((s) => s.blocks.length > 0 && (!s.hidden || s.hidden === "manual"));
}

const saveText = (s: string) => (s === "pending" || s === "saving" ? tr("editor.tallennetaan") : s === "error" ? tr("editor.tallennusEpaonnistui") : tr("editor.tallennettu"));

export function Editor({ id }: { id: string }) {
  const load = useEditor(id);
  if (load.status === "loading") return <p className="hint" style={{ padding: 24 }}>{tr("editor.avataanKertomusta")}</p>;
  if (load.status !== "ready")
    return (
      <div style={{ padding: 24 }}>
        <p role="alert">{load.status === "missing" ? tr("editor.kertomustaEiLoydyTalta") : tr("editor.kertomuksenAvaaminenEpaonnistui", { message: load.message })}</p>
        <a className="btn btn-secondary" href={href({ view: "koti" })}>{tr("editor.takaisinListaan")}</a>
      </div>
    );
  return <EditorReady api={load.api} />;
}

function EditorReady({ api }: { api: EditorApi }) {
  const { db, toast } = useApp();
  const { mobile, wide } = useViewport();
  const { rec, ev, tpl } = api;
  const nav = useMemo(() => navSections(ev), [ev]);

  const [sec, setSec] = useState<string>(() => (tpl.startSection && navSections(ev).some((s) => s.path === tpl.startSection) ? tpl.startSection : (navSections(ev)[0]?.path ?? "")));
  const [panel, setPanel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [tocOpen, setTocOpen] = useState(false);
  /** Pikahaun kohdistuspyyntö (NOP-17): kasvaa, kun haku pitää kohdistaa. */
  const [searchReq, setSearchReq] = useState(0);
  /** Tallentamattomat tekstiluonnokset: säilyvät näkymän vaihdossa ja osiosta toiseen siirryttäessä. */
  const drafts = useRef(new Map<string, string>()).current;
  /** Näkymä (NOP-16): teksti tai haastattelu; haastattelu vain, jos pohjalla on haastattelunäkymä. */
  const hasInterview = !!tpl.interview;
  const [view, setView] = useState<"teksti" | "haastattelu">("teksti");
  const interview = hasInterview && view === "haastattelu";
  const steps = useMemo(() => interviewView(ev, tpl), [ev, tpl]);
  const [dialog, setDialog] = useState<"meta" | "final" | "settings" | null>(null);
  const navigated = useRef(false);
  const docRef = useRef<HTMLDivElement>(null);
  // Tekstieditorin luonnoksella on oma historia; muuten kertomuksen historia
  const [local, setLocal] = useState<History | null>(null);
  const hist: History = local ?? api;
  const histRef = useRef(hist);
  histRef.current = hist;

  // GEN-10: Ctrl+Z, Ctrl+Y ja Ctrl+Vaihto+Z tekstikentässä
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || !isTextField(document.activeElement)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        histRef.current.undo();
      } else if (k === "y" || (k === "z" && e.shiftKey)) {
        e.preventDefault();
        histRef.current.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // TAL-04: avataan siitä, mihin jäätiin
  useEffect(() => {
    void getSession(db).then((s) => {
      if (!navigated.current && s?.recordId === rec.id && s.section && navSections(ev).some((x) => x.path === s.section)) setSec(s.section);
      if (s?.recordId === rec.id && s.view === "haastattelu" && tpl.interview) setView("haastattelu");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, rec.id]);
  useEffect(() => {
    if (sec) void setSession(db, { recordId: rec.id, section: sec, view });
  }, [db, rec.id, sec, view]);

  const cur = nav.find((s) => s.path === sec) ?? nav[0];
  const ci = cur ? nav.indexOf(cur) : -1;
  const go = (path: string) => {
    navigated.current = true;
    setSec(path);
    setTocOpen(false);
    setPanel(null);
    setEditing(null);
    docRef.current?.scrollTo?.({ top: 0 });
  };

  const panelBv = panel ? ev.block(panel) : undefined;
  const panelOpen = !!panelBv && !panelBv.hidden && !interview;
  const narrow = mobile || (panelOpen && !wide);
  const showToc = !mobile && !interview && !(panelOpen && !wide);

  const openSearchRef = useRef(() => {});
  openSearchRef.current = () => {
    setPanel(null); // kapealla näytöllä paneeli piilottaa sisällyksen, jossa haku on
    if (mobile && !interview) setTocOpen(true);
    setSearchReq((n) => n + 1);
  };

  // Esc sulkee kerroksittain: dialogi (Dialog hoitaa) → editori (TextEditor hoitaa) → paneeli → sisällys
  const stateRef = useRef({ panelOpen, tocOpen });
  stateRef.current = { panelOpen, tocOpen };
  const goRef = useRef(go);
  goRef.current = go;
  const navRef = useRef({ nav, ci });
  navRef.current = { nav, ci };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault(); // NOP-17: pikahaku
        openSearchRef.current();
      } else if (e.key === "Escape") {
        if (stateRef.current.panelOpen) setPanel(null);
        else if (stateRef.current.tocOpen) setTocOpen(false);
      } else if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const { nav: n, ci: i } = navRef.current; // NOP-13: osion vaihto
        const t = n[i + (e.key === "ArrowDown" ? 1 : -1)];
        if (t) {
          e.preventDefault();
          goRef.current(t.path);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---- Toiminnot ----

  const bulk = (kind: "normal" | "skip") => {
    if (!cur) return;
    let count = 0;
    const before = api.mutate((t, s) => {
      const r = bulkMark(t, s, cur.path, kind);
      count = r.count;
      return r.record;
    });
    if (!count) toast({ msg: kind === "normal" ? tr("editor.eiPuuttuviaLoydoslohkoja") : tr("editor.eiPuuttuviaLohkoja") });
    else toast({ msg: tr("editor.lohkoaMerkitty", { count, state: kind === "normal" ? tr("editor.normaaleiksi") : translative(cur.skipLabel) }), undo: () => api.restore(before) });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "n" && cur?.section.layout === "status") {
        e.preventDefault();
        bulk("normal"); // NOP-13: merkitse osio normaaliksi
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const metaInitial: MetaValues = {
    tag: rec.tag ?? "",
    group: rec.group ?? "",
    organisation: rec.organisation ?? "",
    unit: rec.unit ?? "",
  };
  const saveMeta = (v: MetaValues) => {
    api.patch(v);
    setDialog(null);
    toast({ msg: tr("editor.kertomuksenTiedotPaivitetty") });
  };

  const goBlock = (b: BlockView) => {
    if (interview) {
      setTimeout(() => document.querySelector(`[data-block="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(b.path) : b.path}"]`)?.scrollIntoView?.({ block: "center" }), 30);
      return;
    }
    setDialog(null);
    go(b.sectionPath);
    setTimeout(() => document.querySelector(`[data-block="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(b.path) : b.path}"]`)?.scrollIntoView?.({ block: "center" }), 30);
  };

  /** Pikahaun valinta: avaa lohkon osion, vierittää lohkon näkyviin ja avaa kyselyn, jos lohkolla on sellainen. */
  const foundBlock = (b: BlockView) => {
    goBlock(b);
    if (!interview && b.block.query?.length) {
      setEditing(null);
      setPanel(b.path);
    }
  };

  const done = rec.status === "done";
  const total = nav.reduce((a, s) => a + (s.hidden ? 0 : s.counts.total), 0);
  const missing = nav.reduce((a, s) => a + (s.hidden ? 0 : s.counts.missing), 0);

  return (
    <LocalHistoryContext.Provider value={setLocal}>
    <DraftStoreContext.Provider value={drafts}>
    <div className="editor-shell">
      <header className="nav editor-nav">
        <a className="btn btn-ghost btn-icon" href={href({ view: "koti" })} aria-label={tr("editor.takaisinKertomuslistaan")}>
          <ArrowLeft size={18} aria-hidden />
        </a>
        <div className="nav-title">
          <div className="nav-name">{rec.name}</div>
          <div className="nav-sub">
            <span>
              {rec.resolvedTemplate.title}
              {rec.tag ? ` · ${rec.tag}` : ""}
            </span>
            <button className="btn btn-ghost btn-sm" onClick={() => setDialog("meta")}>
              <Pencil size={14} aria-hidden />{tr("editor.muokkaa")}</button>
            <span role="status">· {saveText(api.saveStatus)}</span>
          </div>
        </div>
        {done && <span className="tag tag-neutral">{tr("editor.valmis")}</span>}
        <a className={"btn btn-secondary" + (wide ? "" : " btn-icon")} href={href({ view: "esikatselu", id: rec.id })} aria-label={tr("editor.esikatselu")}>
          <FileText size={16} aria-hidden />
          {wide && tr("editor.esikatselu")}
        </a>
        <button
          className="btn btn-primary"
          onClick={() => {
            if (done) {
              api.patch({ status: "draft" });
              toast({ msg: tr("editor.kertomusPalautettuKeskeneraiseksi") });
            } else setDialog("final");
          }}
        >
          <Check size={16} aria-hidden />
          {wide ? (done ? tr("editor.merkitseKeskeneraiseksi") : tr("editor.merkitseValmiiksi")) : ""}
          {!wide && <span className="sr-only">{done ? tr("editor.merkitseKeskeneraiseksi") : tr("editor.merkitseValmiiksi")}</span>}
        </button>
      </header>

      {hasInterview && (
        <div className="view-bar">
          <div className="view-switch" role="group" aria-label={tr("editor.nakyma")}>
            <button className={"btn btn-sm " + (!interview ? "btn-primary" : "btn-secondary")} aria-pressed={!interview} onClick={() => setView("teksti")}>
              <FileText size={14} aria-hidden />
              {tr("editor.nakymaTeksti")}
            </button>
            <button className={"btn btn-sm " + (interview ? "btn-primary" : "btn-secondary")} aria-pressed={interview} onClick={() => (setView("haastattelu"), setPanel(null))}>
              <ClipboardList size={14} aria-hidden />
              {tr("editor.nakymaHaastattelu")}
            </button>
          </div>
          {interview && steps && <InterviewScope api={api} steps={steps} />}
        </div>
      )}

      {mobile && !interview && cur && (
        <div className="picker-row">
          <button className="section-picker" onClick={() => setTocOpen(true)} aria-label={tr("editor.valitseOsio")}>
            <span>
              <span className="kicker">{ev.groupOf(cur.top)}</span>
              <span className="picker-title">{cur.section.title}</span>
            </span>
            <span className="hint">{cur.counts.missing ? tr("editor.puuttuu", { missing: cur.counts.missing }) : ""}</span>
            <ChevronDown size={18} aria-hidden />
          </button>
          <button className="btn btn-ghost btn-icon picker-search" onClick={() => openSearchRef.current()} aria-label={tr("editor.haeKysymysta")}>
            <Search size={18} aria-hidden />
          </button>
        </div>
      )}

      <div className={"editor-grid" + (showToc ? " with-toc" : "") + (panelOpen && !mobile ? (wide ? " with-panel" : " with-panel-narrow") : "")}>
        {(showToc || (!interview && mobile && tocOpen)) && <Toc ev={ev} nav={nav} cur={cur} go={go} total={total} missing={missing} overlay={mobile} onClose={() => setTocOpen(false)} searchReq={searchReq} onFound={foundBlock} />}

        <div className="doc-scroll" ref={docRef}>
          {interview && steps ? (
            <InterviewView api={api} ev={ev} steps={steps} narrow={mobile} editing={editing} setEditing={setEditing} searchReq={searchReq} onFound={foundBlock} />
          ) : cur ? (
            <SectionDoc ev={ev} api={api} cur={cur} nav={nav} ci={ci} narrow={narrow} desktop={!mobile} editing={editing} panel={panelOpen ? panel : null} setEditing={(p) => (setEditing(p), p && setPanel(null))} openPanel={(p) => (setPanel(p), setEditing(null))} go={go} bulk={bulk} />
          ) : (
            <p className="hint" style={{ padding: 24 }}>{tr("editor.kertomuksessaEiOleTaytettavia")}</p>
          )}
        </div>

        {panelOpen && panelBv && !mobile && <QueryPanel bv={panelBv} api={api} sectionTitle={ev.section(panelBv.sectionPath)?.section.title ?? ""} groupTitle={ev.groupOf(panelBv.sectionPath.split(".")[0]!)} onClose={() => setPanel(null)} />}
      </div>

      {panelOpen && panelBv && mobile && (
        <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setPanel(null)}>
          <div className="sheet">
            <QueryPanel bv={panelBv} api={api} sectionTitle={ev.section(panelBv.sectionPath)?.section.title ?? ""} groupTitle={ev.groupOf(panelBv.sectionPath.split(".")[0]!)} onClose={() => setPanel(null)} />
          </div>
        </div>
      )}

      {dialog === "meta" && <MetaDialog rec={rec} initial={metaInitial} onClose={() => setDialog(null)} onSave={saveMeta} />}
      {dialog === "settings" && <SettingsDialog onClose={() => setDialog(null)} />}
      {dialog === "final" && (
        <FinalizeDialog
          ev={ev}
          onClose={() => setDialog(null)}
          onGo={goBlock}
          onConfirm={() => {
            api.patch({ status: "done" });
            setDialog(null);
            toast({ msg: tr("editor.kertomusMerkittyValmiiksi") });
          }}
        />
      )}
    </div>
    </DraftStoreContext.Provider>
    </LocalHistoryContext.Provider>
  );
}

// ---- Sisällys (HANDOFF: Sisällys) ----

function Toc({ ev, nav, cur, go, total, missing, overlay, onClose, searchReq, onFound }: { ev: Evaluation; nav: SectionView[]; cur?: SectionView; go(p: string): void; total: number; missing: number; overlay: boolean; onClose(): void; searchReq: number; onFound(b: BlockView): void }) {
  const [searching, setSearching] = useState(false);
  const groups = new Map<string, SectionView[]>();
  for (const s of nav) {
    const g = ev.groupOf(s.top) || tr("editor.muut");
    groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  const handled = total - missing;
  return (
    <nav className={"toc" + (overlay ? " overlay" : "")} aria-label={tr("editor.sisallys")}>
      {overlay && (
        <button className="btn btn-ghost" onClick={onClose}>{tr("editor.sulje")}</button>
      )}
      <SearchBox ev={ev} req={searchReq} onFound={onFound} onSearching={setSearching} />
      {!searching && [...groups].map(([group, items]) => (
        <div key={group}>
          <div className="kicker toc-group">{group}</div>
          {items.map((s) => {
            const hiddenManual = s.hidden === "manual";
            const hiddenBlocks = s.counts.hiddenManual;
            return (
              <button key={s.path} className={"toc-row" + (cur?.path === s.path ? " active" : "") + (hiddenManual ? " struck" : "")} aria-current={cur?.path === s.path ? "page" : undefined} onClick={() => go(s.path)} style={{ paddingLeft: 12 + Math.max(0, s.depth - 1) * 12 }}>
                <span className="toc-name">{s.section.title}</span>
                <span className="toc-marks">
                  {s.highlighted && <span className="hl-dot" title={tr("editor.suositeltu")} aria-label={tr("editor.korostettu")} />}
                  {(hiddenManual || hiddenBlocks > 0) && (
                    <span className="toc-hidden" title={tr("editor.piilotettujaLohkoja")}>
                      <EyeOff size={13} aria-label={tr("editor.piilotettu")} />
                      {!hiddenManual && hiddenBlocks}
                    </span>
                  )}
                  {!hiddenManual && s.counts.missing > 0 && <span className="toc-missing" aria-label={tr("editor.puuttuu", { missing: s.counts.missing })}>{s.counts.missing}</span>}
                  {!hiddenManual && s.counts.total > 0 && s.counts.missing === 0 && <Check size={14} aria-label={tr("editor.kasitelty")} />}
                </span>
              </button>
            );
          })}
        </div>
      ))}
      {!searching && <div className="toc-progress">
        <div className="hint">{tr("editor.kasitelty2")}{handled} / {total} lohkoa
        </div>
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={handled}>
          <div style={{ width: total ? `${(handled / total) * 100}%` : 0 }} />
        </div>
      </div>}
    </nav>
  );
}

// ---- Dokumentti (HANDOFF: Dokumentti) ----

function SectionDoc({ ev, api, cur, nav, ci, narrow, desktop, editing, panel, setEditing, openPanel, go, bulk }: { ev: Evaluation; api: EditorApi; cur: SectionView; nav: SectionView[]; ci: number; narrow: boolean; desktop: boolean; editing: string | null; panel: string | null; setEditing(p: string | null): void; openPanel(p: string): void; go(p: string): void; bulk(k: "normal" | "skip"): void }) {
  const { toast } = useApp();
  const s = cur.section;
  const status = s.layout === "status";
  const visible = cur.blocks.filter((b) => !b.hidden);
  const content = visible.filter((b) => b.state !== "static");
  const hidden = cur.blocks.filter((b) => b.hidden === "manual");
  const prev = nav[ci - 1];
  const next = nav[ci + 1];
  const manualHidden = cur.hidden === "manual";

  const menu: MenuItem[] = [];
  if (!manualHidden) {
    menu.push(
      cur.skipped
        ? { label: tr("editor.peruOsionMerkinta", { label: cur.skipLabel.toLowerCase() }), onSelect: () => api.mutate((t, st) => unskipSection(t, st, cur.path)) }
        : { label: tr("editor.merkitseOsio", { label: cur.skipLabel.toLowerCase() }), onSelect: () => api.mutate((t, st) => skipSection(t, st, cur.path)) },
    );
    if (s.hideable !== false)
      menu.push({
        label: tr("editor.piilotaOsioTastaKertomuksesta"),
        onSelect: () => {
          api.mutate((t, st) => hideSection(t, st, cur.path));
          toast({ msg: tr("editor.osioPiilotettu", { title: s.title }) });
        },
      });
  }

  const meta = manualHidden ? tr("editor.piilotettuTastaKertomuksesta") : content.length === 0 ? tr("editor.taytetaanTulosteeseen") : cur.counts.missing ? tr("editor.puuttuu2", { missing: cur.counts.missing, length: content.length }) : tr("editor.kaikkiLohkoaKasitelty", { length: content.length });

  return (
    <div className="doc">
      <div className="doc-head">
        <div className="doc-title-row">
          <div>
            <div className="kicker">{ev.groupOf(cur.top)}</div>
            <div className="doc-title-line">
              <h2 className="doc-title">{s.title}</h2>
              <VariantSelect s={cur} onChange={(v) => api.mutate((t, st) => setVariant(t, st, cur.path, v))} />
            </div>
          </div>
          <Menu items={menu} label={tr("editor.osionValikko")} />
        </div>
        <div className="doc-meta">
          <span className="hint">{meta}</span>
          {cur.overridesRule && <span className="tag tag-neutral">{tr("editor.ohittaaSaannon")}</span>}
        </div>
        {s.description && !status && cur.depth > 0 && <p className="hint desc">{s.description}</p>}
        {status && !manualHidden && !cur.skipped && (
          <div className="bulk">
            <button className="btn btn-secondary" onClick={() => bulk("normal")} title={tr("editor.altN")}>{tr("editor.merkitseMuutNormaaleiksi")}</button>
            <button className="btn btn-ghost" onClick={() => bulk("skip")}>{tr("editor.merkitseMuut")}{translative(cur.skipLabel)}
            </button>
          </div>
        )}
      </div>

      {manualHidden ? (
        <div className="notice">
          <strong>{tr("editor.osioOnPiilotettuTasta")}</strong>
          <p className="hint">{tr("editor.osioEiTulostuEika")}{cur.blocks.length}{tr("editor.lohkoaLasketaPuuttuviksiVastaukset")}</p>
          <button className="btn btn-primary" onClick={() => api.mutate((t, st) => restoreSection(t, st, cur.path))}>{tr("editor.palautaOsio")}</button>
        </div>
      ) : cur.skipped ? (
        <div className="notice">
          <strong>{cur.skipText}</strong>
          <p className="hint">{tr("editor.osionLohkotEivatNay")}</p>
          <button className="btn btn-secondary" onClick={() => api.mutate((t, st) => unskipSection(t, st, cur.path))}>{tr("editor.peruMerkinta")}</button>
        </div>
      ) : (
        <div className="blocks">
          {visible.map((b) => (
            <BlockRow key={b.path} bv={b} api={api} compact narrow={narrow} desktop={desktop} editing={editing === b.path} panelOpen={panel === b.path} onEdit={setEditing} onOpenPanel={openPanel} />
          ))}
        </div>
      )}

      {hidden.length > 0 && !manualHidden && (
        <div className="hidden-list">
          <div className="kicker">{tr("editor.piilotettuTastaKertomuksesta")}</div>
          {hidden.map((b) => (
            <div className="hidden-row" key={b.path}>
              <span>{b.block.label}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => api.mutate((t, st) => restoreBlock(t, st, b.path))}>{tr("editor.palauta")}</button>
            </div>
          ))}
        </div>
      )}

      <div className="prev-next">
        {prev ? (
          <button className="nav-card" onClick={() => go(prev.path)}>
            <span className="kicker">{tr("editor.edellinen")}</span>
            <span>{prev.section.title}</span>
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button className="nav-card next" onClick={() => go(next.path)}>
            <span className="kicker">{tr("editor.seuraava")}</span>
            <span className="row">
              {next.section.title} <ChevronRight size={16} aria-hidden />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

