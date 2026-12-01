// Pohjan kokoaja (luku 4, POH-06–10, POH-14, POH-17) ja kokoajan 14 tarkistusta (docs/tietomalli.md).
//
// Syöte: pohja ja kirjasto (komponentit, laskurit). Tuloste: ResolvedTemplate, jossa ei ole
// `use`-, `omit`-, `add`- eikä `fields`-avaimia. Virheet kerätään ja heitetään yhtenä
// AssemblyErrorina; jokaisessa on tiedosto ja polku.
//
// Polkujen tulkinta (tietomalli, "Polkujen tulkinta"):
//  - pohjassa polku alkaa pohjan juuresta
//  - komponentissa polku alkaa komponentin juuresta; kokoaja muuntaa ne pohjan juuresta alkaviksi
//  - lohkon sisällä pelkkä kentän tunniste (tai taulukon sarake/solu) viittaa lohkon omaan kyselyyn
//  - käyttökerran omit-, add- ja fields-avainten sekä add.after/before-polut alkavat käytetyn komponentin juuresta

import { checkCalculator } from "./calculator";
import { conditionRefs, mapCondition } from "./conditions";
import { allFields, locate, locateFrom, walkSections, type Located } from "./paths";
import { parsePlaceholder, placeholderIssues, placeholders, rewriteTemplate, SPECIAL_PLACEHOLDERS } from "./text";
import type {
  AddEntry,
  Block,
  Calculator,
  Component,
  ComponentUse,
  Condition,
  Field,
  IndexEntry,
  Interview,
  ResolvedSection,
  ResolvedTemplate,
  Rule,
  Scalar,
  SectionEntry,
  Template,
} from "./types";
import { clone, compareSemVer, isPlainObject, joinPath, parentPath, parseRef, parseSemVer, splitPath, stripIndex } from "./util";

// ---- Kirjasto ----

export interface LibFile {
  id: string;
  version: string;
  /** Polku luettelossa; näkyy virheilmoituksissa. */
  path: string;
  data: unknown;
}

export interface AssembleLibrary {
  /** Viittauksen `id@major` uusin tiedosto, tai undefined. */
  find(kind: "component" | "calculator" | "source" | "interview", ref: string): LibFile | undefined;
}

/** Rakentaa kirjaston luettelon rivien ja niiden sisällön pohjalta. */
export function createLibrary(files: { entry: IndexEntry; data: unknown }[]): AssembleLibrary & { template(id: string, version?: string): LibFile | undefined } {
  const toLib = (f: { entry: IndexEntry; data: unknown }): LibFile => ({ id: f.entry.id, version: f.entry.version, path: f.entry.path, data: f.data });
  return {
    find(kind, ref) {
      const r = parseRef(ref);
      if (!r) return undefined;
      const hits = files.filter((f) => f.entry.kind === kind && f.entry.id === r.id && parseSemVer(f.entry.version)?.major === r.major);
      hits.sort((a, b) => compareSemVer(b.entry.version, a.entry.version));
      return hits[0] ? toLib(hits[0]) : undefined;
    },
    template(id, version) {
      const hits = files.filter((f) => f.entry.kind === "template" && f.entry.id === id && (!version || f.entry.version === version));
      hits.sort((a, b) => compareSemVer(b.entry.version, a.entry.version));
      return hits[0] ? toLib(hits[0]) : undefined;
    },
  };
}

// ---- Virheet ----

export interface AssemblyIssue {
  /** Tietomallin kokoajan tarkistuksen numero 1–14. */
  check: number;
  file: string;
  path: string;
  message: string;
}

export const formatIssue = (i: AssemblyIssue): string => `${i.file}: ${i.path || "(juuri)"}: ${i.message} [tarkistus ${i.check}]`;

export class AssemblyError extends Error {
  constructor(public issues: AssemblyIssue[]) {
    super(issues.map(formatIssue).join("\n"));
    this.name = "AssemblyError";
  }
}

// ---- Apurit ----

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

const head = (ref: string): string => stripIndex(ref).split(".")[0] ?? "";

const compact = <T extends object>(o: T): T => {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
};

/** Lohkon kaikki kenttien tunnisteet (ryhmien alikentät mukaan lukien). */
const localIdsOf = (b: { query?: Field[] }): Set<string> => new Set(allFields(b.query).map((f) => f.id));

const LIST_PATCH_KEYS = ["replace", "append", "remove"];
const isListPatch = (v: unknown): v is { replace?: unknown[]; append?: unknown[]; remove?: string[] } =>
  isPlainObject(v) && Object.keys(v).length === 1 && LIST_PATCH_KEYS.includes(Object.keys(v)[0]!);

/** Ominaisuudet, joihin Patch yhdistyy syvästi. Muut korvataan kokonaan. */
const MERGE_KEYS = new Set(["finding", "output", "pdf", "ui", "forms"]);
/** Ominaisuudet, joita Patch ei saa muuttaa (POH-14: tunnisteen muutos vaatii uuden pääversion). */
const FIXED_KEYS = new Set(["id", "type", "as", "use"]);
/** Listaominaisuudet, joihin saa kohdistaa listamuutoksen, vaikka ominaisuutta ei vielä ole. */
const LIST_KEYS = new Set(["snippets", "options", "rows", "columns", "columnGroups", "suggestions", "query", "fields", "subfindings", "variants"]);

const itemId = (x: unknown): string | undefined => (typeof x === "string" ? x : isPlainObject(x) ? ((x.id ?? x.value) as string | undefined) : undefined);

const mapList = (v: Raw, fn: (x: Raw) => Raw): Raw => {
  if (Array.isArray(v)) return v.map(fn);
  if (isListPatch(v)) {
    const out: Raw = { ...v };
    if (v.replace) out.replace = v.replace.map(fn);
    if (v.append) out.append = v.append.map(fn);
    return out;
  }
  return v;
};

// ---- Polkujen muunto komponentin juuresta pohjan juureen ----

interface Rebaser {
  block(b: Raw, local: Set<string>): Raw;
  field(f: Raw, local: Set<string>): Raw;
  condition(c: Condition, local: Set<string>): Condition;
}

