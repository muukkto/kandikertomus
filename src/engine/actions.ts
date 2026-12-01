// Kertomuksen muutostoiminnot (KEN-11–14, NOP-03–05, NOP-08, GEN-06, GEN-07).
// Jokainen funktio on puhdas: ottaa vastaan kertomuksen tilan ja palauttaa uuden.
// Käyttöliittymä säilyttää edellisen tilan kumoamista varten (NOP-08, GEN-10).

import { evaluate, type BlockView, type Evaluation } from "./evaluate";
import { locate } from "./paths";
import type { BlockRecord, Field, RecordState, ResolvedTemplate, Row, TextRecord } from "./types";
import { clone, deepEqual, has, isPlainObject, stripIndex } from "./util";

const emptyRecord = (): BlockRecord => ({ state: "missing" });

function mutable(rec: RecordState): RecordState {
  return { answers: { ...rec.answers }, blocks: { ...rec.blocks }, sections: rec.sections ? { ...rec.sections } : undefined, ruleOverrides: rec.ruleOverrides ? { ...rec.ruleOverrides } : undefined };
}

function view(tpl: ResolvedTemplate, rec: RecordState, path: string): { ev: Evaluation; bv: BlockView } {
  const ev = evaluate(tpl, rec);
  const bv = ev.block(path);
  if (!bv) throw new Error(`Lohkoa ${path} ei ole`);
  return { ev, bv };
}

/** Kirjoittaa johdetut tiedot takaisin tallennettuun tilaan: tekstin tila, `generated` ja lohkon `state`. */
export function settle(tpl: ResolvedTemplate, rec: RecordState): RecordState {
  const ev = evaluate(tpl, rec);
  const next = mutable(rec);
  for (const [path, br] of Object.entries(rec.blocks)) {
    const bv = ev.block(path);
    if (!bv) continue;
    const nb: BlockRecord = { ...br };
    if (nb.text) {
      const t: TextRecord = { ...nb.text };
      if (t.textState === "edited" && t.generated !== bv.generated) t.textState = "stale";
      else if (t.textState === "stale" && t.generated === bv.generated) t.textState = "edited";
      else if (t.textState === "synced") t.generated = bv.generated;
      nb.text = t;
    }
    if (nb.state !== "skipped") nb.state = nb.finding || bv.state === "filled" ? "filled" : "missing";
    if (nb.review && bv.state === "missing") delete nb.review; // tarkistusmerkintä on mielekäs vain käsitellylle lohkolle
    const meaningful = Object.keys(nb).some((k) => k !== "state") || nb.state !== "missing";
    if (meaningful) next.blocks[path] = nb;
    else delete next.blocks[path];
  }
  if (next.sections) {
    for (const [p, s] of Object.entries(next.sections)) if (!s.skipped && !s.hidden && !s.variant && !has(s.skipReason)) delete next.sections[p];
    if (!Object.keys(next.sections).length) delete next.sections;
  }
  if (next.ruleOverrides && !Object.keys(next.ruleOverrides).length) delete next.ruleOverrides;
  return next;
}

function withBlock(tpl: ResolvedTemplate, rec: RecordState, path: string, fn: (br: BlockRecord, next: RecordState) => void): RecordState {
  const next = mutable(rec);
  const br = clone(next.blocks[path] ?? emptyRecord());
  fn(br, next);
  next.blocks[path] = br;
  return settle(tpl, next);
}

// ---- Vastaukset ----

const fieldInfo = (tpl: ResolvedTemplate, path: string) => {
  const l = locate(tpl.sections, stripIndex(path));
  return l?.kind === "field" ? l : undefined;
};

/** Poistaa taulukon vastauksesta soveltumattomien solujen arvot (tarkistus 14). */
function stripDisabledCells(f: Field, v: unknown): unknown {
  if (f.type !== "table" || f.repeat || !isPlainObject(v)) return v;
  const out: Record<string, unknown> = {};
  for (const [rid, row] of Object.entries(v)) {
    const r = f.rows?.find((x) => x.id === rid);
    if (!isPlainObject(row)) continue;
    const cells = Object.fromEntries(Object.entries(row).filter(([cid, x]) => !r?.cells?.[cid]?.disabled && x !== undefined));
    if (Object.keys(cells).length) out[rid] = cells;
  }
  return Object.keys(out).length ? out : undefined;
}

