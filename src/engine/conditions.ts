// Ehdot (KEN-15, KEN-16). Ehdot ovat dataa; niissä ei suoriteta koodia.

import type { BlockStateName, Condition, Option } from "./types";
import { has, toNumber } from "./util";

export interface CondEnv {
  /** Kentän vastaus: lohkon sisäinen kentän tunniste tai pohjan juuresta alkava polku. */
  field(path: string): unknown;
  /** Kontekstiarvo, esim. `potilas.sukupuoli`. */
  context(name: string): unknown;
  /** Lohkon tila polulla; `undefined`, jos lohkoa ei ole tai se ei ole näkyvissä. */
  blockState(path: string): BlockStateName | undefined;
  /** Taulukon kahden sarakkeen arvot ovat jokaisella täytetyllä rivillä samat. */
  columnsEqual(a: string, b: string): boolean;
  /** Valitun vaihtoehdon (tai monivalinnassa valittujen) tunnisteet (`tags`); tyhjä, jos kenttä ei ole valinta. */
  tagsOf?(path: string): string[];
  /** Lohkon osion aktiivinen variantti; undefined, jos osiolla ei ole variantteja tai ehto ei liity lohkoon. */
  variant?(): string | undefined;
}

/** `filled` täyttyy myös normaalista ja poikkeavasta löydöksestä, koska ne ovat käsiteltyjä. */
export function stateMatches(actual: BlockStateName | undefined, wanted: BlockStateName): boolean {
  if (!actual) return false;
  if (wanted === "filled") return actual === "filled" || actual === "normal" || actual === "abnormal";
  return actual === wanted;
}

function equalsValue(v: unknown, expected: unknown): boolean {
  if (v === expected) return true;
  if (typeof expected === "number" && typeof v === "string" && has(v)) return toNumber(v) === expected;
  if (typeof expected === "string" && typeof v === "number") return String(v) === expected;
  return false;
}

/** Valittujen vaihtoehtojen `tags`-tunnisteet. */
export function tagsOfValue(options: Option[] | undefined, value: unknown): string[] {
  const picked = Array.isArray(value) ? value : [value];
  const out: string[] = [];
  for (const o of options ?? []) {
    if (typeof o === "string" || !o.tags) continue;
    if (picked.some((v) => equalsValue(v, o.value))) out.push(...o.tags);
  }
  return out;
}

export function evalCondition(cond: Condition | undefined, env: CondEnv): boolean {
  if (!cond) return true;
  if (cond.all) return cond.all.every((c) => evalCondition(c, env));
  if (cond.any) return cond.any.some((c) => evalCondition(c, env));
  if (cond.not) return !evalCondition(cond.not, env);
  if (cond.columnsEqual) return env.columnsEqual(cond.columnsEqual[0], cond.columnsEqual[1]);
  if (cond.variant !== undefined) {
    const now = env.variant?.();
    return now !== undefined && (Array.isArray(cond.variant) ? cond.variant : [cond.variant]).includes(now);
  }

  if (cond.block !== undefined) return cond.state !== undefined && stateMatches(env.blockState(cond.block), cond.state);

  if (cond.tag !== undefined) return cond.field !== undefined && (env.tagsOf?.(cond.field) ?? []).includes(cond.tag);

  let v: unknown;
  if (cond.field !== undefined) v = env.field(cond.field);
  else if (cond.context !== undefined) v = env.context(cond.context);
  else return false;

  if ("equals" in cond) return equalsValue(v, cond.equals);
  if ("includes" in cond) return Array.isArray(v) ? v.some((x) => equalsValue(x, cond.includes)) : false;
  if ("gt" in cond) return has(v) && toNumber(v) > (cond.gt as number);
  if ("lt" in cond) return has(v) && toNumber(v) < (cond.lt as number);
  if ("empty" in cond) return !has(v) === cond.empty;
  return false;
}

/** Kaikki ehdossa viitatut kohteet. Kokoaja tarkistaa niiden olemassaolon (tarkistus 4). */
export interface CondRefs {
  fields: string[];
  contexts: string[];
  blocks: string[];
  columnPairs: [string, string][];
  variants: string[];
  /** Ehdot `tag`: kenttä ja tunniste (kokoaja tarkistaa, että valinnalla on tunniste). */
  tags: { field: string; tag: string }[];
}

export function conditionRefs(cond: Condition | undefined, into: CondRefs = { fields: [], contexts: [], blocks: [], columnPairs: [], variants: [], tags: [] }): CondRefs {
  if (!cond) return into;
  cond.all?.forEach((c) => conditionRefs(c, into));
  cond.any?.forEach((c) => conditionRefs(c, into));
  if (cond.not) conditionRefs(cond.not, into);
  if (cond.columnsEqual) into.columnPairs.push(cond.columnsEqual);
  if (cond.variant !== undefined) into.variants.push(...(Array.isArray(cond.variant) ? cond.variant : [cond.variant]));
  if (cond.field !== undefined) into.fields.push(cond.field);
  if (cond.tag !== undefined && cond.field !== undefined) into.tags.push({ field: cond.field, tag: cond.tag });
  if (cond.context !== undefined) into.contexts.push(cond.context);
  if (cond.block !== undefined) into.blocks.push(cond.block);
  return into;
}

/** Palauttaa uuden ehdon, jossa viitatut polut on muunnettu. Alkuperäistä ei muuteta. */
export function mapCondition(
  cond: Condition,
  map: { field?: (p: string) => string; block?: (p: string) => string; columnsEqual?: (p: string) => string },
): Condition {
  const out: Condition = { ...cond };
  if (cond.all) out.all = cond.all.map((c) => mapCondition(c, map));
  if (cond.any) out.any = cond.any.map((c) => mapCondition(c, map));
  if (cond.not) out.not = mapCondition(cond.not, map);
  if (cond.field !== undefined && map.field) out.field = map.field(cond.field);
  if (cond.block !== undefined && map.block) out.block = map.block(cond.block);
  if (cond.columnsEqual && map.columnsEqual) out.columnsEqual = [map.columnsEqual(cond.columnsEqual[0]), map.columnsEqual(cond.columnsEqual[1])];
  return out;
}
