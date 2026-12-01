// Lomakkeen arviointi: kootusta pohjasta ja kertomuksen tilasta lasketaan näkymä.
//  - ehdot ja säännöt (KEN-14–17), näkyvyys: käsin piilotus > ehto > sääntö
//  - lohkon tila (KEN-11–13): puuttuva, täytetty, normaali, poikkeava, ohitettu
//  - tekstin muodostus (luku 7): oma alku + muodostettu osa + oma loppu, muokattu ja vanhentunut
//  - laskurit (luku 8), mukaan lukien tuloksen sijoitus toiseen lohkoon (LAS-08)
//
// Moduuli on puhdas: ei DOM-, React- eikä IndexedDB-riippuvuuksia.

import { calculate, resultText, type CalcResult } from "./calculator";
import { evalCondition, tagsOfValue, type CondEnv } from "./conditions";
import { allFields, locate, walkSections } from "./paths";
import { cleanText, renderTemplate, tableData, tableSummary, fieldText, type TableData, type TextEnv } from "./text";
import { strokesOf } from "../figures/figures";
import type { Block, BlockRecord, BlockStateName, Calculator, Condition, Field, FigureId, RecordState, ResolvedSection, ResolvedTemplate, Rule, Scalar, Subfinding, Variant } from "./types";
import { has, parentPath, stripIndex } from "./util";

export type DisplayState = "missing" | "filled" | "normal" | "abnormal" | "skipped" | "static";
export type HiddenBy = "manual" | "rule" | "condition" | "section" | "variant";
export type TextState = "synced" | "edited" | "stale";

export interface SubfindingView {
  id: string;
  label: string;
  hint?: string;
  snippets?: string[];
  /** Kun alalöydös on normaali: sen normaaliteksti lausepohjana täytettynä. */
  normalText: string;
  state: "normal" | "abnormal";
  /** Käsin kirjoitettu poikkeava teksti. */
  text: string;
}

/** Lohkon piirretty kuva (KEN-20). */
export interface BlockFigure {
  fieldId: string;
  label?: string;
  figure: FigureId;
  strokes: number[][];
}

export interface BlockView {
  path: string;
  sectionPath: string;
  block: Block;
  section: ResolvedSection;
  state: DisplayState;
  /** Miksi lohko ei ole näkyvissä; undefined, jos se on näkyvissä. */
  hidden?: HiddenBy;
  /** Sääntö, joka on lisännyt lohkon. */
  addedByRule?: string;
  /** Käsin tehty valinta on ohittanut säännön (KEN-14). */
  overridesRule: boolean;
  /** Lopullinen teksti: täytetylle lohkolle teksti, ohitetulle ohitusteksti. */
  text: string;
  /** Muodostettu osa vastauksista. */
  generated: string;
  prefix: string;
  suffix: string;
  textState: TextState;
  /** Taulukkona esitettävä sisältö (output.style = table). */
  table?: TableData;
  /** Valittu esitystapa (output.style tai ehdon valitsema variantti). */
  outputStyle: "text" | "table" | "value";
  finding?: "normal" | "abnormal";
  /** Löydöksen normaaliteksti täytettynä. */
  normalText?: string;
  subfindings?: SubfindingView[];
  skipLabel: string;
  skipText: string;
  skipReason?: string;
  /** Lohko on ohitettu osion tai ylemmän tason ohituksen vuoksi (KEN-12). */
  skippedBySection: boolean;
  /** Kyselyn kentät, jotka ehto piilottaa. */
  hiddenFields: string[];
  calculators: Record<string, { result: CalcResult; text: string; title: string }>;
  /** Käsitelty lohko on merkitty tarkistettavaksi: lasketaan puuttuvaksi ja jätetään pois PDF:stä, kunnes se merkitään tarkistetuksi. */
  review: boolean;
  /** Tulostuuko lohko PDF:ään omana merkintänään (näkyvä, ei puuttuva, ei osion ohittama). */
  printable: boolean;
  /** Onko lohkolla kysely, alalöydöksiä tai taulukko (Kysely- tai Taulukko-painike). */
  hasQuery: boolean;
  /** Kuvat, joihin on piirretty jotakin; tulostuvat PDF:ään tekstin jälkeen. */
  figures: BlockFigure[];
}

export interface SectionView {
  path: string;
  /** Osion variantit ja aktiivinen variantti (käyttäjän valinta, sääntö tai oletus). */
  variants?: Variant[];
  variant?: string;
  /** Aktiivinen variantti on säännön asettama, ei käyttäjän valitsema. */
  variantByRule: boolean;
  section: ResolvedSection;
  parentPath: string;
  /** Ylimmän tason osion nimi. */
  top: string;
  depth: number;
  hidden?: HiddenBy;
  addedByRule?: string;
  overridesRule: boolean;
  highlighted: boolean;
  skipped: boolean;
  skipText: string;
  skipReason?: string;
  skipLabel: string;
  blocks: BlockView[];
  children: SectionView[];
  /** Tämän osion omat lohkot. */
  counts: { missing: number; hiddenManual: number; hiddenOther: number; total: number };
  /** Osio alaosioineen. */
  totals: { missing: number; hiddenManual: number; hiddenOther: number; total: number };
}

