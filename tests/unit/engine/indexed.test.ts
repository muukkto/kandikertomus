import { describe, expect, it } from "vitest";
import { assemble } from "../../../src/engine/assemble";
import { evaluate } from "../../../src/engine/evaluate";
import type { Block, Field } from "../../../src/engine/types";
import { comp, memLibrary, tpl } from "./helpers";

// MAL-03: toistuvan ryhmän kohteeseen viitataan järjestysnumerolla, `oire[2].kesto` (alkaen nollasta).
const group = { id: "g", type: "group", repeat: true, fields: [{ id: "k", type: "text", label: "K" }, { id: "p", type: "text", label: "P" }] } as unknown as Field;
const c = comp("c", {
  blocks: [
    { id: "b", label: "B", query: [group] },
    { id: "toka", label: "Toka", showIf: { field: "b.g[1].k", equals: "toka" }, query: [{ id: "x", type: "text", label: "X" }] },
    { id: "kolmas", label: "Kolmas", showIf: { field: "b.g[2].k", empty: false }, query: [{ id: "y", type: "text", label: "Y" }] },
  ] as Block[],
});
const t = assemble(tpl({ sections: [{ use: "c@1", as: "s" }] }), memLibrary({ components: [c] }));
const ev = (g: unknown[]) => evaluate(t, { answers: { "s.b.g": g }, blocks: {} });

describe("toistuvan ryhmän kohteen osoite (MAL-03)", () => {
  const e = ev([{ k: "eka", p: "a" }, { k: "toka", p: "b" }]);

  it("kentän arvo löytyy järjestysnumerolla", () => {
    expect(e.value("s.b.g[0].k")).toBe("eka");
    expect(e.value("s.b.g[1].k")).toBe("toka");
    expect(e.value("s.b.g[1].p")).toBe("b");
  });

  it("kohde kokonaisena, koko ryhmä ja puuttuva kohde", () => {
    expect(e.value("s.b.g[1]")).toEqual({ k: "toka", p: "b" });
    expect(e.value("s.b.g")).toEqual([{ k: "eka", p: "a" }, { k: "toka", p: "b" }]);
    expect(e.value("s.b.g[5].k")).toBeUndefined();
    expect(e.value("s.b.g[1].puuttuu")).toBeUndefined();
  });

  it("ehto voi viitata kohteeseen: näkyvyys seuraa toista kohdetta", () => {
    expect(e.block("s.toka")!.hidden).toBeUndefined();
    expect(e.block("s.kolmas")!.hidden).toBe("condition"); // kolmatta kohdetta ei ole
    expect(ev([{ k: "eka" }, { k: "muu" }, { k: "kolmas" }]).block("s.toka")!.hidden).toBe("condition");
    expect(ev([{ k: "eka" }, { k: "toka" }, { k: "kolmas" }]).block("s.kolmas")!.hidden).toBeUndefined();
  });

  it("tyhjä hakasulkupari antaa kaikkien kohteiden arvot taulukkona, tyhjät pois", () => {
    const e2 = ev([{ k: "eka", p: "a" }, { p: "ilman k:ta" }, { k: "kolmas" }]);
    expect(e2.value("s.b.g[].k")).toEqual(["eka", "kolmas"]);
    expect(e2.value("s.b.g[].puuttuu")).toEqual([]);
    expect(ev([]).value("s.b.g[].k")).toEqual([]);
    expect(evaluate(t, { answers: {}, blocks: {} }).value("s.b.g[].k")).toEqual([]);
  });

  it("ehto includes kysyy, onko arvo jollakin kohteella (oire on jo kuvattu pääoireena)", () => {
    const hide = comp("h", {
      blocks: [
        { id: "b", label: "B", query: [{ ...group, label: "G" }, { id: "y", type: "yes_no", label: "Y", showIf: { not: { field: "g[].k", includes: "x" } } }] },
        { id: "c", label: "C", showIf: { field: "b.g[].k", includes: "x" }, query: [{ id: "z", type: "text", label: "Z" }] },
      ] as Block[],
    });
    const h = assemble(tpl({ sections: [{ use: "h@1", as: "s" }] }), memLibrary({ components: [hide] }));
    const run = (g: unknown[]) => evaluate(h, { answers: { "s.b.g": g }, blocks: {} });
    expect(run([{ k: "a" }, { k: "x" }]).block("s.b")!.hiddenFields).toContain("y");
    expect(run([{ k: "a" }]).block("s.b")!.hiddenFields).not.toContain("y");
    expect(run([{ k: "a" }, { k: "x" }]).block("s.c")!.hidden).toBeUndefined();
    expect(run([{ k: "a" }]).block("s.c")!.hidden).toBe("condition");
  });

  it("viittaus olemattomaan kenttään hakasulkuparilla havaitaan kokoamisessa", () => {
    const bad = comp("bad", { blocks: [{ id: "b", label: "B", query: [group] }, { id: "c", label: "C", showIf: { field: "b.g[].olematon", includes: "x" } }] as Block[] });
    expect(() => assemble(tpl({ sections: [{ use: "bad@1", as: "s" }] }), memLibrary({ components: [bad] }))).toThrow();
  });

  it("indeksitön viittaus toimii kuten ennen: taulukon rivi ja sarake", () => {
    const table = comp("t", { blocks: [{ id: "b", label: "B", query: [{ id: "tbl", type: "table", rows: [{ id: "r", label: "R" }], columns: [{ id: "c", label: "C", answer: "text" }] }] }] as Block[] });
    const tt = assemble(tpl({ sections: [{ use: "t@1", as: "s" }] }), memLibrary({ components: [table] }));
    expect(evaluate(tt, { answers: { "s.b.tbl": { r: { c: "arvo" } } }, blocks: {} }).value("s.b.tbl.r.c")).toBe("arvo");
  });
});