function makeRebaser(root: string, contextNames: Set<string>): Rebaser {
  const abs = (ref: string, local: Set<string>) => (!root || local.has(head(ref)) ? ref : `${root}.${ref}`);
  const condition = (c: Condition, local: Set<string>): Condition =>
    root
      ? mapCondition(c, { field: (r) => abs(r, local), block: (r) => abs(r, new Set()), columnsEqual: (r) => abs(r, local) })
      : c;
  const name = (n: string, local: Set<string>) => {
    if (!root || (SPECIAL_PLACEHOLDERS as readonly string[]).includes(n) || n.startsWith("params.") || contextNames.has(n)) return n;
    return abs(n, local);
  };
  const tpl = (s: string, local: Set<string>) => (root ? rewriteTemplate(s, (n) => name(n, local)) : s);
  const binding = (b: Raw, local: Set<string>): Raw => {
    if (!root || !isPlainObject(b)) return b;
    const key = "live" in b ? "live" : "copy";
    return { [key]: abs(b[key] as string, local) };
  };
  const field = (f: Raw, local: Set<string>): Raw => {
    if (!root || !isPlainObject(f)) return f;
    const out: Raw = { ...f };
    if (out.showIf) out.showIf = condition(out.showIf, local);
    if (out.from) out.from = binding(out.from, local);
    if (out.inputs) out.inputs = Object.fromEntries(Object.entries(out.inputs).map(([k, v]) => [k, binding(v, local)]));
    if (out.target?.block) out.target = { ...out.target, block: abs(out.target.block, new Set()) };
    if (typeof out.template === "string") out.template = tpl(out.template, local);
    if (typeof out.itemTemplate === "string") out.itemTemplate = tpl(out.itemTemplate, local);
    if (out.fields) out.fields = mapList(out.fields, (x) => field(x, local));
    return out;
  };
  const block = (b: Raw, local: Set<string>): Raw => {
    if (!root || !isPlainObject(b)) return b;
    const out: Raw = { ...b };
    if (out.showIf) out.showIf = condition(out.showIf, local);
    if (typeof out.template === "string") out.template = tpl(out.template, local);
    if (typeof out.skipText === "string") out.skipText = tpl(out.skipText, local);
    if (out.pdf?.joinWith) out.pdf = { ...out.pdf, joinWith: abs(out.pdf.joinWith, new Set()) };
    if (out.query) out.query = mapList(out.query, (x) => field(x, local));
    if (out.output?.variants) {
      out.output = {
        ...out.output,
        variants: mapList(out.output.variants, (v: Raw) => compact({ ...v, when: v.when ? condition(v.when, local) : undefined, template: typeof v.template === "string" ? tpl(v.template, local) : undefined })),
      };
    }
    if (out.finding) {
      const f = { ...out.finding };
      if (typeof f.normalText === "string") f.normalText = tpl(f.normalText, local);
      if (f.subfindings) f.subfindings = mapList(f.subfindings, (s: Raw) => (typeof s.normalText === "string" ? { ...s, normalText: tpl(s.normalText, local) } : s));
      out.finding = f;
    }
    return out;
  };
  return { block, field, condition };
}

// ---- Kokoaja ----

interface Ctx {
  /** Tiedosto, jossa kokoamiskäsky on kirjoitettu (virheilmoituksia varten). */
  file: string;
  /** Käskyn kirjoittajan juuri: pohjassa tyhjä, komponentissa komponentin käyttökerran polku. */
  root: string;
}

class Assembler {
  issues: AssemblyIssue[] = [];
  private sectionFile = new Map<string, string>();
  private omitted: string[] = [];
  private calculators: Record<string, Calculator> = {};
  private interview: Interview | undefined;
  private contextNames: Set<string>;
  private sections: ResolvedSection[] = [];

  constructor(
    private tpl: Template,
    private lib: AssembleLibrary,
    private file: string,
  ) {
    this.contextNames = new Set(Object.keys(tpl.context ?? {}));
  }

  issue(check: number, file: string, path: string, message: string) {
    this.issues.push({ check, file, path, message });
  }

  private isOmitted(p: string): boolean {
    return this.omitted.some((o) => p === o || p.startsWith(o + "."));
  }

  // ---- Kokoaminen ----

  run(): ResolvedTemplate {
    const tpl = this.tpl;
    const ctx: Ctx = { file: this.file, root: "" };
    const seen = new Set<string>();
    for (const entry of tpl.sections) {
      if (seen.has(entry.as)) this.issue(3, this.file, entry.as, `käyttökerran nimi "${entry.as}" ei ole yksikäsitteinen`);
      seen.add(entry.as);
    }
    for (const entry of tpl.sections) {
      const s = this.expand(entry, "", ctx, [], tpl.skipLabel);
      if (s) this.sections.push(s);
    }
    this.applyRules();
    this.throwIfIssues();
    this.validate();
    this.throwIfIssues();

    const rules = (tpl.rules ?? []).map((r, i) => ({ ...clone(r), id: r.id ?? `rule_${i + 1}` })) as Rule[];
    const out: ResolvedTemplate = compact({
      schemaVersion: 1,
      id: tpl.id,
      version: tpl.version,
      title: tpl.title,
      locale: tpl.locale,
      startSection: tpl.startSection,
      skipLabel: tpl.skipLabel,
      context: tpl.context ? clone(tpl.context) : undefined,
      sections: this.sections,
      groups: tpl.groups ? clone(tpl.groups) : undefined,
      rules: tpl.rules ? rules : undefined,
      pdf: tpl.pdf ? clone(tpl.pdf) : undefined,
      calculators: Object.keys(this.calculators).length ? this.calculators : undefined,
      interview: this.interview,
    } as ResolvedTemplate);
    return out;
  }

  private throwIfIssues() {
    if (this.issues.length) throw new AssemblyError(this.issues);
  }

  /** Laajentaa yhden osion (komponentin käyttökerran tai oman osion). */
  private expand(entry: SectionEntry, parent: string, author: Ctx, stack: string[], inheritedSkip: string | undefined): ResolvedSection | undefined {
    const path = joinPath(parent, entry.as);
    const rb = makeRebaser(author.root, this.contextNames);

    if (!("use" in entry)) {
      const section: ResolvedSection = compact({
        as: entry.as,
        title: entry.title,
        skipLabel: entry.skipLabel ?? inheritedSkip,
        showIf: entry.showIf ? rb.condition(entry.showIf, new Set()) : undefined,
        hideable: entry.hideable,
        pdf: entry.pdf ? clone(entry.pdf) : undefined,
        blocks: entry.blocks ? entry.blocks.map((b) => rb.block(clone(b), localIdsOf(b))) : undefined,
      });
      this.sectionFile.set(path, author.file);
      if (entry.sections) section.sections = this.expandChildren(entry.sections, path, author, stack, section.skipLabel);
      return section;
    }

    const use = entry as ComponentUse;
    const comp = this.lib.find("component", use.use);
    if (!comp) {
      this.issue(1, author.file, path, `viittaus ${use.use} ei ratkea luettelon tiedostoon (samaa pääversiota ei löydy)`);
      return undefined;
    }
    const c = comp.data as Component;
    if (stack.includes(c.id)) {
      this.issue(2, author.file, path, `kehäviittaus: ${[...stack, c.id].join(" → ")}`);
      return undefined;
    }
    if (use.variant && !c.variants?.some((v) => v.id === use.variant)) this.issue(4, author.file, `${path}.variant`, `komponentilla ${c.id} ei ole varianttia "${use.variant}"`);
    const ownRb = makeRebaser(path, this.contextNames);
    const params = this.resolveParams(c, use.params, author.file, comp.path, path);
    this.checkParamPlaceholders(c, comp.path, path);

    const showIfs = [c.showIf ? ownRb.condition(c.showIf, new Set()) : undefined, use.showIf ? rb.condition(use.showIf, new Set()) : undefined].filter(Boolean) as Condition[];
    const pdf = { ...(c.pdf ?? {}), ...(use.pdf ?? {}) };
    const section: ResolvedSection = compact({
      as: use.as,
      title: use.title ?? c.title,
      description: c.description,
      origin: { id: c.id, version: comp.version },
      requires: c.requires ? [...c.requires] : undefined,
      params: Object.keys(params).length ? params : undefined,
      skipLabel: c.skipLabel ?? inheritedSkip,
      layout: c.layout,
      variants: c.variants ? clone(c.variants) : undefined,
      defaultVariant: c.variants ? (use.variant ?? c.defaultVariant) : undefined,
      showIf: showIfs.length > 1 ? { all: showIfs } : showIfs[0],
      hideable: use.hideable ?? c.hideable,
      pdf: Object.keys(pdf).length ? pdf : undefined,
      blocks: c.blocks ? c.blocks.map((b) => ownRb.block(clone(b), localIdsOf(b))) : undefined,
    });
    this.sectionFile.set(path, comp.path);
    const inner: Ctx = { file: comp.path, root: path };
    if (c.sections) section.sections = this.expandChildren(c.sections, path, inner, [...stack, c.id], section.skipLabel);
    this.applyUseModifications(section, path, use, author, stack);
    return section;
  }

