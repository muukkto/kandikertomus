import type { BlockView, Evaluation } from "../../engine/evaluate";
import type { Field, Option } from "../../engine/types";

/** Pikahaun tulos (NOP-17): lohko ja se kysymys, jonka perusteella lohko löytyi. */
export interface SearchHit {
  bv: BlockView;
  /** Osuman tarkempi kohde (kenttä, vaihtoehto tai alalöydös), jos osuma ei ole lohkon otsikossa. */
  via?: string;
}

const optionLabel = (o: Option): string => (typeof o === "string" ? o : o.label);
const norm = (s: string) => s.toLowerCase();

/** Lohkon haettavat tekstit otsikon jälkeen: kentät, vaihtoehdot, sarakkeet ja alalöydökset. */
function terms(bv: BlockView): string[] {
  const out: string[] = [];
  const field = (f: Field) => {
    if (f.label) out.push(f.label);
    for (const o of f.options ?? []) out.push(optionLabel(o));
    for (const c of f.columns ?? []) {
      out.push(c.label);
      for (const o of c.options ?? []) out.push(optionLabel(o));
    }
  };
  for (const f of bv.block.query ?? []) field(f);
  for (const s of bv.block.finding?.subfindings ?? []) out.push(s.label);
  return out;
}

/**
 * Hakee kertomuksen näkyvistä lohkoista kirjoitetulla tekstillä. Kaikkien hakusanojen on löydyttävä lohkon
 * otsikosta tai sen kysymyksistä. Järjestys: otsikon alku, sanan alku otsikossa, muu osuma otsikossa, kysymys.
 */
export function searchBlocks(ev: Evaluation, query: string, limit = 10, only?: ReadonlySet<string>): SearchHit[] {
  const tokens = norm(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const hits: { hit: SearchHit; score: number; order: number }[] = [];
  let order = 0;
  for (const s of ev.flat) {
    if (s.hidden) continue;
    for (const bv of s.blocks) {
      order++;
      if (bv.hidden || bv.state === "static" || (only && !only.has(bv.path))) continue;
      const label = norm(bv.block.label);
      const extra = terms(bv);
      const all = [label, ...extra.map(norm)];
      if (!tokens.every((t) => all.some((x) => x.includes(t)))) continue;
      const inLabel = tokens.every((t) => label.includes(t));
      const wordStart = tokens.every((t) => label.split(/[\s/,(-]+/).some((w) => w.startsWith(t)));
      const score = inLabel ? (label.startsWith(tokens[0]!) ? 3 : wordStart ? 2 : 1) : 0;
      const via = inLabel ? undefined : extra.find((x) => tokens.some((t) => norm(x).includes(t)));
      hits.push({ hit: { bv, ...(via ? { via } : {}) }, score, order });
    }
  }
  return hits
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((h) => h.hit);
}
