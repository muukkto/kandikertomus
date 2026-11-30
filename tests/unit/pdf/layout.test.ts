import { describe, expect, it } from "vitest";
import { assemble } from "../../../src/engine/assemble";
import { initialState, setAnswer } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { RecordData, Settings, Theme } from "../../../src/engine/types";
import { compactStroke, FIGURES, pointsOf, strokesOf } from "../../../src/figures/figures";
import { FIGURE_WIDTH, toDocDefinition } from "../../../src/pdf/docDefinition";
import { bandsOf, buildPrint, isWide, WIDE_CHARS, type PrintEntry } from "../../../src/pdf/model";
import { comp, memLibrary, readJson, tpl } from "../engine/helpers";

const theme = readJson<Theme>("public", "pohjat", "theme-1.0.0.json");
const settings: Settings = { name: "Testi", autoDeleteDays: null };
const base = () => readJson<{ records: RecordData[] }>("tests", "fixtures", "export.esimerkki-rintakipu.json").records[0]!;

function small(components: Parameters<typeof comp>[1][], sections: object[]) {
  const lib = memLibrary({ components: components.map((c, i) => comp(`c${i}`, c)) });
  const resolved = assemble(tpl({ sections: sections as never }), lib);
  const state = initialState(resolved, new Date(2026, 10, 5, 9, 0));
  const rec = { ...base(), resolvedTemplate: resolved, ...state } as RecordData;
  return { rec, resolved, state };
}
const printOf = (rec: RecordData) => buildPrint(evaluate(rec.resolvedTemplate, rec), rec, settings, theme);
const withAnswers = (rec: RecordData, answers: Record<string, unknown>) => ({ ...rec, answers: { ...rec.answers, ...answers } }) as RecordData;
const entries = (d: ReturnType<typeof printOf>) => d.items.filter((i): i is PrintEntry => i.kind === "entry");

const entry = (label: string, text: string): PrintEntry => ({ kind: "entry", path: label, style: "twoColumn", label, parts: [{ kind: "text", text }] });
const textBlock = (id: string, extra: object = {}) => ({ id, label: id.toUpperCase(), template: `${id}-teksti`, query: [{ id: "x", type: "text" as const, label: "x" }], ...extra });

describe("piirrettävät kuvat (KEN-20, PDF-15)", () => {
  it("kuvien ääriviivat ovat kuvan koordinaatistossa", () => {
    for (const def of Object.values(FIGURES)) {
      expect(def.shapes.length).toBeGreaterThan(3);
      for (const s of def.shapes)
        for (const [x, y] of s.points) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(def.width);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(def.height);
        }
    }
  });

  it("strokesOf hylkää virheelliset viivat; compactStroke harventaa ja pyöristää", () => {
    expect(strokesOf([[1, 2, 3, 4], [1, 2, 3], "x", [], [5, "a"], [7, 8]])).toEqual([[1, 2, 3, 4], [7, 8]]);
    expect(strokesOf(undefined)).toEqual([]);
    const s = compactStroke([[0, 0], [0.1, 0.1], [0.2, 0], [5.04, 5.06], [5.05, 5.05]]);
    expect(pointsOf(s)).toEqual([[0, 0], [5, 5.1], [5.1, 5.1]]);
    expect(compactStroke([[3.14159, 2.71828]])).toEqual([3.1, 2.7]);
  });

  const withFigure = (finding = false) =>
    small(
      [{ title: "Kuva", blocks: [{ id: "k", label: "Vatsa", ...(finding ? { finding: { normalText: "Vatsa normaali." } } : {}), query: [{ id: "kuva", type: "figure", figure: "abdomen", label: "Kuva" }] }] }],
      [{ use: "c0@1", as: "x" }],
    );

  it("kuvaan piirtäminen täyttää lohkon ja tulostuu omana merkintänään", () => {
    const { rec, resolved, state } = withFigure();
    expect(evaluate(resolved, rec).flat[0]!.blocks[0]!.state).toBe("missing");
    expect(entries(printOf(rec))).toHaveLength(0);
    const next = setAnswer(resolved, state, "x.k.kuva", [[10, 20, 30, 40], [50, 50]]);
    const bv = evaluate(resolved, { ...rec, ...next } as RecordData).flat[0]!.blocks[0]!;
    expect(bv.state).toBe("filled");
    expect(bv.figures).toEqual([{ fieldId: "kuva", label: "Kuva", figure: "abdomen", strokes: [[10, 20, 30, 40], [50, 50]] }]);
    const d = printOf({ ...rec, ...next } as RecordData);
    expect(entries(d)).toHaveLength(1);
    expect(entries(d)[0]!.parts).toEqual([{ kind: "figure", figure: "abdomen", strokes: [[10, 20, 30, 40], [50, 50]] }]);
  });

  it("normaali löydös ja kuva tulostuvat yhdessä; virheellinen vastaus ei ole kuva", () => {
    const { rec, resolved, state } = withFigure(true);
    const normal = { ...rec, blocks: { ...rec.blocks, "x.k": { state: "filled", finding: "normal" } }, answers: { ...rec.answers, "x.k.kuva": [[1, 2, 3, 4]] } } as RecordData;
    expect(entries(printOf(normal))[0]!.parts.map((p) => p.kind)).toEqual(["text", "figure"]);
    const bad = setAnswer(resolved, state, "x.k.kuva", "ei viivoja");
    expect(evaluate(resolved, { ...rec, ...bad } as RecordData).flat[0]!.blocks[0]!.figures).toEqual([]);
  });

  it("PDF: ääriviiva, viivat ja piste ovat canvas-elementtejä, ja värit tulevat teemasta", () => {
    const { rec, resolved, state } = withFigure();
    const next = setAnswer(resolved, state, "x.k.kuva", [[10, 20, 30, 40], [50, 50]]);
    const json = JSON.stringify(toDocDefinition(printOf({ ...rec, ...next } as RecordData), theme).content);
    expect(json).toContain('"canvas"');
    expect(json).toContain('"type":"polyline"');
    expect(json).toContain('"type":"ellipse"');
    expect(json).toContain('"lineWidth":1.2');
    const k = FIGURE_WIDTH / FIGURES.abdomen.width;
    expect(json).toContain(`"x":${30 * k},"y":${40 * k}`);
    const colors = new Set([...json.matchAll(/"(?:color|lineColor)":"(#[0-9a-f]{6})"/gi)].map((m) => m[1]!.toLowerCase()));
    expect(colors.size).toBeGreaterThan(0);
    for (const c of colors) expect(Object.values(theme.colors).map((x) => x.toLowerCase())).toContain(c);
  });
});

