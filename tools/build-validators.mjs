#!/usr/bin/env node
// Kääntää JSON-skeemat valmiiksi validaattorifunktioiksi (Ajv standalone).
// Sovellus ei käytä Ajv:n ajonaikaista kääntäjää, koska se vaatisi CSP:hen
// 'unsafe-eval'-oikeuden (TS-01). Tulos: src/generated/validators.js (ei versionhallintaan).
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import standaloneCode from "ajv/dist/standalone/index.js";

const root = join(import.meta.dirname, "..");
const schemaDir = join(root, "public", "schema");
const outDir = join(root, "src", "generated");

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictTypes: false,
  strictTuples: false,
  strictRequired: false,
  allowUnionTypes: true,
  code: { source: true, esm: true },
});
addFormats(ajv);
for (const f of readdirSync(schemaDir).filter((f) => f.endsWith(".schema.json"))) {
  ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, f), "utf8")));
}

// Vientinimi → skeeman $id
const exports = {
  validateIndex: "index.schema.json",
  validateTemplate: "template.schema.json",
  validateComponent: "component.schema.json",
  validateCalculator: "calculator.schema.json",
  validateSource: "source.schema.json",
  validateInterview: "interview.schema.json",
  validateTheme: "theme.schema.json",
  validateRecord: "record.schema.json",
  validateExport: "export.schema.json",
};

// Ajv:n ESM-tuloste sisältää vielä require()-kutsuja ajonaikaisiin apufunktioihin.
// Korvataan ne import-lauseilla, jotta tiedosto toimii selaimessa ja Vitessä.
const runtimeImports = {
  // CommonJS-moduulien oletusvienti näkyy eri työkaluissa eri syvyydellä (Node, Vite, Rolldown),
  // joten funktio poimitaan __fn-apurilla.
  'require("ajv/dist/runtime/equal").default': ["__equal", 'import * as __equalNs from "ajv/dist/runtime/equal.js";\nconst __equal = __fn(__equalNs);'],
  'require("ajv/dist/runtime/ucs2length").default': ["__ucs2length", 'import * as __ucs2Ns from "ajv/dist/runtime/ucs2length.js";\nconst __ucs2length = __fn(__ucs2Ns);'],
  'require("ajv/dist/runtime/uri").default': ["__uri", 'import * as __uriNs from "ajv/dist/runtime/uri.js";\nconst __uri = __fn(__uriNs);'],
  'require("ajv-formats/dist/formats").fullFormats': ["__fullFormats", 'import * as __formatsNs from "ajv-formats/dist/formats.js";\nconst __fullFormats = __formatsNs.fullFormats ?? __formatsNs.default?.fullFormats;'],
};
const helper =
  'const __fn = (m) => [m, m?.default, m?.default?.default].find((x) => typeof x === "function");';
let code = standaloneCode(ajv, exports);
const imports = [];
for (const [needle, [name, stmt]] of Object.entries(runtimeImports)) {
  if (code.includes(needle)) {
    code = code.split(needle).join(name);
    imports.push(stmt);
  }
}
// import-lauseet ensin, sitten apuri ja vakiot (import nostetaan joka tapauksessa alkuun).
const importLines = imports.flatMap((s) => s.split("\n")).filter((l) => l.startsWith("import "));
const constLines = imports.flatMap((s) => s.split("\n")).filter((l) => !l.startsWith("import "));
code = code.replace('"use strict";', ['"use strict";', ...importLines, helper, ...constLines, ""].join("\n"));
for (const name of ["__equal", "__ucs2length", "__uri", "__fullFormats"]) {
  if (code.includes(`const ${name} =`)) code += `\nif (!${name}) throw new Error("validators: ${name} puuttuu");`;
}
if (/require\(/.test(code)) throw new Error("Generoidussa koodissa on käsittelemätön require()-kutsu");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "validators.js"), "// Generoitu: tools/build-validators.mjs. Älä muokkaa käsin.\n" + code);
writeFileSync(
  join(outDir, "validators.d.ts"),
  "// Generoitu: tools/build-validators.mjs.\n" +
    'import type { ValidateFunction } from "ajv";\n' +
    Object.keys(exports).map((n) => `export declare const ${n}: ValidateFunction;`).join("\n") +
    "\n",
);
console.log(`Validaattorit käännetty: ${Object.keys(exports).join(", ")}`);
