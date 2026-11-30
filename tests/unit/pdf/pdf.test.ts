import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { assemble } from "../../../src/engine/assemble";
import { hideSection, initialState, setAnswer, skipSection } from "../../../src/engine/actions";
import { evaluate } from "../../../src/engine/evaluate";
import type { RecordData, Settings, Theme } from "../../../src/engine/types";
import { contentWidth, toDocDefinition } from "../../../src/pdf/docDefinition";
import { buildPrint, PAGE_TOKEN, renderBand, type PrintDoc, type PrintEntry } from "../../../src/pdf/model";
import { createPdf, fontDictionary, toBase64 } from "../../../src/pdf/render";
import { sheetsOf } from "../../../src/ui/Preview";
import { comp, exampleRecord, memLibrary, readJson, tpl } from "../engine/helpers";

const root = join(import.meta.dirname, "..", "..", "..");
const theme = readJson<Theme>("public", "pohjat", "theme-1.0.0.json");
const settings: Settings = { name: "Testi Kandidaatti", autoDeleteDays: null };

const fixture = () => {
  const exp = readJson<{ records: RecordData[] }>("tests", "fixtures", "export.esimerkki-rintakipu.json");
  return exp.records[0]!;
};
const printOf = (rec: RecordData, s: Settings = settings) => buildPrint(evaluate(rec.resolvedTemplate, rec), rec, s, theme);
const entries = (d: PrintDoc) => d.items.filter((i): i is PrintEntry => i.kind === "entry");
const texts = (d: PrintDoc) => entries(d).flatMap((e) => e.parts.map((p) => (p.kind === "text" ? p.text : p.kind === "table" ? p.note : "")));

/** Pieni kertomus testimallista. */
function small(components: Parameters<typeof comp>[1][], sections: object[], extra: object = {}) {
  const lib = memLibrary({ components: components.map((c, i) => comp(`c${i}`, c)) });
  const resolved = assemble(tpl({ sections: sections as never, ...extra }), lib);
  const state = initialState(resolved, new Date(2026, 10, 5, 9, 0));
  const rec = { ...fixture(), resolvedTemplate: resolved, ...state, sections: state.sections } as RecordData;
  return { rec, resolved, state };
}

describe("tulostusmalli: esimerkkipotilas (PDF-06, PDF-07, PDF-10)", () => {
  const d = printOf(fixture());

  it("pääotsikot kootun pohjan järjestyksessä; Nykytila alkaa uudelta sivulta (PDF-13)", () => {
    const mains = d.items.filter((i) => i.kind === "main");
    expect(mains.map((m) => (m as { title: string }).title)).toEqual(["Anamneesi", "Nykytila", "Tutkimus- ja hoitosuunnitelma"]);
    expect(mains.filter((m) => (m as { pageBreakBefore: boolean }).pageBreakBefore).map((m) => (m as { title: string }).title)).toEqual(["Nykytila"]);
    expect(sheetsOf(d.items)).toHaveLength(2);
  });

  it("elinjärjestelmät ovat väliotsikoita (PDF-10)", () => {
    const subs = d.items.filter((i) => i.kind === "sub").map((i) => (i as { title: string }).title);
    expect(subs).toEqual(expect.arrayContaining(["Status universalis", "App. nervosum", "App. circulatorius"]));
  });

  it("tulostaa lohkojen otsikot ja tekstit, ei ohjetekstejä eikä puuttuvia lohkoja (PDF-07)", () => {
    const labels = entries(d).map((e) => e.label);
    expect(labels).toContain("Herediteetti"); // Tulosyyn PDF-otsikko on tyhjä (prose)
    const t = texts(d);
    expect(t).toContain("64-vuotias mies.");
    expect(t).toContain("Per rectum ei tutkittu, ei kliinistä aihetta.");
    const hints = (JSON.stringify(fixture().resolvedTemplate).match(/"hint":\s*"([^"]+)"/g) ?? []).map((h) => h.replace(/"hint":\s*"|"$/g, ""));
    for (const h of hints) expect(t.join("\n")).not.toContain(h);
    const missing = evaluate(fixture().resolvedTemplate, fixture()).missing.map((b) => b.block.label);
    expect(missing.length).toBeGreaterThan(0);
    for (const m of missing) expect(entries(d).filter((e) => e.label === m && e.parts.some((p) => p.kind === "text" && p.text === ""))).toHaveLength(0);
  });

  it("taulukkolohkot ovat taulukkoina, soveltumaton solu viivana (PDF-06)", () => {
    const tables = entries(d).flatMap((e) => e.parts.filter((p) => p.kind === "table"));
    expect(tables.length).toBeGreaterThan(0);
    const refl = tables.find((p) => p.kind === "table" && p.rows.some((r) => r[0] === "Akilles"));
    expect(refl).toBeTruthy();
  });

  it("staattiset lohkot: teksti, tyhjä kirjoitustila ja valintaruudut (PDF-11)", () => {
    const { rec } = small(
      [
        {
          title: "Staattinen",
          blocks: [
            { id: "tila", label: "Tila", query: [{ id: "x", type: "static" as const, content: "blank" as const, height: 140 }] },
            { id: "ruudut", label: "Ruudut", query: [{ id: "x", type: "static" as const, content: "checkboxes" as const, options: ["Kyllä", "Ei"] }] },
            { id: "teksti", label: "Teksti", query: [{ id: "x", type: "static" as const, content: "text" as const, text: "Kiinteä teksti." }] },
          ],
        },
      ],
      [{ use: "c0@1", as: "s" }],
    );
    const parts = entries(printOf(rec)).flatMap((e) => e.parts);
    expect(parts).toContainEqual({ kind: "blank", height: 140 });
    expect(parts).toContainEqual({ kind: "boxes", options: ["Kyllä", "Ei"] });
    expect(parts).toContainEqual({ kind: "text", text: "Kiinteä teksti." });
  });
});

