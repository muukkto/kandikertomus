import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { evaluate, ruleEffects, type Evaluation } from "../../engine/evaluate";
import type { RecordData, RecordState, ResolvedTemplate } from "../../engine/types";
import { meta } from "../../storage/records";
import { createAutosaver, type SaveStatus } from "../../storage/autosave";
import { useApp } from "../AppContext";
import { tr } from "../../i18n";

const evCache = new WeakMap<RecordData, Evaluation>();
/** Arviointi välimuistissa kertomusolion mukaan: sama tila arvioidaan vain kerran. */
export function evaluateRecord(rec: RecordData): Evaluation {
  let ev = evCache.get(rec);
  if (!ev) {
    ev = evaluate(rec.resolvedTemplate, rec);
    evCache.set(rec, ev);
  }
  return ev;
}

/** Kumoa-historian pituus (GEN-10). */
export const HISTORY_STEPS = 20;
/** Peräkkäiset muutokset samassa tekstikentässä alle tämän ajan välein ovat yksi askel. */
const COALESCE_MS = 800;

/** Tekstin syöttökenttä: textarea tai tekstimäinen input (ei valinta-, painike- tai valintaruutu). */
export function isTextField(el: Element | null | undefined): boolean {
  if (!el) return false;
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName !== "INPUT") return false;
  const t = (el as HTMLInputElement).type;
  return ["text", "search", "number", "tel", "email", "url", "date", "datetime-local"].includes(t);
}

const stateOf = (rec: RecordData): RecordState => ({ answers: rec.answers, blocks: rec.blocks, sections: rec.sections, ruleOverrides: rec.ruleOverrides });

/** Yhdistää uuden tilan kertomukseen; tyhjät valinnaiset avaimet jätetään pois (record.schema.json). */
export function withState(rec: RecordData, s: RecordState): RecordData {
  const { sections: _s, ruleOverrides: _r, ...rest } = rec;
  void _s;
  void _r;
  return { ...rest, answers: s.answers, blocks: s.blocks, ...(s.sections ? { sections: s.sections } : {}), ...(s.ruleOverrides ? { ruleOverrides: s.ruleOverrides } : {}) };
}

export interface EditorApi {
  rec: RecordData;
  tpl: ResolvedTemplate;
  ev: Evaluation;
  saveStatus: SaveStatus;
  /** Polut, jotka korostuvat hetken säännön lisättyä tai näyttänyt ne (NOP-12). */
  flash: ReadonlySet<string>;
  /** Muuttaa kertomuksen tilaa ja tallentaa automaattisesti. Palauttaa edellisen tilan kumoamista varten. */
  mutate(fn: (tpl: ResolvedTemplate, s: RecordState) => RecordState): RecordState;
  restore(s: RecordState): void;
  /** Kumoa ja tee uudelleen, vähintään 20 askelta (GEN-10). */
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  patch(p: Partial<Pick<RecordData, "status" | "tag" | "group" | "organisation" | "unit">>): void;
  flush(): Promise<void>;
}

export type EditorLoad = { status: "loading" } | { status: "missing" } | { status: "error"; message: string } | { status: "ready"; api: EditorApi };

