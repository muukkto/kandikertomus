import { describe, expect, it } from "vitest";
import { initialState, setAnswer, setVariant } from "../../../src/engine/actions";
import { assemble, AssemblyError, type AssemblyIssue } from "../../../src/engine/assemble";
import { evaluate, ruleEffects } from "../../../src/engine/evaluate";
import type { Block, Component, RecordState, ResolvedTemplate, Rule, Template } from "../../../src/engine/types";
import * as validators from "../../../src/generated/validators.js";
import { comp, memLibrary, tpl } from "./helpers";

const V = [{ id: "suppea", label: "Suppea" }, { id: "laaja", label: "Laaja" }];

const status: Component = comp("status", {
  variants: V,
  defaultVariant: "suppea",
  blocks: [
    {
      id: "pulssi",
      label: "Pulssi",
      query: [
        { id: "syke", type: "number", label: "Syke" },
        { id: "vajaus", type: "number", label: "Vajaus", variants: ["laaja"] },
      ],
      template: "Syke {syke}[, vajaus {vajaus}].",
    },
    { id: "laaja_lohko", label: "Laaja lohko", variants: ["laaja"], finding: { normalText: "Normaali." } },
    {
      id: "sydan",
      label: "Sydän",
      finding: {
        normalText: "x",
        subfindings: [
          { id: "aanet", label: "Äänet", normalText: "Äänet normaalit." },
          { id: "lisa", label: "Lisä", normalText: "Ei lisä-ääniä.", variants: ["laaja"] },
        ],
      },
    },
    {
      id: "kuvaus",
      label: "Kuvaus",
      query: [{ id: "x", type: "text", label: "X" }],
      template: "Perus.",
      output: { variants: [{ when: { variant: "laaja" }, template: "Laaja kuvaus." }] },
    },
    { id: "vain_laajassa_ehto", label: "Ehdollinen", showIf: { variant: ["laaja"] }, query: [{ id: "y", type: "text", label: "Y" }] },
  ] as Block[],
});

const build = (extra: Partial<Template> = {}, component: Component = status): ResolvedTemplate => assemble(tpl({ sections: [{ use: "status@1", as: "s" }], ...extra }), memLibrary({ components: [component] }));
const ev = (t: ResolvedTemplate, st: RecordState = { answers: {}, blocks: {} }) => evaluate(t, st);
const issuesOf = (fn: () => unknown): AssemblyIssue[] => {
  try {
    fn();
  } catch (e) {
    if (e instanceof AssemblyError) return e.issues;
    throw e;
  }
  throw new Error("kokoaminen onnistui");
};

