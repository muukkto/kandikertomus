// Esikatselu paikallisesta pohja- tai komponenttitiedostosta ennen julkaisua (POH-17).
// Valitut tiedostot tarkistetaan skeemoilla ja yhdistetään laitteella oleviin pohjiin: paikallinen tiedosto
// korvaa saman tunnuksen ja pääversion tiedoston. Kokoajan virheet kerrotaan tiedostoineen ja polkuineen (POH-10).

import { assemble, AssemblyError, formatIssue, type AssembleLibrary, type LibFile } from "../engine/assemble";
import type { Component, FileKind, ResolvedTemplate, Template } from "../engine/types";
import { compareSemVer, parseRef, parseSemVer } from "../engine/util";
import { tr } from "../i18n";

export interface LocalFile {
  name: string;
  /** Tiedoston sisältö tekstinä. */
  text: string;
}

export interface LocalValidators {
  validateTemplate: ValidatorFn;
  validateComponent: ValidatorFn;
  validateCalculator: ValidatorFn;
  validateSource: ValidatorFn;
  validateInterview: ValidatorFn;
}
type ValidatorFn = ((data: unknown) => boolean) & { errors?: unknown };

export type LocalPreview = { ok: true; resolved: ResolvedTemplate; root: string; files: string[] } | { ok: false; errors: string[] };

interface Parsed {
  name: string;
  kind: Extract<FileKind, "template" | "component" | "calculator" | "source" | "interview">;
  data: Record<string, unknown> & { id: string; version: string };
}

const KINDS = ["template", "component", "calculator", "source", "interview"] as const;

/**
 * Tiedoston tyyppi `$schema`-kentästä (POH-16). Ilman sitä tyyppi päätellään sisällöstä: pohjalla on
 * aloitusosio, konteksti, ryhmät tai säännöt; komponentilla lohkoja, vaatimuksia tai parametreja.
 */
export function classify(data: unknown): Parsed["kind"] | undefined {
  if (!data || typeof data !== "object" || Array.isArray(data)) return undefined;
  const d = data as Record<string, unknown>;
  const s = typeof d.$schema === "string" ? d.$schema.split("/").pop()!.replace(".schema.json", "") : "";
  if ((KINDS as readonly string[]).includes(s)) return s as Parsed["kind"];
  if (Array.isArray(d.items) && d.origin) return "source";
  if (Array.isArray(d.steps)) return "interview";
  if (d.inputs || d.method || d.formula || d.scoring) return "calculator";
  if (["startSection", "context", "groups", "rules", "locale"].some((k) => k in d)) return "template";
  if (Array.isArray(d.blocks) || ["requires", "params", "layout", "skipLabel", "hideable"].some((k) => k in d)) return "component";
  return Array.isArray(d.sections) ? "template" : undefined;
}

const describe = (errs: unknown) =>
  (Array.isArray(errs) ? (errs as { instancePath?: string; message?: string }[]) : [])
    .slice(0, 4)
    .map((e) => `${e.instancePath || "(juuri)"}: ${e.message ?? "virheellinen"}`)
    .join("; ");

/** Paikalliset tiedostot laitteella olevien päälle: sama tunnus ja pääversio korvautuu. */
export function overlayLibrary(base: AssembleLibrary, local: { kind: "component" | "calculator" | "source" | "interview"; id: string; version: string; path: string; data: unknown }[]): AssembleLibrary {
  return {
    find(kind, ref): LibFile | undefined {
      const r = parseRef(ref);
      const hits = local.filter((l) => l.kind === kind && r && l.id === r.id && parseSemVer(l.version)?.major === r.major).sort((a, b) => compareSemVer(b.version, a.version));
      const h = hits[0];
      return h ? { id: h.id, version: h.version, path: h.path, data: h.data } : base.find(kind, ref);
    },
  };
}

const slug = (id: string) => id.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").toLowerCase() || "esikatselu";

/**
 * Kokoaa esikatseltavan pohjan valituista tiedostoista. Jos mukana on pohja, se kootaan; muuten koottavaksi
 * valitaan komponentti, jota muut valitut komponentit eivät käytä.
 */
export function buildLocalPreview(files: LocalFile[], base: AssembleLibrary, validators: LocalValidators): LocalPreview {
  const errors: string[] = [];
  const parsed: Parsed[] = [];
  for (const f of files) {
    let data: unknown;
    try {
      data = JSON.parse(f.text);
    } catch {
      errors.push(tr("localTemplate.eiJson", { name: f.name }));
      continue;
    }
    const kind = classify(data);
    if (!kind) {
      errors.push(tr("localTemplate.tuntematon", { name: f.name }));
      continue;
    }
    const validate = { template: validators.validateTemplate, component: validators.validateComponent, calculator: validators.validateCalculator, source: validators.validateSource, interview: validators.validateInterview }[kind];
    if (!validate(data)) {
      errors.push(tr("localTemplate.skeemavirhe", { name: f.name, details: describe(validate.errors) }));
      continue;
    }
    parsed.push({ name: f.name, kind, data: data as Parsed["data"] });
  }
  if (errors.length) return { ok: false, errors };

  const templates = parsed.filter((p) => p.kind === "template");
  const components = parsed.filter((p) => p.kind === "component");
  if (templates.length > 1) return { ok: false, errors: [tr("localTemplate.useitaPohjia", { names: templates.map((t) => t.name).join(", ") })] };
  if (!templates.length && !components.length) return { ok: false, errors: [tr("localTemplate.eiPohjaaEiKomponenttia")] };

  const local = parsed.filter((p) => p.kind !== "template").map((p) => ({ kind: p.kind as "component" | "calculator" | "source" | "interview", id: p.data.id, version: p.data.version, path: p.name, data: p.data }));
  const lib = overlayLibrary(base, local);

  let template: Template;
  let rootName: string;
  if (templates.length) {
    template = templates[0]!.data as unknown as Template;
    rootName = templates[0]!.name;
  } else {
    // Juurikomponentti: ei muiden valittujen komponenttien käyttämä
    const used = new Set(components.flatMap((c) => usesOf(c.data as unknown as Component)));
    const roots = components.filter((c) => !used.has(c.data.id));
    if (roots.length !== 1) return { ok: false, errors: [tr("localTemplate.juurikomponenttiEpaselva", { names: components.map((c) => c.name).join(", ") })] };
    const c = roots[0]!;
    const major = parseSemVer(c.data.version)?.major ?? 1;
    template = { schemaVersion: 1, id: "esikatselu", version: "0.0.0", title: String(c.data.title), sections: [{ use: `${c.data.id}@${major}`, as: slug(c.data.id) }] } as Template;
    rootName = c.name;
  }

  try {
    return { ok: true, resolved: assemble(template, lib, rootName), root: rootName, files: parsed.map((p) => p.name) };
  } catch (e) {
    if (e instanceof AssemblyError) return { ok: false, errors: e.issues.map(formatIssue) };
    throw e;
  }
}

/** Komponentin käyttämät komponentit (`use`-viittaukset), pääversiot poistettuna. */
function usesOf(c: Component): string[] {
  const out: string[] = [];
  const walk = (entries: Component["sections"]) => {
    for (const e of entries ?? []) {
      if ("use" in e) out.push(e.use.split("@")[0]!);
      else walk((e as { sections?: Component["sections"] }).sections);
    }
  };
  walk(c.sections);
  return out;
}
