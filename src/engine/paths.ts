// Polkujen ratkaisu kootussa pohjassa: osio → lohko → kenttä → (rivi, sarake, solu tai ryhmän alikenttä).

import type { Block, Column, Field, ResolvedSection, Row } from "./types";
import { splitPath } from "./util";

export type Located =
  | { kind: "section"; path: string; section: ResolvedSection; siblings: ResolvedSection[]; index: number }
  | { kind: "block"; path: string; section: ResolvedSection; sectionPath: string; block: Block; index: number }
  | { kind: "field"; path: string; blockPath: string; block: Block; field: Field; list: Field[]; index: number }
  | { kind: "row"; path: string; blockPath: string; field: Field; row: Row; index: number }
  | { kind: "column"; path: string; blockPath: string; field: Field; column: Column; index: number }
  | { kind: "cell"; path: string; blockPath: string; field: Field; row: Row; column: Column };

/** Ratkaisee kenttään kuuluvan jatkopolun (rivi, sarake, solu, alikenttä). */
function descendField(loc: Extract<Located, { kind: "field" }>, rest: string[]): Located | undefined {
  if (rest.length === 0) return loc;
  const { field } = loc;
  if (field.type === "group") {
    const list = field.fields ?? [];
    const index = list.findIndex((f) => f.id === rest[0]);
    const sub = list[index];
    if (!sub) return undefined;
    return descendField({ ...loc, path: `${loc.path}.${sub.id}`, field: sub, list, index }, rest.slice(1));
  }
  if (field.type === "table") {
    const rows = field.rows ?? [];
    const columns = field.columns ?? [];
    if (rest.length === 1) {
      const ri = rows.findIndex((r) => r.id === rest[0]);
      if (ri >= 0) return { kind: "row", path: `${loc.path}.${rest[0]}`, blockPath: loc.blockPath, field, row: rows[ri]!, index: ri };
      const ci = columns.findIndex((c) => c.id === rest[0]);
      if (ci >= 0) return { kind: "column", path: `${loc.path}.${rest[0]}`, blockPath: loc.blockPath, field, column: columns[ci]!, index: ci };
      return undefined;
    }
    if (rest.length === 2) {
      const row = rows.find((r) => r.id === rest[0]);
      const column = columns.find((c) => c.id === rest[1]);
      if (row && column) return { kind: "cell", path: `${loc.path}.${rest.join(".")}`, blockPath: loc.blockPath, field, row, column };
    }
  }
  return undefined;
}

/** Ratkaisee polun osion `section` (polku `sectionPath`) sisällä. `rel` on osion alapuolinen polku. */
export function locateFrom(section: ResolvedSection, sectionPath: string, rel: string[]): Located | undefined {
  let sec = section;
  let secPath = sectionPath;
  let siblings: ResolvedSection[] = [section];
  let secIndex = 0;
  let i = 0;
  // Alaosiot
  for (;;) {
    const next = sec.sections?.findIndex((s) => s.as === rel[i]) ?? -1;
    if (i < rel.length && next >= 0) {
      siblings = sec.sections!;
      secIndex = next;
      sec = siblings[next]!;
      secPath = `${secPath}.${sec.as}`;
      i++;
    } else break;
  }
  if (i === rel.length) return { kind: "section", path: secPath, section: sec, siblings, index: secIndex };
  const bi = sec.blocks?.findIndex((b) => b.id === rel[i]) ?? -1;
  const block = sec.blocks?.[bi];
  if (!block) return undefined;
  const blockPath = `${secPath}.${block.id}`;
  i++;
  if (i === rel.length) return { kind: "block", path: blockPath, section: sec, sectionPath: secPath, block, index: bi };
  const query = block.query ?? [];
  const fi = query.findIndex((f) => f.id === rel[i]);
  const field = query[fi];
  if (!field) return undefined;
  return descendField({ kind: "field", path: `${blockPath}.${field.id}`, blockPath, block, field, list: query, index: fi }, rel.slice(i + 1));
}

/** Ratkaisee pohjan juuresta alkavan polun. Toistuvan ryhmän järjestysnumerot ohitetaan. */
export function locate(sections: ResolvedSection[], path: string): Located | undefined {
  const segs = splitPath(path);
  const top = sections.find((s) => s.as === segs[0]);
  if (!top) return undefined;
  const loc = locateFrom(top, top.as, segs.slice(1));
  if (loc && loc.kind === "section" && loc.path === top.as) return { ...loc, siblings: sections, index: sections.indexOf(top) };
  return loc;
}

/** Käy osiot läpi järjestyksessä (syvyysjärjestys). */
export function walkSections(
  sections: ResolvedSection[],
  fn: (section: ResolvedSection, path: string, parent: ResolvedSection | undefined) => void,
  parentPath = "",
  parent?: ResolvedSection,
): void {
  for (const s of sections) {
    const path = parentPath ? `${parentPath}.${s.as}` : s.as;
    fn(s, path, parent);
    if (s.sections) walkSections(s.sections, fn, path, s);
  }
}

/** Kaikki kentät rekursiivisesti (ryhmien alikentät mukaan lukien). */
export function allFields(fields: Field[] | undefined): Field[] {
  return (fields ?? []).flatMap((f) => [f, ...(f.type === "group" ? allFields(f.fields) : [])]);
}