export interface Evaluation {
  template: ResolvedTemplate;
  context: Record<string, unknown>;
  activeRules: string[];
  /** Ylimmän tason osiot. */
  sections: SectionView[];
  /** Kaikki osiot esijärjestyksessä (PDF-järjestys ja editorin järjestys). */
  flat: SectionView[];
  section(path: string): SectionView | undefined;
  block(path: string): BlockView | undefined;
  /** Puuttuvat, näkyvät ja ohittamattomat lohkot (NOP-11). */
  missing: BlockView[];
  /** Säännön suosittelemat osiot (KEN-17). */
  highlights: string[];
  groupOf(topSection: string): string;
  /** Kentän vastaus (live-viittaukset huomioiden). */
  value(path: string): unknown;
}

/** Yhdistää oman alun, muodostetun osan ja oman lopun (GEN-06). */
export function combineText(prefix: string, generated: string, suffix: string): string {
  let out = "";
  for (const p of [prefix, generated, suffix]) {
    if (!p) continue;
    out += out && !/\s$/.test(out) && !/^\s/.test(p) ? " " + p : p;
  }
  return out.trim();
}

/** Onko kenttään vastattu. Laskurit ja staattiset kentät eivät ole vastauksia. */
function answered(f: Field, v: unknown): boolean {
  if (f.type === "static" || f.type === "calculator") return false;
  if (f.type === "figure") return strokesOf(v).length > 0;
  if (Array.isArray(v)) return v.some((x) => (x && typeof x === "object" ? Object.values(x).some(has) : has(x)));
  if (v && typeof v === "object") return Object.values(v).some((x) => (x && typeof x === "object" ? Object.values(x).some(has) : has(x)));
  return has(v);
}

const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

interface Content {
  generated: string;
  style: "text" | "table" | "value";
  table?: TableData;
  isStatic: boolean;
  normalText?: string;
  subfindings?: SubfindingView[];
  hiddenFields: string[];
  calculators: BlockView["calculators"];
}

interface Located {
  block: Block;
  section: ResolvedSection;
  sectionPath: string;
}

export function evaluate(template: ResolvedTemplate, record: RecordState): Evaluation {
  return new Evaluator(template, record).run();
}

class Evaluator {
  private secs = new Map<string, { section: ResolvedSection; parent: string; top: string; depth: number }>();
  private blocks = new Map<string, Located>();
  private fieldMap = new Map<string, { field: Field; block: Block; blockPath: string }>();
  private ruleBlocks = new Map<string, string>();
  private calcTargets = new Map<string, { fieldPath: string; field: Field }[]>();
  private rules: Rule[];
  private calcs = new Map<string, Calculator>();
  private active = new Set<string>();
  private ruleShow = new Set<string>();
  private ruleHide = new Set<string>();
  private ruleHighlight = new Set<string>();
  private ruleVariant = new Map<string, string>();

  private visMemo = new Map<string, HiddenBy | undefined>();
  private visiting = new Set<string>();
  private contentMemo = new Map<string, Content>();
  private contentVisiting = new Set<string>();
  private calcMemo = new Map<string, { result: CalcResult; text: (withUnit: boolean) => string; title: string } | undefined>();
  private valueVisiting = new Set<string>();

  constructor(
    private tpl: ResolvedTemplate,
    private rec: RecordState,
  ) {
    this.rules = (tpl.rules ?? []).map((r, i) => ({ ...r, id: r.id ?? `rule_${i + 1}` }));
    for (const [key, c] of Object.entries(tpl.calculators ?? {})) this.calcs.set(key, c);
    walkSections(tpl.sections, (section, path, parent) => {
      const parentP = parentPath(path);
      const top = path.split(".")[0]!;
      this.secs.set(path, { section, parent: parentP, top, depth: path.split(".").length - 1 });
      void parent;
      for (const block of section.blocks ?? []) {
        const bp = `${path}.${block.id}`;
        this.blocks.set(bp, { block, section, sectionPath: path });
        for (const f of block.query ?? []) {
          this.fieldMap.set(`${bp}.${f.id}`, { field: f, block, blockPath: bp });
        }
      }
    });
    for (const [bp, { block }] of this.blocks) {
      for (const f of block.query ?? []) {
        if (f.type !== "calculator" || !f.target || f.target.mode === "self") continue;
        const target = f.target.block ? f.target.block : bp;
        const list = this.calcTargets.get(target) ?? [];
        list.push({ fieldPath: `${bp}.${f.id}`, field: f });
        this.calcTargets.set(target, list);
      }
    }
    for (const r of this.rules) {
      for (const a of r.then) {
        if (!("addBlock" in a)) continue;
        const pos = locate(tpl.sections, (a.after ?? a.before)!);
        if (pos?.kind === "block") this.ruleBlocks.set(`${pos.sectionPath}.${a.addBlock.id}`, r.id!);
      }
    }
  }