  private expandChildren(entries: SectionEntry[], path: string, author: Ctx, stack: string[], skip: string | undefined): ResolvedSection[] {
    const seen = new Set<string>();
    const out: ResolvedSection[] = [];
    for (const e of entries) {
      if (seen.has(e.as)) this.issue(3, author.file, joinPath(path, e.as), `käyttökerran nimi "${e.as}" ei ole yksikäsitteinen samalla tasolla`);
      seen.add(e.as);
      const s = this.expand(e, path, author, stack, skip);
      if (s) out.push(s);
    }
    return out;
  }

  // ---- Parametrit (tarkistus 7) ----

  private resolveParams(c: Component, given: Record<string, Scalar> | undefined, authorFile: string, compFile: string, path: string): Record<string, Scalar> {
    const defs = c.params ?? {};
    const out: Record<string, Scalar> = {};
    for (const [k, d] of Object.entries(defs)) {
      if (d.default === undefined) continue;
      if (typeof d.default !== d.type) this.issue(7, compFile, `params.${k}`, `oletusarvo ei ole tyyppiä ${d.type}`);
      else out[k] = d.default;
    }
    for (const [k, v] of Object.entries(given ?? {})) {
      const d = defs[k];
      if (!d) this.issue(7, authorFile, `${path}.params.${k}`, `komponentilla ${c.id} ei ole parametria "${k}"`);
      else if (typeof v !== d.type) this.issue(7, authorFile, `${path}.params.${k}`, `parametrin pitää olla tyyppiä ${d.type}, saatiin ${typeof v}`);
      else out[k] = v;
    }
    return out;
  }

  /** `{params.x}` -paikkamerkin parametrin pitää olla määritelty komponentissa (tarkistus 8). */
  private checkParamPlaceholders(c: Component, compFile: string, path: string) {
    const defs = c.params ?? {};
    const scan = (v: unknown, where: string) => {
      if (typeof v === "string") {
        for (const m of v.matchAll(/\{params\.([^{}|]+)(?:\|[^{}]*)?\}/g)) {
          if (!(m[1]! in defs)) this.issue(8, compFile, `${path}${where}`, `{params.${m[1]}}: komponentilla ${c.id} ei ole parametria "${m[1]}"`);
        }
      } else if (Array.isArray(v)) v.forEach((x, i) => scan(x, `${where}[${i}]`));
      else if (isPlainObject(v)) for (const [k, x] of Object.entries(v)) scan(x, `${where}.${k}`);
    };
    c.blocks?.forEach((b) => scan(b, `.${b.id}`));
  }

  // ---- Käyttökerran muutokset: omit, add, fields (POH-08, POH-09) ----

  private applyUseModifications(section: ResolvedSection, path: string, use: ComponentUse, author: Ctx, stack: string[]) {
    const where = (key: string) => `${path}.${key}`;
    const rb = makeRebaser(author.root, this.contextNames);
    const find = (rel: string): Located | undefined => locateFrom(section, path, splitPath(rel));

    // omit
    for (const rel of use.omit ?? []) {
      const loc = find(rel);
      if (!loc || loc.kind === "cell") {
        this.issue(4, author.file, where("omit"), `polkua "${rel}" ei ole komponentissa`);
        continue;
      }
      if (loc.kind === "section" && loc.path === path) {
        this.issue(4, author.file, where("omit"), `osiota itseään ei voi poistaa`);
        continue;
      }
      this.omitted.push(joinPath(path, stripIndex(rel)));
      if (loc.kind === "section") loc.siblings.splice(loc.index, 1);
      else if (loc.kind === "block") loc.section.blocks!.splice(loc.index, 1);
      else if (loc.kind === "field") loc.list.splice(loc.index, 1);
      else if (loc.kind === "row") loc.field.rows!.splice(loc.index, 1);
      else if (loc.kind === "column") {
        loc.field.columns!.splice(loc.index, 1);
        if (loc.field.columnGroups) loc.field.columnGroups = loc.field.columnGroups.map((g) => ({ ...g, columns: g.columns.filter((id) => id !== loc.column.id) })).filter((g) => g.columns.length);
      }
    }

    // add
    (use.add ?? []).forEach((a: AddEntry, i) => this.applyAdd(section, path, a, i, author, rb, stack, find));

    // fields (Patch)
    for (const [rel, patch] of Object.entries(use.fields ?? {})) {
      const loc = find(rel);
      const at = `${path}.fields.${rel}`;
      if (!loc) {
        this.issue(this.isOmitted(joinPath(path, stripIndex(rel))) ? 5 : 4, author.file, at, `polkua "${rel}" ei ole komponentissa`);
        continue;
      }
      this.patchTarget(loc, clone(patch), author, rb, at);
    }
    for (const key of ["blocks", "sections"] as const) if (section[key] && section[key]!.length === 0) delete section[key];
    if (!section.blocks && !section.sections) this.issue(4, author.file, path, `osio jäi tyhjäksi muutosten jälkeen`);
  }

  private applyAdd(section: ResolvedSection, path: string, a: AddEntry, i: number, author: Ctx, rb: Rebaser, stack: string[], find: (rel: string) => Located | undefined) {
    const at = `${path}.add[${i}]`;
    const relPos = a.after ?? a.before;
    if ((a.after === undefined) === (a.before === undefined) || relPos === undefined) {
      this.issue(4, author.file, at, `lisäyksellä pitää olla tasan yksi paikka (after tai before)`);
      return;
    }
    const loc = find(relPos);
    if (!loc) {
      this.issue(this.isOmitted(joinPath(path, stripIndex(relPos))) ? 5 : 4, author.file, at, `paikkaa "${relPos}" ei ole komponentissa`);
      return;
    }
    this.insert(loc, a, at, author, rb, stack, a.after !== undefined, section);
  }

