#!/usr/bin/env node
// Validoi JSON-tiedostot skeemoja vasten.
// Käyttö: node tools/validate.cjs [--expect-invalid] tiedosto.json ...
// Skeema valitaan tiedoston $schema-kentästä tai nimen alusta
// (template., component., calculator., source., theme, index, record., export.).
// Asennus: npm install ajv@8 ajv-formats@3

const fs = require("fs");
const path = require("path");
const Ajv2020 = require("ajv/dist/2020").default;
const addFormats = require("ajv-formats").default;

const schemaDir = path.join(__dirname, "..", "public", "schema");
const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  strictTypes: false,
  strictTuples: false,
  strictRequired: false,
  allowUnionTypes: true,
});
addFormats(ajv);
for (const f of fs.readdirSync(schemaDir).filter((f) => f.endsWith(".schema.json"))) {
  ajv.addSchema(JSON.parse(fs.readFileSync(path.join(schemaDir, f), "utf8")));
}

const byPrefix = [
  ["template.", "template.schema.json"],
  ["component.", "component.schema.json"],
  ["calculator.", "calculator.schema.json"],
  ["source.", "source.schema.json"],
  ["haastattelu.", "interview.schema.json"],
  ["theme", "theme.schema.json"],
  ["index", "index.schema.json"],
  ["record.", "record.schema.json"],
  ["export.", "export.schema.json"],
];

function schemaFor(file, data) {
  if (typeof data.$schema === "string" && data.$schema.endsWith(".schema.json")) {
    return path.basename(data.$schema);
  }
  const base = path.basename(file);
  const hit = byPrefix.find(([p]) => base.startsWith(p));
  return hit ? hit[1] : null;
}

// Windowsin komentotulkki ei laajenna jokerimerkkejä (public/pohjat/*.json), joten laajennetaan ne tässä.
// Tuettu muoto: hakemisto/malli, jossa * on vain tiedostonimessä.
function expand(arg) {
  if (!arg.includes("*")) return [arg];
  const dir = path.dirname(arg);
  const re = new RegExp("^" + path.basename(arg).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
  const hits = fs.readdirSync(dir).filter((f) => re.test(f)).sort();
  if (!hits.length) {
    console.log(`?  ${arg}: ei vastaavia tiedostoja`);
    process.exit(1);
  }
  return hits.map((f) => path.join(dir, f));
}

const args = process.argv.slice(2);
const expectInvalid = args[0] === "--expect-invalid";
const files = (expectInvalid ? args.slice(1) : args).flatMap(expand);
let failures = 0;

for (const file of files) {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const id = schemaFor(file, data);
  if (!id) {
    console.log(`?  ${file}: skeemaa ei tunnistettu`);
    failures++;
    continue;
  }
  const validate = ajv.getSchema(id);
  const ok = validate(data);
  if (ok !== expectInvalid) {
    console.log(`ok ${file} (${id})${expectInvalid ? ": hylätty kuten pitää" : ""}`);
    if (expectInvalid) {
      const e = validate.errors[0];
      console.log(`     ${e.instancePath || "/"} ${e.message}`);
    }
  } else {
    failures++;
    console.log(`XX ${file} (${id})${expectInvalid ? ": hyväksyttiin, vaikka pitäisi hylätä" : ""}`);
    for (const e of (validate.errors || []).slice(0, 8)) {
      console.log(`     ${e.instancePath || "/"} ${e.message} ${JSON.stringify(e.params)}`);
    }
  }
}
process.exit(failures ? 1 : 0);