  // ---- Vastaukset ----

  /**
   * Kentän vastaus polulla. Taulukon rivi/sarake/solu -polut kaivetaan taulukon vastauksesta, ja toistuvan ryhmän
   * kohteeseen viitataan järjestysnumerolla (`oire[2].kesto`, alkaen nollasta: [0] on ensimmäinen kohde, MAL-03).
   */
  value(path: string): unknown {
    // `ryhmä[].kenttä`: kaikkien kohteiden arvot taulukkona (tyhjät pois), esim. ehtoon `includes`.
    const all = path.indexOf("[]");
    if (all >= 0) {
      const items = this.value(path.slice(0, all));
      const rest = path.slice(all + 2).split(".").filter(Boolean);
      if (!Array.isArray(items)) return [];
      return items.map((it) => rest.reduce<unknown>((acc, p) => (acc && typeof acc === "object" && !Array.isArray(acc) ? (acc as Record<string, unknown>)[p] : undefined), it)).filter(has);
    }
    const parts = path.split(".").map((seg) => {
      const m = /^([^[]*)((?:\[\d+\])*)$/.exec(seg);
      return { name: m ? m[1]! : seg, idx: m ? [...m[2]!.matchAll(/\[(\d+)\]/g)].map((x) => Number(x[1])) : [] };
    });
    const names = parts.map((p) => p.name);
    const pick = (v: unknown, idx: number[]) => idx.reduce<unknown>((acc, i) => (Array.isArray(acc) ? acc[i] : undefined), v);
    const direct = this.fieldMap.get(names.join("."));
    if (direct) return pick(this.fieldValue(names.join("."), direct.field), parts[parts.length - 1]!.idx);
    for (let n = names.length - 1; n >= 2; n--) {
      const base = names.slice(0, n).join(".");
      const hit = this.fieldMap.get(base);
      if (!hit) continue;
      let v: unknown = pick(this.fieldValue(base, hit.field), parts[n - 1]!.idx);
      for (const p of parts.slice(n)) {
        v = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>)[p.name] : undefined;
        v = pick(v, p.idx);
      }
      return v;
    }
    return undefined;
  }

  private fieldValue(path: string, f: Field): unknown {
    if (f.from && "live" in f.from) {
      if (this.valueVisiting.has(path)) return undefined;
      this.valueVisiting.add(path);
      try {
        const info = this.fieldMap.get(path)!;
        return this.value(this.resolveLocal(f.from.live, info.blockPath, info.block));
      } finally {
        this.valueVisiting.delete(path);
      }
    }
    return this.rec.answers[path];
  }

  /** Lohkon sisäinen viittaus (kentän tunniste) → pohjan polku; muu viittaus on jo pohjan juuresta. */
  private resolveLocal(ref: string, blockPath: string, block: Block | undefined): string {
    const head = stripIndex(ref).split(".")[0];
    return block && allFields(block.query).some((f) => f.id === head) ? `${blockPath}.${ref}` : ref;
  }

  private contextValue(name: string): unknown {
    const p = this.tpl.context?.[name];
    return p ? this.value(p) : undefined;
  }

  // ---- Ehtojen ympäristö ----

  private condEnv(opts: { block?: Block; blockPath?: string; withRules: boolean }): CondEnv {
    const { block, blockPath, withRules } = opts;
    const column = (ref: string) => {
      const full = this.resolveLocal(stripIndex(ref), blockPath ?? "", block);
      const i = full.lastIndexOf(".");
      return { table: full.slice(0, i), col: full.slice(i + 1) };
    };
    const sectionPath = blockPath ? this.blocks.get(blockPath)?.sectionPath : undefined;
    return {
      variant: () => (sectionPath ? this.variantOf(sectionPath, withRules) : undefined),
      field: (p) => this.value(this.resolveLocal(p, blockPath ?? "", block)),
      tagsOf: (p) => {
        const full = this.resolveLocal(p, blockPath ?? "", block);
        const info = this.fieldMap.get(stripIndex(full));
        return info ? tagsOfValue(info.field.options, this.value(full)) : [];
      },
      context: (n) => this.contextValue(n),
      blockState: (p) => this.condBlockState(p, withRules),
      columnsEqual: (a, b) => {
        const ca = column(a);
        const cb = column(b);
        if (ca.table !== cb.table) return false;
        const info = this.fieldMap.get(ca.table);
        if (!info) return false;
        const v = this.fieldValue(ca.table, info.field);
        const f = info.field;
        let count = 0;
        const rows: [Record<string, unknown> | undefined, boolean, boolean][] = f.repeat
          ? (Array.isArray(v) ? v : []).map((r) => [r as Record<string, unknown>, false, false])
          : (f.rows ?? []).map((r) => [(v as Record<string, Record<string, unknown>> | undefined)?.[r.id], !!r.cells?.[ca.col]?.disabled, !!r.cells?.[cb.col]?.disabled]);
        for (const [row, da, db] of rows) {
          if (da || db) continue;
          const x = row?.[ca.col];
          const y = row?.[cb.col];
          if (!has(x) && !has(y)) continue;
          if (x !== y) return false;
          count++;
        }
        return count > 0;
      },
    };
  }

