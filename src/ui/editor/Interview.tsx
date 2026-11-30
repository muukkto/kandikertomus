import { useMemo, useState } from "react";
import { Settings } from "lucide-react";
import { setVariant } from "../../engine/actions";
import type { BlockView, Evaluation, SectionView } from "../../engine/evaluate";
import type { InterviewStepView } from "../../engine/interview";
import { Dialog } from "../Dialog";
import { BlockRow } from "./BlockRow";
import { SearchBox } from "./SearchBox";
import { VariantSelect } from "./VariantSelect";
import type { EditorApi } from "./useEditor";
import { tr } from "../../i18n";

const noop = () => {};

/**
 * Haastattelunäkymän laajuusvalinnat (KEN-19): hammasrataspainike avaa popupin, jossa jokaisen osion laajuus
 * valitaan kerran. Valinta on sama kuin tekstinäkymän osion otsikossa.
 */
export function InterviewScope({ api, steps }: { api: EditorApi; steps: InterviewStepView[] }) {
  const [open, setOpen] = useState(false);
  const sections = useMemo(() => {
    const seen = new Map<string, SectionView>();
    for (const st of steps) for (const s of st.variantSections) if (!seen.has(s.path)) seen.set(s.path, s);
    return [...seen.values()];
  }, [steps]);
  if (!sections.length) return null;
  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm scope-btn" onClick={() => setOpen(true)} aria-label={tr("interview.laajuudet")} title={tr("interview.laajuudet")}>
        <Settings size={14} aria-hidden />
        <span className="scope-label">{tr("interview.laajuudet")}</span>
      </button>
      {open && (
        <Dialog
          title={tr("interview.laajuudet")}
          onClose={() => setOpen(false)}
          actions={
            <button className="btn btn-primary" data-close onClick={() => setOpen(false)}>
              {tr("dialogs.sulje")}
            </button>
          }
        >
          <p className="hint">{tr("interview.laajuudetOhje")}</p>
          <div className="scope-list">
            {sections.map((s) => (
              <label key={s.path} className="scope-row">
                <span className="scope-name">
                  {s.section.title}
                  {s.variantByRule && <span className="hint scope-rule">{tr("interview.laajuusSaannosta")}</span>}
                </span>
                <VariantSelect s={s} onChange={(v) => api.mutate((t, st) => setVariant(t, st, s.path, v))} />
              </label>
            ))}
          </div>
        </Dialog>
      )}
    </>
  );
}

/**
 * Haastattelunäkymä (NOP-16): pohjan `interview`-järjestyksen mukainen yksi vieritettävä lista, jossa vaiheiden
 * otsikot jakavat lohkot. Lohkot ja kentät ovat samat kuin tekstinäkymässä; kysely on kortissa auki rivin alla.
 */
export function InterviewView({ api, ev, steps, narrow, editing, setEditing, searchReq, onFound }: { api: EditorApi; ev: Evaluation; steps: InterviewStepView[]; narrow: boolean; editing: string | null; setEditing(p: string | null): void; searchReq: number; onFound(b: BlockView): void }) {
  const only = useMemo(() => new Set((api.tpl.interview?.steps ?? []).flatMap((s) => s.blocks)), [api.tpl]);
  const toStep = (id: string) => document.getElementById(`step-${id}`)?.scrollIntoView?.({ block: "start" });

  return (
    <div className="interview">
      <div className="interview-top">
        <SearchBox ev={ev} req={searchReq} onFound={onFound} only={only} />
      </div>
      <nav className="step-nav" aria-label={tr("interview.vaiheet")}>
        {steps.map((s) => (
          <button key={s.id} className="btn btn-secondary btn-sm step-chip" onClick={() => toStep(s.id)}>
            {s.title}
            {s.counts.missing > 0 ? <span className="toc-missing" aria-label={tr("editor.puuttuu", { missing: s.counts.missing })}>{s.counts.missing}</span> : null}
          </button>
        ))}
      </nav>

      {steps.map((step) => (
        <section key={step.id} id={`step-${step.id}`} className="step" aria-label={step.title}>
          <header className="step-head">
            <div className="step-heading">
              <h2 className="doc-title step-title">{step.title}</h2>
              <span className="hint">{step.counts.missing ? tr("editor.puuttuu2", { missing: step.counts.missing, length: step.counts.total }) : tr("editor.kaikkiLohkoaKasitelty", { length: step.counts.total })}</span>
            </div>
            {step.hint && <p className="hint">{step.hint}</p>}
          </header>
          {step.blocks.length === 0 && <p className="hint">{tr("interview.eiLohkoja")}</p>}
          {step.blocks.map((b) => (
            <BlockRow key={b.path} bv={b} api={api} compact={false} narrow={narrow} desktop={!narrow} editing={editing === b.path} panelOpen={false} onEdit={setEditing} onOpenPanel={noop} inlineQuery />
          ))}
        </section>
      ))}
    </div>
  );
}