describe("variantit: näkyvyys", () => {
  const t = build();

  it("kokoaja kopioi variantit osioon, ja oletus on suppea", () => {
    expect(t.sections[0]).toMatchObject({ variants: V, defaultVariant: "suppea" });
    expect(ev(t).section("s")).toMatchObject({ variant: "suppea", variantByRule: false });
  });

  it("muun variantin lohko on piilotettu syyllä 'variant': ei puuttuva, ei tulostu, ei lasketa", () => {
    const e = ev(t);
    expect(e.block("s.laaja_lohko")).toMatchObject({ hidden: "variant", printable: false });
    expect(e.missing.map((b) => b.path)).not.toContain("s.laaja_lohko");
    const c = e.section("s")!.counts;
    expect([c.hiddenManual, c.hiddenOther]).toEqual([0, 1]); // vain ehdon piilottama lohko lasketaan, variantin piilottamia ei
    const laaja = ev(t, setVariant(t, { answers: {}, blocks: {} }, "s", "laaja"));
    expect(laaja.block("s.laaja_lohko")!.hidden).toBeUndefined();
    expect(laaja.missing.map((b) => b.path)).toContain("s.laaja_lohko");
    expect(laaja.section("s")!.counts.total).toBe(e.section("s")!.counts.total + 2); // laaja_lohko ja ehdollinen
  });

  it("vastaukset säilyvät, kun variantti vaihtuu ja palaa", () => {
    let st: RecordState = setVariant(t, { answers: {}, blocks: {} }, "s", "laaja");
    st = setAnswer(t, st, "s.pulssi.vajaus", 12);
    expect(ev(t, st).block("s.pulssi")!.text).toBe("Syke, vajaus 12.");
    st = setAnswer(t, st, "s.pulssi.syke", 80);
    expect(ev(t, st).block("s.pulssi")!.text).toBe("Syke 80, vajaus 12.");
    st = setVariant(t, st, "s", "suppea");
    expect(ev(t, st).block("s.pulssi")!.text).toBe("Syke 80."); // kenttä ei kuulu suppeaan, mutta vastaus on tallessa
    expect(st.answers["s.pulssi.vajaus"]).toBe(12);
    st = setVariant(t, st, "s", "laaja");
    expect(ev(t, st).block("s.pulssi")!.text).toBe("Syke 80, vajaus 12.");
  });

  it("variantti rajaa kyselyn kentät ja alalöydökset", () => {
    expect(ev(t).block("s.pulssi")!.hiddenFields).toEqual(["vajaus"]);
    expect(ev(t).block("s.sydan")!.subfindings!.map((s) => s.id)).toEqual(["aanet"]);
    const laaja = ev(t, setVariant(t, { answers: {}, blocks: {} }, "s", "laaja"));
    expect(laaja.block("s.pulssi")!.hiddenFields).toEqual([]);
    expect(laaja.block("s.sydan")!.subfindings!.map((s) => s.id)).toEqual(["aanet", "lisa"]);
  });

  it("muun variantin alalöydös ei vaikuta tekstiin, mutta sen vastaus säilyy", () => {
    const blocks = { "s.sydan": { state: "filled", finding: "abnormal", subfindings: { lisa: { state: "abnormal", text: "S3 kuuluu." } } } } as unknown as RecordState["blocks"];
    const st: RecordState = { answers: {}, blocks };
    expect(ev(t, st).block("s.sydan")!.text).not.toContain("S3");
    expect(ev(t, setVariant(t, st, "s", "laaja")).block("s.sydan")!.text).toContain("S3 kuuluu.");
  });

  it("variant-ehto toimii lohkon ehdossa ja lausepohjan variantin valinnassa", () => {
    const e = ev(t);
    expect(e.block("s.vain_laajassa_ehto")!.hidden).toBe("condition");
    expect(e.block("s.kuvaus")!.generated).toBe(""); // ei vastauksia
    const st = setAnswer(t, { answers: {}, blocks: {} }, "s.kuvaus.x", "a");
    expect(ev(t, st).block("s.kuvaus")!.generated).toBe("Perus.");
    expect(ev(t, setVariant(t, st, "s", "laaja")).block("s.kuvaus")!.generated).toBe("Laaja kuvaus.");
    expect(ev(t, setVariant(t, { answers: {}, blocks: {} }, "s", "laaja")).block("s.vain_laajassa_ehto")!.hidden).toBeUndefined();
  });

  it("tuntematon variantti ei muuta mitään", () => {
    const st = { answers: {}, blocks: {} };
    expect(setVariant(t, st, "s", "olematon")).toBe(st);
    expect(setVariant(t, st, "ei.ole", "laaja")).toBe(st);
  });

  it("osio ilman variantteja ei välitä variants-ehdoista", () => {
    const plain = ev(assemble(tpl({ sections: [{ as: "p", title: "P", blocks: [{ id: "b", label: "B" }] }] }), memLibrary({})));
    expect(plain.section("p")!.variant).toBeUndefined();
  });
});

