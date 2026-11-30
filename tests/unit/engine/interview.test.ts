import { describe, expect, it } from "vitest";
import { assemble, AssemblyError } from "../../../src/engine/assemble";
import { evaluate } from "../../../src/engine/evaluate";
import { interviewView } from "../../../src/engine/interview";
import { setVariant, toggleNormal } from "../../../src/engine/actions";
import type { Interview } from "../../../src/engine/types";
import { comp, emptyState, memLibrary, tpl } from "./helpers";

// Haastattelunäkymän järjestys (NOP-16): kokoajan tarkistukset ja näkymän malli.

const c = comp("status", {
  title: "Status",
  variants: [
    { id: "suppea", label: "Suppea" },
    { id: "laaja", label: "Laaja" },
  ],
  defaultVariant: "suppea",
  blocks: [
    { id: "a", label: "A", finding: { normalText: "A normaali." } },
    { id: "b", label: "B", finding: { normalText: "B normaali." }, variants: ["laaja"] },
    { id: "c", label: "C", query: [{ id: "k", type: "text", label: "K" }] },
  ],
});
const other = comp("muu", { title: "Muu", blocks: [{ id: "x", label: "X", finding: { normalText: "X normaali." } }] });

const iv = (steps: Interview["steps"], rest: Partial<Interview> = {}): Interview => ({ schemaVersion: 1, id: "h", version: "1.0.0", title: "H", steps, ...rest });
const lib = (i: Interview) => memLibrary({ components: [c, other], interviews: [i] });
const T = (extra: object = {}) => tpl({ sections: [{ use: "status@1", as: "st" }, { use: "muu@1", as: "mu" }], interview: "h@1", ...extra } as never);
const checks = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof AssemblyError) return e.issues.map((i) => ({ check: i.check, path: i.path, file: i.file }));
    throw e;
  }
  return [];
};

describe("haastattelun kokoaminen", () => {
  it("kopioi järjestyksen koottuun pohjaan", () => {
    const i = iv([{ id: "istuen", title: "Istuen", blocks: ["st.c", "st.a"] }, { id: "makuulla", title: "Makuulla", blocks: ["mu.x"] }]);
    const r = assemble(T(), lib(i), "pohja.json");
    expect(r.interview?.steps.map((s) => [s.id, s.blocks])).toEqual([["istuen", ["st.c", "st.a"]], ["makuulla", ["mu.x"]]]);
    expect(r.interview).not.toBe(i); // kopio, ei viittaus
  });

  it("pohja ilman haastattelua toimii ennallaan", () => {
    expect(assemble(T({ interview: undefined }), lib(iv([{ id: "a", title: "A", blocks: ["st.a"] }])), "p.json").interview).toBeUndefined();
  });

  it("viittaus puuttuvaan tiedostoon on tarkistus 1", () => {
    expect(checks(() => assemble(T({ interview: "ei@1" }), memLibrary({ components: [c, other] }), "pohja.json"))).toEqual([{ check: 1, path: "interview", file: "pohja.json" }]);
  });

  it("olematon lohko on tarkistus 4: virhe kertoo haastattelutiedoston ja polun", () => {
    const i = iv([{ id: "a", title: "A", blocks: ["st.a", "st.puuttuu"] }]);
    expect(checks(() => assemble(T(), lib(i), "pohja.json"))).toEqual([{ check: 4, path: "steps[0].blocks[1]", file: "h-1.0.0.json" }]);
  });

  it("osio tai kenttä ei kelpaa lohkona", () => {
    expect(checks(() => assemble(T(), lib(iv([{ id: "a", title: "A", blocks: ["st"] }])), "p.json")).map((x) => x.check)).toEqual([4]);
    expect(checks(() => assemble(T(), lib(iv([{ id: "a", title: "A", blocks: ["st.c.k"] }])), "p.json")).map((x) => x.check)).toEqual([4]);
  });

  it("lohko kahdessa vaiheessa ja kaksi samaa vaihetta ovat tarkistus 3", () => {
    const twice = iv([{ id: "a", title: "A", blocks: ["st.a"] }, { id: "b", title: "B", blocks: ["st.a"] }]);
    expect(checks(() => assemble(T(), lib(twice), "p.json"))).toEqual([{ check: 3, path: "steps[1].blocks[0]", file: "h-1.0.0.json" }]);
    const dupStep = iv([{ id: "a", title: "A", blocks: ["st.a"] }, { id: "a", title: "B", blocks: ["st.c"] }]);
    expect(checks(() => assemble(T(), lib(dupStep), "p.json"))).toEqual([{ check: 3, path: "steps[1].id", file: "h-1.0.0.json" }]);
  });

  it("pohjan omit-poistama lohko on tarkistus 5", () => {
    const i = iv([{ id: "a", title: "A", blocks: ["st.a"] }]);
    const t = tpl({ sections: [{ use: "status@1", as: "st", omit: ["a"] }], interview: "h@1" } as never);
    expect(checks(() => assemble(t, memLibrary({ components: [c], interviews: [i] }), "p.json")).map((x) => x.check)).toEqual([5]);
  });
});

describe("interviewView", () => {
  const i = iv([{ id: "istuen", title: "Istuen", hint: "Potilas istuu", blocks: ["st.a", "st.b", "st.c"] }, { id: "makuulla", title: "Makuulla", blocks: ["mu.x"] }]);
  const r = assemble(T(), lib(i), "p.json");
  const view = (st = emptyState()) => interviewView(evaluate(r, st), r)!;

  it("ei haastattelua, ei näkymää", () => {
    const plain = assemble(T({ interview: undefined }), lib(i), "p.json");
    expect(interviewView(evaluate(plain, emptyState()), plain)).toBeUndefined();
  });

  it("vaiheet järjestyksessä; laajuuden piilottama lohko puuttuu, ja laajuusvalinta näkyy vaiheessa", () => {
    const v = view();
    expect(v.map((s) => s.id)).toEqual(["istuen", "makuulla"]);
    expect(v[0]!.hint).toBe("Potilas istuu");
    expect(v[0]!.blocks.map((b) => b.path)).toEqual(["st.a", "st.c"]); // b on vain laajassa
    expect(v[0]!.variantSections.map((s) => s.path)).toEqual(["st"]);
    expect(v[1]!.variantSections).toEqual([]);
    const laaja = view(setVariant(r, emptyState(), "st", "laaja"));
    expect(laaja[0]!.blocks.map((b) => b.path)).toEqual(["st.a", "st.b", "st.c"]);
  });

  it("määrät seuraavat lohkojen tiloja, ja tila on sama kuin tekstinäkymässä", () => {
    expect(view()[0]!.counts).toEqual({ total: 2, missing: 2 });
    const st = toggleNormal(r, emptyState(), "st.a");
    const v = view(st);
    expect(v[0]!.counts).toEqual({ total: 2, missing: 1 });
    expect(v[0]!.blocks[0]).toEqual(evaluate(r, st).block("st.a"));
  });
});
