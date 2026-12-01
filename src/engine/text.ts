// Lausepohjat (luku 7, GEN-01–05): paikkamerkit, suodattimet, valinnaiset osat ja siivous.

import { evalCondition, tagsOfValue, type CondEnv } from "./conditions";
import type { Column, Field, Option, OptionObject, Row, Scalar } from "./types";
import { formatNumber, has, toNumber } from "./util";

// ---- Vaihtoehdot ----

export const optValue = (o: Option): string => (typeof o === "string" ? o : o.value);
export const optLabel = (o: Option): string => (typeof o === "string" ? o : o.label);
export const optionOf = (options: Option[] | undefined, v: unknown): Option | undefined => (options ?? []).find((o) => optValue(o) === v);
export const optText = (o: Option | undefined, v: unknown): string => (!o ? String(v) : typeof o === "string" ? o : (o.text ?? o.label));
const optForms = (o: Option | undefined): OptionObject["forms"] => (o && typeof o !== "string" ? o.forms : undefined);

// ---- Päivämäärät ----

export function formatDateTime(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s);
  if (!m) return s;
  return `${+m[3]!}.${+m[2]!}.${m[1]!}` + (m[4] ? ` klo ${+m[4]}.${m[5]}` : "");
}

// ---- Luettelot ----

export const joinList = (items: string[], word = "ja"): string =>
  items.length < 2 ? (items[0] ?? "") : items.slice(0, -1).join(", ") + " " + word + " " + items[items.length - 1];

// ---- Ympäristö ----

export interface TextEnv {
  /** Kentät, joihin paikallinen nimi viittaa (lohkon kysely tai ryhmän alikentät). */
  fields: Field[];
  /** Näiden kenttien vastaukset kentän tunnisteella. */
  answers: Record<string, unknown>;
  params?: Record<string, Scalar>;
  /** Erikoisnimet: `label`, `skipLabel`, `normaalit`, `poikkeavat`. */
  vars?: Record<string, string>;
  /** Kentän näkyvyys (`showIf`). Piilotettu kenttä on tyhjä. */
  isVisible?: (f: Field) => boolean;
  /** Lohkon ehtoympäristö: ryhmän kohteen kenttien ehdot arvioidaan sen päällä kohteen omilla vastauksilla. */
  condEnv?: CondEnv;
  /** Konteksti ja muualla pohjassa oleva kenttä. */
  external?: (name: string) => { field: Field | undefined; value: unknown } | undefined;
  /** Laskurikentän tulosteksti. */
  calc?: (f: Field, withUnit: boolean) => string;
  /** Taulukon solujen ohitukset (laskurin `target.mode = cell`), avaimena `rivi.sarake`. */
  cellOverrides?: Record<string, Record<string, string>>;
}

// ---- Kentän arvo tekstinä ----

const LIST_WORDS = ["ja", "eikä"];

function choiceText(f: { options?: Option[] }, v: unknown, mods: string[]): string {
  const joiner = mods.find((m) => LIST_WORDS.includes(m)) ?? "ja";
  const formName = mods.find((m) => !LIST_WORDS.includes(m) && !m.startsWith("luku:") && m !== "yksikkö");
  const items = (Array.isArray(v) ? v : [v]).filter(has);
  return joinList(
    items.map((x) => {
      if (typeof x === "object" && x !== null && "label" in x) {
        const src = x as { code?: string; label: string };
        return src.code ? `${src.label} (${src.code})` : src.label; // vaihtoehtolähteen kohde (KEN-10)
      }
      const o = optionOf(f.options, x);
      return (formName && optForms(o)?.[formName]) || optText(o, x);
    }),
    joiner,
  );
}