const isEmptyAnswer = (v: unknown) => !has(v) || (isPlainObject(v) && Object.keys(v).length === 0);

/** Asettaa kentän vastauksen. Tyhjä arvo poistaa vastauksen. */
export function setAnswer(tpl: ResolvedTemplate, rec: RecordState, fieldPath: string, value: unknown): RecordState {
  const info = fieldInfo(tpl, fieldPath);
  const v = info ? stripDisabledCells(info.field, value) : value;
  const next = mutable(rec);
  if (isEmptyAnswer(v) && !(Array.isArray(v) && v.length === 0 && info?.field.repeat)) delete next.answers[fieldPath];
  else next.answers[fieldPath] = v;
  if (info?.block.finding) {
    const finding = info.block.finding;
    const br = next.blocks[info.blockPath];
    const filled = !isEmptyAnswer(v) && !(Array.isArray(v) && v.length === 0);
    // Normaaliksi merkityn lohkon normaalivastauksen muutos tekee löydöksestä poikkeavan (KEN-13). Samoin piirros:
    // normaaliksi merkittyyn lohkoon piirretty viiva (esim. arpi) on poikkeava löydös, eikä normaaliteksti saa jäädä voimaan.
    const drewFigure = info.field.type === "figure" && filled;
    if (br?.finding === "normal" && ((finding.normalAnswers && info.field.id in normalFieldValues(finding.normalAnswers)) || drewFigure)) {
      next.blocks[info.blockPath] = { ...br, finding: "abnormal" };
    } else if (!br?.finding && filled && !finding.subfindings) {
      // Kyselyn täyttäminen käsittelemättömässä löydöslohkossa on poikkeava löydös.
      next.blocks[info.blockPath] = { ...(br ?? emptyRecord()), state: "filled", finding: "abnormal" };
    } else if (br?.finding === "abnormal" && !filled && !finding.subfindings) {
      // Viimeinenkin vastaus tyhjennetty: lohko on taas käsittelemätön, ellei sillä ole omaa tekstiä.
      const after = evaluate(tpl, next).block(info.blockPath);
      if (after && !after.text && !after.table) {
        const { finding: _f, ...rest } = br;
        void _f;
        next.blocks[info.blockPath] = { ...rest, state: "missing" };
      }
    }
  }
  return settle(tpl, next);
}

/** `normalAnswers`-avaimet kenttien tunnisteiksi: `taulukko` tai `taulukko.rivi.sarake` → `taulukko`. */
function normalFieldValues(normal: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(normal)) {
    const [id, ...rest] = k.split(".");
    if (!rest.length) out[id!] = v;
    else {
      let cur = (out[id!] ??= {}) as Record<string, unknown>;
      rest.forEach((seg, i) => {
        if (i === rest.length - 1) cur[seg] = v;
        else cur = (cur[seg] ??= {}) as Record<string, unknown>;
      });
    }
  }
  return out;
}

function normalAnswerEntries(tpl: ResolvedTemplate, blockPath: string): [string, unknown][] {
  const l = locate(tpl.sections, blockPath);
  if (l?.kind !== "block" || !l.block.finding?.normalAnswers) return [];
  return Object.entries(normalFieldValues(l.block.finding.normalAnswers)).map(([id, v]) => [`${blockPath}.${id}`, v]);
}

const deepMerge = (a: unknown, b: unknown): unknown => (isPlainObject(a) && isPlainObject(b) ? { ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, deepMerge(a[k], v)])) } : clone(b));

// ---- Löydökset ----

function clearSkip(br: BlockRecord) {
  delete br.skipReason;
  delete br.skipText;
  delete br.prevState;
}