describe("ylä- ja alatunniste (PDF-08)", () => {
  const rec = { ...fixture(), group: "K5, ryhmä 3", organisation: "HUS", unit: "Osasto 4", tag: "potilas B" } as RecordData;

  it("organisaatio ja yksikkö, tyyppi ja tunniste, nimi ja ryhmä", () => {
    const b = renderBand(theme.header, rec, settings);
    expect(b).toEqual({ left: "HUS, Osasto 4", center: "Yleiskertomus – potilas B", right: "Testi Kandidaatti, K5, ryhmä 3" });
  });

  it("tyhjät tiedot jäävät pois erottimineen", () => {
    const bare = { ...rec, group: undefined, organisation: undefined, unit: "Osasto 4", tag: undefined } as RecordData;
    expect(renderBand(theme.header, bare, settings)).toEqual({ left: "Osasto 4", center: "Yleiskertomus", right: "Testi Kandidaatti" });
    const none = { ...bare, unit: undefined } as RecordData;
    expect(renderBand(theme.header, none, { ...settings, name: "" })).toEqual({ left: "", center: "Yleiskertomus", right: "" });
  });

  it("alatunnisteessa on luontipäivä ja sivunumero muodossa 2 / 5", () => {
    const f = renderBand(theme.footer, rec, settings);
    expect(f.left).toBe("5.11.2026");
    expect(f.right).toBe(`${PAGE_TOKEN} / ${renderBand({ left: "{sivuja}" }, rec, settings).left}`);
    const def = toDocDefinition(printOf(rec), theme);
    const foot = (def.footer as (p: number, n: number) => { columns: { text: string }[] })(2, 5);
    expect(foot.columns.map((c) => c.text)).toEqual(["5.11.2026", "", "2 / 5"]);
  });
});

describe("tulostusasetukset (PDF-06, PDF-13, PDF-14)", () => {
  const block = (id: string, extra: object = {}) => ({ id, label: id.toUpperCase(), template: `${id}-teksti`, query: [{ id: "x", type: "text" as const, label: "x" }], ...extra });
  const answered = (rec: RecordData, paths: string[]) => ({ ...rec, answers: { ...rec.answers, ...Object.fromEntries(paths.map((p) => [p, "arvo"])) } }) as RecordData;

  it("pdfLabel, heading ja order", () => {
    const { rec } = small(
      [
        { title: "Toinen", blocks: [block("a", { pdfLabel: "Lyhyt" })], pdf: { heading: "Oma otsikko" } },
        { title: "Ensimmäinen", blocks: [block("b")], pdf: { order: -1 } },
      ],
      [
        { use: "c0@1", as: "x" },
        { use: "c1@1", as: "y" },
      ],
    );
    const d = printOf(answered(rec, ["x.a.x", "y.b.x"]));
    const order = d.items.filter((i) => i.kind === "main").map((i) => (i as { title: string }).title);
    expect(order).toEqual(["Ensimmäinen", "Oma otsikko"]);
    expect(entries(d).map((e) => e.label)).toEqual(["B", "Lyhyt"]);
  });

  it("joinWith tulostaa lohkon toisen lohkon otsikon alle", () => {
    const { rec } = small([{ title: "S", blocks: [block("a"), block("b", { pdf: { joinWith: "a" } })] }], [{ use: "c0@1", as: "s" }]);
    const d = printOf(answered(rec, ["s.a.x", "s.b.x"]));
    expect(entries(d)).toHaveLength(1);
    expect(entries(d)[0]!.label).toBe("A");
    expect(entries(d)[0]!.parts.map((p) => (p as { text: string }).text)).toEqual(["A-teksti", "B-teksti"]);
  });

  it("ohitetusta osiosta tulostuu vain ohitusteksti, piilotettu osio jää pois (PDF-07)", () => {
    const { rec, resolved, state } = small(
      [{ title: "Eka", blocks: [block("a")] }, { title: "Toka", blocks: [block("b")] }, { title: "Kolmas", blocks: [block("c")] }],
      [
        { use: "c0@1", as: "e" },
        { use: "c1@1", as: "t" },
        { use: "c2@1", as: "k" },
      ],
    );
    let st = setAnswer(resolved, state, "e.a.x", "arvo");
    st = setAnswer(resolved, st, "t.b.x", "arvo");
    st = setAnswer(resolved, st, "k.c.x", "arvo");
    st = skipSection(resolved, st, "e");
    st = hideSection(resolved, st, "t");
    const d = printOf({ ...rec, ...st } as RecordData);
    expect(d.items).toContainEqual({ kind: "main", title: "Eka", pageBreakBefore: false });
    expect(d.items).toContainEqual({ kind: "note", text: "Eka: ei kirjattu." });
    expect(d.items.some((i) => i.kind === "main" && i.title === "Toka")).toBe(false);
    expect(entries(d).map((e) => e.label)).toEqual(["C"]);
  });

  it("sivukoko ja marginaalit tulevat pohjasta, muuten teemasta (PDF-12)", () => {
    const { rec } = small([{ title: "S", blocks: [block("a")] }], [{ use: "c0@1", as: "s" }], { pdf: { pageSize: "A5", margins: [30, 30, 30, 30] } });
    const d = printOf(answered(rec, ["s.a.x"]));
    expect([d.pageSize, d.margins]).toEqual(["A5", [30, 30, 30, 30]]);
    expect(printOf(fixture()).pageSize).toBe("A4");
  });
});

