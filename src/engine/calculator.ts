// Laskurimoottori (luku 8, LAS-01–08, LAS-10).
// Kaava tulkitaan rajatulla rekursiivisella jäsentimellä. Mitään ei suoriteta
// eval-kutsulla eikä new Function -rakenteella (CSP, TS-01).

import type { CalcOutput, Calculator } from "./types";
import { formatNumber, has, toNumber } from "./util";

// ---- Jäsennin ----

export type Ast =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "neg"; a: Ast }
  | { t: "bin"; op: string; a: Ast; b: Ast }
  | { t: "call"; fn: string; args: Ast[] };

export class FormulaError extends Error {}

export const FUNCTIONS: Record<string, { min: number; max: number }> = {
  min: { min: 1, max: 8 },
  max: { min: 1, max: 8 },
  round: { min: 1, max: 2 },
  ln: { min: 1, max: 1 },
  exp: { min: 1, max: 1 },
  if: { min: 3, max: 3 },
};

type Tok = { k: "num"; v: number } | { k: "id"; v: string } | { k: "op"; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
    if (num) {
      out.push({ k: "num", v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (id) {
      out.push({ k: "id", v: id[0] });
      i += id[0].length;
      continue;
    }
    const op = /^(<=|>=|==|!=|[-+*/^(),<>])/.exec(src.slice(i));
    if (op) {
      out.push({ k: "op", v: op[0] });
      i += op[0].length;
      continue;
    }
    throw new FormulaError(`Tuntematon merkki "${c}" kohdassa ${i + 1}`);
  }
  return out;
}

/**
 * Kielioppi (matalin sitovuus ensin):
 *   vertailu  := summa [(< | > | <= | >= | == | !=) summa]
 *   summa     := tulo {(+ | -) tulo}
 *   tulo      := yksiö {(* | /) yksiö}
 *   yksiö     := '-' yksiö | potenssi
 *   potenssi  := alkeis ['^' yksiö]      (oikealle liittyvä; -2^2 = -(2^2))
 *   alkeis    := luku | tunniste | funktio '(' lauseke {',' lauseke} ')' | '(' vertailu ')'
 */
export function parseFormula(src: string): Ast {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => {
    const t = peek();
    return t !== undefined && t.k === "op" && t.v === v;
  };
  const expectOp = (v: string) => {
    if (!isOp(v)) throw new FormulaError(`Odotettiin merkkiä "${v}"`);
    p++;
  };

  function comparison(): Ast {
    let a = sum();
    const t = peek();
    if (t && t.k === "op" && ["<", ">", "<=", ">=", "==", "!="].includes(t.v)) {
      p++;
      a = { t: "bin", op: t.v, a, b: sum() };
    }
    return a;
  }
  function sum(): Ast {
    let a = product();
    for (;;) {
      const t = peek();
      if (t && t.k === "op" && (t.v === "+" || t.v === "-")) {
        p++;
        a = { t: "bin", op: t.v, a, b: product() };
      } else return a;
    }
  }
  function product(): Ast {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t && t.k === "op" && (t.v === "*" || t.v === "/")) {
        p++;
        a = { t: "bin", op: t.v, a, b: unary() };
      } else return a;
    }
  }
  function unary(): Ast {
    if (isOp("-")) {
      p++;
      return { t: "neg", a: unary() };
    }
    if (isOp("+")) {
      p++;
      return unary();
    }
    return power();
  }
  function power(): Ast {
    const a = primary();
    if (isOp("^")) {
      p++;
      return { t: "bin", op: "^", a, b: unary() };
    }
    return a;
  }
  function primary(): Ast {
    const t = peek();
    if (!t) throw new FormulaError("Lauseke päättyy odottamatta");
    p++;
    if (t.k === "num") return { t: "num", v: t.v };
    if (t.k === "id") {
      if (isOp("(")) {
        const def = FUNCTIONS[t.v];
        if (!def) throw new FormulaError(`Tuntematon funktio "${t.v}"`);
        p++;
        const args: Ast[] = [];
        if (!isOp(")")) {
          args.push(comparison());
          while (isOp(",")) {
            p++;
            args.push(comparison());
          }
        }
        expectOp(")");
        if (args.length < def.min || args.length > def.max) throw new FormulaError(`Funktiolle ${t.v} annettu ${args.length} argumenttia`);
        return { t: "call", fn: t.v, args };
      }
      if (t.v in FUNCTIONS) throw new FormulaError(`Funktiota ${t.v} kutsutaan ilman sulkeita`);
      return { t: "var", name: t.v };
    }
    if (t.v === "(") {
      const a = comparison();
      expectOp(")");
      return a;
    }
    throw new FormulaError(`Odottamaton merkki "${t.v}"`);
  }

  const ast = comparison();
  if (p < toks.length) {
    const t = toks[p]!;
    throw new FormulaError(`Odottamaton merkki "${t.v}"`);
  }
  return ast;
}