describe("kaksisarakkeinen tulostus (PDF-17)", () => {
  const long = "x".repeat(WIDE_CHARS + 1);
  const labels = (es: PrintEntry[]) => es.map((x) => x.label).join("");
  const shape = (d: ReturnType<typeof bandsOf>) => d.map((x) => ("full" in x ? "[" + x.full.label + "]" : labels(x.left) + "|" + labels(x.right)));

  it("leveä merkintä on taulukko, kuva, tyhjä tila tai pitkä teksti", () => {
    expect(isWide(entry("a", "lyhyt"))).toBe(false);
    expect(isWide(entry("a", long))).toBe(true);
    expect(isWide({ ...entry("a", ""), parts: [{ kind: "table", head: [], rows: [], note: "" }] })).toBe(true);
    expect(isWide({ ...entry("a", ""), parts: [{ kind: "text", text: "t" }, { kind: "figure", figure: "thorax", strokes: [] }] })).toBe(true);
  });

  it("ilman asetusta kapeat merkinnät tasataan palstoille ja leveä merkintä vie koko rivin", () => {
    const [a, b, c, d, e] = [entry("a", "1"), entry("b", "2"), entry("c", "3"), entry("d", long), entry("e", "5")];
    expect(shape(bandsOf([a, b, c, d, e]))).toEqual(["ac|b", "[d]", "e|"]);
    expect(shape(bandsOf([d, a, b]))).toEqual(["[d]", "a|b"]);
    expect(bandsOf([])).toEqual([]);
    // pitkä merkintä vasemmalla: kevyempi oikea palsta saa seuraavat
    const mid = entry("m", "y".repeat(180));
    expect(shape(bandsOf([mid, a, b, c]))).toEqual(["m|abc"]);
  });

  it("pdf.column sijoittaa lohkon vasemmalle, oikealle tai koko riville", () => {
    const L = (x: PrintEntry): PrintEntry => ({ ...x, column: "left" });
    const R = (x: PrintEntry): PrintEntry => ({ ...x, column: "right" });
    const F = (x: PrintEntry): PrintEntry => ({ ...x, column: "full" });
    expect(shape(bandsOf([L(entry("a", "1")), L(entry("b", "2")), R(entry("c", "3")), F(entry("d", "4")), R(entry("e", "5"))]))).toEqual(["ab|c", "[d]", "|e"]);
    // taulukko ja pitkä teksti pysyvät omassa palstassaan, kun sijoitus on annettu
    const table: PrintEntry = { ...entry("t", ""), column: "right", parts: [{ kind: "table", head: [], rows: [], note: "" }] };
    expect(shape(bandsOf([L(entry("a", long)), table]))).toEqual(["a|t"]);
  });

  it("pdfmake: palstat ovat sarakkeet, koko rivin merkintä oma rivinsä otsikko yllä", () => {
    const blocks = [textBlock("a"), textBlock("b"), textBlock("c"), textBlock("d", { template: long }), textBlock("e", { pdf: { column: "right" } })];
    const { rec } = small([{ title: "Status", blocks, pdf: { style: "twoColumn" } }], [{ use: "c0@1", as: "x" }]);
    const d = printOf(withAnswers(rec, Object.fromEntries(["a", "b", "c", "d", "e"].map((id) => [`x.${id}.x`, "arvo"]))));
    expect(entries(d).find((e) => e.label === "E")!.column).toBe("right");
    const content = toDocDefinition(d, theme).content as { columns?: { stack: unknown[] }[]; stack?: unknown[] }[];
    const rows = content.filter((c) => c.columns || c.stack);
    expect(rows.map((r) => (r.columns ? "sarakkeet" : "leveä"))).toEqual(["sarakkeet", "leveä", "sarakkeet"]);
    expect(rows[0]!.columns!.map((c) => c.stack.length)).toEqual([2, 1]); // a ja c vasemmalle, b oikealle
    expect(rows[2]!.columns!.map((c) => c.stack.length)).toEqual([0, 1]); // e: oikea palsta
  });
});