export function fieldText(f: Field, v: unknown, mods: string[], env: TextEnv): string {
  if (f.type === "calculator") return env.calc ? env.calc(f, mods.includes("yksikkö")) : "";
  if (!has(v)) return "";
  switch (f.type) {
    case "choice":
      return choiceText(f, v, mods);
    case "number": {
      let s: string;
      if (f.pair) {
        if (!Array.isArray(v) || !has(v[0]) || !has(v[1])) return "";
        s = `${formatNumber(v[0])}/${formatNumber(v[1])}`;
      } else s = formatNumber(v, f.decimals);
      const luku = mods.find((m) => m.startsWith("luku:"));
      if (luku) {
        const [, one, many] = luku.split(":");
        return `${s} ${toNumber(v) === 1 ? one : many}`;
      }
      return mods.includes("yksikkö") && f.unit ? `${s} ${f.unit}` : s;
    }
    case "yes_no": {
      const form = mods.find((m) => f.forms?.[m] !== undefined);
      if (form && (v === "yes" || v === "no")) return f.forms![form]!;
      return v === "yes" ? (f.textYes ?? f.label ?? "") : v === "no" ? (f.textNo ?? "ei " + (f.label ?? "").toLowerCase()) : "";
    }
    case "datetime":
      return formatDateTime(v);
    case "group":
      return groupText(f, v, env);
    case "table":
    case "static":
    case "figure":
      return "";
    default:
      return String(v).trim();
  }
}

/** Ehtoympäristö ryhmän kohteelle: kohteen omat kentät luetaan kohteen vastauksista, muu lohkon ympäristöstä. */
export function itemCondEnv(base: CondEnv | undefined, fields: Field[], item: Record<string, unknown>): CondEnv {
  const own = (p: string) => fields.some((x) => x.id === p);
  return {
    field: (p) => (own(p) ? item[p] : base?.field(p)),
    tagsOf: (p) => (own(p) ? tagsOfValue(fields.find((x) => x.id === p)?.options, item[p]) : (base?.tagsOf?.(p) ?? [])),
    context: (n) => base?.context(n),
    blockState: (p) => base?.blockState(p),
    columnsEqual: (a, b) => base?.columnsEqual(a, b) ?? false,
    ...(base?.variant ? { variant: base.variant } : {}),
  };
}

export function groupText(f: Field, v: unknown, env: TextEnv): string {
  const fields = f.fields ?? [];
  const render = (item: Record<string, unknown>, tpl: string | undefined): string => {
    // kentän ehto (showIf) arvioidaan kohteen omilla vastauksilla (esim. oireen tyypin mukaan näkyvät lisäkysymykset)
    const cond = itemCondEnv(env.condEnv, fields, item);
    const isVisible = (x: Field) => (env.isVisible ? env.isVisible({ ...x, showIf: undefined }) : true) && evalCondition(x.showIf, cond);
    const sub: TextEnv = { ...env, fields, answers: item, isVisible };
    if (tpl) return renderTemplate(tpl, sub);
    return fields.map((sf) => fieldText(sf, item[sf.id], [], sub)).filter(Boolean).join(", ");
  };
  if (f.repeat) {
    const items = (Array.isArray(v) ? v : []).filter((it): it is Record<string, unknown> => !!it && typeof it === "object" && Object.values(it).some(has));
    if (f.itemTemplate) return items.map((it) => render(it, f.itemTemplate)).join(" ");
    return items.map((it) => render(it, undefined)).join(". ");
  }
  return v && typeof v === "object" ? render(v as Record<string, unknown>, f.template) : "";
}

// ---- Taulukko ----

export interface TableData {
  head: string[];
  rows: string[][];
}

export function cellText(col: Pick<Column, "answer" | "options" | "decimals" | "unit">, x: unknown): string {
  if (!has(x)) return "";
  if (col.answer === "choice") return optText(optionOf(col.options, x), x);
  if (col.answer === "number") return formatNumber(x, col.decimals) + (col.unit ? " " + col.unit : "");
  if (col.answer === "yes_no") return x === "yes" ? "kyllä" : x === "no" ? "ei" : "";
  return String(x);
}

const columnFor = (c: Column, row: Row | undefined): Column => {
  const cell = row?.cells?.[c.id];
  return { ...c, options: cell?.options ?? row?.options ?? c.options, unit: cell?.unit ?? c.unit, decimals: cell?.decimals ?? c.decimals };
};

/**
 * Rivi on "vain oletusarvoilla täytetty", jos jokainen sen arvo on jonkin ehdotuksen (tai rivin oman solun)
 * oletusarvo. Sellainen rivi ei tee lohkosta täytettyä (tietomalli, Cell.default).
 */