export function useEditor(id: string): EditorLoad {
  const { repo, toast } = useApp();
  const [rec, setRec] = useState<RecordData | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [flash, setFlash] = useState<ReadonlySet<string>>(new Set());
  const recRef = useRef<RecordData | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hist = useRef<{ undo: RecordState[]; redo: RecordState[]; at: number; el: Element | null }>({ undo: [], redo: [], at: 0, el: null });

  const saver = useMemo(() => createAutosaver((r: RecordData) => repo.put(r), { delayMs: 700, onStatus: setSaveStatus }), [repo, id]);

  useEffect(() => {
    let live = true;
    setRec(undefined);
    setError(null);
    hist.current = { undo: [], redo: [], at: 0, el: null };
    repo.get(id).then(
      (r) => {
        if (!live) return;
        recRef.current = r ?? null;
        setRec(r ?? null);
      },
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    // Tallennus heti, kun sivu piilotetaan tai suljetaan (TAL-01, TAL-04)
    const flushNow = () => void saver.flush();
    const onVis = () => document.visibilityState === "hidden" && flushNow();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flushNow);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", flushNow);
      void saver.flush();
      clearTimeout(flashTimer.current);
    };
  }, [repo, id, saver]);

  const commit = useCallback(
    (next: RecordData) => {
      recRef.current = next;
      setRec(next);
      saver.schedule(next);
    },
    [saver],
  );

  const mutate = useCallback<EditorApi["mutate"]>(
    (fn) => {
      const cur = recRef.current!;
      const before = stateOf(cur);
      const prevEv = evaluateRecord(cur);
      const out = fn(cur.resolvedTemplate, before);
      if (out === before) return before; // ei muutosta: ei tallenneta eikä päivitetä aikaleimaa
      const next = withState(cur, out);
      // GEN-10: historia. Peräkkäinen kirjoitus samassa kentässä yhdistyy yhdeksi askeleeksi.
      const h = hist.current;
      const now = Date.now();
      const el = typeof document === "undefined" ? null : document.activeElement;
      const typing = isTextField(el);
      if (!(typing && el === h.el && now - h.at < COALESCE_MS && h.undo.length)) {
        h.undo.push(before);
        if (h.undo.length > HISTORY_STEPS) h.undo.shift();
      }
      h.at = now;
      h.el = typing ? el : null;
      h.redo = [];
      commit(next);
      // NOP-12: lyhyt, äänetön ilmoitus, kun sääntö lisää, näyttää, piilottaa tai korostaa
      const eff = ruleEffects(prevEv, evaluateRecord(next));
      const nextEv = evaluateRecord(next);
      const title = (p: string) => nextEv.section(p)?.section.title ?? nextEv.block(p)?.block.label ?? p;
      const added = eff.shown.filter((p) => nextEv.section(p)?.addedByRule || nextEv.block(p)?.addedByRule);
      if (added.length) toast({ msg: tr("useEditor.lisatty", { names: added.map(title).join(", ") }) });
      else if (eff.shown.length) toast({ msg: tr("useEditor.naytetaan", { names: eff.shown.map(title).join(", ") }) });
      else if (eff.hidden.length) toast({ msg: tr("useEditor.piilotettuSaannonPerusteella", { names: eff.hidden.map(title).join(", ") }) });
      else if (eff.variants.length) toast({ msg: tr("useEditor.nakyma", { names: eff.variants.map((v) => `${title(v.path)} → ${v.label}`).join(", ") }) });
      else if (eff.highlighted.length) toast({ msg: tr("useEditor.suositeltu", { names: eff.highlighted.map(title).join(", ") }) });
      if (eff.shown.length) {
        clearTimeout(flashTimer.current);
        setFlash(new Set(eff.shown));
        flashTimer.current = setTimeout(() => setFlash(new Set()), 2500);
      }
      return before;
    },
    [commit, toast],
  );

  const restore = useCallback(
    (s: RecordState) => {
      const h = hist.current;
      h.undo.push(stateOf(recRef.current!));
      if (h.undo.length > HISTORY_STEPS) h.undo.shift();
      h.redo = [];
      h.el = null;
      commit(withState(recRef.current!, s));
    },
    [commit],
  );
  const step = useCallback(
    (from: "undo" | "redo") => {
      const h = hist.current;
      const s = h[from].pop();
      if (!s) return;
      const to = from === "undo" ? h.redo : h.undo;
      to.push(stateOf(recRef.current!));
      if (to.length > HISTORY_STEPS) to.shift();
      h.el = null;
      commit(withState(recRef.current!, s));
    },
    [commit],
  );
  const undo = useCallback(() => step("undo"), [step]);
  const redo = useCallback(() => step("redo"), [step]);
  const patch = useCallback((p: Partial<Pick<RecordData, "status" | "tag" | "group" | "organisation" | "unit">>) => {
    const cur = recRef.current!;
    const { tag: _t, group: _g, organisation: _o, unit: _u, ...rest } = cur;
    void [_t, _g, _o, _u];
    commit({ ...rest, ...(p.status ? { status: p.status } : {}), ...meta({ ...cur, ...p }) } as RecordData);
  }, [commit]);

  return useMemo<EditorLoad>(() => {
    if (error) return { status: "error", message: error };
    if (rec === undefined) return { status: "loading" };
    if (rec === null) return { status: "missing" };
    return { status: "ready", api: { rec, tpl: rec.resolvedTemplate, ev: evaluateRecord(rec), saveStatus, flash, mutate, restore, undo, redo, canUndo: hist.current.undo.length > 0, canRedo: hist.current.redo.length > 0, patch, flush: saver.flush } };
  }, [rec, error, saveStatus, flash, mutate, restore, undo, redo, patch, saver]);
}