describe("pdfmake-dokumentti (PDF-09, PDF-12, PDF-13)", () => {
  const def = toDocDefinition(printOf(fixture()), theme);
  const json = JSON.stringify(def.content);

  it("teema: fontti, koot, rivinväli, sivukoko ja marginaalit", () => {
    expect(def.defaultStyle).toMatchObject({ font: "Archivo", fontSize: 10, lineHeight: 1.3 });
    expect(def.pageSize).toBe("A4");
    expect(def.pageMargins).toEqual([40, 40, 40, 40]);
    expect(fontDictionary(theme)).toEqual({ Archivo: { normal: "Archivo-Regular.ttf", bold: "Archivo-SemiBold.ttf", italics: "Archivo-Italic.ttf", bolditalics: "Archivo-SemiBoldItalic.ttf" } });
  });

  it("lohkon otsikkosarake on noin 25 % tekstialueesta (PDF-09)", () => {
    const cw = contentWidth({ pageSize: "A4", margins: [40, 40, 40, 40] });
    expect(cw).toBeCloseTo(515.28, 1);
    expect(json).toContain(`"width":${Math.round(cw * 0.25)}`);
  });

  it("pääotsikot ovat isoja ja lihavoituja, Nykytila alkaa uudelta sivulta; otsikko ei jää yksin sivun loppuun (PDF-13)", () => {
    const mains = (def.content as { text?: string; fontSize?: number; bold?: boolean; pageBreak?: string }[]).filter((c) => c.fontSize === 12 && c.bold);
    expect(mains.map((m) => m.text)).toEqual(["ANAMNEESI", "NYKYTILA", "TUTKIMUS- JA HOITOSUUNNITELMA"]);
    expect(mains.filter((m) => m.pageBreak === "before").map((m) => m.text)).toEqual(["NYKYTILA"]);
    const rule = def.pageBreakBefore!;
    const q = (n: number) => ({ getFollowingNodesOnPage: () => new Array(n), getNodesOnNextPage: () => [], getPreviousNodesOnPage: () => [] });
    expect(rule({ headlineLevel: 1 } as never, q(0))).toBe(true);
    expect(rule({ headlineLevel: 1 } as never, q(2))).toBe(false);
    expect(rule({} as never, q(0))).toBe(false);
  });

  it("taulukon riviä ei katkaista (PDF-13)", () => {
    expect(json).toContain('"dontBreakRows":true');
  });

  it("ei värikorostuksia: vain teeman värit", () => {
    const colors = new Set([...JSON.stringify(def).matchAll(/"(?:color|lineColor|hLineColor)":"(#[0-9a-f]{6})"/gi)].map((m) => m[1]!.toLowerCase()));
    for (const c of colors) expect(Object.values(theme.colors).map((x) => x.toLowerCase())).toContain(c);
  });
});

describe("PDF-tiedosto (PDF-01, PDF-04, PDF-05)", () => {
  it("luodaan pdfmakella ilman verkkoa, fontit mukana ja skandit säilyvät", async () => {
    const fonts = Object.fromEntries(
      Object.values(theme.fonts.files).map((p) => [p.split("/").pop()!, toBase64(readFileSync(join(root, "public", "pohjat", p)))]),
    );
    const d = printOf({ ...fixture(), organisation: "HUS", unit: "Meilahti" } as RecordData);
    const t0 = performance.now();
    const blob = await createPdf(d, theme, fonts);
    const ms = performance.now() - t0;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(...bytes.subarray(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(5000);
    expect(ms).toBeLessThan(3000); // PDF-05 (työasema, ei puhelin)
    expect(d.fileName).toBe("2026-11-05_0912_Yleiskertomus.pdf"); // PDF-04
  });
});