/** Normaali-painike (NOP-04): asettaa löydöksen normaaliksi, uusi napautus poistaa valinnan. */
export function toggleNormal(tpl: ResolvedTemplate, rec: RecordState, blockPath: string): RecordState {
  const { bv } = view(tpl, rec, blockPath);
  if (!bv.block.finding) throw new Error(`Lohko ${blockPath} ei ole löydöslohko`);
  const entries = normalAnswerEntries(tpl, blockPath);
  const next = mutable(rec);
  if (bv.finding === "normal" && bv.state !== "skipped") {
    // Poistetaan valinta; normaalivastaukset poistetaan vain, jos käyttäjä ei ole muuttanut niitä.
    for (const [p, v] of entries) if (deepEqual(next.answers[p], v)) delete next.answers[p];
    const br = clone(next.blocks[blockPath] ?? emptyRecord());
    delete br.finding;
    br.state = "missing";
    next.blocks[blockPath] = br;
    return settle(tpl, next);
  }
  for (const [p, v] of entries) next.answers[p] = deepMerge(next.answers[p], v);
  const br = clone(next.blocks[blockPath] ?? emptyRecord());
  clearSkip(br);
  br.state = "filled";
  br.finding = "normal";
  delete br.subfindings;
  delete br.text;
  next.blocks[blockPath] = br;
  return settle(tpl, next);
}

/** Alalöydöksen tila ja poikkeava teksti. Löydös on poikkeava, jos jokin alalöydös on poikkeava (KEN-13). */
export function setSubfinding(tpl: ResolvedTemplate, rec: RecordState, blockPath: string, subId: string, state: "normal" | "abnormal", text = ""): RecordState {
  const { bv } = view(tpl, rec, blockPath);
  if (!bv.block.finding?.subfindings?.some((s) => s.id === subId)) throw new Error(`Alalöydöstä ${subId} ei ole lohkossa ${blockPath}`);
  return withBlock(tpl, rec, blockPath, (br) => {
    clearSkip(br);
    const subs = { ...(br.subfindings ?? {}) };
    if (state === "normal") delete subs[subId];
    else subs[subId] = { state, ...(text ? { text } : {}) };
    if (Object.keys(subs).length) br.subfindings = subs;
    else delete br.subfindings;
    br.finding = Object.keys(subs).length ? "abnormal" : "normal";
    br.state = "filled";
  });
}

// ---- Ohitus (KEN-11, KEN-12) ----

const prevStateOf = (bv: BlockView): BlockRecord["prevState"] => (bv.state === "normal" || bv.state === "abnormal" || bv.state === "filled" ? bv.state : "missing");

/** Ohittaa lohkon käyttäjän tietoisena valintana. Aiempi tila ja vastaukset säilyvät. */
export function skipBlock(tpl: ResolvedTemplate, rec: RecordState, blockPath: string, reason?: string): RecordState {
  const { bv } = view(tpl, rec, blockPath);
  return withBlock(tpl, rec, blockPath, (br) => {
    if (br.state !== "skipped") br.prevState = prevStateOf(bv);
    br.state = "skipped";
    if (reason?.trim()) br.skipReason = reason.trim();
    else delete br.skipReason;
  });
}

export function unskipBlock(tpl: ResolvedTemplate, rec: RecordState, blockPath: string): RecordState {
  return withBlock(tpl, rec, blockPath, (br) => {
    const prev = br.prevState ?? "missing";
    clearSkip(br);
    if (prev === "normal" || prev === "abnormal") {
      br.state = "filled";
      br.finding = prev;
    } else br.state = prev;
  });
}

export function setSkipReason(tpl: ResolvedTemplate, rec: RecordState, blockPath: string, reason: string): RecordState {
  return withBlock(tpl, rec, blockPath, (br) => {
    if (reason.trim()) br.skipReason = reason.trim();
    else delete br.skipReason;
  });
}

/**
 * Valitsee osion variantin (laajuuden). Käyttäjän valinta voittaa säännön ja oletuksen. Muiden varianttien lohkojen
 * vastaukset säilyvät, joten paluu toiseen varianttiin palauttaa ne (vrt. KEN-14).
 */