  /** Lisää lohkon, kentän tai komponentin paikan `loc` viereen. */
  private insert(loc: Located, a: { block?: Block; field?: Field; use?: string; as?: string }, at: string, author: Ctx, rb: Rebaser, stack: string[], after: boolean, scope?: ResolvedSection) {
    void scope;
    if (a.block) {
      if (loc.kind !== "block") return this.issue(4, author.file, at, `lohko lisätään lohkon viereen, mutta paikka on ${loc.kind}`);
      const block = rb.block(clone(a.block), localIdsOf(a.block)) as Block;
      loc.section.blocks!.splice(loc.index + (after ? 1 : 0), 0, block);
    } else if (a.field) {
      if (loc.kind !== "field") return this.issue(4, author.file, at, `kenttä lisätään kentän viereen, mutta paikka on ${loc.kind}`);
      loc.list.splice(loc.index + (after ? 1 : 0), 0, clone(a.field));
      // kentän viittaukset muunnetaan lohkon paikallisten tunnisteiden mukaan
      const idx = loc.index + (after ? 1 : 0);
      loc.list[idx] = rb.field(loc.list[idx]!, localIdsOf(loc.block));
    } else if (a.use && a.as) {
      if (loc.kind !== "section") return this.issue(4, author.file, at, `komponentti lisätään osion viereen, mutta paikka on ${loc.kind}`);
      const parent = parentPath(loc.path);
      const s = this.expand({ use: a.use, as: a.as }, parent, author, stack, loc.section.skipLabel);
      if (!s) return;
      if (loc.siblings.some((x) => x.as === a.as)) return this.issue(3, author.file, at, `käyttökerran nimi "${a.as}" ei ole yksikäsitteinen samalla tasolla`);
      loc.siblings.splice(loc.index + (after ? 1 : 0), 0, s);
    } else {
      this.issue(4, author.file, at, `lisäyksellä pitää olla block, field tai use ja as`);
    }
  }

  // ---- Patch (tarkistus 11) ----

  private patchTarget(loc: Located, patch: Raw, author: Ctx, rb: Rebaser, at: string) {
    let target: Raw;
    if (loc.kind === "section") {
      if (patch.showIf) patch.showIf = rb.condition(patch.showIf, new Set());
      target = loc.section;
    } else if (loc.kind === "block") {
      Object.assign(patch, rb.block(patch, new Set([...localIdsOf(loc.block), ...localIdsOf({ query: patch.query?.replace ?? patch.query?.append ?? patch.query })])));
      target = loc.block;
    } else if (loc.kind === "field") {
      Object.assign(patch, rb.field(patch, localIdsOf(loc.block)));
      target = loc.field;
    } else if (loc.kind === "row") target = loc.row;
    else if (loc.kind === "column") target = loc.column;
    else {
      loc.row.cells ??= {};
      target = loc.row.cells[loc.column.id] ??= {};
    }
    this.applyPatch(target, patch, author.file, at);
  }

  private applyPatch(target: Raw, patch: Raw, file: string, at: string) {
    for (const [k, pv] of Object.entries(patch)) {
      const here = `${at}.${k}`;
      if (FIXED_KEYS.has(k)) {
        this.issue(11, file, here, `ominaisuutta "${k}" ei voi muuttaa muutoksella (POH-14)`);
        continue;
      }
      const cur = target[k];
      if (isListPatch(pv)) {
        if (cur === undefined ? !LIST_KEYS.has(k) : !Array.isArray(cur)) {
          this.issue(11, file, here, `listamuutos kohdistuu ominaisuuteen "${k}", joka ei ole lista`);
          continue;
        }
        target[k] = this.applyListPatch(cur ?? [], pv, file, here);
      } else if (Array.isArray(pv)) {
        this.issue(11, file, here, `lista pitää antaa avaimella replace, append tai remove; pelkkää listaa ei hyväksytä (POH-09)`);
      } else if (pv === null) {
        delete target[k];
      } else if (MERGE_KEYS.has(k) && isPlainObject(pv) && isPlainObject(cur)) {
        this.applyPatch(cur, pv, file, here);
      } else target[k] = pv;
    }
  }

  private applyListPatch(list: Raw[], p: { replace?: unknown[]; append?: unknown[]; remove?: string[] }, file: string, at: string): Raw[] {
    if (p.replace) return clone(p.replace);
    if (p.append) return [...list, ...clone(p.append)];
    const ids = new Set(list.map(itemId));
    for (const id of p.remove ?? []) if (!ids.has(id)) this.issue(11, file, at, `remove: tunnistetta "${id}" ei ole listassa`);
    return list.filter((x) => !(p.remove ?? []).includes(itemId(x) as string));
  }

  // ---- Säännöt: lisättävät osiot ja lohkot (KEN-17) ----

  private applyRules() {
    const ctx: Ctx = { file: this.file, root: "" };
    const ids = new Set<string>();
    (this.tpl.rules ?? []).forEach((rule, ri) => {
      const id = rule.id ?? `rule_${ri + 1}`;
      if (ids.has(id)) this.issue(3, this.file, `rules[${ri}]`, `säännön tunnus "${id}" ei ole yksikäsitteinen`);
      ids.add(id);
      rule.then.forEach((action, ai) => {
        const at = `rules[${ri}].then[${ai}]`;
        if ("add" in action) {
          const pos = action.after ?? action.before;
          const loc = pos ? locate(this.sections, pos) : undefined;
          if (!loc) return this.issue(this.isOmitted(pos ?? "") ? 5 : 4, this.file, at, `paikkaa "${pos}" ei ole pohjassa`);
          if (loc.kind !== "section") return this.issue(4, this.file, at, `komponentti lisätään osion viereen, mutta "${pos}" on ${loc.kind}`);
          const parent = parentPath(loc.path);
          if (loc.siblings.some((x) => x.as === action.as)) return this.issue(3, this.file, at, `käyttökerran nimi "${action.as}" ei ole yksikäsitteinen samalla tasolla`);
          const s = this.expand({ use: action.add, as: action.as }, parent, ctx, [], loc.section.skipLabel);
          if (!s) return;
          s.addedByRule = id;
          loc.siblings.splice(loc.index + (action.after !== undefined ? 1 : 0), 0, s);
        } else if ("addBlock" in action) {
          const pos = action.after ?? action.before;
          const loc = pos ? locate(this.sections, pos) : undefined;
          if (!loc) return this.issue(this.isOmitted(pos ?? "") ? 5 : 4, this.file, at, `paikkaa "${pos}" ei ole pohjassa`);
          if (loc.kind !== "block") return this.issue(4, this.file, at, `lohko lisätään lohkon viereen, mutta "${pos}" on ${loc.kind}`);
          if (loc.section.blocks!.some((b) => b.id === action.addBlock.id)) return this.issue(3, this.file, at, `lohkon tunniste "${action.addBlock.id}" ei ole yksikäsitteinen osiossa`);
          loc.section.blocks!.splice(loc.index + (action.after !== undefined ? 1 : 0), 0, clone(action.addBlock));
        }
      });
    });
  }

