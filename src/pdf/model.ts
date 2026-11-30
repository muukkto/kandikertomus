// Tulostusmalli (PDF-06–11, PDF-13, PDF-14): kertomuksen näkymästä (evaluate) johdettu, renderöijästä
// riippumaton rakenne. Sama malli piirretään HTML-esikatseluun ja pdfmake-dokumentiksi, joten esikatselu
// ja PDF eivät voi poiketa sisällöltään toisistaan (PDF-02).

import { evaluate, type BlockView, type Evaluation, type SectionView } from "../engine/evaluate";
import { renderTemplate } from "../engine/text";
import type { FigureId, RecordData, Settings, Theme, ThemeBand } from "../engine/types";

/** labelColumn: otsikko vasemmalla (PDF-09); twoColumn: kaksi saraketta; table: ruudukko; prose: yhtenäinen teksti. */
export type PrintStyle = "labelColumn" | "twoColumn" | "table" | "prose";
export type PageSize = "A4" | "A5" | "Letter";

export type PrintPart =
  | { kind: "text"; text: string }
  | { kind: "table"; head: string[]; rows: string[][]; note: string }
  | { kind: "blank"; height: number }
  | { kind: "boxes"; options: string[] }
  | { kind: "figure"; figure: FigureId; strokes: number[][] };

export interface PrintEntry {
  kind: "entry";
  /** Lohkon polku (joinWith-viittauksia varten). */
  path: string;
  style: PrintStyle;
  label: string;
  parts: PrintPart[];
  /** Lohkon `pdf.column`: sijoitus kaksisarakkeisessa tulostuksessa. */
  column?: "left" | "right" | "full";
}

export type PrintItem = { kind: "main"; title: string; pageBreakBefore: boolean } | { kind: "sub"; title: string } | { kind: "note"; text: string } | PrintEntry;

export interface PrintBand {
  left: string;
  center: string;
  right: string;
}

export interface PrintDoc {
  fileName: string;
  pageSize: PageSize;
  margins: [number, number, number, number];
  header: PrintBand;
  /** Sivunumerot ovat vielä paikanpitäjinä: PAGE_TOKEN ja PAGES_TOKEN. */
  footer: PrintBand;
  items: PrintItem[];
}

export const PAGE_TOKEN = "⁣P⁣";
export const PAGES_TOKEN = "⁣N⁣";

/** Paikallinen päivämäärä muodossa p.k.vvvv. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

/** Ylä- tai alatunnisteen lausepohja (PDF-08); tyhjät `[…]`-osat jäävät pois erottimineen. */
export function renderBand(band: ThemeBand | undefined, rec: RecordData, settings: Settings): PrintBand {
  const vars: Record<string, string> = {
    "kertomus.nimi": rec.name,
    "kertomus.tunniste": rec.tag ?? "",
    "kertomus.tyyppi": rec.resolvedTemplate.title,
    "kertomus.ryhma": rec.group ?? "",
    "kertomus.organisaatio": rec.organisation ?? "",
    "kertomus.yksikko": rec.unit ?? "",
    "asetukset.nimi": settings.name,
    sivu: PAGE_TOKEN,
    sivuja: PAGES_TOKEN,
    luotu: formatDate(rec.createdAt),
  };
  const r = (t: string | undefined) => (t ? renderTemplate(t, { fields: [], answers: {}, vars }) : "");
  return { left: r(band?.left), center: r(band?.center), right: r(band?.right) };
}

/** Tätä pidempi teksti viedään kaksisarakkeisessa tulostuksessa koko rivin levyiseksi. */
export const WIDE_CHARS = 240;

/** Leveä merkintä (taulukko, kuva, tyhjä tila tai pitkä teksti) vie kaksisarakkeisessa tulostuksessa koko rivin. */
export function isWide(e: PrintEntry): boolean {
  return e.parts.some((p) => p.kind !== "text") || e.parts.reduce((n, p) => n + (p.kind === "text" ? p.text.length : 0), 0) > WIDE_CHARS;
}

/** Kaksisarakkeisen tulostuksen osa: koko rivin levyinen merkintä tai kaksi palstaa vierekkäin. */
export type TwoColumnBand = { full: PrintEntry } | { left: PrintEntry[]; right: PrintEntry[] };

/** Arvio merkinnän korkeudesta, jolla automaattisesti sijoitettavat lohkot tasataan palstoille. */
const weight = (e: PrintEntry): number =>
  e.parts.reduce((n, p) => n + (p.kind === "text" ? p.text.length / 45 : p.kind === "table" ? 2 + p.rows.length * 1.3 : p.kind === "figure" ? 14 : p.kind === "blank" ? p.height / 12 : 1.5), 2);

/**
 * Kaksisarakkeinen tulostus (PDF-17): lohko sijoitetaan lohkon `pdf.column`-asetuksella vasemmalle tai oikealle palstalle
 * tai koko riville. Ilman asetusta leveä merkintä (taulukko, kuva, pitkä teksti) vie koko rivin ja kapea menee
 * kevyemmälle palstalle, jolloin palstat pysyvät suunnilleen yhtä korkeina. Koko rivin merkintä katkaisee kaksipalstaisen jakson.
 */
export function bandsOf(run: PrintEntry[]): TwoColumnBand[] {
  const out: TwoColumnBand[] = [];
  let cur: { left: PrintEntry[]; right: PrintEntry[] } | undefined;
  let lw = 0;
  let rw = 0;
  const flush = () => {
    if (cur) out.push(cur);
    cur = undefined;
    lw = rw = 0;
  };
  for (const e of run) {
    if (e.column === "full" || (!e.column && isWide(e))) {
      flush();
      out.push({ full: e });
      continue;
    }
    cur ??= { left: [], right: [] };
    const side = e.column ?? (lw <= rw ? "left" : "right");
    if (side === "left") {
      cur.left.push(e);
      lw += weight(e);
    } else {
      cur.right.push(e);
      rw += weight(e);
    }
  }
  flush();
  return out;
}