  private condBlockState(path: string, withRules: boolean): BlockStateName | undefined {
    const b = this.blocks.get(path);
    if (!b) return undefined;
    if (this.hiddenBy(path, "block", withRules)) return undefined;
    const st = this.displayState(path, b);
    return st === "static" ? undefined : st;
  }

  // ---- Näkyvyys ----

  /** Osion aktiivinen variantti: käyttäjän valinta, sitten sääntö, sitten oletus. Undefined, jos osiolla ei ole variantteja. */
  private variantOf(path: string, withRules: boolean): string | undefined {
    const s = this.secs.get(path)?.section;
    const ids = s?.variants?.map((v) => v.id);
    if (!s || !ids?.length) return undefined;
    const manual = this.rec.sections?.[path]?.variant;
    if (manual && ids.includes(manual)) return manual;
    const byRule = withRules ? this.ruleVariant.get(path) : undefined;
    if (byRule && ids.includes(byRule)) return byRule;
    return s.defaultVariant && ids.includes(s.defaultVariant) ? s.defaultVariant : ids[0];
  }

  private hiddenBy(path: string, kind: "section" | "block", withRules: boolean): HiddenBy | undefined {
    const key = `${withRules ? "r" : "b"}:${kind}:${path}`;
    if (this.visMemo.has(key)) return this.visMemo.get(key);
    if (this.visiting.has(key)) return undefined;
    this.visiting.add(key);
    let res: HiddenBy | undefined;
    try {
      const secPath = kind === "block" ? this.blocks.get(path)!.sectionPath : this.secs.get(path)!.parent;
      if (secPath && this.hiddenBy(secPath, "section", withRules)) res = "section";
      else if (kind === "block" && !variantAllows(this.blocks.get(path)!.block.variants, this.variantOf(secPath, withRules))) res = "variant";
      else {
        const manual = kind === "block" ? this.rec.blocks[path]?.hidden : this.rec.sections?.[path]?.hidden;
        const override = this.rec.ruleOverrides?.[path];
        if (manual || override === "hide") res = "manual";
        else if (override === "show") res = undefined;
        else {
          const showByRule = withRules && this.ruleShow.has(path);
          const addedBy = kind === "block" ? this.ruleBlocks.get(path) : this.secs.get(path)!.section.addedByRule;
          if (addedBy && (!withRules || !this.active.has(addedBy))) res = "rule";
          else if (withRules && this.ruleHide.has(path)) res = "rule";
          else if (!showByRule) {
            const cond = kind === "block" ? this.blocks.get(path)!.block.showIf : this.secs.get(path)!.section.showIf;
            const block = kind === "block" ? this.blocks.get(path)!.block : undefined;
            if (cond && !evalCondition(cond, this.condEnv({ block, blockPath: kind === "block" ? path : undefined, withRules }))) res = "condition";
          }
        }
      }
    } finally {
      this.visiting.delete(key);
    }
    this.visMemo.set(key, res);
    return res;
  }

  // ---- Säännöt (KEN-17) ----

  private evaluateRules() {
    const env = this.condEnv({ withRules: false });
    for (const r of this.rules) {
      if (!evalCondition(r.when, env)) continue;
      this.active.add(r.id!);
      for (const a of r.then) {
        if ("show" in a) a.show.forEach((p) => (this.ruleShow.add(p), this.ruleHide.delete(p)));
        else if ("hide" in a) a.hide.forEach((p) => (this.ruleHide.add(p), this.ruleShow.delete(p)));
        else if ("highlight" in a) a.highlight.forEach((p) => this.ruleHighlight.add(p));
        else if ("variant" in a) this.ruleVariant.set(a.variant.section, a.variant.to);
      }
    }
    // Säännöistä riippuvat välimuistit tyhjennetään.
    this.visMemo.clear();
    this.contentMemo.clear();
    this.calcMemo.clear();
  }

  // ---- Laskurit ----