  // ---- Kokoamisen jälkeiset tarkistukset ----

  private fileOf(path: string): string {
    for (let p = path; p; p = parentPath(p)) {
      const f = this.sectionFile.get(p);
      if (f) return f;
    }
    return this.file;
  }

  private validate() {
    const tpl = this.tpl;
    const secs = this.sections;
    const ctxNames = this.contextNames;

    // Pohjan viittaukset
    if (tpl.startSection !== undefined) {
      const l = locate(secs, tpl.startSection);
      if (l?.kind !== "section") this.issue(4, this.file, "startSection", `osiota "${tpl.startSection}" ei ole`);
    }
    this.validateInterview();
    (tpl.groups ?? []).forEach((g, gi) =>
      g.sections.forEach((s) => {
        if (!secs.some((x) => x.as === s)) this.issue(4, this.file, `groups[${gi}].sections`, `ylimmän tason osiota "${s}" ei ole`);
      }),
    );
    for (const [name, p] of Object.entries(tpl.context ?? {})) {
      const l = locate(secs, p);
      if (!l || l.kind !== "field") this.issue(this.isOmitted(p) ? 5 : 4, this.file, `context.${name}`, `kenttää "${p}" ei ole`);
    }

    walkSections(secs, (section, path) => {
      const file = this.fileOf(path);
      for (const r of section.requires ?? []) {
        if (!ctxNames.has(r)) this.issue(6, file, path, `komponentti vaatii kontekstin "${r}", jota pohjan context ei määrittele`);
      }
      if (section.showIf) this.checkCondition(section.showIf, undefined, path, file, `${path}.showIf`);
      this.checkVariants(section, path, file);
      const childIds = new Set((section.sections ?? []).map((s) => s.as));
      const blockIds = new Set<string>();
      for (const b of section.blocks ?? []) {
        if (blockIds.has(b.id)) this.issue(3, file, `${path}.${b.id}`, `lohkon tunniste "${b.id}" ei ole yksikäsitteinen osiossa`);
        blockIds.add(b.id);
        if (childIds.has(b.id)) this.issue(3, file, `${path}.${b.id}`, `lohkon tunniste "${b.id}" on myös alaosion nimi`);
        this.validateBlock(b, path, file);
      }
    });

    // Säännöt
    (tpl.rules ?? []).forEach((rule, ri) => {
      this.checkCondition(rule.when, undefined, "", this.file, `rules[${ri}].when`);
      rule.then.forEach((a, ai) => {
        if ("variant" in a) {
          const l = locate(secs, a.variant.section);
          const at = `rules[${ri}].then[${ai}].variant`;
          if (l?.kind !== "section") this.issue(this.isOmitted(a.variant.section) ? 5 : 4, this.file, at, `osiota "${a.variant.section}" ei ole`);
          else if (!l.section.variants?.some((v) => v.id === a.variant.to)) this.issue(4, this.file, at, `osiolla "${a.variant.section}" ei ole varianttia "${a.variant.to}"`);
        }
        for (const key of ["show", "hide", "highlight"] as const) {
          if (!(key in a)) continue;
          for (const p of (a as Record<string, string[]>)[key]!) {
            const l = locate(secs, p);
            if (!l || (l.kind !== "section" && l.kind !== "block")) this.issue(this.isOmitted(p) ? 5 : 4, this.file, `rules[${ri}].then[${ai}].${key}`, `osiota tai lohkoa "${p}" ei ole`);
          }
        }
      });
    });
  }

  /** Haastattelunäkymän järjestys (NOP-16): viittaus ratkeaa, lohkot ovat olemassa eikä lohko ole kahdessa paikassa. */
  private validateInterview() {
    const ref = this.tpl.interview;
    if (ref === undefined) return;
    const lib = this.lib.find("interview", ref);
    if (!lib) return this.issue(1, this.file, "interview", `haastattelunäkymää ${ref} ei löydy luettelosta (samaa pääversiota ei löydy)`);
    const iv = clone(lib.data as Interview);
    const stepIds = new Set<string>();
    const placed = new Map<string, string>();
    iv.steps.forEach((step, si) => {
      if (stepIds.has(step.id)) this.issue(3, lib.path, `steps[${si}].id`, `vaiheen tunniste "${step.id}" ei ole yksikäsitteinen`);
      stepIds.add(step.id);
      step.blocks.forEach((p, bi) => {
        const at = `steps[${si}].blocks[${bi}]`;
        const l = locate(this.sections, p);
        if (l?.kind !== "block") return this.issue(this.isOmitted(p) ? 5 : 4, lib.path, at, l ? `"${p}" ei ole lohko (${l.kind})` : `lohkoa "${p}" ei ole`);
        const prev = placed.get(p);
        if (prev) this.issue(3, lib.path, at, `lohko "${p}" on jo vaiheessa "${prev}"`);
        else placed.set(p, step.id);
      });
    });
    this.interview = compact({ schemaVersion: 1, id: iv.id, version: iv.version, title: iv.title, description: iv.description, steps: iv.steps }) as Interview;
  }

  // ---- Lohkot ----

