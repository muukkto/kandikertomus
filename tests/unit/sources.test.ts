import { describe, expect, it } from "vitest";
import * as validators from "../../src/generated/validators.js";
import { rowFromSource, searchSource, sourceItems } from "../../src/ui/editor/fields";
import { realLibrary, readJson } from "./engine/helpers";

interface Item {
  code: string;
  label: string;
  search?: string[];
  deprecated?: boolean;
  data?: Record<string, string>;
}
interface Source {
  id: string;
  version: string;
  title: string;
  origin: { name: string; oid?: string; version?: string; retrieved: string };
  textTemplate?: string;
  items: Item[];
}

const lib = realLibrary();
const source = (ref: string) => lib.find("source", ref)?.data as Source | undefined;

describe("vaihtoehtolähteet (KEN-10)", () => {
  it("löytyvät pääversiolla, kuten pohjat niihin viittaavat (icd10@1, laakkeet@1)", () => {
    expect(source("icd10@1")?.id).toBe("icd10");
    expect(source("laakkeet@1")?.id).toBe("laakkeet");
    expect(source("icd10@2")).toBeUndefined();
  });

  for (const ref of ["icd10@1", "laakkeet@1"]) {
    it(`${ref}: kelpaa skeemalle, koodit ovat yksilöllisiä ja alkuperä on kirjattu`, () => {
      const s = source(ref)!;
      expect(validators.validateSource(s), JSON.stringify(validators.validateSource.errors?.slice(0, 2))).toBe(true);
      expect(new Set(s.items.map((i) => i.code)).size).toBe(s.items.length);
      expect(s.origin.name.length).toBeGreaterThan(5);
      expect(s.origin.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const i of s.items) expect(i.label.trim()).toBe(i.label);
    });
  }
});

describe("ICD-10 (THL Tautiluokitus)", () => {
  const s = source("icd10@1")!;
  const by = (code: string) => s.items.find((i) => i.code === code);

  it("alkuperä: THL, OID ja julkaisun muokkauspäivä", () => {
    expect(s.origin).toMatchObject({ oid: "1.2.246.537.6.1" });
    expect(s.origin.name).toContain("THL");
    expect(s.origin.version).toMatch(/^muokattu \d{4}-\d{2}-\d{2}$/);
    expect(s.textTemplate).toBe("{label} ({code})");
  });

  it("yleisimmät diagnoosit löytyvät koodilla ja nimellä", () => {
    expect(by("I10")?.label).toBe("Essentiaalinen (primaarinen) verenpainetauti");
    expect(by("E11.9")?.label).toMatch(/diabetes/i);
    expect(by("J18.9")?.label).toMatch(/keuhkokuume/i);
    expect(by("M54.5")?.label).toMatch(/selän kipu/i);
    expect(by("I21.90")).toBeTruthy(); // I21.9 on kategoria, jolla on alakoodit
    expect(s.items.length).toBeGreaterThan(10_000);
  });

  it("vain käytettävät koodit: ei lukuja, koodivälejä, ylätason kategorioita eikä yhdistelmiä", () => {
    for (const i of s.items) expect(i.code, i.code).toMatch(/^[A-Z][0-9A-Z]{2}(\.[0-9]{1,2})?[+*#&]?$/);
    expect(by("A00-B99")).toBeUndefined();
    expect(by("I21")).toBeUndefined(); // sydäninfarktilla on alakoodit
    expect(s.items.some((i) => /[+*].+/.test(i.code))).toBe(false);
  });

  it("englanninkielinen nimi on hakusana, ja vanhentuneet koodit on merkitty", () => {
    expect(by("I10")?.search).toEqual(["Essential (primary) hypertension"]);
    const old = s.items.filter((i) => i.deprecated);
    expect(old.length).toBeGreaterThan(0);
    expect(old.length).toBeLessThan(200);
  });
});

describe("Lääkevalmisteet (Kanta Lääketietokanta)", () => {
  const s = source("laakkeet@1")!;
  const find = (q: string) => s.items.filter((i) => `${i.code} ${i.label} ${(i.search ?? []).join(" ")}`.toLowerCase().includes(q.toLowerCase()));

  it("alkuperä ja julkaisun versio", () => {
    expect(s.origin.name).toBe("Kanta – Lääketietokanta");
    expect(s.origin.version).toMatch(/^\d{4}\.\d{3} /);
    expect(s.textTemplate).toBe("{label}");
  });

  it("pakkaukset on yhdistetty valmisteiksi: kauppanimi, vahvuus ja lääkemuoto", () => {
    expect(s.items.length).toBeGreaterThan(5000);
    expect(s.items.length).toBeLessThan(9857); // pakkauksia on enemmän kuin valmisteita
    expect(find("VENLAFAXIN ORION 75 mg").map((i) => i.label)).toEqual(["VENLAFAXIN ORION 75 mg depotkapseli, kova"]);
  });

  it("löytyy kauppanimellä, vaikuttavalla aineella ja ATC-koodilla", () => {
    expect(find("abilify 10 mg").length).toBeGreaterThan(0);
    expect(find("venlafaksiini").some((i) => i.label.startsWith("VENLAFAXIN ORION"))).toBe(true);
    expect(find("N06AX16").length).toBeGreaterThan(0);
  });

  it("ei sisällä hintoja eikä muita pakkaustietoja", () => {
    expect(JSON.stringify(s.items.slice(0, 200))).not.toMatch(/hinta|Tukkuhinta|Myyntilupa/i);
    expect(Object.keys(s.items[0]!).sort()).toEqual(["code", "data", "label", "search"]);
  });

  it("kohteen data kertoo kauppanimen, vaikuttavan aineen ja vahvuuden taulukon täyttöä varten", () => {
    const v = s.items.find((i) => i.label === "VENLAFAXIN ORION 75 mg depotkapseli, kova")!;
    expect(v.data).toEqual({ kauppanimi: "VENLAFAXIN ORION", vaikuttava_aine: "venlafaksiinihydrokloridi", vahvuus: "75 mg" });
    const combo = s.items.find((i) => i.label.startsWith("ABACAVIR/LAMIVUDINE STADA"))!;
    expect(combo.data).toMatchObject({ vaikuttava_aine: "abakaviiri, lamivudiini", vahvuus: "600/300 mg" });
    for (const i of s.items) expect(i.data?.kauppanimi, i.code).toBeTruthy();
  });
});

describe("pohjien viittaukset lähteisiin", () => {
  it("jokainen optionsSource-viittaus pohjissa osoittaa olemassa olevaan lähteeseen", () => {
    const refs = new Set<string>();
    const walk = (x: unknown) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") {
        for (const [k, v] of Object.entries(x)) {
          if ((k === "optionsSource" || (k === "lookup" && v && typeof v === "object")) && typeof v === "string") refs.add(v);
          else if (k === "lookup" && v && typeof v === "object") refs.add((v as { source: string }).source);
          else walk(v);
        }
      }
    };
    const index = readJson<{ files: { path: string; kind: string }[] }>("public", "pohjat", "index.json");
    for (const f of index.files.filter((f) => f.kind === "component" || f.kind === "template")) walk(readJson("public", "pohjat", f.path));
    for (const r of refs) expect(source(r), r).toBeTruthy();
  });
});