export function isDefaultOnly(row: Record<string, unknown>, candidates: (Row | undefined)[]): boolean {
  const filled = Object.entries(row).filter(([, v]) => has(v));
  if (filled.length === 0) return false;
  return candidates.some((c) => !!c && filled.every(([k, v]) => c.cells?.[k]?.default === v));
}

/** Taulukon tulostettava sisältö: vain täytetyt rivit; soveltumaton solu on —. */
export function tableData(f: Field, v: unknown, overrides?: Record<string, string>): TableData {
  const columns = f.columns ?? [];
  if (f.repeat) {
    const rows = (Array.isArray(v) ? v : []).filter(
      (r): r is Record<string, unknown> => !!r && typeof r === "object" && columns.some((c) => has((r as Record<string, unknown>)[c.id])) && !isDefaultOnly(r as Record<string, unknown>, f.suggestions ?? []),
    );
    return { head: columns.map((c) => c.label), rows: rows.map((r) => columns.map((c) => cellText(c, r[c.id]))) };
  }
  const group = (id: string) => (f.columnGroups ?? []).find((g) => g.columns.includes(id));
  const head = ["", ...columns.map((c) => (group(c.id) ? `${group(c.id)!.label} ${c.label.toLowerCase()}` : c.label))];
  const t = (v && typeof v === "object" ? v : {}) as Record<string, Record<string, unknown>>;
  const rows = (f.rows ?? [])
    .filter((r) => (columns.some((c) => has(t[r.id]?.[c.id]) && !r.cells?.[c.id]?.disabled) && !isDefaultOnly(t[r.id] ?? {}, [r])) || columns.some((c) => overrides?.[`${r.id}.${c.id}`] !== undefined))
    .map((r) => [
      r.label,
      ...columns.map((c) => {
        if (r.cells?.[c.id]?.disabled) return "—";
        const ov = overrides?.[`${r.id}.${c.id}`];
        return ov !== undefined ? ov : cellText(columnFor(c, r), t[r.id]?.[c.id]);
      }),
    ]);
  return { head, rows };
}

/** Taulukko yhtenä tekstinä, kun lohkolla ei ole lausepohjaa. */
export const tableSummary = (d: TableData): string => d.rows.map((r) => r.filter(Boolean).join(" ")).join("; ");

// ---- Paikkamerkit ----

export interface Placeholder {
  raw: string;
  name: string;
  mods: string[];
}

const PLACEHOLDER = /\{([^{}]+)\}/g;

export function parsePlaceholder(inner: string): Placeholder {
  const [name, ...mods] = inner.split("|").map((x) => x.trim());
  return { raw: `{${inner}}`, name: name ?? "", mods };
}

export function placeholders(tpl: string): Placeholder[] {
  return [...tpl.matchAll(PLACEHOLDER)].map((m) => parsePlaceholder(m[1]!));
}

/** Korvaa paikkamerkkien nimet. Suodattimet säilyvät. */
export function rewriteTemplate(tpl: string, mapName: (name: string) => string): string {
  return tpl.replace(PLACEHOLDER, (_m, inner: string) => {
    const [name, ...rest] = inner.split("|");
    return "{" + [mapName((name ?? "").trim()), ...rest].join("|") + "}";
  });
}

export const LIST_PLACEHOLDERS = ["kyllä", "ei", "ohitetut"] as const;
export const SUBFINDING_PLACEHOLDERS = ["normaalit", "poikkeavat"] as const;
export const SPECIAL_PLACEHOLDERS = ["label", "skipLabel", "value", "interpretation", ...LIST_PLACEHOLDERS, ...SUBFINDING_PLACEHOLDERS] as const;