  private calcByRef(ref: string): Calculator | undefined {
    const m = /^(.+)@(\d+)$/.exec(ref);
    if (!m) return undefined;
    let best: [string, Calculator] | undefined;
    for (const [key, c] of this.calcs) {
      const [id, ver] = key.split("@") as [string, string];
      if (id !== m[1] || ver.split(".")[0] !== m[2]) continue;
      if (!best || ver.localeCompare(best[0].split("@")[1]!, undefined, { numeric: true }) > 0) best = [key, c];
    }
    return best?.[1];
  }

  private calcFor(fieldPath: string) {
    if (this.calcMemo.has(fieldPath)) return this.calcMemo.get(fieldPath);
    const info = this.fieldMap.get(fieldPath);
    let out: { result: CalcResult; text: (withUnit: boolean) => string; title: string } | undefined;
    if (info?.field.type === "calculator" && info.field.calculator) {
      const calc = this.calcByRef(info.field.calculator);
      if (calc) {
        this.calcMemo.set(fieldPath, undefined); // kehäsuoja
        const manual = (this.rec.answers[fieldPath] as { inputs?: Record<string, unknown> } | undefined)?.inputs ?? {};
        const inputs: Record<string, unknown> = { ...manual };
        for (const [id, b] of Object.entries(info.field.inputs ?? {})) {
          const src = "live" in b ? b.live : b.copy;
          inputs[id] = "live" in b ? this.value(this.resolveLocal(src, info.blockPath, info.block)) : (manual[id] ?? this.value(this.resolveLocal(src, info.blockPath, info.block)));
        }
        const result = calculate(calc, inputs);
        out = { result, title: calc.title, text: (withUnit) => resultText(calc, result, { output: info.field.output, withUnit }) };
      }
    }
    this.calcMemo.set(fieldPath, out);
    return out;
  }

  /** Laskurien tulokset, jotka sijoitetaan tähän lohkoon (LAS-08). */
  private injections(blockPath: string) {
    const prepend: string[] = [];
    const append: string[] = [];
    const cells: Record<string, Record<string, string>> = {};
    for (const { fieldPath, field } of this.calcTargets.get(blockPath) ?? []) {
      const c = this.calcFor(fieldPath);
      const t = c?.text(false) ?? "";
      if (!t || !field.target) continue;
      if (field.target.mode === "prepend") prepend.push(t);
      else if (field.target.mode === "append") append.push(t);
      else if (field.target.mode === "cell" && field.target.cell) {
        const table = (this.blocks.get(blockPath)?.block.query ?? []).find((x) => x.type === "table" && x.rows?.some((r) => r.id === field.target!.cell!.row));
        if (table) (cells[table.id] ??= {})[`${field.target.cell.row}.${field.target.cell.column}`] = t;
      }
    }
    return { prepend, append, cells };
  }

  // ---- Lohkon sisältö ----

  private skipLabelOf(b: Located): string {
    return b.block.skipLabel ?? b.section.skipLabel ?? this.tpl.skipLabel ?? "Ei kirjattu";
  }

  private textEnv(path: string, b: Located, vars: Record<string, string> = {}): TextEnv {
    const fields = b.block.query ?? [];
    const answers: Record<string, unknown> = {};
    for (const f of fields) answers[f.id] = this.fieldValue(`${path}.${f.id}`, f);
    const condEnv = this.condEnv({ block: b.block, blockPath: path, withRules: true });
    return {
      fields,
      answers,
      params: b.section.params as Record<string, Scalar> | undefined,
      vars: { label: b.block.label, skipLabel: this.skipLabelOf(b), ...vars },
      isVisible: (f) => variantAllows(f.variants, this.variantOf(b.sectionPath, true)) && evalCondition(f.showIf, condEnv),
      condEnv,
      external: (name) => {
        const ctxPath = this.tpl.context?.[name];
        const p = ctxPath ?? name;
        const hit = this.fieldMap.get(stripIndex(p));
        if (hit) return { field: hit.field, value: this.value(p) };
        const v = this.value(p);
        return v === undefined && !ctxPath ? undefined : { field: undefined, value: v };
      },
      calc: (f, withUnit) => this.calcFor(`${path}.${f.id}`)?.text(withUnit) ?? "",
      cellOverrides: this.injections(path).cells,
    };
  }

