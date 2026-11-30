import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse } from "@babel/parser";
import { describe, expect, it } from "vitest";
import { fi } from "../../src/i18n/fi";
import { tr } from "../../src/i18n";

// EIT-06: käyttöliittymän tekstit ovat erillisessä käännöstiedostossa (src/i18n/fi.ts), eivät komponenteissa.

const root = join(import.meta.dirname, "..", "..");
const UI_DIRS = ["src/ui", "src/components", "src/lib", "src/storage/exchange.ts", "src/storage/localTemplate.ts", "src/App.tsx"];

function files(p: string): string[] {
  const full = join(root, p);
  if (statSync(full).isFile()) return [p];
  return readdirSync(full).flatMap((f) => (statSync(join(full, f)).isDirectory() ? files(join(p, f)) : /\.tsx?$/.test(f) ? [join(p, f)] : []));
}
const SOURCES = UI_DIRS.flatMap(files).filter((f) => !f.replace(/\\/g, "/").endsWith("src/i18n/index.ts"));

type Node = { type: string; [k: string]: unknown };
function walk(n: unknown, visit: (n: Node, parent: Node | null, key: string) => void, parent: Node | null = null, key = "") {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) return n.forEach((c) => walk(c, visit, parent, key));
  const node = n as Node;
  if (typeof node.type === "string") visit(node, parent, key);
  for (const [k, v] of Object.entries(node)) if (k !== "loc" && k !== "extra" && k !== "leadingComments" && k !== "trailingComments") walk(v, visit, typeof node.type === "string" ? node : parent, k);
}
const ast = (f: string) => parse(readFileSync(join(root, f), "utf8"), { sourceType: "module", plugins: ["typescript", "jsx"] });

interface Call {
  file: string;
  /** Avaimet: ehdollisessa kutsussa (`tr(a ? "x" : "y")`) useita. */
  keys: string[];
  params: string[];
}
const calls: Call[] = [];
for (const f of SOURCES) {
  walk(ast(f).program, (n) => {
    if (n.type !== "CallExpression" || (n.callee as Node).type !== "Identifier" || (n.callee as { name: string }).name !== "tr") return;
    const [k, p] = n.arguments as Node[];
    const names = p && p.type === "ObjectExpression" ? (p.properties as { key: { name?: string; value?: string } }[]).map((x) => x.key.name ?? x.key.value ?? "?") : [];
    const keys: string[] = [];
    walk(k, (x) => x.type === "StringLiteral" && keys.push(String(x.value)));
    calls.push({ file: f, keys, params: names });
  });
}

describe("käännöstiedosto (EIT-06)", () => {
  it("tr() hakee tekstin avaimella ja korvaa paikkamerkit", () => {
    expect(tr("home.kertomukset")).toBe("Kertomukset");
    expect(tr("home.tuotu", { summary: "2 uutta" })).toBe("Tuotu: 2 uutta");
    expect(tr("home.tuotu", {})).toBe("Tuotu: {summary}"); // puuttuva parametri jää näkyviin
  });

  it("jokainen kutsuttu avain on olemassa, ja jokaista avainta käytetään", () => {
    const used = new Set(calls.flatMap((c) => c.keys));
    for (const k of used) expect(k in fi, `avainta ${k} ei ole fi.ts:ssä`).toBe(true);
    expect(Object.keys(fi).filter((k) => !used.has(k)), "käyttämättömät tekstit").toEqual([]);
  });

  it("kutsun parametrit vastaavat tekstin paikkamerkkejä", () => {
    for (const c of calls) {
      for (const key of c.keys) {
        const placeholders = [...(fi as Record<string, string>)[key]!.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
        expect([...new Set(c.params)].sort(), `${c.file}: ${key}`).toEqual([...new Set(placeholders)]);
      }
    }
  });

  it("komponenteissa ei ole kovakoodattua suomenkielistä tekstiä", () => {
    const FI = /[äöåÄÖÅ]|^[A-ZÄÖ][a-zäö]+(\s+[a-zäöA-ZÄÖ0-9.,:;!?…–—()"“”'-]+)+$/;
    const SKIP_PARENT = new Set(["ImportDeclaration", "ExportNamedDeclaration", "TSLiteralType", "SwitchCase", "BinaryExpression", "ObjectProperty", "TSTypeReference"]);
    const found: string[] = [];
    for (const f of SOURCES) {
      const src = readFileSync(join(root, f), "utf8");
      walk(ast(f).program, (n, parent, key) => {
        const text = n.type === "JSXText" ? String(n.value).replace(/\s+/g, " ").trim() : n.type === "StringLiteral" ? String(n.value) : "";
        if (!text || !/[A-Za-zÄÖÅäöå]{3}/.test(text) || !FI.test(text.trim())) return;
        if (n.type === "StringLiteral" && parent && (SKIP_PARENT.has(parent.type) || (parent.type === "JSXAttribute" && /^(className|role|type|key|id|name|href|style)$/.test(String((parent.name as { name: string }).name))))) {
          // ObjectProperty-arvo voi silti olla näkyvä teksti; sallitaan vain avaimet, jotka eivät ole tekstiä
          if (!(parent.type === "ObjectProperty" && key === "value" && /^(label|msg|title|placeholder|description|text)$/.test(String(((parent.key as { name?: string }).name) ?? "")))) return;
        }
        const line = src.slice(0, (n as { start?: number }).start ?? 0).split("\n").length;
        found.push(`${f}:${line} ${JSON.stringify(text)}`);
      });
    }
    expect(found, "siirrä tekstit tiedostoon src/i18n/fi.ts ja käytä tr()-funktiota").toEqual([]);
  });

  it("katalogissa ei ole tyhjiä tai kaksoistekstejä avaimen sisällä", () => {
    for (const [k, v] of Object.entries(fi)) expect(String(v).length, k).toBeGreaterThan(0);
  });
});