function resolveName(name: string, mods: string[], env: TextEnv): string {
  if (env.vars && name in env.vars) return env.vars[name]!;
  if ((LIST_PLACEHOLDERS as readonly string[]).includes(name)) {
    const want = { kyllä: "yes", ei: "no", ohitetut: "skipped" }[name]!;
    const form = mods.find((m) => !LIST_WORDS.includes(m));
    const parts = env.fields
      .filter((f) => f.type === "yes_no" && env.answers[f.id] === want && (!env.isVisible || env.isVisible(f)))
      .map((f) => {
        const base = (form && f.forms?.[form]) || (f.forms?.part && mods.includes("part") ? f.forms.part : (f.label ?? "").toLowerCase());
        // kyllä-vastauksen tarkenne sulkuihin: "ripulia (5 kertaa päivässä)"
        const d = want === "yes" && f.detail ? env.fields.find((x) => x.id === f.detail) : undefined;
        const note = d && (!env.isVisible || env.isVisible(d)) ? String(env.answers[d.id] ?? "").trim() : "";
        return note ? `${base} (${note})` : base;
      });
    return joinList(parts, mods.find((m) => LIST_WORDS.includes(m)) ?? "ja");
  }
  if (name.startsWith("params.")) return String(env.params?.[name.slice(7)] ?? "");
  const [head, ...rest] = name.split(".");
  const local = env.fields.find((x) => x.id === head);
  if (local) {
    if (env.isVisible && !env.isVisible(local)) return "";
    if (rest.length === 2 && local.type === "table") {
      // taulukko.rivi.sarake: yksittäinen solu
      const [rowId, colId] = rest as [string, string];
      const row = local.rows?.find((r) => r.id === rowId);
      const col = local.columns?.find((c) => c.id === colId);
      if (!row || !col || row.cells?.[colId]?.disabled) return "";
      const ov = env.cellOverrides?.[local.id]?.[`${rowId}.${colId}`];
      if (ov !== undefined) return ov;
      const t = env.answers[local.id] as Record<string, Record<string, unknown>> | undefined;
      return cellText(columnFor(col, row), t?.[rowId]?.[colId]);
    }
    if (rest.length) return "";
    return fieldText(local, env.answers[local.id], mods, env);
  }
  const ext = env.external?.(name);
  if (ext?.field) return fieldText(ext.field, ext.value, mods, env);
  if (ext) return has(ext.value) ? (typeof ext.value === "number" ? formatNumber(ext.value) : String(ext.value)) : "";
  return "";
}

/** Täyttää paikkamerkit. `empty` on tosi, jos jokin paikkamerkki jäi tyhjäksi. */
function fill(s: string, env: TextEnv): { out: string; empty: boolean } {
  let empty = false;
  const out = s.replace(PLACEHOLDER, (_m, inner: string) => {
    const { name, mods } = parsePlaceholder(inner);
    const v = resolveName(name, mods, env);
    if (!v) empty = true;
    return v;
  });
  return { out, empty };
}

// ---- Siivous (GEN-04) ----

// Lyhenteet, joiden jälkeen virke ei pääty. Lyhyitä yksikköjä (mm, cm) ei listata,
// koska ne päättävät usein virkkeen ("Koko 5 mm. Muuta ei.").
const ABBREVIATIONS = ["esim", "jne", "ym", "yms", "ts", "ns", "vrt", "ks", "tms"];

export function cleanText(input: string): string {
  let t = input.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\(\s*\)/g, "");
  let prev: string;
  do {
    prev = t;
    t = t
      .replace(/\s+([.,:;!?])/g, "$1")
      .replace(/,\s*\./g, ".")
      .replace(/\.\s*\.(?!\.)/g, ".")
      .replace(/([,;:])\s*\1+/g, "$1")
      .replace(/,\s*([;:])/g, "$1");
  } while (prev !== t);
  t = t.replace(/^[\s.,;:]+/, "").trim();
  const abbr = new RegExp(`(?:^|[^\\p{L}])(?:${ABBREVIATIONS.join("|")})$`, "iu");
  let out = "";
  let capitalizeNext = true;
  const parts = t.split(/(?<=[.!?])(\s+)/);
  for (const part of parts) {
    if (/^\s+$/.test(part)) {
      out += part;
      continue;
    }
    out += capitalizeNext ? part.replace(/^[a-zåäö]/, (c) => c.toUpperCase()) : part;
    // seuraava virke alkaa isolla, ellei tämä pääty lyhenteeseen tai numeroon ("1. kerros")
    capitalizeNext = !(abbr.test(part.replace(/[.!?]$/, "")) && part.endsWith(".")) && !/\d\.$/.test(part);
  }
  return out;
}