  private validateBlock(b: Block, sectionPath: string, file: string) {
    const bp = `${sectionPath}.${b.id}`;
    const fields = b.query ?? [];
    const ids = allFields(fields);
    const local = new Set(ids.map((f) => f.id));

    if (b.showIf) this.checkCondition(b.showIf, b, sectionPath, file, `${bp}.showIf`);
    if (b.pdf?.joinWith) {
      const l = locate(this.sections, b.pdf.joinWith);
      if (l?.kind !== "block") this.issue(this.isOmitted(b.pdf.joinWith) ? 5 : 4, file, `${bp}.pdf.joinWith`, `lohkoa "${b.pdf.joinWith}" ei ole`);
    }

    // Tarkistus 12: monen kentän kyselyssä jokaisella kentällä on label (paitsi static ja calculator)
    if (fields.length > 1) {
      for (const f of fields) if (!f.label && f.type !== "static" && f.type !== "calculator") this.issue(12, file, `${bp}.${f.id}`, `kentältä puuttuu label, kun kyselyssä on useita kenttiä`);
    }
    // Tarkistus 3: kenttien tunnisteet
    this.checkUniqueFields(fields, bp, file);

    for (const f of fields) this.validateField(f, b, bp, sectionPath, file);

    // Löydöslohko
    if (b.finding) {
      const fp = `${bp}.finding`;
      if (b.finding.subfindings) {
        const seen = new Set<string>();
        for (const s of b.finding.subfindings) {
          if (seen.has(s.id)) this.issue(3, file, `${fp}.subfindings`, `alalöydöksen tunniste "${s.id}" ei ole yksikäsitteinen`);
          seen.add(s.id);
        }
      }
      for (const [k, v] of Object.entries(b.finding.normalAnswers ?? {})) {
        const l = this.resolveRef(k, b, bp, file, `${fp}.normalAnswers.${k}`, { disabledIsError: true });
        if (l?.kind === "cell") continue;
        if (l?.kind === "field" && l.field.type === "table" && isPlainObject(v)) {
          for (const [rid, row] of Object.entries(v)) {
            if (!l.field.rows?.some((r) => r.id === rid)) this.issue(4, file, `${fp}.normalAnswers.${k}.${rid}`, `taulukossa ${k} ei ole riviä "${rid}"`);
            else if (isPlainObject(row)) {
              for (const cid of Object.keys(row)) {
                const col = l.field.columns?.find((c) => c.id === cid);
                if (!col) this.issue(4, file, `${fp}.normalAnswers.${k}.${rid}.${cid}`, `taulukossa ${k} ei ole saraketta "${cid}"`);
                else if (l.field.rows!.find((r) => r.id === rid)!.cells?.[cid]?.disabled) this.issue(14, file, `${fp}.normalAnswers.${k}.${rid}.${cid}`, `solu on poissa käytöstä (disabled), eikä sille saa antaa normaalivastausta`);
              }
            }
          }
        }
      }
    }

    // Lausepohjat (tarkistus 8)
    const check = (s: string | undefined, where: string, extra?: Partial<Parameters<typeof placeholderIssues>[1]>, fieldsEnv: Field[] = fields) => {
      if (s === undefined) return;
      for (const ph of placeholders(s)) {
        // Poistettuun lohkoon tai kenttään viittaava paikkamerkki on tarkistus 5, ei 8.
        const stillThere = fieldsEnv.some((f) => f.id === head(ph.name)) || locate(this.sections, ph.name) !== undefined;
        if (!stillThere && [ph.name, `${bp}.${ph.name}`].some((p) => this.isOmitted(stripIndex(p)))) {
          this.issue(5, file, `${bp}.${where}`, `${ph.raw}: viittaus kohdistuu poistettuun lohkoon tai kenttään`);
          continue;
        }
        const msgs = placeholderIssues(ph, {
          fields: fieldsEnv,
          contextNames: this.contextNames,
          lookupField: (p) => {
            const l = locate(this.sections, p);
            return l?.kind === "field" ? l.field : undefined;
          },
          hasSubfindings: !!b.finding?.subfindings,
          ...extra,
        });
        for (const m of msgs) this.issue(/disabled/.test(m) ? 14 : 8, file, `${bp}.${where}`, m);
      }
    };
    check(b.template, "template");
    check(b.skipText, "skipText");
    check(b.finding?.normalText, "finding.normalText");
    b.finding?.subfindings?.forEach((s) => check(s.normalText, `finding.subfindings.${s.id}.normalText`));
    b.output?.variants?.forEach((v, i) => {
      check(v.template, `output.variants[${i}].template`);
      if (v.when) this.checkCondition(v.when, b, sectionPath, file, `${bp}.output.variants[${i}].when`);
    });
    void local;
  }

  private checkUniqueFields(fields: Field[], at: string, file: string) {
    const seen = new Set<string>();
    for (const f of fields) {
      if (seen.has(f.id)) this.issue(3, file, `${at}.${f.id}`, `kentän tunniste "${f.id}" ei ole yksikäsitteinen`);
      seen.add(f.id);
      if (f.type === "group") this.checkUniqueFields(f.fields ?? [], `${at}.${f.id}`, file);
    }
  }

  private validateField(f: Field, b: Block, bp: string, sectionPath: string, file: string) {
    const fp = `${bp}.${f.id}`;
    if (f.showIf) this.checkCondition(f.showIf, b, sectionPath, file, `${fp}.showIf`);

    const uniq = (opts: { value?: string }[] | (string | { value: string })[] | undefined, where: string) => {
      const seen = new Set<string>();
      for (const o of opts ?? []) {
        const v = typeof o === "string" ? o : (o as { value: string }).value;
        if (seen.has(v)) this.issue(3, file, where, `vaihtoehdon arvo "${v}" ei ole yksikäsitteinen`);
        seen.add(v);
      }
    };
    uniq(f.options, `${fp}.options`);

    if (f.detail !== undefined) {
      const d = allFields(b.query ?? []).find((x) => x.id === f.detail);
      if (f.type !== "yes_no") this.issue(4, file, `${fp}.detail`, `tarkenne (detail) kuuluu vain kyllä/ei-kentälle`);
      else if (!d || d.type !== "text") this.issue(4, file, `${fp}.detail`, `tarkennekenttää "${f.detail}" ei ole lohkon kyselyssä, tai se ei ole tekstikenttä`);
    }

    if (f.type === "group") {
      for (const sf of f.fields ?? []) {
        if ((f.fields?.length ?? 0) > 1 && !sf.label && sf.type !== "static" && sf.type !== "calculator") this.issue(12, file, `${fp}.${sf.id}`, `ryhmän kentältä puuttuu label`);
        this.validateField(sf, b, fp, sectionPath, file);
      }
      const gcheck = (s: string | undefined, where: string) => {
        if (!s) return;
        for (const ph of placeholders(s))
          for (const m of placeholderIssues(ph, { fields: f.fields ?? [], contextNames: this.contextNames, lookupField: (p) => (locate(this.sections, p)?.kind === "field" ? (locate(this.sections, p) as Extract<Located, { kind: "field" }>).field : undefined) }))
            this.issue(8, file, `${fp}.${where}`, m);
      };
      gcheck(f.template, "template");
      gcheck(f.itemTemplate, "itemTemplate");
    }

    if (f.type === "table") this.validateTable(f, fp, file);

    if (f.from) {
      const src = "live" in f.from ? f.from.live : f.from.copy;
      const l = this.resolveRef(src, b, bp, file, `${fp}.from`, { disabledIsError: true });
      if (l) {
        const srcType = l.kind === "field" ? l.field.type : l.kind === "column" ? l.column.answer : l.kind === "cell" ? l.column.answer : undefined;
        if (!srcType) this.issue(10, file, `${fp}.from`, `lähde "${src}" ei ole kenttä`);
        else if (srcType !== f.type) this.issue(10, file, `${fp}.from`, `lähteen tyyppi ${srcType} ei sovi kohteen tyyppiin ${f.type}`);
        else if (l.kind === "field" && f.type === "table" && !!l.field.repeat !== !!f.repeat) this.issue(10, file, `${fp}.from`, `taulukoiden pitää olla molemmat toistuvia tai kiinteitä`);
        else if (l.kind === "field" && f.type === "number" && !!l.field.pair !== !!f.pair) this.issue(10, file, `${fp}.from`, `numeropari ja yksittäinen luku eivät sovi yhteen`);
      }
    }

    if (f.type === "calculator") this.validateCalculatorField(f, b, bp, sectionPath, file);
  }