  private content(path: string, b: Located): Content {
    const hit = this.contentMemo.get(path);
    if (hit) return hit;
    const empty: Content = { generated: "", style: "text", isStatic: false, hiddenFields: [], calculators: {} };
    if (this.contentVisiting.has(path)) return empty;
    this.contentVisiting.add(path);
    try {
      const block = b.block;
      const fields = block.query ?? [];
      const rec = this.rec.blocks[path];
      const isStatic = fields.length > 0 && fields.every((f) => f.type === "static") && !block.finding;
      const env0 = this.textEnv(path, b);
      const hiddenFields = fields.filter((f) => !env0.isVisible!(f)).map((f) => f.id);
      const calculators: Content["calculators"] = {};
      for (const f of fields) {
        if (f.type !== "calculator") continue;
        const c = this.calcFor(`${path}.${f.id}`);
        if (c) calculators[f.id] = { result: c.result, text: c.text(false), title: c.title };
      }
      const out: Content = { generated: "", style: fields.length ? this.resolveOutput(block, path).style : "text", isStatic, hiddenFields, calculators };
      if (isStatic) {
        this.contentMemo.set(path, out);
        return out;
      }

      // Alalöydökset
      const finding = block.finding;
      let subs: SubfindingView[] | undefined;
      if (finding?.subfindings) {
        const variant = this.variantOf(b.sectionPath, true);
        subs = finding.subfindings.filter((s: Subfinding) => variantAllows(s.variants, variant)).map((s: Subfinding) => {
          const r = rec?.subfindings?.[s.id];
          return { id: s.id, label: s.label, hint: s.hint, snippets: s.snippets, normalText: renderTemplate(s.normalText, env0), state: r?.state ?? "normal", text: r?.text ?? "" };
        });
        out.subfindings = subs;
      }
      const subLists = subs
        ? { normaalit: subs.filter((s) => s.state === "normal").map((s) => s.normalText).filter(Boolean).join(" "), poikkeavat: subs.filter((s) => s.state === "abnormal").map((s) => s.text).filter(Boolean).join(" ") }
        : undefined;
      const env = subLists ? this.textEnv(path, b, subLists) : env0;
      if (finding?.normalText !== undefined) out.normalText = renderTemplate(finding.normalText, env);

      const generateOutput = (): { text: string; table?: TableData } => {
        // Jos kyselyyn ei ole vastattu mihinkään, lausepohja ei tuota tekstiä ("-vuotias." ei ole teksti).
        if (!fields.some((f) => answered(f, env.answers[f.id]) && env.isVisible!(f))) return { text: "" };
        const o = this.resolveOutput(block, path);
        const tableField = fields.find((f) => f.type === "table");
        if (o.style === "table" && tableField) {
          const t = tableData(tableField, env.answers[tableField.id], env.cellOverrides?.[tableField.id]);
          return { text: "", table: t.rows.length ? t : undefined };
        }
        if (o.style === "value") {
          const f = fields.find((x) => x.type === "calculator") ?? fields[0];
          return { text: f ? fieldText(f, env.answers[f.id], ["yksikkö"], env) : "" };
        }
        if (o.template) return { text: renderTemplate(o.template, env) };
        if (tableField) return { text: tableSummary(tableData(tableField, env.answers[tableField.id], env.cellOverrides?.[tableField.id])) };
        return { text: cleanText(fields.filter((f) => env.isVisible!(f)).map((f) => fieldText(f, env.answers[f.id], [], env)).filter(Boolean).join(" ")) };
      };

      if (finding) {
        const f = rec?.finding;
        if (f === "normal") {
          if (out.normalText !== undefined && out.normalText !== "") out.generated = out.normalText;
          else {
            const g = generateOutput();
            out.generated = g.text;
            out.table = g.table;
          }
        } else if (f === "abnormal") {
          if (subs) out.generated = cleanText(subs.map((s) => (s.state === "abnormal" ? s.text : s.normalText)).filter(Boolean).join(" "));
          else if (fields.length) {
            const g = generateOutput();
            out.generated = g.text;
            out.table = g.table;
          }
        }
      } else if (fields.length) {
        const g = generateOutput();
        out.generated = g.text;
        out.table = g.table;
      }

      // Laskurin sijoitus toiseen lohkoon (LAS-08)
      const inj = this.injections(path);
      if (inj.prepend.length || inj.append.length) out.generated = cleanText([...inj.prepend, out.generated, ...inj.append].filter(Boolean).join(" "));
      this.contentMemo.set(path, out);
      return out;
    } finally {
      this.contentVisiting.delete(path);
    }
  }

  /** Esitystapa ja lausepohja: ensimmäinen ehdon täyttävä variantti (GEN-02). */
  private resolveOutput(block: Block, path: string): { style: "text" | "table" | "value"; template?: string } {
    const base = { style: block.output?.style ?? "text", template: block.template };
    const env = this.condEnv({ block, blockPath: path, withRules: true });
    for (const v of block.output?.variants ?? []) {
      if (!v.when || evalCondition(v.when, env)) return { style: v.style ?? (v.template !== undefined ? "text" : base.style), template: v.template ?? (v.style && v.style !== "text" ? undefined : base.template) };
    }
    return base;
  }

  private displayState(path: string, b: Located): DisplayState {
    const c = this.content(path, b);
    if (c.isStatic) return "static";
    const rec = this.rec.blocks[path];
    if (rec?.state === "skipped") return "skipped";
    if (b.block.finding && (rec?.finding === "normal" || rec?.finding === "abnormal")) return rec.finding;
    const hasText = !!combineText(rec?.text?.prefix ?? "", c.generated, rec?.text?.suffix ?? "") || (rec?.text?.textState && rec.text.textState !== "synced" && !!rec.text.edited?.trim());
    return hasText || !!c.table || this.figuresOf(path, b).length > 0 ? "filled" : "missing";
  }

