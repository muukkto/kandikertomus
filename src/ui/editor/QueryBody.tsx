import { useEffect, useRef } from "react";
import { applyCopyBindings, setAnswer, setSubfinding } from "../../engine/actions";
import type { BlockView } from "../../engine/evaluate";
import { allFields } from "../../engine/paths";
import type { Field, Scalar } from "../../engine/types";
import { useApp } from "../AppContext";
import { fillParams } from "./fillParams";
import { FieldRow, type FieldCtx } from "./fields";
import type { EditorApi } from "./useEditor";
import { tr } from "../../i18n";

/**
 * Lohkon kyselyn kentät ja alalöydökset. Käytössä sekä kyselypaneelissa että haastattelunäkymän korteissa
 * (NOP-16), joten molemmissa kentät toimivat samalla logiikalla.
 */
export function QueryBody({ bv, api, autoFocus = false }: { bv: BlockView; api: EditorApi; autoFocus?: boolean }) {
  const { library } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const { block } = bv;
  const fields = (block.query ?? []).filter((f) => f.type !== "static" && !bv.hiddenFields.includes(f.id));
  const params = bv.section.params as Record<string, Scalar> | undefined;

  // KEN-18: copy-viittaukset kopioidaan kerran, kun kysely avataan ja kenttä on vielä tyhjä.
  const hasCopy = (block.query ?? []).some((f) => f.from && "copy" in f.from);
  useEffect(() => {
    if (hasCopy) api.mutate((t, s) => applyCopyBindings(t, s, bv.path));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bv.path]);

  useEffect(() => {
    if (autoFocus) ref.current?.querySelector<HTMLElement>("button[data-opt], input, textarea, select")?.focus({ preventScroll: true });
  }, [bv.path, autoFocus]);

  const localIds = new Set(allFields(block.query).map((f) => f.id));
  const ctx: FieldCtx = {
    tpl: api.tpl,
    params,
    library,
    resolveValue: (r) => api.ev.value(localIds.has(r.split(".")[0]!) ? `${bv.path}.${r}` : r),
  };

  const set = (f: Field, v: unknown) => api.mutate((t, s) => setAnswer(t, s, `${bv.path}.${f.id}`, v));
  const yesNo = fields.filter((f) => f.type === "yes_no");
  const markRestNo = () =>
    api.mutate((t, s) => {
      let cur = s;
      for (const f of yesNo) if (api.rec.answers[`${bv.path}.${f.id}`] === undefined) cur = setAnswer(t, cur, `${bv.path}.${f.id}`, "no");
      return cur;
    });

  // NOP-13: numeronäppäimet valitsevat vaihtoehdon aktiivisesta valintaryhmästä
  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (!/^[1-9]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    const group = el.closest<HTMLElement>("[data-choice]") ?? ref.current?.querySelector<HTMLElement>("[data-choice]");
    const opt = group?.querySelectorAll<HTMLButtonElement>("button[data-opt]")[Number(e.key) - 1];
    if (opt) {
      e.preventDefault();
      opt.click();
    }
  };

  return (
    <div className="query-body" ref={ref} onKeyDown={onKeyDown}>
      {yesNo.length >= 4 && (
        <button className="btn btn-secondary btn-sm" onClick={markRestNo}>{tr("queryPanel.merkitseVastaamattomatEi")}</button>
      )}
      {fields.map((f) => (
        <FieldRow key={f.id} field={f} value={api.ev.value(`${bv.path}.${f.id}`)} onChange={(v) => set(f, v)} ctx={ctx} />
      ))}

      {bv.subfindings && (
        <div className="subfindings">
          <p className="hint">{tr("queryPanel.alaloydoksetOvatValmiiksiNormaaleja")}</p>
          {bv.subfindings.map((s) => {
            const abn = s.state === "abnormal";
            const snippets = (s.snippets ?? []).map((x) => fillParams(x, params));
            const put = (state: "normal" | "abnormal", text = "") => api.mutate((t, st) => setSubfinding(t, st, bv.path, s.id, state, text));
            return (
              <div className="sub-row" key={s.id}>
                <div className="sub-head">
                  <span className="q-label">{s.label}</span>
                  <div className="opts" role="group" aria-label={s.label} data-choice>
                    <button data-opt className={"btn btn-sm " + (!abn ? "btn-primary" : "btn-secondary")} aria-pressed={!abn} onClick={() => put("normal")}>{tr("queryPanel.normaali")}</button>
                    <button data-opt className={"btn btn-sm " + (abn ? "btn-primary" : "btn-secondary")} aria-pressed={abn} onClick={() => put("abnormal", s.text)}>{tr("queryPanel.poikkeava")}</button>
                  </div>
                </div>
                {s.hint && <div className="hint">{s.hint}</div>}
                {abn ? (
                  <>
                    <textarea className="input textarea" aria-label={tr("queryPanel.poikkeavaLoydos", { label: s.label })} value={s.text} onChange={(e) => put("abnormal", e.target.value)} />
                    {snippets.length > 0 && (
                      <div className="snippets">
                        {snippets.map((x) => (
                          <button type="button" key={x} className="btn btn-ghost btn-sm snippet outline" onClick={() => put("abnormal", s.text ? `${s.text.replace(/\s+$/, "")} ${x}` : x)}>
                            + {x}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="sub-normal">{s.normalText}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
