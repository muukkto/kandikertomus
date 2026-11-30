import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { localIso, rowFromSuggestion } from "../../engine/actions";
import { calculate } from "../../engine/calculator";
import { evalCondition } from "../../engine/conditions";
import { optLabel, optValue } from "../../engine/text";
import type { Calculator, Column, Field, Option, ResolvedTemplate, Row, Scalar } from "../../engine/types";
import { has, toNumber } from "../../engine/util";
import { HETU_WARNING, looksLikeHetu } from "../../lib/hetu";
import type { TemplateLibrary } from "../../lib/pohjat";
import { fillParams } from "./BlockRow";
import { FigureField } from "./FigureField";
import { tr } from "../../i18n";

export interface FieldCtx {
  tpl: ResolvedTemplate;
  params?: Record<string, Scalar>;
  library: TemplateLibrary | null;
  /** Sidotun syötteen arvo: lohkon sisäinen kentän tunniste tai pohjan juuresta alkava polku (live-viittaukset huomioiden). */
  resolveValue(ref: string): unknown;
}

interface Props {
  field: Field;
  value: unknown;
  onChange(v: unknown): void;
  readOnly?: boolean;
  ctx: FieldCtx;
  /** Näytä kentän oma label. Ryhmän ja taulukon sisällä label näytetään solukohtaisesti. */
  showLabel?: boolean;
}

const cls = (on: boolean) => "btn btn-sm " + (on ? "btn-primary" : "btn-secondary");

// ---- Painikevalinta ----

function Options({ options, selected, onPick, label, disabled, children }: { options: Option[]; selected: (v: string) => boolean; onPick(v: string): void; label: string; disabled?: boolean; children?: ReactNode }) {
  return (
    <div className="opts" role="group" aria-label={label} data-choice>
      {options.map((o) => (
        <button type="button" key={optValue(o)} data-opt className={cls(selected(optValue(o)))} aria-pressed={selected(optValue(o))} disabled={disabled} onClick={() => onPick(optValue(o))}>
          {optLabel(o)}
        </button>
      ))}
      {children}
    </div>
  );
}

// ---- Vaihtoehdon valinta: painikkeet tai haku ----

/** Tätä useampi vaihtoehto näytetään pudotusvalikkona, jossa on haku. */
export const SEARCH_CHOICE_THRESHOLD = 12;

/** Käsin kirjoitettu vaihtoehto (`allowOther`): kenttä ja Lisää-painike. */
function OtherInput({ label, onAdd, onClose }: { label: string; onAdd(text: string): void; onClose?(): void }) {
  const [q, setQ] = useState("");
  const add = () => {
    if (!q.trim()) return;
    onAdd(q.trim());
    setQ("");
  };
  return (
    <div className="other-input">
      <div className="other-row">
        <input
          className="input"
          aria-label={tr("fields.muuKirjoita", { label: label })}
          placeholder={tr("fields.kirjoitaMuuVaihtoehto")}
          value={q}
          autoComplete="off"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            } else if (e.key === "Escape" && onClose) {
              e.stopPropagation();
              onClose();
            }
          }}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={add} disabled={!q.trim()}>{tr("fields.lisaa")}</button>
      </div>
      {looksLikeHetu(q) && (
        <p className="warn-box" role="alert">
          {HETU_WARNING}
        </p>
      )}
    </div>
  );
}