  /** Kyselyn kuvakentät, joihin on piirretty (KEN-20). */
  private figuresOf(path: string, b: Located): BlockFigure[] {
    const out: BlockFigure[] = [];
    for (const f of b.block.query ?? []) {
      if (f.type !== "figure" || !f.figure) continue;
      const strokes = strokesOf(this.rec.answers[`${path}.${f.id}`]);
      if (strokes.length) out.push({ fieldId: f.id, label: f.label, figure: f.figure, strokes });
    }
    return out;
  }

  // ---- Näkymien rakentaminen ----

  private skipSource(path: string): boolean {
    for (let p = this.blocks.get(path)?.sectionPath ?? ""; p; p = parentPath(p)) if (this.rec.sections?.[p]?.skipped) return true;
    return false;
  }

  private blockView(path: string, b: Located): BlockView {
    const rec: BlockRecord | undefined = this.rec.blocks[path];
    const c = this.content(path, b);
    const hidden = this.hiddenBy(path, "block", true);
    const skipLabel = this.skipLabelOf(b);
    const skippedBySection = this.skipSource(path);
    const text0 = rec?.text;
    const stored = text0?.textState ?? "synced";
    const prefix = text0?.prefix ?? "";
    const suffix = text0?.suffix ?? "";
    let textState: TextState = stored;
    if (stored === "edited" && c.generated !== text0?.generated) textState = "stale";
    if (stored === "stale" && c.generated === text0?.generated) textState = "edited";
    const edited = textState === "synced" ? undefined : (text0?.edited ?? "");
    const synced = combineText(prefix, c.generated, suffix);
    const state = this.displayState(path, b);

    let skipText = "";
    if (rec?.state === "skipped" || skippedBySection) {
      const base = b.block.skipText ? renderTemplate(b.block.skipText, this.textEnv(path, b)) : `${b.block.label}: ${skipLabel.toLowerCase()}.`;
      skipText = rec?.skipText ?? (rec?.skipReason ? `${base.replace(/\.$/, "")}, ${lowerFirst(rec.skipReason)}.` : base);
    }
    const text = state === "skipped" ? skipText : (edited ?? synced);
    const addedByRule = this.ruleBlocks.get(path);
    const review = !!rec?.review && state !== "missing" && state !== "static";
    const figures = state === "skipped" ? [] : this.figuresOf(path, b);
    const printable = !hidden && !skippedBySection && !review && state !== "static" && state !== "missing" && (state !== "filled" || !!text || !!c.table || !!edited || figures.length > 0);
    return {
      path,
      sectionPath: b.sectionPath,
      block: b.block,
      section: b.section,
      state,
      hidden,
      addedByRule,
      overridesRule: !!this.rec.ruleOverrides?.[path] && (!!addedByRule || this.ruleShow.has(path) || this.ruleHide.has(path)),
      text,
      generated: c.generated,
      prefix,
      suffix,
      textState,
      table: c.table,
      outputStyle: c.style,
      finding: b.block.finding ? (rec?.finding as "normal" | "abnormal" | undefined) : undefined,
      normalText: c.normalText,
      subfindings: c.subfindings,
      skipLabel,
      skipText,
      skipReason: rec?.skipReason,
      skippedBySection,
      hiddenFields: c.hiddenFields,
      calculators: c.calculators,
      printable,
      review,
      hasQuery: !!b.block.query?.some((f) => f.type !== "static") || !!b.block.finding?.subfindings,
      figures,
    };
  }

