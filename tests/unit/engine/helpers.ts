import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createLibrary, type AssembleLibrary } from "../../../src/engine/assemble";
import type { Calculator, Component, Index, IndexEntry, Interview, RecordState, Template } from "../../../src/engine/types";

const root = join(import.meta.dirname, "..", "..", "..");
export const readJson = <T = unknown>(...parts: string[]): T => JSON.parse(readFileSync(join(root, ...parts), "utf8")) as T;

/** Sovelluksen oikea kirjasto: public/pohjat/ sellaisenaan. */
export function realLibrary() {
  const index = readJson<Index>("public", "pohjat", "index.json");
  return createLibrary(index.files.map((entry) => ({ entry, data: readJson("public", "pohjat", entry.path) })));
}

/** Esimerkkipotilas tallennusmuodossa. */
export function exampleRecord() {
  const exp = readJson<{ records: Record<string, unknown>[] }>("tests", "fixtures", "export.esimerkki-rintakipu.json");
  return exp.records[0] as unknown as {
    resolvedTemplate: import("../../../src/engine/types").ResolvedTemplate;
    answers: RecordState["answers"];
    blocks: RecordState["blocks"];
    sections?: RecordState["sections"];
    ruleOverrides?: RecordState["ruleOverrides"];
  };
}

/** Pieni testikirjasto muistissa olevista tiedostoista. */
export function memLibrary(files: { components?: Component[]; calculators?: Calculator[]; interviews?: Interview[] }): AssembleLibrary {
  const entries: { entry: IndexEntry; data: unknown }[] = [];
  for (const c of files.components ?? []) entries.push({ entry: { kind: "component", id: c.id, version: c.version, path: `${c.id}-${c.version}.json`, sha256: "x" }, data: c });
  for (const c of files.calculators ?? []) entries.push({ entry: { kind: "calculator", id: c.id, version: c.version, path: `${c.id}-${c.version}.json`, sha256: "x" }, data: c });
  for (const c of files.interviews ?? []) entries.push({ entry: { kind: "interview", id: c.id, version: c.version, path: `${c.id}-${c.version}.json`, sha256: "x" }, data: c });
  return createLibrary(entries);
}

export const comp = (id: string, rest: Partial<Component>, version = "1.0.0"): Component => ({ schemaVersion: 1, id, version, title: id, ...rest }) as Component;

export const tpl = (rest: Partial<Template> & Pick<Template, "sections">): Template => ({ schemaVersion: 1, id: "t", version: "1.0.0", title: "T", ...rest }) as Template;

export const emptyState = (): RecordState => ({ answers: {}, blocks: {} });