/** Haku vaihtoehdoista: valitut ovat poistettavia merkkejä, ja lista suodattuu kirjoittaessa. */
function ChoiceSearch({ options, chosen, labelOf, multiple, allowOther, label, onPick, onRemove, readOnly }: { options: Option[]; chosen: string[]; labelOf(v: string): string; multiple: boolean; allowOther: boolean; label: string; onPick(v: string, free: boolean): void; onRemove(v: string): void; readOnly?: boolean }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const query = q.trim().toLowerCase();
  const matches = useMemo(
    () => options.filter((o) => (multiple ? !chosen.includes(optValue(o)) : true) && (!query || `${optLabel(o)} ${optValue(o)}`.toLowerCase().includes(query))),
    [options, chosen, multiple, query],
  );
  const exact = !!query && (options.some((o) => optLabel(o).toLowerCase() === query) || chosen.some((c) => c.toLowerCase() === query));
  const freeEntry = allowOther && !!query && !exact;
  const rows = [...matches.map((o) => ({ value: optValue(o), label: optLabel(o), free: false })), ...(freeEntry ? [{ value: q.trim(), label: tr("fields.lisaa2", { text: q.trim() }), free: true }] : [])];

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [open]);

  const pick = (row: { value: string; free: boolean } | undefined) => {
    if (!row) return;
    onPick(row.value, row.free);
    setQ("");
    setActive(0);
    if (!multiple) setOpen(false);
  };

  return (
    <div className="combo" ref={root}>
      {chosen.length > 0 && (
        <div className="combo-chosen">
          {chosen.map((c) => (
            <span className="tag tag-accent chip" key={c}>
              {labelOf(c)}
              {!readOnly && (
                <button type="button" className="chip-x" aria-label={tr("fields.poista", { label: labelOf(c) })} onClick={() => onRemove(c)}>
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {!readOnly && (
        <>
          <input
            className="input"
            type="text"
            role="combobox"
            aria-label={tr("fields.haku", { label: label })}
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && rows[active] ? `${listId}-${active}` : undefined}
            placeholder={allowOther ? tr("fields.haeTaiKirjoitaMuu") : tr("fields.hae")}
            value={q}
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOpen(true);
                setActive((a) => Math.min(a + 1, rows.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && open && rows.length) {
                e.preventDefault();
                pick(rows[active] ?? rows[0]);
              } else if (e.key === "Escape" && open) {
                e.stopPropagation(); // sulkee vain listan, ei kyselypaneelia
                setOpen(false);
              }
            }}
          />
          {open && (
            <div className="combo-list" id={listId} role="listbox" aria-label={label}>
              {rows.length === 0 && <p className="hint combo-empty">{tr("fields.eiVaihtoehtoja")}</p>}
              {rows.map((r, i) => (
                <div
                  key={(r.free ? "free:" : "") + r.value}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={!r.free && chosen.includes(r.value)}
                  className={"combo-opt" + (i === active ? " active" : "") + (r.free ? " free" : "")}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(r)}
                >
                  {r.label}
                </div>
              ))}
            </div>
          )}
          {looksLikeHetu(q) && (
            <p className="warn-box" role="alert">
              {HETU_WARNING}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function ChoiceEditor({ field: f, value, onChange, readOnly }: Pick<Props, "field" | "value" | "onChange" | "readOnly">) {
  const options = f.options ?? [];
  const label = f.label ?? tr("fields.vaihtoehdot");
  const [otherOpen, setOtherOpen] = useState(false);
  const values = (Array.isArray(value) ? value : has(value) ? [value] : []).map(String);
  const labelOf = (v: string) => {
    const o = options.find((x) => optValue(x) === v);
    return o ? optLabel(o) : v;
  };
  const set = (next: string[]) => onChange(f.multiple ? (next.length ? next : undefined) : next[0]);
  const toggle = (v: string) => set(values.includes(v) ? values.filter((x) => x !== v) : f.multiple ? [...values, v] : [v]);
  /** Käsin kirjoitettu teksti: jos se on jonkin vaihtoehdon nimi, valitaan se vaihtoehto. */
  const addFree = (text: string) => {
    const hit = options.find((o) => optLabel(o).toLowerCase() === text.toLowerCase());
    const v = hit ? optValue(hit) : text;
    if (!values.includes(v)) set(f.multiple ? [...values, v] : [v]);
  };

  if (!f.multiple && !f.allowOther && f.ui?.widget === "select") {
    return (
      <select className="input select" aria-label={f.label} value={values[0] ?? ""} onChange={(e) => onChange(e.target.value || undefined)} disabled={readOnly}>
        <option value="">{tr("fields.valitse")}</option>
        {options.map((o) => (
          <option key={optValue(o)} value={optValue(o)}>
            {optLabel(o)}
          </option>
        ))}
      </select>
    );
  }

  if (options.length > SEARCH_CHOICE_THRESHOLD || f.ui?.widget === "search") {
    return <ChoiceSearch options={options} chosen={values} labelOf={labelOf} multiple={!!f.multiple} allowOther={!!f.allowOther} label={label} readOnly={readOnly} onPick={(v, free) => (free ? addFree(v) : toggle(v))} onRemove={(v) => set(values.filter((x) => x !== v))} />;
  }

  const custom = values.filter((v) => !options.some((o) => optValue(o) === v));
  return (
    <>
      <Options options={options} label={label} disabled={readOnly} selected={(v) => values.includes(v)} onPick={toggle}>
        {custom.map((c) => (
          <button type="button" key={"custom:" + c} className={cls(true)} aria-pressed disabled={readOnly} onClick={() => set(values.filter((x) => x !== c))} title={tr("fields.poista2")}>
            {c}
          </button>
        ))}
        {f.allowOther && !readOnly && (
          <button type="button" className={cls(otherOpen)} aria-expanded={otherOpen} onClick={() => setOtherOpen((o) => !o)}>{tr("fields.muu")}</button>
        )}
      </Options>
      {f.allowOther && otherOpen && !readOnly && (
        <OtherInput
          label={label}
          onAdd={(t) => {
            addFree(t);
            if (!f.multiple) setOtherOpen(false);
          }}
          onClose={() => setOtherOpen(false)}
        />
      )}
    </>
  );
}

// ---- Numero ----

const outside = (n: number, r: [number, number]) => n < r[0] || n > r[1];

function rangeWarning(f: { range?: Field["range"]; unit?: string; pair?: boolean }, v: unknown): string {
  if (!f.range || !has(v)) return "";
  const unit = f.unit ? ` ${f.unit}` : "";
  if (f.pair) {
    const ranges = f.range as [[number, number], [number, number]];
    const parts = Array.isArray(v) ? v : [];
    const bad = ranges.some((r, i) => has(parts[i]) && !Number.isNaN(toNumber(parts[i])) && outside(toNumber(parts[i]), r));
    return bad ? tr("fields.tarkistaArvoOdotettu", { range: ranges.map((r) => `${r[0]}–${r[1]}`).join(" / "), unit: unit }) : "";
  }
  const r = f.range as [number, number];
  const n = toNumber(v);
  return !Number.isNaN(n) && outside(n, r) ? tr("fields.tarkistaArvoOdotettu2", { min: r[0], max: r[1], unit: unit }) : "";
}

const normalizeNumber = (x: unknown): unknown => {
  if (typeof x !== "string" || !x.trim()) return x === "" ? undefined : x;
  const n = toNumber(x);
  return Number.isNaN(n) ? x : n;
};

function NumberInput({ field, value, onChange, readOnly, label }: { field: Field | Column; value: unknown; onChange(v: unknown): void; readOnly?: boolean; label: string }) {
  const f = field as Field;
  const pair = "pair" in field && field.pair;
  const warn = rangeWarning(f, value);
  const part = (i: number) => (Array.isArray(value) ? value[i] : undefined);
  const set = (i: number, raw: string) => {
    const p = [...(Array.isArray(value) ? value : [])];
    p[i] = raw;
    onChange(p.some((x) => has(x)) ? p : undefined);
  };
  const blur = () => onChange(pair ? (Array.isArray(value) ? value.map(normalizeNumber) : value) : normalizeNumber(value));
  return (
    <div className="num">
      <div className="num-row">
        {pair ? (
          <>
            <input className="input num-in" inputMode="decimal" aria-label={tr("fields.ylempi", { label: label })} value={String(part(0) ?? "")} readOnly={readOnly} onChange={(e) => set(0, e.target.value)} onBlur={blur} />
            <span>/</span>
            <input className="input num-in" inputMode="decimal" aria-label={tr("fields.alempi", { label: label })} value={String(part(1) ?? "")} readOnly={readOnly} onChange={(e) => set(1, e.target.value)} onBlur={blur} />
          </>
        ) : (
          <input className="input num-in" inputMode="decimal" aria-label={label} value={String(value ?? "")} readOnly={readOnly} onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.value)} onBlur={blur} />
        )}
        {f.unit && <span className="unit">{f.unit}</span>}
      </div>
      {warn && <p className="range-warn">{warn}</p>}
    </div>
  );
}

// ---- Vaihtoehtolähde (KEN-10, NOP-14) ----

export interface SourceItem {
  code: string;
  label: string;
  search?: string[];
  deprecated?: boolean;
  data?: Record<string, string>;
}

/** Lähteen käytettävät kohteet (vanhentuneet piilotetaan); undefined, jos lähdettä ei ole laitteella. */
export function sourceItems(lib: TemplateLibrary | null, ref: string | undefined): SourceItem[] | undefined {
  const src = ref ? lib?.find("source", ref) : undefined;
  if (!src) return undefined;
  return ((src.data as { items?: SourceItem[] } | undefined)?.items ?? []).filter((i) => !i.deprecated);
}

/** Haku koodista, nimestä ja hakusanoista: täsmälliset koodit ja alkuosumat ensin (NOP-14). */
export function searchSource(items: SourceItem[], query: string, limit = 30): SourceItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const hits: { i: SourceItem; rank: number }[] = [];
  for (const i of items) {
    const code = i.code.toLowerCase();
    const label = i.label.toLowerCase();
    let rank = -1;
    if (code === q) rank = 0;
    else if (code.startsWith(q)) rank = 1;
    else if (label.startsWith(q)) rank = 2;
    else if (label.includes(q) || (i.search ?? []).some((s) => s.toLowerCase().includes(q))) rank = 3;
    else if (tokens.length > 1) {
      // useampi hakusana: kaikkien pitää löytyä koodista, nimestä tai hakusanoista (missä tahansa järjestyksessä)
      const hay = `${code} ${label} ${(i.search ?? []).join(" ").toLowerCase()}`;
      if (tokens.every((t) => hay.includes(t))) rank = 4;
    }
    if (rank >= 0) hits.push({ i, rank });
  }
  return hits.sort((a, b) => a.rank - b.rank).slice(0, limit).map((h) => h.i);
}

/** Lookup-täyttö (table.lookup.fill): sarakkeen arvo kohteen koodista, nimestä tai data-tiedosta. */
export function rowFromSource(item: SourceItem, fill: Record<string, string>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [col, from] of Object.entries(fill)) {
    const v = from === "code" ? item.code : from === "label" ? item.label : item.data?.[from.slice(5)];
    if (v !== undefined && v !== "") row[col] = v;
  }
  return row;
}

/** Haku vaihtoehtolähteestä toistuvan taulukon riviksi (esim. ICD-10-diagnoosi, lääkevalmiste). */
function LookupSearch({ field, ctx, onPick }: { field: Field; ctx: FieldCtx; onPick(row: Record<string, unknown>): void }) {
  const [q, setQ] = useState("");
  const lookup = field.lookup!;
  const items = useMemo(() => sourceItems(ctx.library, lookup.source), [ctx.library, lookup.source]);
  const hits = useMemo(() => (items ? searchSource(items, q) : []), [items, q]);
  if (!items) return <p className="hint">{tr("fields.vaihtoehtolahdetta")}{lookup.source}{tr("fields.eiOleLaitteella")}</p>;
  const label = lookup.label ?? tr("fields.haeKoodillaTaiNimella");
  return (
    <div className="source lookup">
      <input className="input" type="search" aria-label={label} placeholder={label} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      {hits.map((i) => (
        <button
          type="button"
          className="btn btn-ghost btn-sm result"
          key={i.code}
          onClick={() => {
            onPick(rowFromSource(i, lookup.fill));
            setQ("");
          }}
        >
          {i.label} <span className="hint">{i.data?.vaikuttava_aine ?? i.code}</span>
        </button>
      ))}
      {q.trim() && !hits.length && <p className="hint">{tr("fields.eiHakutuloksiaVoitLisata")}</p>}
    </div>
  );
}

function SourceChoice({ field, value, onChange, ctx }: Pick<Props, "field" | "value" | "onChange" | "ctx">) {
  const [q, setQ] = useState("");
  const items = useMemo(() => sourceItems(ctx.library, field.optionsSource), [ctx.library, field.optionsSource]);
  const hits = useMemo(() => (items ? searchSource(items, q) : []), [items, q]);
  const chosen = (Array.isArray(value) ? value : value ? [value] : []) as { code: string; label: string }[];
  const set = (c: { code: string; label: string }[]) => onChange(field.multiple ? (c.length ? c : undefined) : c[0]);
  return (
    <div className="source">
      {chosen.map((c) => (
        <span className="tag tag-accent chip" key={c.code}>
          {c.label} ({c.code})
          <button type="button" className="chip-x" aria-label={tr("fields.poista3", { label: c.label })} onClick={() => set(chosen.filter((x) => x.code !== c.code))}>
            ×
          </button>
        </span>
      ))}
      {!items ? (
        <p className="hint">{tr("fields.vaihtoehtolahdetta")}{field.optionsSource}{tr("fields.eiOleLaitteella")}</p>
      ) : (
        <>
          <input className="input" type="search" aria-label={tr("fields.haeKoodillaTaiNimella")} placeholder={tr("fields.haeKoodillaTaiNimella")} value={q} onChange={(e) => setQ(e.target.value)} />
          {hits.map((i) => (
            <button type="button" className="btn btn-ghost btn-sm result" key={i.code} onClick={() => (set(field.multiple ? [...chosen, i] : [i]), setQ(""))}>
              {i.label} <span className="hint">{i.code}</span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}

// ---- Teksti ----

function TextInput({ field, value, onChange, ctx }: Pick<Props, "field" | "value" | "onChange" | "ctx">) {
  const v = typeof value === "string" ? value : "";
  const snippets = (field.snippets ?? []).map((s) => fillParams(s, ctx.params)).filter(Boolean);
  return (
    <div className="text-field">
      {field.multiline ? <textarea className="input textarea" aria-label={field.label} value={v} onChange={(e) => onChange(e.target.value || undefined)} /> : <input className="input" aria-label={field.label} value={v} onChange={(e) => onChange(e.target.value || undefined)} />}
      {looksLikeHetu(v) && (
        <p className="warn-box" role="alert">
          {HETU_WARNING}
        </p>
      )}
      {snippets.length > 0 && (
        <div className="snippets">
          {snippets.map((s) => (
            <button type="button" className="btn btn-ghost btn-sm snippet outline" key={s} onClick={() => onChange(field.multiline && v ? `${v.replace(/\s+$/, "")} ${s}` : s)}>
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Taulukko ----

function cellOptions(col: Column, row?: Row): Option[] {
  return row?.cells?.[col.id]?.options ?? row?.options ?? col.options ?? [];
}

function CellInput({ col, row, value, onChange }: { col: Column; row?: Row; value: unknown; onChange(v: unknown): void }) {
  const label = col.label + (col.unit ? ` (${col.unit})` : "");
  if (col.answer === "choice") return <Options options={cellOptions(col, row)} selected={(v) => value === v} onPick={(v) => onChange(value === v ? undefined : v)} label={col.label} />;
  if (col.answer === "yes_no")
    return (
      <Options
        options={[{ value: "yes", label: tr("fields.kylla") }, { value: "no", label: tr("fields.ei") }]}
        selected={(v) => value === v}
        onPick={(v) => onChange(value === v ? undefined : v)}
        label={col.label}
      />
    );
  if (col.answer === "number") return <NumberInput field={col} value={value} onChange={onChange} label={label} />;
  return <input className="input" aria-label={label} value={String(value ?? "")} onChange={(e) => onChange(e.target.value || undefined)} />;
}

function FixedTable({ field, value, onChange }: Pick<Props, "field" | "value" | "onChange">) {
  const t = (value && typeof value === "object" ? value : {}) as Record<string, Record<string, unknown>>;
  const columns = field.columns ?? [];
  const groups = field.columnGroups ?? [{ label: "", columns: columns.map((c) => c.id) }];
  const set = (rid: string, cid: string, v: unknown) => {
    const row = { ...(t[rid] ?? {}), [cid]: v };
    onChange({ ...t, [rid]: row });
  };
  return (
    <div className="fixed-table">
      {(field.rows ?? []).map((r) => (
        <div className="ft-row" key={r.id}>
          <div className="ft-label">{r.label}</div>
          {groups.map((g) => {
            const cols = g.columns.map((id) => columns.find((c) => c.id === id)).filter((c): c is Column => !!c && !r.cells?.[c.id]?.disabled); // soveltumattomat solut piilotetaan
            if (!cols.length) return null;
            return (
              <div className="ft-group" key={g.label + g.columns.join()}>
                {g.label && <div className="kicker">{g.label}</div>}
                {cols.map((c) => (
                  <div className="ft-cell" key={c.id}>
                    <span className="ft-col">{c.label}</span>
                    <CellInput col={c} row={r} value={t[r.id]?.[c.id]} onChange={(v) => set(r.id, c.id, v)} />
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function RepeatTable({ field, value, onChange, ctx }: Pick<Props, "field" | "value" | "onChange" | "ctx">) {
  const rows = (Array.isArray(value) ? value : []) as Record<string, unknown>[];
  const columns = field.columns ?? [];
  const first = columns[0]?.id ?? "";
  const setRow = (i: number, cid: string, v: unknown) => onChange(rows.map((r, j) => (j === i ? { ...r, [cid]: v } : r)));
  const suggestions = (field.suggestions ?? []).filter((s) => !rows.some((r) => first && r[first] !== undefined && r[first] === s.cells?.[first]?.default));
  return (
    <div className="repeat-table">
      {field.lookup && <LookupSearch field={field} ctx={ctx} onPick={(row) => onChange([...rows, row])} />}
      {rows.map((row, i) => (
        <div className="card-row" key={i}>
          <div className="card-head">
            <strong>{String(row[first] ?? "") || `${field.label ?? tr("fields.rivi")} ${i + 1}`}</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(rows.filter((_, j) => j !== i))}>{tr("fields.poista2")}</button>
          </div>
          <div className="cell-grid">
            {columns.map((c) => (
              <div className="cell" key={c.id}>
                <span className="ft-col">{c.label + (c.unit ? ` (${c.unit})` : "")}</span>
                <CellInput col={c} value={row[c.id]} onChange={(v) => setRow(i, c.id, v)} />
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="snippets">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange([...rows, {}])}>
          + {field.addLabel ?? tr("fields.lisaaRivi")}
        </button>
        {suggestions.map((s) => (
          <button type="button" className="btn btn-ghost btn-sm snippet outline" key={s.id} onClick={() => onChange([...rows, rowFromSuggestion(s)])}>
            + {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---- Ryhmä ----

function GroupItem({ field, item, onChange, ctx }: { field: Field; item: Record<string, unknown>; onChange(v: Record<string, unknown>): void; ctx: FieldCtx }) {
  const env = { field: (p: string) => item[p], context: () => undefined, blockState: () => undefined, columnsEqual: () => false };
  return (
    <div className="group-fields">
      {(field.fields ?? []).filter((f) => f.type !== "static" && evalCondition(f.showIf, env)).map((f) => (
        <FieldRow key={f.id} field={f} value={item[f.id]} onChange={(v) => onChange({ ...item, [f.id]: v })} ctx={ctx} />
      ))}
    </div>
  );
}

function Group({ field, value, onChange, ctx }: Pick<Props, "field" | "value" | "onChange" | "ctx">) {
  if (!field.repeat) return <GroupItem field={field} item={(value && typeof value === "object" ? value : {}) as Record<string, unknown>} onChange={onChange} ctx={ctx} />;
  const items = (Array.isArray(value) ? value : []) as Record<string, unknown>[];
  const first = field.fields?.[0]?.id ?? "";
  return (
    <div className="repeat-group">
      {items.map((it, i) => (
        <div className="card-row" key={i}>
          <div className="card-head">
            <strong>{String(it[first] ?? "") || `${field.label ?? tr("fields.kohde")} ${i + 1}`}</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(items.filter((_, j) => j !== i))}>{tr("fields.poista2")}</button>
          </div>
          <GroupItem field={field} item={it} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} ctx={ctx} />
        </div>
      ))}
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange([...items, {}])}>
        + {field.addLabel ?? tr("fields.lisaa")}
      </button>
    </div>
  );
}

// ---- Laskuri ----

export function findCalculator(tpl: ResolvedTemplate, ref: string): Calculator | undefined {
  const m = /^(.+)@(\d+)$/.exec(ref);
  if (!m) return undefined;
  const hits = Object.entries(tpl.calculators ?? {}).filter(([k]) => k.split("@")[0] === m[1] && k.split("@")[1]!.split(".")[0] === m[2]);
  return hits.sort(([a], [b]) => b.localeCompare(a, undefined, { numeric: true }))[0]?.[1];
}

function CalculatorField({ field, value, onChange, ctx }: Pick<Props, "field" | "value" | "onChange" | "ctx">) {
  const calc = field.calculator ? findCalculator(ctx.tpl, field.calculator) : undefined;
  if (!calc) return <p className="hint">{tr("fields.laskuria")}{field.calculator}{tr("fields.eiLoydy")}</p>;
  const manual = ((value as { inputs?: Record<string, unknown> } | undefined)?.inputs ?? {}) as Record<string, unknown>;
  const setInput = (id: string, v: unknown) => {
    const inputs = { ...manual, [id]: v };
    for (const k of Object.keys(inputs)) if (inputs[k] === undefined) delete inputs[k];
    onChange(Object.keys(inputs).length ? { inputs } : undefined);
  };
  const inputs: Record<string, unknown> = { ...manual };
  for (const [id, b] of Object.entries(field.inputs ?? {})) inputs[id] = ctx.resolveValue("live" in b ? b.live : b.copy);
  const result = calculate(calc, inputs);
  return (
    <div className="calc">
      {calc.inputs.map((i) => {
        const bound = field.inputs?.[i.id];
        const live = bound && "live" in bound;
        return (
          <div className="calc-input" key={i.id}>
            <span className="ft-col">{i.label + (i.unit ? ` (${i.unit})` : "")}</span>
            {i.type === "choice" ? (
              <Options options={(i.options ?? []).map((o) => ({ value: o.value ?? o.label, label: o.label }))} selected={(v) => inputs[i.id] === v} onPick={(v) => setInput(i.id, inputs[i.id] === v ? undefined : v)} label={i.label} disabled={!!live} />
            ) : (
              <NumberInput field={{ id: i.id, type: "number", unit: i.unit, range: i.range }} value={inputs[i.id]} onChange={(v) => setInput(i.id, v)} readOnly={!!live} label={i.label} />
            )}
          </div>
        );
      })}
      <p className="calc-result" aria-live="polite">
        {result.status === "ok" ? <strong>{result.valueText}{calc.unit ? ` ${calc.unit}` : ""}{result.interpretation ? ` — ${result.interpretation}` : ""}</strong> : result.status === "missing" ? <span className="hint">{tr("fields.puuttuu")}{result.missing.map((id) => calc.inputs.find((i) => i.id === id)?.label ?? id).join(", ")}</span> : <span className="range-warn">{result.message}</span>}
      </p>
    </div>
  );
}

// ---- Yksi kenttä ----

export function FieldEditor({ field, value, onChange, readOnly, ctx }: Props) {
  const f = field;
  switch (f.type) {
    case "choice":
      if (f.optionsSource) return <SourceChoice field={f} value={value} onChange={onChange} ctx={ctx} />;
      return <ChoiceEditor field={f} value={value} onChange={onChange} readOnly={readOnly} />;
    case "yes_no":
      return (
        <Options
          options={[{ value: "yes", label: tr("fields.kylla") }, { value: "no", label: tr("fields.ei") }, { value: "skipped", label: tr("fields.eiKysytty") }]}
          label={f.label ?? tr("fields.kyllaTaiEi")}
          disabled={readOnly}
          selected={(v) => value === v}
          onPick={(v) => onChange(value === v ? undefined : v)}
        />
      );
    case "number":
      return <NumberInput field={f} value={value} onChange={onChange} readOnly={readOnly} label={f.label ?? tr("fields.luku")} />;
    case "datetime": {
      const date = f.precision === "date";
      return (
        <div className="dt">
          <input className="input" type={date ? "date" : "datetime-local"} aria-label={f.label} value={typeof value === "string" ? value : ""} readOnly={readOnly} onChange={(e) => onChange(e.target.value || undefined)} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange(localIso(new Date(), date ? "date" : "minute"))} disabled={readOnly}>{tr("fields.nyt")}</button>
        </div>
      );
    }
    case "text":
      return <TextInput field={f} value={value} onChange={onChange} ctx={ctx} />;
    case "group":
      return <Group field={f} value={value} onChange={onChange} ctx={ctx} />;
    case "table":
      return f.repeat ? <RepeatTable field={f} value={value} onChange={onChange} ctx={ctx} /> : <FixedTable field={f} value={value} onChange={onChange} />;
    case "calculator":
      return <CalculatorField field={f} value={value} onChange={onChange} ctx={ctx} />;
    case "figure":
      return <FigureField field={f} value={value} onChange={onChange} readOnly={readOnly} />;
    default:
      return null; // static: ei näytetä paneelissa
  }
}

/** Kenttä labelineen. yes_no näyttää labelin ja painikkeet samalla rivillä. */
export function FieldRow({ field, value, onChange, readOnly, ctx }: Props) {
  if (field.type === "static") return null;
  const inline = field.type === "yes_no";
  const label = field.label;
  const live = field.from && "live" in field.from;
  return (
    <div className={"q-field" + (inline ? " inline" : "")} data-field={field.id}>
      {label && <div className="q-label">{label}</div>}
      {field.hint && <div className="hint">{field.hint}</div>}
      <FieldEditor field={field} value={value} onChange={onChange} readOnly={readOnly || !!live} ctx={ctx} />
      {live && <p className="hint">{tr("fields.arvoTuleeToisestaKentasta")}</p>}
    </div>
  );
}