export function collectVariables(ast: Ast, into = new Set<string>()): Set<string> {
  switch (ast.t) {
    case "var":
      into.add(ast.name);
      break;
    case "neg":
      collectVariables(ast.a, into);
      break;
    case "bin":
      collectVariables(ast.a, into);
      collectVariables(ast.b, into);
      break;
    case "call":
      ast.args.forEach((a) => collectVariables(a, into));
      break;
  }
  return into;
}

/** Pyöristys puoli ylös (poispäin nollasta) ilman binääriliukuluvun yllätyksiä. */
export function roundTo(x: number, decimals: number): number {
  const f = 10 ** decimals;
  const abs = Math.abs(x);
  const r = Math.round(abs * f * (1 + Number.EPSILON * 4)) / f;
  return x < 0 ? -r : r;
}

export function evalAst(ast: Ast, vars: Record<string, number>): number {
  switch (ast.t) {
    case "num":
      return ast.v;
    case "var": {
      const v = vars[ast.name];
      if (v === undefined) throw new FormulaError(`Syötettä "${ast.name}" ei ole`);
      return v;
    }
    case "neg":
      return -evalAst(ast.a, vars);
    case "bin": {
      const a = evalAst(ast.a, vars);
      const b = evalAst(ast.b, vars);
      switch (ast.op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/":
          if (b === 0) throw new FormulaError("Nollalla jako");
          return a / b;
        case "^": return a ** b;
        case "<": return a < b ? 1 : 0;
        case ">": return a > b ? 1 : 0;
        case "<=": return a <= b ? 1 : 0;
        case ">=": return a >= b ? 1 : 0;
        case "==": return a === b ? 1 : 0;
        case "!=": return a !== b ? 1 : 0;
      }
      throw new FormulaError(`Tuntematon operaattori ${ast.op}`);
    }
    case "call": {
      if (ast.fn === "if") {
        // Vain valittu haara lasketaan, joten if(x != 0, 1 / x, 0) ei jaa nollalla.
        return evalAst(ast.args[0]!, vars) !== 0 ? evalAst(ast.args[1]!, vars) : evalAst(ast.args[2]!, vars);
      }
      const args = ast.args.map((a) => evalAst(a, vars));
      switch (ast.fn) {
        case "min": return Math.min(...args);
        case "max": return Math.max(...args);
        case "round": return roundTo(args[0]!, args[1] ?? 0);
        case "ln":
          if (args[0]! <= 0) throw new FormulaError("ln: argumentin pitää olla positiivinen");
          return Math.log(args[0]!);
        case "exp": return Math.exp(args[0]!);
      }
      throw new FormulaError(`Tuntematon funktio ${ast.fn}`);
    }
  }
}

// ---- Määrittelyn tarkistus (kokoajan tarkistus 9) ----

/** Palauttaa virheilmoitukset; tyhjä lista tarkoittaa, että laskuri on kunnossa. */
export function checkCalculator(calc: Calculator): string[] {
  const errors: string[] = [];
  const inputIds = calc.inputs.map((i) => i.id);
  if (new Set(inputIds).size !== inputIds.length) errors.push("laskurin syötteiden tunnisteet eivät ole yksikäsitteiset");
  if (calc.method === "formula") {
    if (!calc.formula) errors.push("kaavalaskurilta puuttuu formula");
    else {
      try {
        const vars = collectVariables(parseFormula(calc.formula));
        for (const v of vars) if (!inputIds.includes(v)) errors.push(`kaava käyttää määrittelemätöntä syötettä "${v}"`);
      } catch (e) {
        errors.push(`kaava ei jäsenny: ${(e as Error).message}`);
      }
    }
  }
  const th = calc.thresholds ?? [];
  let prevMax = -Infinity;
  th.forEach((t, i) => {
    const min = t.min ?? -Infinity;
    const max = t.max ?? Infinity;
    if (!(min < max)) errors.push(`päätösraja ${i + 1}: min (${t.min}) pitää olla pienempi kuin max (${t.max})`);
    if (i > 0 && min < prevMax) errors.push(`päätösrajat eivät ole nousevassa järjestyksessä tai ne menevät päällekkäin kohdassa ${i + 1}`);
    prevMax = Math.max(prevMax, max);
  });
  if (calc.output?.mode === "template" && !calc.output.template) errors.push("output.mode on template, mutta lausepohja puuttuu");
  return errors;
}