  private validateTable(f: Field, fp: string, file: string) {
    const cols = f.columns ?? [];
    const colIds = new Set<string>();
    for (const c of cols) {
      if (colIds.has(c.id)) this.issue(3, file, `${fp}.columns`, `sarakkeen tunniste "${c.id}" ei ole yksikäsitteinen`);
      colIds.add(c.id);
    }
    const rowIds = new Set<string>();
    for (const r of f.rows ?? []) {
      if (rowIds.has(r.id)) this.issue(3, file, `${fp}.rows`, `rivin tunniste "${r.id}" ei ole yksikäsitteinen`);
      rowIds.add(r.id);
    }
    if (f.lookup) {
      const at = `${fp}.lookup`;
      if (!f.repeat) this.issue(13, file, at, `lookup on käytettävissä vain toistuvassa taulukossa (repeat)`);
      const src = this.lib.find("source", f.lookup.source);
      if (!src) this.issue(4, file, `${at}.source`, `vaihtoehtolähdettä "${f.lookup.source}" ei ole`);
      const sample = ((src?.data as { items?: { data?: Record<string, string> }[] } | undefined)?.items ?? [])[0];
      for (const [cid, from] of Object.entries(f.lookup.fill)) {
        if (!colIds.has(cid)) this.issue(13, file, `${at}.fill.${cid}`, `fill viittaa olemattomaan sarakkeeseen "${cid}"`);
        else if (cols.find((c) => c.id === cid)?.answer !== "text") this.issue(13, file, `${at}.fill.${cid}`, `täytettävän sarakkeen vastaustyypin pitää olla text`);
        if (from.startsWith("data.") && src && sample && !(from.slice(5) in (sample.data ?? {}))) this.issue(13, file, `${at}.fill.${cid}`, `lähteen kohteilla ei ole tietoa "${from.slice(5)}"`);
      }
    }
    for (const g of f.columnGroups ?? []) for (const id of g.columns) if (!colIds.has(id)) this.issue(13, file, `${fp}.columnGroups`, `sarakeryhmä viittaa olemattomaan sarakkeeseen "${id}"`);

    // Tarkistus 13: solun default sopii sarakkeen tyyppiin ja vaihtoehtoihin; cells-avaimet ovat olemassa
    const rows = [...(f.rows ?? []), ...(f.suggestions ?? [])];
    for (const r of rows) {
      for (const [cid, cell] of Object.entries(r.cells ?? {})) {
        const at = `${fp}.rows.${r.id}.cells.${cid}`;
        const col = cols.find((c) => c.id === cid);
        if (!col) {
          this.issue(13, file, at, `cells viittaa olemattomaan sarakkeeseen "${cid}"`);
          continue;
        }
        if (cell.default === undefined) continue;
        const d = cell.default;
        if (col.answer === "number" && typeof d !== "number") this.issue(13, file, at, `oletusarvon pitää olla luku (sarake on numero)`);
        else if (col.answer === "text" && typeof d !== "string") this.issue(13, file, at, `oletusarvon pitää olla merkkijono (sarake on teksti)`);
        else if (col.answer === "yes_no" && d !== "yes" && d !== "no" && d !== "skipped") this.issue(13, file, at, `oletusarvon pitää olla yes, no tai skipped`);
        else if (col.answer === "choice") {
          const options = cell.options ?? r.options ?? col.options;
          if (options && !options.some((o) => (typeof o === "string" ? o : o.value) === d)) this.issue(13, file, at, `oletusarvo "${String(d)}" ei ole sarakkeen vaihtoehto`);
        }
      }
    }
  }

  private validateCalculatorField(f: Field, b: Block, bp: string, sectionPath: string, file: string) {
    const fp = `${bp}.${f.id}`;
    if (!f.calculator) return;
    const lib = this.lib.find("calculator", f.calculator);
    if (!lib) return this.issue(1, file, `${fp}.calculator`, `laskuria ${f.calculator} ei löydy luettelosta`);
    const calc = lib.data as Calculator;
    const key = `${calc.id}@${lib.version}`;
    if (!this.calculators[key]) {
      this.calculators[key] = clone(calc);
      for (const e of checkCalculator(calc)) this.issue(9, lib.path, `${fp}`, e);
    }
    for (const [inputId, binding] of Object.entries(f.inputs ?? {})) {
      const input = calc.inputs.find((i) => i.id === inputId);
      if (!input) {
        this.issue(9, file, `${fp}.inputs.${inputId}`, `laskurilla ${calc.id} ei ole syötettä "${inputId}"`);
        continue;
      }
      const src = "live" in binding ? binding.live : binding.copy;
      const l = this.resolveRef(src, b, bp, file, `${fp}.inputs.${inputId}`, { disabledIsError: true });
      if (!l) continue;
      const srcField = l.kind === "field" ? l.field : undefined;
      const srcType = srcField?.type ?? (l.kind === "column" || l.kind === "cell" ? l.column.answer : undefined);
      if (srcType !== input.type) this.issue(10, file, `${fp}.inputs.${inputId}`, `lähteen tyyppi ${srcType ?? "?"} ei sovi laskurin syötteeseen (${input.type})`);
      else if (srcField?.pair) this.issue(10, file, `${fp}.inputs.${inputId}`, `numeropari ei kelpaa laskurin syötteeksi`);
    }
    // Laskurin lausepohja (tarkistus 8/9): vain value, interpretation, unit ja syötteiden tunnisteet
    const tplStr = (f.output ?? calc.output)?.template;
    if (tplStr) {
      const allowed = new Set(["value", "interpretation", "unit", ...calc.inputs.map((i) => i.id)]);
      for (const ph of placeholders(tplStr)) if (!allowed.has(ph.name)) this.issue(9, file, `${fp}.output.template`, `${ph.raw}: laskurilla ei ole syötettä tai arvoa "${ph.name}"`);
    }
    if (f.target?.block) {
      const l = locate(this.sections, f.target.block);
      if (l?.kind !== "block") this.issue(this.isOmitted(f.target.block) ? 5 : 4, file, `${fp}.target.block`, `lohkoa "${f.target.block}" ei ole`);
      else if (f.target.mode === "cell") {
        const t = (l.block.query ?? []).find((x) => x.type === "table" && x.rows?.some((r) => r.id === f.target!.cell?.row) && x.columns?.some((c) => c.id === f.target!.cell?.column));
        if (!t) this.issue(4, file, `${fp}.target.cell`, `kohdelohkossa ei ole taulukkoa, jossa on rivi ja sarake ${f.target.cell?.row}.${f.target.cell?.column}`);
      }
    } else if (f.target?.mode === "cell") {
      const t = (b.query ?? []).find((x) => x.type === "table" && x.rows?.some((r) => r.id === f.target!.cell?.row) && x.columns?.some((c) => c.id === f.target!.cell?.column));
      if (!t) this.issue(4, file, `${fp}.target.cell`, `lohkossa ei ole taulukkoa, jossa on rivi ja sarake ${f.target.cell?.row}.${f.target.cell?.column}`);
    }
    void sectionPath;
  }

  // ---- Viittausten ratkaisu ----

