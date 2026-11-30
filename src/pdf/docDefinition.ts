// Tulostusmallista pdfmake-dokumentti (PDF-06–13). Ei riipu pdfmaken ajonaikaisesta koodista,
// joten sen voi testata ilman kirjastoa; tyypit tulevat vain käännösaikaisesta tuonnista.

import type { Content, ContentColumns, ContentStack, ContentTable, TDocumentDefinitions } from "pdfmake/interfaces";
import type { Theme } from "../engine/types";
import { FIGURES, pointsOf, strokesOf } from "../figures/figures";
import { bandsOf, PAGE_TOKEN, PAGES_TOKEN, type PageSize, type PrintBand, type PrintDoc, type PrintEntry, type PrintItem, type PrintPart } from "./model";

export const PAGE_POINTS: Record<PageSize, [number, number]> = { A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792] };

/** Tekstialueen leveys pisteinä. */
export const contentWidth = (doc: Pick<PrintDoc, "pageSize" | "margins">) => PAGE_POINTS[doc.pageSize][0] - doc.margins[0] - doc.margins[2];

/** Alle tämän pituinen merkintä pidetään yhdellä sivulla; pitkä teksti saa jatkua sivulta toiselle (PDF-09, PDF-13). */
const KEEP_TOGETHER_CHARS = 600;
const BOX = 9;
/** Piirrettävän kuvan leveys tulosteessa (pt). */
export const FIGURE_WIDTH = 130;

type Width = number | "*" | "auto";
/** pdfmaken tyypit eivät tunne `width`-ominaisuutta kaikilla solutyypeillä, vaikka kirjasto lukee sen sarakkeen solusta. */
const w = (c: Content, width: Width): Content => ({ ...(c as object), width }) as unknown as Content;

const PDFMAKE_SIZE: Record<PageSize, "A4" | "A5" | "LETTER"> = { A4: "A4", A5: "A5", Letter: "LETTER" };

const withPages = (s: string, page: number, pages: number) => s.split(PAGE_TOKEN).join(String(page)).split(PAGES_TOKEN).join(String(pages));

function band(b: PrintBand, theme: Theme, page: number, pages: number, margin: [number, number, number, number]): Content {
  // Kolme yhtä leveää kenttää; pitkä organisaatio ja yksikkö rivittyvät vasemmassa kentässä.
  const cell = (text: string, alignment: "left" | "center" | "right"): Content => w({ text: withPages(text, page, pages), alignment }, "*");
  return {
    columns: [cell(b.left, "left"), cell(b.center, "center"), cell(b.right, "right")],
    columnGap: 8,
    fontSize: theme.sizes.header,
    color: theme.colors.muted,
    margin,
  } satisfies ContentColumns;
}