describe("variantit: säännöt ja käyttäjän valinta", () => {
  const rule: Rule = { id: "rintakipu", when: { field: "s.pulssi.syke", gt: 100 }, then: [{ variant: { section: "s", to: "laaja" } }] };
  const t = build({ rules: [rule] });
  const fast = setAnswer(t, { answers: {}, blocks: {} }, "s.pulssi.syke", 120);

  it("sääntö asettaa variantin ja palauttaa oletuksen, kun ehto lakkaa", () => {
    expect(ev(t, fast).section("s")).toMatchObject({ variant: "laaja", variantByRule: true });
    expect(ev(t, fast).block("s.laaja_lohko")!.hidden).toBeUndefined();
    const slow = setAnswer(t, fast, "s.pulssi.syke", 70);
    expect(ev(t, slow).section("s")).toMatchObject({ variant: "suppea", variantByRule: false });
  });

  it("käyttäjän valinta voittaa säännön", () => {
    const manual = setVariant(t, fast, "s", "suppea");
    expect(ev(t, manual).section("s")).toMatchObject({ variant: "suppea", variantByRule: false });
  });

  it("ruleEffects kertoo säännön vaihtaman variantin", () => {
    const before = ev(t);
    const after = ev(t, fast);
    expect(ruleEffects(before, after).variants).toEqual([{ path: "s", to: "laaja", label: "Laaja" }]);
    expect(ruleEffects(after, before).variants).toEqual([]);
    expect(ruleEffects(before, ev(t, setVariant(t, { answers: {}, blocks: {} }, "s", "laaja"))).variants).toEqual([]); // käsin tehty ei ole säännön vaikutus
  });

  it("variantin valinta tallentuu kertomuksen tilaan ja kelpaa tallennusmuodolle", () => {
    const st = setVariant(t, { answers: {}, blocks: {} }, "s", "laaja");
    expect(st.sections).toEqual({ s: { variant: "laaja" } });
    expect(initialState(t, new Date()).sections).toBeUndefined();
  });
});

describe("sääntöjen järjestys (KEN-17): myöhempi sääntö voittaa", () => {
  const when = { field: "s.pulssi.syke", gt: 0 };
  const st = (t: ResolvedTemplate) => setAnswer(t, { answers: {}, blocks: {} }, "s.pulssi.syke", 80);
  const rules = (...then: Rule["then"][]): Rule[] => then.map((a, i) => ({ id: `r${i}`, when, then: a }));

  it("variant: viimeinen voimassa oleva sääntö valitsee", () => {
    const laajaSitten = build({ rules: rules([{ variant: { section: "s", to: "suppea" } }], [{ variant: { section: "s", to: "laaja" } }]) });
    expect(ev(laajaSitten, st(laajaSitten)).section("s")!.variant).toBe("laaja");
    const suppeaSitten = build({ rules: rules([{ variant: { section: "s", to: "laaja" } }], [{ variant: { section: "s", to: "suppea" } }]) });
    expect(ev(suppeaSitten, st(suppeaSitten)).section("s")!.variant).toBe("suppea");
  });

  it("show ja hide: viimeinen voittaa", () => {
    const showLast = build({ rules: rules([{ hide: ["s.laaja_lohko"] }], [{ show: ["s.laaja_lohko"] }]) });
    expect(ev(showLast, setVariant(showLast, st(showLast), "s", "laaja")).block("s.laaja_lohko")!.hidden).toBeUndefined();
    const hideLast = build({ rules: rules([{ show: ["s.laaja_lohko"] }], [{ hide: ["s.laaja_lohko"] }]) });
    expect(ev(hideLast, setVariant(hideLast, st(hideLast), "s", "laaja")).block("s.laaja_lohko")!.hidden).toBe("rule");
  });

  it("voimassa olevaan sääntöön ei vaikuta ehdon täyttymättömä aiempi tai myöhempi sääntö", () => {
    const t = build({ rules: [{ id: "a", when, then: [{ variant: { section: "s", to: "laaja" } }] }, { id: "b", when: { field: "s.pulssi.syke", gt: 500 }, then: [{ variant: { section: "s", to: "suppea" } }] }] });
    expect(ev(t, st(t)).section("s")!.variant).toBe("laaja"); // myöhempi sääntö ei ole voimassa
  });

  it("käyttäjän valinta voittaa järjestyksestä riippumatta", () => {
    const t = build({ rules: rules([{ variant: { section: "s", to: "laaja" } }]) });
    expect(ev(t, setVariant(t, st(t), "s", "suppea")).section("s")!.variant).toBe("suppea");
  });
});