// ---- Laskenta ----

export type CalcResult =
  | { status: "ok"; value: number; valueText: string; interpretation?: string; inputs: Record<string, number>; inputTexts: Record<string, string> }
  | { status: "missing"; missing: string[] }
  | { status: "error"; message: string };

/** Päätösrajat: min kuuluu väliin, max ei (LAS-04). Vertailu tehdään pyöristetyllä arvolla. */
export function interpret(calc: Calculator, value: number): string | undefined {
  for (const t of calc.thresholds ?? []) {
    if (value >= (t.min ?? -Infinity) && value < (t.max ?? Infinity)) return t.text;
  }
  return undefined;
}

/**
 * Laskee tuloksen. `answers` on syötteen tunniste → arvo: luku (tai pilkulla kirjoitettu luku)
 * numerosyötteille ja vaihtoehdon `value` (tai label) valintasyötteille.
 */
export function calculate(calc: Calculator, answers: Record<string, unknown>): CalcResult {
  const vars: Record<string, number> = {};
  const inputTexts: Record<string, string> = {};
  const missing: string[] = [];
  for (const input of calc.inputs) {
    const raw = answers[input.id];
    if (input.type === "choice") {
      const opt = has(raw) ? input.options?.find((o) => (o.value ?? o.label) === raw || o.label === raw) : undefined;
      if (!opt) {
        if (!input.optional) missing.push(input.id);
        else vars[input.id] = 0;
        continue;
      }
      vars[input.id] = opt.points;
      inputTexts[input.id] = formatNumber(opt.points);
    } else {
      const n = has(raw) ? toNumber(raw) : NaN;
      if (Number.isNaN(n)) {
        if (!input.optional) missing.push(input.id);
        else vars[input.id] = 0;
        continue;
      }
      vars[input.id] = n;
      inputTexts[input.id] = formatNumber(n);
    }
  }
  if (missing.length) return { status: "missing", missing }; // LAS-06
  let raw: number;
  try {
    if (calc.method === "score") raw = calc.inputs.reduce((s, i) => s + (vars[i.id] ?? 0), 0);
    else raw = evalAst(parseFormula(calc.formula ?? ""), vars);
  } catch (e) {
    return { status: "error", message: (e as Error).message };
  }
  if (!Number.isFinite(raw)) return { status: "error", message: "Tulos ei ole luku" };
  const value = roundTo(raw, calc.decimals ?? 0);
  const interpretation = interpret(calc, value);
  return { status: "ok", value, valueText: formatNumber(value, calc.decimals ?? 0), interpretation, inputs: vars, inputTexts };
}

/**
 * Tuloksen teksti (LAS-05). Ilman päätösrajoja tuotetaan aina pelkkä arvo.
 * `withUnit` liittää yksikön arvoon (lausepohjan `|yksikkö`).
 */
export function resultText(calc: Calculator, result: CalcResult, opts: { output?: CalcOutput; withUnit?: boolean } = {}): string {
  if (result.status !== "ok") return "";
  const out = opts.output ?? calc.output ?? {};
  const value = result.valueText + (opts.withUnit && calc.unit ? " " + calc.unit : "");
  const mode = out.mode ?? "value";
  if (mode === "template" && out.template) {
    return out.template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_m, name: string) => {
      if (name === "value") return value;
      if (name === "interpretation") return result.interpretation ?? "";
      if (name === "unit") return calc.unit ?? "";
      return result.inputTexts[name] ?? "";
    });
  }
  if (mode === "valueWithInterpretation" && result.interpretation) return `${value} (${result.interpretation})`;
  return value;
}