describe("yhtenäinen teksti (prose)", () => {
  const make = (blocks: object[]) => small([{ title: "Esitiedot", blocks: blocks as never, pdf: { style: "prose" } }], [{ use: "c0@1", as: "x" }]);

  it("osion tekstit jatkuvat yhtenä kappaleena; otsikko lihavoituna tekstin edessä, tyhjä pdfLabel jättää otsikon pois", () => {
    const { rec } = make([textBlock("a"), textBlock("b", { pdfLabel: "" }), textBlock("c")]);
    const d = printOf(withAnswers(rec, { "x.a.x": "1", "x.b.x": "2", "x.c.x": "3" }));
    expect(entries(d).map((e) => e.style)).toEqual(["prose", "prose", "prose"]);
    const content = toDocDefinition(d, theme).content as { text?: unknown }[];
    const paragraphs = content.filter((c) => Array.isArray(c.text));
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]!.text).toEqual([{ text: "A: ", bold: true }, { text: "A-teksti " }, { text: "B-teksti " }, { text: "C: ", bold: true }, { text: "C-teksti " }]);
  });

  it("taulukko katkaisee kappaleen, ja sen otsikko on taulukon yläpuolella", () => {
    const table = { id: "t", label: "TAULU", output: { style: "table" as const }, query: [{ id: "taulukko", type: "table" as const, label: "t", columns: [{ id: "v", label: "V", type: "text" as const }], rows: [{ id: "r1", label: "R1" }] }] };
    const { rec } = make([textBlock("a"), table, textBlock("c")]);
    const d = printOf(withAnswers(rec, { "x.a.x": "1", "x.c.x": "3", "x.t.taulukko": { r1: { v: "luku" } } }));
    const content = toDocDefinition(d, theme).content as { text?: unknown }[];
    expect(content.filter((c) => Array.isArray(c.text))).toHaveLength(2);
    expect(JSON.stringify(content)).toContain('"text":"TAULU"');
  });

  it("esimerkkipotilaan anamneesi tulostuu yhtenä tekstinä, ja status kahteen sarakkeeseen", () => {
    const d = printOf(base());
    const labels = entries(d).map((e) => e.label);
    expect(labels).not.toContain("Sukupuoli ja ikä"); // tyhjä pdfLabel
    expect(labels).not.toContain("Tulosyy");
    expect(entries(d).filter((e) => e.label === "Herediteetti").every((e) => e.style === "prose")).toBe(true);
    const status = entries(d).filter((e) => ["Yleistila", "Rintarauhaset", "Pulssi", "Verenpaine"].includes(e.label));
    expect(status.length).toBeGreaterThan(2);
    expect(status.every((e) => e.style === "twoColumn")).toBe(true);
    expect(entries(d).find((e) => e.label === "Yleistila")!.column).toBe("left");
    expect(entries(d).find((e) => e.label === "Sydämen auskultaatio")!.column).toBe("right");
    expect(entries(d).find((e) => e.label === "Auskultaatio")!.style).toBe("labelColumn"); // hengitystiet: yksi leveä
    const anam = d.items.slice(0, d.items.findIndex((i) => i.kind === "main" && i.title === "Nykytila"));
    const paragraphs = (toDocDefinition({ ...d, items: anam }, theme).content as { text?: unknown }[]).filter((c) => Array.isArray(c.text));
    expect(paragraphs.length).toBeLessThanOrEqual(6);
    expect(entries({ ...d, items: anam }).length).toBeGreaterThan(paragraphs.length * 2);
  });
});