describe("variantit: kokoajan tarkistukset (3 ja 4)", () => {
  const withBlocks = (blocks: Partial<Block>[], extra: Partial<Component> = {}) => comp("status", { variants: V, defaultVariant: "suppea", blocks: blocks as Block[], ...extra });
  const check = (c: Component, t: Partial<Template> = {}) => issuesOf(() => build(t, c));

  it("variants-merkintä vaatii osion variantit ja tunnistaa vain niiden tunnisteet", () => {
    const noVariants = comp("status", { blocks: [{ id: "a", label: "A", variants: ["laaja"] }] });
    const i1 = check(noVariants);
    expect(i1[0]).toMatchObject({ check: 4, file: "status-1.0.0.json" });
    expect(i1[0]!.message).toContain("ei ole variantteja");
    const i2 = check(withBlocks([{ id: "a", label: "A", variants: ["keskilaaja"] }]));
    expect(i2[0]!.message).toContain("keskilaaja");
    const i3 = check(withBlocks([{ id: "a", label: "A", query: [{ id: "k", type: "text", label: "K", variants: ["x"] }] }]));
    expect(i3[0]!.path).toContain("a.k.variants");
    const i4 = check(withBlocks([{ id: "a", label: "A", finding: { normalText: "n", subfindings: [{ id: "s", label: "S", normalText: "n", variants: ["x"] }] } }]));
    expect(i4[0]!.path).toContain("subfindings.s.variants");
  });

  it("oletusvariantin ja käyttökerran variantin pitää olla olemassa", () => {
    expect(check(withBlocks([{ id: "a", label: "A" }], { defaultVariant: "puuttuu" }))[0]).toMatchObject({ check: 4 });
    const i = issuesOf(() => assemble(tpl({ sections: [{ use: "status@1", as: "s", variant: "puuttuu" } as never] }), memLibrary({ components: [status] })));
    expect(i[0]).toMatchObject({ check: 4 });
    expect(i[0]!.path).toBe("s.variant");
    const ok = assemble(tpl({ sections: [{ use: "status@1", as: "s", variant: "laaja" } as never] }), memLibrary({ components: [status] }));
    expect(ok.sections[0]!.defaultVariant).toBe("laaja");
  });

  it("varianttien tunnisteet ovat yksikäsitteisiä (tarkistus 3)", () => {
    const i = check(withBlocks([{ id: "a", label: "A" }], { variants: [V[0]!, V[0]!] }));
    expect(i[0]).toMatchObject({ check: 3 });
  });

  it("variant-ehto vaatii lohkon yhteyden ja olemassa olevan variantin", () => {
    const sectionLevel = issuesOf(() => assemble(tpl({ sections: [{ use: "status@1", as: "s", showIf: { variant: "laaja" } } as never] }), memLibrary({ components: [status] })));
    expect(sectionLevel[0]!.message).toContain("lohkon, kentän tai alalöydöksen");
    const unknown = check(withBlocks([{ id: "a", label: "A", showIf: { variant: "keskilaaja" } }]));
    expect(unknown[0]!.message).toContain("keskilaaja");
  });

  it("säännön variant-toiminnon osion ja variantin pitää olla olemassa", () => {
    expect(issuesOf(() => build({ rules: [{ when: { field: "s.pulssi.syke", gt: 1 }, then: [{ variant: { section: "ei", to: "laaja" } }] }] }))[0]).toMatchObject({ check: 4 });
    const i = issuesOf(() => build({ rules: [{ when: { field: "s.pulssi.syke", gt: 1 }, then: [{ variant: { section: "s", to: "puuttuu" } }] }] }));
    expect(i[0]!.message).toContain("puuttuu");
  });

  it("skeema hyväksyy variantit ja hylkää virheelliset", () => {
    expect(validators.validateComponent(status)).toBe(true);
    expect(validators.validateComponent(comp("c", { variants: [V[0]!], blocks: [{ id: "a", label: "A" }] }))).toBe(false); // vähintään kaksi
    expect(validators.validateComponent(comp("c", { variants: V, blocks: [{ id: "a", label: "A", variants: [] }] as Block[] }))).toBe(false);
    expect(validators.validateComponent(comp("c", { variants: V, blocks: [{ id: "a", label: "A", showIf: { variant: "laaja" } }] as Block[] }))).toBe(true);
  });
});