  /**
   * Ratkaisee kenttäviittauksen: ensin lohkon omaan kyselyyn, sitten pohjan juuresta.
   * Ilmoittaa virheen (tarkistus 4, 5 tai 14) ja palauttaa undefined, jos viittaus ei kelpaa.
   */
  private resolveRef(ref: string, block: Block | undefined, blockPath: string, file: string, at: string, opts: { disabledIsError?: boolean } = {}): Located | undefined {
    const clean = stripIndex(ref);
    const localIds = block ? localIdsOf(block) : new Set<string>();
    const isLocal = localIds.has(head(clean));
    const abs = isLocal ? `${blockPath}.${clean}` : clean;
    let loc = locate(this.sections, abs);
    if (!loc && isLocal && !(block?.query ?? []).some((f) => f.id === head(clean))) {
      // ryhmän alikenttä: paikallinen tunniste, joka ei ole kyselyn ylätasolla
      const nested = allFields(block?.query).find((f) => f.id === head(clean));
      if (nested) return { kind: "field", path: abs, blockPath, block: block!, field: nested, list: [], index: 0 };
    }
    if (!loc) {
      // Paikallinen viittaus poistettuun kenttään: kenttä ei ole enää lohkon kyselyssä, joten kokeillaan myös lohkon polkua.
      const omitted = this.isOmitted(abs) || this.isOmitted(`${blockPath}.${clean}`);
      this.issue(omitted ? 5 : 4, file, at, omitted ? `viittaus "${ref}" kohdistuu poistettuun lohkoon tai kenttään` : `viittaus "${ref}" ei osoita mihinkään kenttään`);
      return undefined;
    }
    if (loc.kind === "section" || loc.kind === "block" || loc.kind === "row") {
      this.issue(4, file, at, `viittaus "${ref}" osoittaa kohteeseen (${loc.kind}), joka ei ole kenttä`);
      return undefined;
    }
    if (opts.disabledIsError !== false && loc.kind === "cell" && loc.row.cells?.[loc.column.id]?.disabled) {
      this.issue(14, file, at, `viittaus "${ref}" osoittaa soluun, joka on poissa käytöstä (disabled)`);
      return undefined;
    }
    return loc;
  }

  /** Varianttien määrittely ja variants-merkinnät: tunnisteet ovat osion variantteja (tarkistus 3 ja 4). */
  private checkVariants(section: ResolvedSection, path: string, file: string) {
    const ids = (section.variants ?? []).map((v) => v.id);
    if (new Set(ids).size !== ids.length) this.issue(3, file, `${path}.variants`, `varianttien tunnisteet eivät ole yksikäsitteisiä`);
    if (section.defaultVariant && !ids.includes(section.defaultVariant)) this.issue(4, file, `${path}.defaultVariant`, `oletusvarianttia "${section.defaultVariant}" ei ole`);
    const tags = (list: string[] | undefined, at: string) => {
      if (!list) return;
      if (!ids.length) this.issue(4, file, at, `variants-merkintä, mutta osiolla ei ole variantteja`);
      else for (const t of list) if (!ids.includes(t)) this.issue(4, file, at, `osiolla ei ole varianttia "${t}"`);
    };
    for (const b of section.blocks ?? []) {
      tags(b.variants, `${path}.${b.id}.variants`);
      for (const f of allFields(b.query)) tags(f.variants, `${path}.${b.id}.${f.id}.variants`);
      for (const s of b.finding?.subfindings ?? []) tags(s.variants, `${path}.${b.id}.finding.subfindings.${s.id}.variants`);
    }
  }

  private checkCondition(cond: Condition, block: Block | undefined, sectionPath: string, file: string, at: string) {
    const bp = block ? `${sectionPath}.${block.id}` : sectionPath;
    const refs = conditionRefs(cond);
    const resolved = new Map<string, ReturnType<Assembler["resolveRef"]>>();
    for (const f of refs.fields) resolved.set(f, this.resolveRef(f, block, bp, file, at));
    for (const { field, tag } of refs.tags) {
      const l = resolved.get(field);
      if (l?.kind === "field" && !(l.field.type === "choice" && (l.field.options ?? []).some((o) => typeof o !== "string" && o.tags?.includes(tag)))) {
        this.issue(4, file, at, `ehdon tag "${tag}": kentän "${field}" vaihtoehdoilla ei ole tätä tunnistetta (tags)`);
      }
    }
    for (const c of refs.contexts) if (!this.contextNames.has(c)) this.issue(6, file, at, `konteksti "${c}" ei ole määritelty pohjan context-kentässä`);
    for (const p of refs.blocks) {
      const l = locate(this.sections, p);
      if (l?.kind !== "block") this.issue(this.isOmitted(p) ? 5 : 4, file, at, `lohkoa "${p}" ei ole`);
    }
    if (refs.variants.length) {
      const sec = block ? locate(this.sections, sectionPath) : undefined;
      const ids = sec?.kind === "section" ? (sec.section.variants ?? []).map((v) => v.id) : [];
      if (!block) this.issue(4, file, at, `variant-ehto toimii vain lohkon, kentän tai alalöydöksen ehdossa`);
      else for (const v of refs.variants) if (!ids.includes(v)) this.issue(4, file, at, `osiolla ei ole varianttia "${v}"`);
    }
    for (const [a, b2] of refs.columnPairs) {
      const la = this.resolveRef(a, block, bp, file, at);
      const lb = this.resolveRef(b2, block, bp, file, at);
      if (la && la.kind !== "column") this.issue(4, file, at, `columnsEqual: "${a}" ei ole taulukon sarake`);
      if (lb && lb.kind !== "column") this.issue(4, file, at, `columnsEqual: "${b2}" ei ole taulukon sarake`);
      if (la?.kind === "column" && lb?.kind === "column" && la.path.slice(0, la.path.lastIndexOf(".")) !== lb.path.slice(0, lb.path.lastIndexOf("."))) this.issue(4, file, at, `columnsEqual: sarakkeet ovat eri taulukoissa`);
    }
  }
}

/**
 * Kokoaa pohjan. Heittää AssemblyErrorin, jos jokin kokoajan 14 tarkistuksesta epäonnistuu.
 * `templateFile` näkyy virheilmoituksissa pohjan tiedostona.
 */
export function assemble(template: Template, lib: AssembleLibrary, templateFile = `${template.id}-${template.version}.json`): ResolvedTemplate {
  return new Assembler(clone(template), lib, templateFile).run();
}

/** Kokoaa pohjan, joka haetaan kirjastosta tunnisteella (uusin versio, ellei versiota anneta). */
export function assembleById(lib: ReturnType<typeof createLibrary>, id: string, version?: string): ResolvedTemplate {
  const t = lib.template(id, version);
  if (!t) throw new AssemblyError([{ check: 1, file: "index.json", path: id, message: `pohjaa ${id}${version ? " " + version : ""} ei löydy luettelosta` }]);
  return assemble(t.data as Template, lib, t.path);
}

export { parsePlaceholder };