describe("lähteestä hakeminen ja taulukon täyttö (NOP-14)", () => {
  const items = (lib.find("source", "icd10@1")!.data as Source).items;

  it("täsmällinen koodi ensin, sitten koodin alku, nimen alku ja muut osumat", () => {
    const hits = searchSource(items, "i10");
    expect(hits[0]!.code).toBe("I10");
    expect(searchSource(items, "i21.0").every((i) => i.code.toLowerCase().startsWith("i21.0") || i.label.toLowerCase().includes("i21.0"))).toBe(true);
    const byName = searchSource(items, "verenpainetauti");
    expect(byName.length).toBeGreaterThan(0);
    expect(byName.length).toBeLessThanOrEqual(30);
  });

  it("useampi hakusana: kaikkien pitää löytyä missä tahansa järjestyksessä, ja englanninkielinen nimi kelpaa", () => {
    expect(searchSource(items, "essential hypertension").map((i) => i.code)).toContain("I10");
    expect(searchSource(items, "hypertension essential").map((i) => i.code)).toContain("I10");
    expect(searchSource(items, "diabetes munuais").length).toBeGreaterThan(0);
  });

  it("vanhentuneita ei tarjota, tyhjä haku ei palauta mitään", () => {
    const active = sourceItems(lib as never, "icd10@1")!;
    expect(active.some((i) => i.deprecated)).toBe(false);
    expect(searchSource(items, "   ")).toEqual([]);
    expect(sourceItems(lib as never, "olematon@1")).toBeUndefined();
  });

  it("rowFromSource täyttää sarakkeet koodista, nimestä ja data-tiedoista; puuttuva tieto jää pois", () => {
    const item = { code: "N06AX16", label: "X 75 mg", data: { kauppanimi: "X", vahvuus: "75 mg" } };
    expect(rowFromSource(item, { a: "label", b: "code", c: "data.kauppanimi", d: "data.vahvuus", e: "data.puuttuu" })).toEqual({ a: "X 75 mg", b: "N06AX16", c: "X", d: "75 mg" });
  });
});