export function setVariant(tpl: ResolvedTemplate, rec: RecordState, sectionPath: string, variant: string): RecordState {
  const l = locate(tpl.sections, sectionPath);
  if (l?.kind !== "section" || !l.section.variants?.some((v) => v.id === variant)) return rec;
  if (rec.sections?.[sectionPath]?.variant === variant) return rec;
  const next = mutable(rec);
  next.sections = { ...(next.sections ?? {}), [sectionPath]: { ...(next.sections?.[sectionPath] ?? {}), variant } };
  return settle(tpl, next);
}

/**
 * Merkitsee käsitellyn lohkon tarkistettavaksi tai tarkistetuksi. Tarkistettava lohko näyttää ja lasketaan
 * puuttuvaksi (ei tulostu, näkyy valmiiksi merkitsemisen luettelossa), mutta sen sisältö ja vastaukset säilyvät.
 * Käsittelemättömään lohkoon merkinnällä ei ole vaikutusta.
 */
export function toggleReview(tpl: ResolvedTemplate, rec: RecordState, path: string): RecordState {
  const bv = evaluate(tpl, rec).block(path);
  if (!bv || bv.state === "missing" || bv.state === "static") return rec;
  const next = mutable(rec);
  const br = { ...(next.blocks[path] ?? emptyRecord()) };
  if (br.review) delete br.review;
  else br.review = true;
  next.blocks[path] = br;
  return settle(tpl, next);
}

export function skipSection(tpl: ResolvedTemplate, rec: RecordState, sectionPath: string, reason?: string): RecordState {
  const next = mutable(rec);
  next.sections = { ...(next.sections ?? {}), [sectionPath]: { ...(next.sections?.[sectionPath] ?? {}), skipped: true, ...(reason?.trim() ? { skipReason: reason.trim() } : {}) } };
  return settle(tpl, next);
}

export function unskipSection(tpl: ResolvedTemplate, rec: RecordState, sectionPath: string): RecordState {
  const next = mutable(rec);
  if (next.sections?.[sectionPath]) {
    const { skipped: _s, skipReason: _r, ...rest } = next.sections[sectionPath]!;
    void _s;
    void _r;
    next.sections = { ...next.sections, [sectionPath]: rest };
  }
  return settle(tpl, next);
}

// ---- Piilotus (KEN-14) ----

/** "Piilota tästä kertomuksesta". Vastaukset säilyvät. */
export function hideBlock(tpl: ResolvedTemplate, rec: RecordState, blockPath: string): RecordState {
  const next = mutable(rec);
  if (next.ruleOverrides?.[blockPath]) {
    next.ruleOverrides = { ...next.ruleOverrides };
    delete next.ruleOverrides[blockPath];
  }
  next.blocks[blockPath] = { ...(next.blocks[blockPath] ?? emptyRecord()), hidden: true };
  return settle(tpl, next);
}

/**
 * Palauttaa piilotetun lohkon. Jos ehto tai sääntö pitää sen silti piilossa, käsin tehty valinta
 * ohittaa ne (`ruleOverrides`).
 */
export function restoreBlock(tpl: ResolvedTemplate, rec: RecordState, blockPath: string): RecordState {
  const next = mutable(rec);
  const br = next.blocks[blockPath];
  if (br?.hidden) {
    const { hidden: _h, ...rest } = br;
    void _h;
    next.blocks[blockPath] = rest;
  }
  const after = evaluate(tpl, next).block(blockPath);
  if (after?.hidden === "condition" || after?.hidden === "rule") next.ruleOverrides = { ...(next.ruleOverrides ?? {}), [blockPath]: "show" };
  return settle(tpl, next);
}

export function hideSection(tpl: ResolvedTemplate, rec: RecordState, sectionPath: string): RecordState {
  const next = mutable(rec);
  if (next.ruleOverrides?.[sectionPath]) {
    next.ruleOverrides = { ...next.ruleOverrides };
    delete next.ruleOverrides[sectionPath];
  }
  next.sections = { ...(next.sections ?? {}), [sectionPath]: { ...(next.sections?.[sectionPath] ?? {}), hidden: true } };
  return settle(tpl, next);
}

