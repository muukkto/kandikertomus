import { describe, expect, it } from "vitest";
import { assemble } from "../../../src/engine/assemble";
import { evalCondition, tagsOfValue, type CondEnv } from "../../../src/engine/conditions";
import { evaluate } from "../../../src/engine/evaluate";
import { itemCondEnv } from "../../../src/engine/text";
import type { Block, Field, Option } from "../../../src/engine/types";
import { comp, memLibrary, tpl } from "./helpers";

// Vaihtoehtojen tunnisteet (`tags`), ehto `tag` ja ryhmän kohteen kenttien ehdot (oiretyypin mukaan mukautuvat lisäkysymykset).

const options: Option[] = [
  { value: "rintakipu", label: "Rintakipu", tags: ["kipu"] },
  { value: "hengenahdistus", label: "Hengenahdistus", tags: ["hengenahdistus", "oire"] },
  { value: "vasymys", label: "Väsymys" },
  "pelkka",
];

describe("tagsOfValue", () => {
  it("palauttaa valitun vaihtoehdon tunnisteet, monivalinnassa kaikkien valittujen", () => {
    expect(tagsOfValue(options, "rintakipu")).toEqual(["kipu"]);
    expect(tagsOfValue(options, "hengenahdistus")).toEqual(["hengenahdistus", "oire"]);
    expect(tagsOfValue(options, ["rintakipu", "hengenahdistus"])).toEqual(["kipu", "hengenahdistus", "oire"]);
  });
  it("tyhjä, kun vaihtoehdolla ei ole tunnisteita, arvoa ei ole tai vaihtoehtoa ei löydy (oma teksti)", () => {
    expect(tagsOfValue(options, "vasymys")).toEqual([]);
    expect(tagsOfValue(options, "pelkka")).toEqual([]);
    expect(tagsOfValue(options, undefined)).toEqual([]);
    expect(tagsOfValue(options, "Oma oire")).toEqual([]);
    expect(tagsOfValue(undefined, "rintakipu")).toEqual([]);
  });
});

describe("ehto tag", () => {
  const env = (value: unknown): CondEnv => ({
    field: () => value,
    tagsOf: (p) => (p === "nimi" ? tagsOfValue(options, value) : []),
    context: () => undefined,
    blockState: () => undefined,
    columnsEqual: () => false,
  });
  it("täyttyy, kun valitulla vaihtoehdolla on tunniste", () => {
    expect(evalCondition({ field: "nimi", tag: "kipu" }, env("rintakipu"))).toBe(true);
    expect(evalCondition({ field: "nimi", tag: "kipu" }, env("hengenahdistus"))).toBe(false);
    expect(evalCondition({ field: "nimi", tag: "oire" }, env("hengenahdistus"))).toBe(true);
  });
  it("ei täyty, kun mitään ei ole valittu tai kenttä ei ole valinta, ja toimii all, any ja not -yhdistelmissä", () => {
    expect(evalCondition({ field: "nimi", tag: "kipu" }, env(undefined))).toBe(false);
    expect(evalCondition({ field: "muu", tag: "kipu" }, env("rintakipu"))).toBe(false);
    expect(evalCondition({ not: { field: "nimi", tag: "kipu" } }, env(undefined))).toBe(true);
    expect(evalCondition({ any: [{ field: "nimi", tag: "kipu" }, { field: "nimi", tag: "oire" }] }, env("hengenahdistus"))).toBe(true);
    expect(evalCondition({ all: [{ field: "nimi", tag: "kipu" }, { field: "nimi", tag: "oire" }] }, env("rintakipu"))).toBe(false);
  });
});