/** Täyttää lausepohjan: `[ … ]` jää pois, jos jokin sen paikkamerkeistä on tyhjä. */
export function renderTemplate(tpl: string, env: TextEnv): string {
  const withOptional = tpl.replace(/\[([^[\]]*)\]/g, (_m, inner: string) => {
    const r = fill(inner, env);
    return r.empty ? "" : r.out;
  });
  return cleanText(fill(withOptional, env).out);
}

// ---- Staattinen tarkistus (kokoajan tarkistus 8) ----

export interface PlaceholderContext {
  fields: Field[];
  /** Pohjassa määritellyt kontekstinimet. */
  contextNames: Set<string>;
  /** Selvittää pohjan juuresta alkavan polun kentäksi (tai kertoo, ettei sitä ole). */
  lookupField?: (path: string) => Field | undefined;
  hasSubfindings?: boolean;
  /** Laskurin lausepohjassa sallitaan lisäksi `value`, `interpretation`, `unit` ja syötteiden tunnisteet. */
  extraNames?: string[];
}

/** Palauttaa virheilmoitukset yhdelle paikkamerkille. */
export function placeholderIssues(ph: Placeholder, ctx: PlaceholderContext): string[] {
  const issues: string[] = [];
  const { name, mods } = ph;
  const label = ph.raw;
  const known = (allowed: (m: string) => boolean) => {
    for (const m of mods) if (!allowed(m)) issues.push(`${label}: suodatin "${m}" ei sovi tähän`);
  };

  if (ctx.extraNames?.includes(name)) return issues;
  if (name === "label" || name === "skipLabel") {
    known(() => false);
    return issues;
  }
  if ((LIST_PLACEHOLDERS as readonly string[]).includes(name)) {
    if (!ctx.fields.some((f) => f.type === "yes_no")) issues.push(`${label}: lohkon kyselyssä ei ole kyllä/ei-kysymyksiä`);
    const forms = new Set(ctx.fields.flatMap((f) => Object.keys(f.forms ?? {})));
    known((m) => LIST_WORDS.includes(m) || m === "part" || forms.has(m));
    return issues;
  }
  if ((SUBFINDING_PLACEHOLDERS as readonly string[]).includes(name)) {
    if (!ctx.hasSubfindings) issues.push(`${label}: lohkolla ei ole alalöydöksiä`);
    known(() => false);
    return issues;
  }
  if (name.startsWith("params.")) {
    known(() => false);
    return issues;
  }

  const [head, ...rest] = name.split(".");
  let field = ctx.fields.find((f) => f.id === head);
  if (field && rest.length) {
    if (field.type === "table" && rest.length === 2) {
      const row = field.rows?.find((r) => r.id === rest[0]);
      const col = field.columns?.find((c) => c.id === rest[1]);
      if (!row || !col) issues.push(`${label}: taulukossa ${field.id} ei ole solua ${rest.join(".")}`);
      else if (row.cells?.[col.id]?.disabled) issues.push(`${label}: solu ${rest.join(".")} on poissa käytöstä (disabled)`); // tarkistus 14
      known(() => false);
      return issues;
    }
    issues.push(`${label}: kenttä ${head} ei sisällä polkua ${rest.join(".")}`);
    return issues;
  }
  if (!field) {
    if (ctx.contextNames.has(name)) {
      known(() => true); // suodattimet tarkistetaan lähdekenttää vasten ajossa
      return issues;
    }
    field = ctx.lookupField?.(name);
    if (!field) {
      issues.push(`${label}: paikkamerkki ei ratkea (ei kenttää, kontekstia tai polkua "${name}")`);
      return issues;
    }
  }

  switch (field.type) {
    case "choice": {
      const forms = new Set((field.options ?? []).flatMap((o) => Object.keys(optForms(o) ?? {})));
      known((m) => (LIST_WORDS.includes(m) ? !!field!.multiple : m === "part" || forms.has(m)));
      break;
    }
    case "number":
      known((m) => m === "yksikkö" || /^luku:[^:]+:[^:]+$/.test(m));
      if (mods.includes("yksikkö") && !field.unit) issues.push(`${label}: kentällä ${field.id} ei ole yksikköä`);
      break;
    case "calculator":
      known((m) => m === "yksikkö");
      break;
    case "group":
      known((m) => LIST_WORDS.includes(m));
      break;
    default:
      known(() => false);
  }
  return issues;
}