export function restoreSection(tpl: ResolvedTemplate, rec: RecordState, sectionPath: string): RecordState {
  const next = mutable(rec);
  if (next.sections?.[sectionPath]) {
    const { hidden: _h, ...rest } = next.sections[sectionPath]!;
    void _h;
    next.sections = { ...next.sections, [sectionPath]: rest };
  }
  const after = evaluate(tpl, next).section(sectionPath);
  if (after?.hidden === "condition" || after?.hidden === "rule") next.ruleOverrides = { ...(next.ruleOverrides ?? {}), [sectionPath]: "show" };
  return settle(tpl, next);
}

// ---- Tekstin muokkaus (GEN-06, GEN-07) ----

/**
 * Tallentaa lohkon tekstin käyttäjän muokkauksen jälkeen. Sovellus tunnistaa itse, onko kyseessä
 * lisäys (muodostettu osa säilyy tekstissä muuttumattomana) vai muodostetun osan muutos (NOP-03).
 */
export function commitText(tpl: ResolvedTemplate, rec: RecordState, blockPath: string, input: string): RecordState {
  const { bv } = view(tpl, rec, blockPath);
  const block = bv.block;
  const v = input;
  const d = v.trim();

  return withBlock(tpl, rec, blockPath, (br) => {
    if (bv.state === "skipped") {
      if (d && d !== bv.skipText) br.skipText = d;
      else delete br.skipText;
      return;
    }
    // Taulukkona esitettävässä lohkossa oma teksti tulostuu taulukon alle (suffix).
    if (bv.outputStyle === "table" && !(block.finding && bv.finding === "normal" && bv.generated)) {
      if (d) {
        br.text = { generated: "", suffix: d, textState: "synced" };
        if (block.finding && bv.finding !== "normal") {
          br.finding = "abnormal";
          br.state = "filled";
        }
      } else delete br.text;
      return;
    }
    // Löydöslohko ilman alalöydöksiä: normaaliteksti → normaali, muu teksti → poikkeava, tyhjä → käsittelemätön
    if (block.finding && !block.finding.subfindings) {
      if (!d) {
        delete br.finding;
        delete br.text;
        br.state = "missing";
      } else if (bv.normalText && d === bv.normalText.trim()) {
        br.finding = "normal";
        br.state = "filled";
        delete br.text;
      } else {
        br.finding = "abnormal";
        br.state = "filled";
        br.text = { generated: "", prefix: d, textState: "synced" };
      }
      return;
    }
    // Alalöydöslohko, jota ei ole vielä käsitelty: kirjoitettu teksti korvaa muodostetun kokonaan.
    if (block.finding && !bv.finding && d) {
      br.finding = "abnormal";
      br.state = "filled";
      br.text = { generated: bv.generated, edited: v, textState: "edited" };
      return;
    }
    const g = bv.generated.trim();
    if (!g) {
      if (d) br.text = { generated: "", prefix: v, textState: "synced" };
      else delete br.text;
      return;
    }
    const i = v.indexOf(g);
    if (i >= 0) {
      const prefix = v.slice(0, i);
      const suffix = v.slice(i + g.length);
      if (prefix || suffix) br.text = { generated: bv.generated, ...(prefix ? { prefix } : {}), ...(suffix ? { suffix } : {}), textState: "synced" };
      else delete br.text;
    } else {
      br.text = { generated: bv.generated, edited: v, textState: "edited" };
    }
  });
}

/** "Palauta muodostettu teksti" ja "korvaa uudella": omat lisäykset ja muokkaus poistuvat. */
export function restoreGenerated(tpl: ResolvedTemplate, rec: RecordState, blockPath: string): RecordState {
  return withBlock(tpl, rec, blockPath, (br) => {
    delete br.text;
  });
}

/** "Säilytä oma teksti": vanhentunut teksti jää muokatuksi nykyisen muodostetun osan pohjalta. */
export function keepOwnText(tpl: ResolvedTemplate, rec: RecordState, blockPath: string): RecordState {
  const { bv } = view(tpl, rec, blockPath);
  return withBlock(tpl, rec, blockPath, (br) => {
    if (br.text) br.text = { ...br.text, generated: bv.generated, textState: "edited" };
  });
}

