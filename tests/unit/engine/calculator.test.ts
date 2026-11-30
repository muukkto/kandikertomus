import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calculate, checkCalculator, collectVariables, evalAst, parseFormula, resultText, roundTo } from "../../../src/engine/calculator";
import type { Calculator } from "../../../src/engine/types";

const ex = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "schema", "examples", name), "utf8")) as Calculator;
const bmi = ex("calculator.bmi.json");
const gcs = ex("calculator.gcs.json");
const run = (src: string, vars: Record<string, number> = {}) => evalAst(parseFormula(src), vars);

describe("lausekejäsennin (LAS-03)", () => {
  it("laskee peruslaskutoimitukset oikeassa järjestyksessä", () => {
    expect(run("1 + 2 * 3")).toBe(7);
    expect(run("(1 + 2) * 3")).toBe(9);
    expect(run("10 - 4 - 3")).toBe(3);
    expect(run("8 / 4 / 2")).toBe(1);
  });

  it("potenssi liittyy oikealle ja sitoo tiukemmin kuin vähennys ja etumerkki", () => {
    expect(run("2 ^ 3 ^ 2")).toBe(512);
    expect(run("-2 ^ 2")).toBe(-4);
    expect(run("2 ^ -1")).toBe(0.5);
  });

  it("tukee vertailuja ja funktioita min, max, round, ln, exp ja if", () => {
    expect(run("3 > 2")).toBe(1);
    expect(run("3 <= 2")).toBe(0);
    expect(run("2 == 2")).toBe(1);
    expect(run("2 != 2")).toBe(0);
    expect(run("min(4, 2, 9)")).toBe(2);
    expect(run("max(4, 2, 9)")).toBe(9);
    expect(run("round(2.5)")).toBe(3);
    expect(run("round(1.2345, 2)")).toBe(1.23);
    expect(run("ln(exp(2))")).toBeCloseTo(2, 12);
    expect(run("if(x > 1, 10, 20)", { x: 2 })).toBe(10);
    expect(run("if(x > 1, 10, 20)", { x: 0 })).toBe(20);
  });

  it("if laskee vain valitun haaran", () => {
    expect(run("if(x != 0, 1 / x, 0)", { x: 0 })).toBe(0);
  });

  it("hylkää virheelliset lausekkeet", () => {
    for (const bad of ["", "1 +", "(1 + 2", "1 + * 2", "1 2", "foo(1)", "min()", "if(1, 2)", "round(1, 2, 3)", "1 $ 2", "min", "1 + 2)", "eval(1)", "x.y", "a; b"]) {
      expect(() => parseFormula(bad), bad).toThrow();
    }
  });

  it("ei tunne JavaScriptin rakenteita", () => {
    for (const bad of ["constructor", "process.exit()", "a => a", "`x`", "[1]", "{}", "1 ? 2 : 3", "'a'"]) {
      expect(() => evalAst(parseFormula(bad), {}), bad).toThrow();
    }
  });

  it("nollalla jako ja tuntematon syöte ovat virheitä", () => {
    expect(() => run("1 / 0")).toThrow();
    expect(() => run("x + 1")).toThrow();
    expect(() => run("ln(0)")).toThrow();
  });

  it("keräilee kaavan syötteet", () => {
    expect([...collectVariables(parseFormula("a + min(b, c) * a"))].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("pyöristys", () => {
  it("pyöristää puoli ylös ilman liukulukuvirheitä", () => {
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(2.5, 0)).toBe(3);
    expect(roundTo(-2.5, 0)).toBe(-3);
    expect(roundTo(24.95, 1)).toBe(25);
    expect(roundTo(0.1 + 0.2, 1)).toBe(0.3);
  });
});

describe("kaavalaskuri (BMI)", () => {
  it("laskee BMI:n ja pyöristää määritellyn desimaalimäärän mukaan", () => {
    const r = calculate(bmi, { height_cm: 180, weight_kg: 85 });
    expect(r).toMatchObject({ status: "ok", value: 26.2, valueText: "26,2" });
  });

  it("hyväksyy pilkulla kirjoitetut luvut", () => {
    const r = calculate(bmi, { height_cm: "180", weight_kg: "85,5" });
    expect(r).toMatchObject({ status: "ok", valueText: "26,4" });
  });

  it("päätösrajat: min kuuluu väliin, max ei (LAS-04)", () => {
    const at = (bmiValue: number) => {
      // paino 100 kg ja pituus laskettu siten, että BMI on tarkasti haluttu arvo
      const height = Math.sqrt(100 / bmiValue) * 100;
      return calculate(bmi, { height_cm: height, weight_kg: 100 });
    };
    expect(at(18.4)).toMatchObject({ interpretation: "alipaino" });
    expect(at(18.5)).toMatchObject({ interpretation: "normaalipaino" });
    expect(at(24.9)).toMatchObject({ interpretation: "normaalipaino" });
    expect(at(25)).toMatchObject({ interpretation: "ylipaino" });
    expect(at(29.9)).toMatchObject({ interpretation: "ylipaino" });
    expect(at(30)).toMatchObject({ interpretation: "lihavuus" });
    expect(at(45)).toMatchObject({ interpretation: "lihavuus" });
  });

  it("rajavertailu tehdään pyöristetyllä arvolla", () => {
    // 24,96 pyöristyy 25,0:ksi, joten tulkinta on ylipaino
    const height = Math.sqrt(100 / 24.96) * 100;
    expect(calculate(bmi, { height_cm: height, weight_kg: 100 })).toMatchObject({ valueText: "25,0", interpretation: "ylipaino" });
  });

  it("luettelee puuttuvat syötteet eikä laske (LAS-06)", () => {
    expect(calculate(bmi, { height_cm: 180 })).toEqual({ status: "missing", missing: ["weight_kg"] });
    expect(calculate(bmi, {})).toEqual({ status: "missing", missing: ["height_cm", "weight_kg"] });
    expect(calculate(bmi, { height_cm: "", weight_kg: "abc" })).toMatchObject({ status: "missing" });
  });

  it("nollalla jako on virhe, ei tulos", () => {
    expect(calculate(bmi, { height_cm: 0, weight_kg: 80 })).toMatchObject({ status: "error" });
  });

  it("tuottaa tuloksen muodon valinnan mukaan (LAS-05)", () => {
    const r = calculate(bmi, { height_cm: 180, weight_kg: 85 });
    expect(resultText(bmi, r)).toBe("26,2 (ylipaino)"); // oletus: valueWithInterpretation
    expect(resultText(bmi, r, { output: { mode: "value" } })).toBe("26,2");
    expect(resultText(bmi, r, { withUnit: true })).toBe("26,2 kg/m² (ylipaino)");
    expect(resultText(bmi, r, { output: { mode: "template", template: "BMI {value}, {interpretation}" }, withUnit: true })).toBe("BMI 26,2 kg/m², ylipaino");
  });

  it("ilman päätösrajoja tuotetaan aina pelkkä arvo", () => {
    const noThresholds: Calculator = { ...bmi, thresholds: undefined };
    const r = calculate(noThresholds, { height_cm: 180, weight_kg: 85 });
    expect(resultText(noThresholds, r)).toBe("26,2");
  });
});

describe("pisteytyslaskuri (GCS, LAS-02)", () => {
  it("laskee pisteiden summan ja täyttää lausepohjan", () => {
    const r = calculate(gcs, { e: "Spontaanisti", v: "Sekava", m: "Tottelee käskyjä" });
    expect(r).toMatchObject({ status: "ok", value: 14 });
    expect(resultText(gcs, r)).toBe("GCS 14 (E4 V4 M6).");
  });

  it("luettelee valitsematta jääneet osat", () => {
    expect(calculate(gcs, { e: "Kivulle" })).toEqual({ status: "missing", missing: ["v", "m"] });
  });

  it("tuntematon vaihtoehto on puuttuva syöte", () => {
    expect(calculate(gcs, { e: "Ei tällaista", v: "Sekava", m: "Tottelee käskyjä" })).toEqual({ status: "missing", missing: ["e"] });
  });

  it("valinnainen syöte voi puuttua ja laskee nollana", () => {
    const calc: Calculator = { ...gcs, inputs: gcs.inputs.map((i) => (i.id === "m" ? { ...i, optional: true } : i)) };
    expect(calculate(calc, { e: "Kivulle", v: "Sekava" })).toMatchObject({ status: "ok", value: 6 });
  });
});

describe("laskurin määrittelyn tarkistus (kokoajan tarkistus 9)", () => {
  it("esimerkit ovat kunnossa", () => {
    expect(checkCalculator(bmi)).toEqual([]);
    expect(checkCalculator(gcs)).toEqual([]);
  });

  it("hylkää kaavan, joka ei jäsenny", () => {
    expect(checkCalculator({ ...bmi, formula: "weight_kg /" })[0]).toMatch(/ei jäsenny/);
  });

  it("hylkää kaavan, joka käyttää määrittelemätöntä syötettä", () => {
    expect(checkCalculator({ ...bmi, formula: "weight_kg / foo" })[0]).toMatch(/foo/);
  });

  it("hylkää päällekkäiset ja väärässä järjestyksessä olevat päätösrajat", () => {
    const t = (thresholds: Calculator["thresholds"]) => checkCalculator({ ...bmi, thresholds });
    expect(t([{ max: 20, text: "a" }, { min: 19, text: "b" }])).not.toEqual([]);
    expect(t([{ min: 25, text: "a" }, { max: 18, text: "b" }])).not.toEqual([]);
    expect(t([{ min: 5, max: 5, text: "a" }])).not.toEqual([]);
    expect(t([{ min: 5, text: "a" }, { min: 10, text: "b" }])).not.toEqual([]);
    expect(t([{ max: 10, text: "a" }, { min: 10, text: "b" }])).toEqual([]);
  });

  it("hylkää template-tilan ilman lausepohjaa ja päällekkäiset syötetunnisteet", () => {
    expect(checkCalculator({ ...bmi, output: { mode: "template" } })).not.toEqual([]);
    expect(checkCalculator({ ...bmi, inputs: [bmi.inputs[0]!, bmi.inputs[0]!] })).not.toEqual([]);
  });
});