const noteOf = (bv: BlockView) => [bv.prefix, bv.suffix].filter(Boolean).join(" ").trim();

function entryFor(bv: BlockView, style: PrintStyle): PrintEntry | undefined {
  const base = { kind: "entry" as const, path: bv.path, style, label: bv.block.pdfLabel ?? bv.block.label, ...(bv.block.pdf?.column ? { column: bv.block.pdf.column } : {}) };
  if (bv.state === "static") {
    if (bv.hidden) return undefined;
    const f = bv.block.query?.find((q) => q.type === "static");
    if (!f) return undefined;
    if (f.content === "checkboxes") return { ...base, parts: [{ kind: "boxes", options: (f.options ?? []).map((o) => (typeof o === "string" ? o : o.label)) }] };
    if (f.content === "text") return f.text ? { ...base, parts: [{ kind: "text", text: f.text }] } : undefined;
    return { ...base, parts: [{ kind: "blank", height: f.height ?? 40 }] };
  }
  if (!bv.printable) return undefined;
  const parts: PrintPart[] = [];
  // Taulukko tulostuu taulukkona, ellei lohkoa ole ohitettu, löydös ole normaali tai teksti käsin muokattu.
  const asTable = !!bv.table && bv.state !== "skipped" && bv.finding !== "normal" && bv.textState === "synced";
  if (asTable) {
    if (bv.table!.rows.length) parts.push({ kind: "table", head: bv.table!.head, rows: bv.table!.rows, note: noteOf(bv) });
    else if (noteOf(bv)) parts.push({ kind: "text", text: noteOf(bv) });
  } else if (bv.text) parts.push({ kind: "text", text: bv.text });
  // KEN-20: piirretyt kuvat tulostuvat tekstin jälkeen.
  for (const f of bv.figures) parts.push({ kind: "figure", figure: f.figure, strokes: f.strokes });
  return parts.length ? { ...base, parts } : undefined;
}

/** Rakentaa tulostusmallin kertomuksen laskennasta. */
export function buildPrint(ev: Evaluation, rec: RecordData, settings: Settings, theme: Theme): PrintDoc {
  const entries = new Map<string, PrintEntry>();

  /** Osion sisältö ilman omaa otsikkoa. Ohitetusta osiosta tulostuu vain ohitusteksti (KEN-11). */
  const body = (sv: SectionView, inherited: PrintStyle): PrintItem[] => {
    if (sv.hidden) return [];
    if (sv.skipped) return sv.skipText ? [{ kind: "note", text: sv.skipText }] : [];
    const style = sv.section.pdf?.style ?? inherited;
    const out: PrintItem[] = [];
    for (const bv of sv.blocks) {
      const e = entryFor(bv, style);
      if (!e) continue;
      entries.set(bv.path, e);
      out.push(e);
    }
    for (const c of sv.children) {
      const inner = body(c, style);
      if (inner.length) out.push({ kind: "sub", title: c.section.pdf?.heading ?? c.section.title }, ...inner);
    }
    return out;
  };

  const items: PrintItem[] = [];
  const tops = ev.sections.map((s, i) => ({ s, i })).sort((a, b) => (a.s.section.pdf?.order ?? a.i) - (b.s.section.pdf?.order ?? b.i) || a.i - b.i);
  for (const { s } of tops) {
    const inner = body(s, "labelColumn");
    if (!inner.length) continue;
    items.push({ kind: "main", title: s.section.pdf?.heading ?? s.section.title, pageBreakBefore: !!s.section.pdf?.pageBreakBefore }, ...inner);
  }

  // joinWith (PDF-06): lohko tulostuu toisen lohkon otsikon alle.
  const joined = new Set<PrintEntry>();
  for (const sv of ev.flat) {
    for (const bv of sv.blocks) {
      const target = bv.block.pdf?.joinWith ? entries.get(bv.block.pdf.joinWith) : undefined;
      const own = entries.get(bv.path);
      if (target && own && target !== own && !joined.has(target)) {
        target.parts.push(...own.parts);
        joined.add(own);
      }
    }
  }
  const kept = items.filter((i) => !(i.kind === "entry" && joined.has(i)));
  // Väliotsikko ei jää tyhjäksi, jos sen lohkot yhdistettiin muualle.
  const clean = kept.filter((it, i) => it.kind !== "sub" || (kept[i + 1] !== undefined && kept[i + 1]!.kind !== "sub" && kept[i + 1]!.kind !== "main"));

  const pdf = rec.resolvedTemplate.pdf;
  const size = pdf?.pageSize;
  const band = (b: ThemeBand | undefined) => renderBand(b, rec, settings);
  return {
    fileName: `${rec.name}.pdf`,
    pageSize: size === "A4" || size === "A5" || size === "Letter" ? size : theme.page.size,
    margins: pdf?.margins?.length === 4 ? (pdf.margins as PrintDoc["margins"]) : theme.page.margins,
    header: band(theme.header),
    footer: band(theme.footer),
    items: clean,
  };
}

/** Kertomuksen nykytilasta tulostusmalli. */
export function printRecord(rec: RecordData, settings: Settings, theme: Theme): PrintDoc {
  return buildPrint(evaluate(rec.resolvedTemplate, rec), rec, settings, theme);
}