  private sectionView(path: string, blockViews: Map<string, BlockView>, byPath: Map<string, SectionView>, flat: SectionView[]): SectionView {
    const info = this.secs.get(path)!;
    const s = info.section;
    const hidden = this.hiddenBy(path, "section", true);
    const skipped = !!this.rec.sections?.[path]?.skipped;
    const skipLabel = s.skipLabel ?? this.tpl.skipLabel ?? "Ei kirjattu";
    const reason = this.rec.sections?.[path]?.skipReason;
    const variant = this.variantOf(path, true);
    const view: SectionView = {
      path,
      section: s,
      variants: s.variants,
      variant,
      variantByRule: !!variant && !this.rec.sections?.[path]?.variant && this.ruleVariant.get(path) === variant,
      parentPath: info.parent,
      top: info.top,
      depth: info.depth,
      hidden,
      addedByRule: s.addedByRule,
      overridesRule: !!this.rec.ruleOverrides?.[path] && (!!s.addedByRule || this.ruleShow.has(path) || this.ruleHide.has(path)),
      highlighted: this.ruleHighlight.has(path),
      skipped,
      skipText: skipped ? `${s.title}: ${skipLabel.toLowerCase()}${reason ? ", " + lowerFirst(reason) : ""}.` : "",
      skipReason: reason,
      skipLabel,
      blocks: (s.blocks ?? []).map((b) => blockViews.get(`${path}.${b.id}`)!),
      children: [],
      counts: { missing: 0, hiddenManual: 0, hiddenOther: 0, total: 0 },
      totals: { missing: 0, hiddenManual: 0, hiddenOther: 0, total: 0 },
    };
    byPath.set(path, view);
    flat.push(view);
    for (const child of s.sections ?? []) view.children.push(this.sectionView(`${path}.${child.as}`, blockViews, byPath, flat));
    for (const b of view.blocks) {
      if (b.state === "static" || b.hidden === "variant") continue; // muun variantin lohkoa ei lasketa mihinkään
      if (b.hidden === "manual") view.counts.hiddenManual++;
      else if (b.hidden) view.counts.hiddenOther++;
      else if (!view.hidden && !view.skipped) {
        view.counts.total++;
        if (b.state === "missing" || b.review) view.counts.missing++;
      }
    }
    view.totals = { ...view.counts };
    for (const c of view.children) {
      if (c.hidden) continue;
      for (const k of ["missing", "hiddenManual", "hiddenOther", "total"] as const) view.totals[k] += c.totals[k];
    }
    return view;
  }

  run(): Evaluation {
    this.evaluateRules();
    const blockViews = new Map<string, BlockView>();
    for (const [path, b] of this.blocks) blockViews.set(path, this.blockView(path, b));
    const byPath = new Map<string, SectionView>();
    const flat: SectionView[] = [];
    const sections = this.tpl.sections.map((s) => this.sectionView(s.as, blockViews, byPath, flat));
    const missing = [...blockViews.values()].filter((b) => (b.state === "missing" || b.review) && !b.hidden && !b.skippedBySection && !byPath.get(b.sectionPath)!.skipped);
    // järjestys: esijärjestys, kuten editorissa
    const order = new Map(flat.flatMap((s, i) => s.blocks.map((b, j) => [b.path, i * 10000 + j] as const)));
    missing.sort((a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0));
    const tpl = this.tpl;
    const highlights = [...this.ruleHighlight].filter((p) => byPath.has(p));
    const ctx: Record<string, unknown> = {};
    for (const name of Object.keys(tpl.context ?? {})) ctx[name] = this.contextValue(name);
    return {
      template: tpl,
      context: ctx,
      activeRules: [...this.active],
      sections,
      flat,
      section: (p) => byPath.get(p),
      block: (p) => blockViews.get(p),
      missing,
      highlights,
      groupOf: (top) => tpl.groups?.find((g) => g.sections.includes(top))?.title ?? "",
      value: (p) => this.value(p),
    };
  }
}

// ---- Sääntöjen vaikutukset käyttäjälle (NOP-12) ----

export interface RuleEffects {
  /** Sääntö on lisännyt tai näyttänyt nämä osiot ja lohkot. */
  shown: string[];
  /** Sääntö on piilottanut tai poistanut nämä. */
  hidden: string[];
  /** Uudet korostukset. */
  highlighted: string[];
  /** Sääntö on vaihtanut osion variantin (esim. suppea → laaja). */
  variants: { path: string; to: string; label: string }[];
}

/** Kohde (lohko, kenttä tai alalöydös) näkyy aktiivisessa variantissa; ilman merkintää tai osion variantteja se näkyy aina. */
function variantAllows(tags: string[] | undefined, active: string | undefined): boolean {
  return !tags || active === undefined || tags.includes(active);
}

/** Vertaa kahta arviointia ja kertoo, mitä sääntö muutti. Käyttöliittymä näyttää niistä ilmoituksen. */
export function ruleEffects(prev: Evaluation, next: Evaluation): RuleEffects {
  const shown: string[] = [];
  const hidden: string[] = [];
  const note = (path: string, before: HiddenBy | undefined, after: HiddenBy | undefined) => {
    if (before === "rule" && !after) shown.push(path);
    else if (!before && after === "rule") hidden.push(path);
  };
  for (const s of next.flat) {
    const was = prev.section(s.path);
    if (was) note(s.path, was.hidden, s.hidden);
    for (const b of s.blocks) {
      const wb = prev.block(b.path);
      if (wb) note(b.path, wb.hidden, b.hidden);
    }
  }
  const highlighted = next.highlights.filter((p) => !prev.highlights.includes(p));
  const variants = next.flat
    .filter((s) => s.variant && s.variantByRule && prev.section(s.path)?.variant !== s.variant)
    .map((s) => ({ path: s.path, to: s.variant!, label: s.variants?.find((v) => v.id === s.variant)?.label ?? s.variant! }));
  return { shown, hidden, highlighted, variants };
}

export type { Condition };