/** Pikalauseen lisäys tekstiin (GEN-08): lisää tarvittaessa välilyönnin tai pisteen. */
export function appendSnippet(text: string, snippet: string, caret?: number): { text: string; caret: number } {
  const at = caret === undefined || caret < 0 || caret > text.length ? text.length : caret;
  const before = text.slice(0, at).replace(/[ \t]+$/, "");
  const after = text.slice(at).replace(/^[ \t]+/, "");
  const sep = !before ? "" : /[.!?:]$/.test(before) || /\n$/.test(before) ? (/\n$/.test(before) ? "" : " ") : ". ";
  const joined = before + sep + snippet;
  const tail = after && !/^[\s.,;:!?]/.test(after) ? " " + after : after;
  return { text: joined + tail, caret: joined.length };
}

// ---- Joukkomerkinnät (NOP-08) ----

export type BulkKind = "normal" | "skip";

/**
 * "Merkitse muut normaaleiksi" ja "Merkitse muut ohitetuiksi": vain osion omat puuttuvat lohkot.
 * Tietoisia valintoja, poikkeavia löydöksiä, käsin muokattuja tekstejä ja piilotettuja lohkoja ei muuteta.
 * Palauttaa uuden tilan ja muutettujen lohkojen määrän.
 */
export function bulkMark(tpl: ResolvedTemplate, rec: RecordState, sectionPath: string, kind: BulkKind): { record: RecordState; count: number } {
  const sec = evaluate(tpl, rec).section(sectionPath);
  if (!sec) throw new Error(`Osiota ${sectionPath} ei ole`);
  let cur = rec;
  let count = 0;
  for (const b of sec.blocks) {
    if (b.state !== "missing" || b.hidden || b.skippedBySection) continue;
    if (kind === "normal") {
      if (!b.block.finding) continue;
      cur = toggleNormal(tpl, cur, b.path);
    } else cur = skipBlock(tpl, cur, b.path);
    count++;
  }
  return { record: cur, count };
}

// ---- Esitäyttö ja oletukset ----

/** Paikallinen aika muodossa `VVVV-KK-PP[THH:MM]` (ei aikavyöhykettä). */
export function localIso(date: Date, precision: "date" | "minute" = "minute"): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const d = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  return precision === "date" ? d : `${d}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

/** Uuden kertomuksen alkutila: `defaultNow`-kentät saavat nykyhetken. */
export function initialState(tpl: ResolvedTemplate, now: Date): RecordState {
  const rec: RecordState = { answers: {}, blocks: {} };
  const visit = (sections: ResolvedTemplate["sections"], base: string) => {
    for (const s of sections) {
      const sp = base ? `${base}.${s.as}` : s.as;
      for (const b of s.blocks ?? []) for (const f of b.query ?? []) if (f.type === "datetime" && f.defaultNow) rec.answers[`${sp}.${b.id}.${f.id}`] = localIso(now, f.precision ?? "minute");
      if (s.sections) visit(s.sections, sp);
    }
  };
  visit(tpl.sections, "");
  return rec;
}

/** Kopioi `from.copy`-kenttiin lähteen arvon kerran, jos kenttä on vielä tyhjä (KEN-18). */
export function applyCopyBindings(tpl: ResolvedTemplate, rec: RecordState, blockPath: string): RecordState {
  const l = locate(tpl.sections, blockPath);
  if (l?.kind !== "block") return rec;
  const ev = evaluate(tpl, rec);
  let next = rec;
  for (const f of l.block.query ?? []) {
    if (!f.from || !("copy" in f.from)) continue;
    const path = `${blockPath}.${f.id}`;
    if (next.answers[path] !== undefined) continue;
    const head = f.from.copy.split(".")[0];
    const src = (l.block.query ?? []).some((x) => x.id === head) ? `${blockPath}.${f.from.copy}` : f.from.copy;
    const v = ev.value(src);
    if (has(v)) {
      next = mutable(next);
      next.answers[path] = clone(v);
    }
  }
  return next === rec ? rec : settle(tpl, next);
}

/** Uusi rivi toistuvaan taulukkoon ehdotuksesta; solujen oletusarvot asetetaan. */
export function rowFromSuggestion(row: Row): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row.cells ?? {}).filter(([, c]) => c.default !== undefined).map(([k, c]) => [k, c.default]));
}