describe("ryhmän kohteen kenttien ehdot", () => {
  const fields = [
    { id: "nimi", type: "choice", label: "Oire", options },
    { id: "sijainti", type: "text", label: "Sijainti", showIf: { field: "nimi", tag: "kipu" } },
    { id: "rasitus", type: "text", label: "Rasitus", showIf: { field: "nimi", tag: "hengenahdistus" } },
    { id: "muu", type: "text", label: "Muu", showIf: { all: [{ field: "nimi", tag: "kipu" }, { field: "sijainti", empty: false }] } },
  ] as Field[];

  it("itemCondEnv lukee kohteen omat kentät kohteen vastauksista ja muun lohkon ympäristöstä", () => {
    const base: CondEnv = { field: (p) => (p === "ulko" ? 5 : undefined), context: (n) => (n === "k" ? "x" : undefined), blockState: () => undefined, columnsEqual: () => false };
    const env = itemCondEnv(base, fields, { nimi: "rintakipu" });
    expect(env.field("nimi")).toBe("rintakipu");
    expect(env.field("ulko")).toBe(5);
    expect(env.context("k")).toBe("x");
    expect(env.tagsOf!("nimi")).toEqual(["kipu"]);
    expect(env.tagsOf!("ulko")).toEqual([]);
    expect(itemCondEnv(undefined, fields, { nimi: "vasymys" }).tagsOf!("nimi")).toEqual([]);
  });

  const group = { id: "oire", type: "group", repeat: true, label: "Oire", fields, itemTemplate: "{nimi}. [Sijainti {sijainti}.] [Rasitus {rasitus}.] [Muu {muu}.]" } as Field;
  const c = comp("c", { blocks: [{ id: "b", label: "B", query: [group] }] as Block[] });
  const t = assemble(tpl({ sections: [{ use: "c@1", as: "s" }] }), memLibrary({ components: [c] }));
  const text = (items: unknown[]) => evaluate(t, { answers: { "s.b.oire": items }, blocks: {} }).block("s.b")!.text;

  it("teksti käyttää vain kohteelle näkyviä kenttiä, vaikka muita vastauksia on tallessa", () => {
    expect(text([{ nimi: "rintakipu", sijainti: "rinnassa", rasitus: "portaissa" }])).toBe("Rintakipu. Sijainti rinnassa. Muu .".replace(" Muu .", ""));
    expect(text([{ nimi: "hengenahdistus", sijainti: "rinnassa", rasitus: "portaissa" }])).toBe("Hengenahdistus. Rasitus portaissa.");
    expect(text([{ nimi: "vasymys", sijainti: "rinnassa", rasitus: "portaissa" }])).toBe("Väsymys.");
  });

  it("ehto voi viitata kohteen toiseen kenttään", () => {
    expect(text([{ nimi: "rintakipu", sijainti: "rinnassa", muu: "lisää" }])).toBe("Rintakipu. Sijainti rinnassa. Muu lisää.");
    expect(text([{ nimi: "rintakipu", muu: "lisää" }])).toBe("Rintakipu.");
  });

  it("jokaisella kohteella on oma ympäristönsä", () => {
    expect(text([{ nimi: "rintakipu", sijainti: "a" }, { nimi: "hengenahdistus", sijainti: "b", rasitus: "c" }])).toBe("Rintakipu. Sijainti a. Hengenahdistus. Rasitus c.");
  });
});

describe("kokoajan tarkistus 4: tag-ehto", () => {
  const checksOf = (query: Field[], cond: object) => {
    const c = comp("c", { blocks: [{ id: "b", label: "B", query, showIf: cond }] as Block[] });
    try {
      assemble(tpl({ sections: [{ use: "c@1", as: "s" }] }), memLibrary({ components: [c] }));
      return [];
    } catch (e) {
      return (e as { issues: { check: number }[] }).issues.map((i) => i.check);
    }
  };
  const choice = { id: "v", type: "choice", label: "V", options } as Field;

  it("tunniste löytyy kentän vaihtoehdoilta", () => {
    expect(checksOf([choice], { field: "v", tag: "kipu" })).toEqual([]);
  });
  it("tuntematon tunniste (kirjoitusvirhe) hylätään", () => {
    expect(checksOf([choice], { field: "v", tag: "kippu" })).toEqual([4]);
  });
  it("kenttä, joka ei ole valinta tai jolla ei ole tunnisteita, hylätään", () => {
    expect(checksOf([{ id: "v", type: "text", label: "V" } as Field], { field: "v", tag: "kipu" })).toEqual([4]);
    expect(checksOf([{ id: "v", type: "choice", label: "V", options: ["a", "b"] } as Field], { field: "v", tag: "kipu" })).toEqual([4]);
  });
  it("olematon kenttä on tavallinen viittausvirhe", () => {
    expect(checksOf([choice], { field: "olematon", tag: "kipu" })).toEqual([4]);
  });
});