export function toDocDefinition(doc: PrintDoc, theme: Theme): TDocumentDefinitions {
  const cw = contentWidth(doc);
  const labelW = Math.round(cw * theme.labelColumnWidth);
  const { sizes, colors } = theme;
  const gap = 8;
  const hairline = { hLineWidth: () => theme.table.lineWidth, vLineWidth: () => theme.table.lineWidth, hLineColor: () => colors.rule, vLineColor: () => colors.rule, paddingLeft: () => theme.table.cellPadding, paddingRight: () => theme.table.cellPadding, paddingTop: () => theme.table.cellPadding, paddingBottom: () => theme.table.cellPadding };

  const label = (text: string): Content => w({ text, bold: true, fontSize: sizes.label }, labelW);

  const box = (): Content => ({ canvas: [{ type: "rect", x: 0.5, y: 1, w: BOX, h: BOX, lineWidth: 0.7, lineColor: colors.text }] });

  const part = (p: PrintPart): Content => {
    switch (p.kind) {
      case "text":
        return { text: p.text };
      case "table": {
        const table: ContentTable = {
          table: {
            headerRows: 1,
            dontBreakRows: true,
            widths: p.head.map((_h, i) => (i === 0 && p.head[0] === "" ? "auto" : "*")),
            body: [p.head.map((h): Content => ({ text: h, bold: true, fontSize: sizes.label })), ...p.rows.map((r) => r.map((c): Content => ({ text: c, fontSize: sizes.label })))],
          },
          layout: hairline,
        };
        return p.note ? ({ stack: [table, { text: p.note, margin: [0, 4, 0, 0] }] } satisfies ContentStack) : table;
      }
      case "blank":
        // Kiinteäkorkuinen tyhjä rivi, jonka alareunassa on viiva; taulukon rivi ei katkea sivunvaihdossa.
        return {
          table: { widths: ["*"], heights: [p.height], dontBreakRows: true, body: [[{ text: "" }]] },
          layout: { hLineWidth: (i: number) => (i === 1 ? theme.table.lineWidth : 0), vLineWidth: () => 0, hLineColor: () => colors.rule, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 },
        };
      case "figure": {
        // KEN-20: ääriviiva ja käyttäjän viivat canvas-elementteinä (sama data kuin editorissa ja esikatselussa).
        const def = FIGURES[p.figure];
        const k = FIGURE_WIDTH / def.width;
        const pt = ([x, y]: [number, number]) => ({ x: x * k, y: y * k });
        const shapes = def.shapes.map((s) => ({ type: "polyline", points: s.points.map(pt), closePath: !!s.closed, lineWidth: s.guide ? 0.4 : 0.8, lineColor: s.guide ? colors.rule : colors.muted, ...(s.guide ? { dash: { length: 2 } } : {}) }));
        const marks = strokesOf(p.strokes).map((s) => {
          const pts = pointsOf(s);
          return pts.length === 1
            ? { type: "ellipse", x: pts[0]![0] * k, y: pts[0]![1] * k, r1: 1.3, r2: 1.3, color: colors.text, lineColor: colors.text, lineWidth: 0.2 }
            : { type: "polyline", points: pts.map(pt), lineWidth: 1.2, lineColor: colors.text, lineCap: "round", lineJoin: "round" };
        });
        // Ohut kehys varaa kuvan koon, vaikka viivat eivät yltäisi reunoihin.
        const frame = { type: "rect", x: 0, y: 0, w: FIGURE_WIDTH, h: def.height * k, lineWidth: 0.3, lineColor: colors.rule };
        return { canvas: [frame, ...shapes, ...marks] as never, margin: [0, 3, 0, 0] };
      }
      case "boxes":
        return { columns: p.options.map((o): Content => w({ columns: [w(box(), BOX + 4), w({ text: o }, "auto")], columnGap: 0 }, "auto")), columnGap: 18 };
    }
  };

  const textLength = (e: PrintEntry) => e.parts.reduce((n, p) => n + (p.kind === "text" ? p.text.length : p.kind === "table" ? 400 : 0), 0);
  const content = (e: PrintEntry): Content => (e.parts.length === 1 ? part(e.parts[0]!) : { stack: e.parts.map((p, i): Content => ({ stack: [part(p)], margin: [0, i ? 3 : 0, 0, 0] })) });

  /** PDF-09: vasemmalla otsikko, oikealla sisältö. */
  const labelRow = (e: PrintEntry): Content => ({
    columns: [label(e.label), w(content(e), "*")],
    columnGap: gap,
    margin: [0, 2, 0, 2],
    unbreakable: textLength(e) < KEEP_TOGETHER_CHARS,
  });

  /** Yhtenäinen teksti: peräkkäisten merkintöjen tekstit jatkuvat samassa kappaleessa, otsikko lihavoituna tekstin edessä. */
  const prose = (run: PrintEntry[]): Content[] => {
    const res: Content[] = [];
    let spans: Content[] = [];
    const flush = () => {
      if (spans.length) res.push({ text: spans as never, margin: [0, 2, 0, 4] });
      spans = [];
    };
    for (const e of run) {
      e.parts.forEach((p, idx) => {
        if (p.kind === "text") {
          if (idx === 0 && e.label) spans.push({ text: e.label + ": ", bold: true });
          spans.push({ text: p.text + " " });
        } else {
          flush();
          if (idx === 0 && e.label) res.push({ text: e.label, bold: true, fontSize: sizes.label, margin: [0, 3, 0, 2] });
          res.push({ stack: [part(p)], margin: [0, 0, 0, 4] });
        }
      });
    }
    flush();
    return res;
  };

  const out: Content[] = [];
  let first = true;
  let i = 0;
  const items = doc.items;
  while (i < items.length) {
    const it: PrintItem = items[i]!;
    if (it.kind === "main") {
      out.push({
        text: it.title.toLocaleUpperCase("fi"),
        bold: true,
        fontSize: sizes.heading,
        margin: [0, first ? 0 : 12, 0, 4],
        headlineLevel: 1,
        ...(it.pageBreakBefore && !first ? { pageBreak: "before" as const } : {}),
      });
      first = false;
      i++;
    } else if (it.kind === "sub") {
      out.push({ text: it.title, bold: true, fontSize: sizes.label + 1, margin: [0, 8, 0, 3], headlineLevel: 2 });
      first = false;
      i++;
    } else if (it.kind === "note") {
      out.push({ text: it.text, margin: [0, 2, 0, 2] });
      i++;
    } else {
      // Peräkkäiset samantyyliset merkinnät esitetään yhdessä (PDF-06: labelColumn, twoColumn, table).
      const run: PrintEntry[] = [it];
      while (items[i + run.length]?.kind === "entry" && (items[i + run.length] as PrintEntry).style === it.style) run.push(items[i + run.length] as PrintEntry);
      i += run.length;
      if (it.style === "labelColumn") out.push(...run.map(labelRow));
      else if (it.style === "prose") out.push(...prose(run));
      else if (it.style === "table")
        out.push({
          table: { widths: [labelW, "*"], dontBreakRows: true, body: run.map((e) => [{ text: e.label, bold: true, fontSize: sizes.label }, content(e)]) },
          layout: hairline,
          margin: [0, 2, 0, 4],
        });
      else
        // Kaksi saraketta (PDF-17): vasen ja oikea palsta kasvavat erikseen, koko rivin merkintä katkaisee jakson.
        for (const band of bandsOf(run)) {
          const item = (e: PrintEntry): Content => ({
            stack: [...(e.label ? [{ text: e.label, bold: true, fontSize: sizes.label }] : []), content(e)] as Content[],
            margin: [0, 2, 0, 5],
            unbreakable: textLength(e) < KEEP_TOGETHER_CHARS,
          });
          if ("full" in band) out.push(item(band.full));
          else out.push({ columns: [w({ stack: band.left.map(item) }, "*"), w({ stack: band.right.map(item) }, "*")], columnGap: 16, margin: [0, 0, 0, 2] });
        }
    }
  }

  const [ml, mt, mr, mb] = doc.margins;
  const f = theme.fonts;
  return {
    pageSize: PDFMAKE_SIZE[doc.pageSize],
    pageMargins: [ml, mt, mr, mb],
    defaultStyle: { font: f.family, fontSize: sizes.body, lineHeight: theme.lineHeight, color: colors.text },
    header: (page: number, pages: number) => band(doc.header, theme, page, pages, [ml, Math.max(mt / 2 - sizes.header, 8), mr, 0]),
    footer: (page: number, pages: number) => band(doc.footer, theme, page, pages, [ml, Math.max(mb / 2 - sizes.header / 2, 8), mr, 0]),
    // PDF-13: otsikko ei jää sivun alalaitaan erilleen sisällöstään.
    pageBreakBefore: (node, following) => (node.headlineLevel === 1 || node.headlineLevel === 2) && following.getFollowingNodesOnPage().length === 0,
    content: out,
    info: { title: doc.fileName.replace(/\.pdf$/, ""), creator: "Kandikertomus" },
  };
}
