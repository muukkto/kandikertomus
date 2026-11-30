import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { ALLOWED_HOSTS, checkBuild, checkCsp } from "../../../tools/check-build.mjs";

const CSP = "default-src &#39;self&#39;; script-src &#39;self&#39;; style-src &#39;self&#39; &#39;unsafe-inline&#39;; img-src &#39;self&#39; data: blob:; font-src &#39;self&#39; data:; connect-src &#39;self&#39;; worker-src &#39;self&#39;; manifest-src &#39;self&#39;; object-src &#39;none&#39;; base-uri &#39;self&#39;; form-action &#39;none&#39;";
const page = (csp = CSP, body = "") => `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${csp}"><script type="module" crossorigin src="/kandi/assets/app.js"></script><link rel="stylesheet" href="/kandi/assets/app.css"><link rel="manifest" href="/kandi/manifest.webmanifest"></head><body><div id="root"></div>${body}</body></html>`;

const roots: string[] = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

/** Kirjoittaa vähimmäiskäännöksen (base /kandi/) ja palauttaa sen kansion. Poikkeamat annetaan tiedostokohtaisina korvauksina. */
function dist(overrides: Record<string, string | null> = {}) {
  const root = mkdtempSync(join(tmpdir(), "kandi-dist-"));
  roots.push(root);
  const files: Record<string, string> = {
    "index.html": page(),
    "assets/app.js": "console.log('hei');",
    "assets/app.css": "body{margin:0}",
    "manifest.webmanifest": JSON.stringify({ start_url: "/kandi/", scope: "/kandi/", icons: [{ src: "icons/i.png" }] }),
    "icons/i.png": "x",
    "sw.js": "self.addEventListener('fetch',()=>{})",
    "pohjat/index.json": "{}",
  };
  for (const [name, content] of Object.entries(overrides)) {
    if (content === null) delete files[name];
    else files[name] = content;
  }
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  }
  return root;
}
const check = (overrides?: Record<string, string | null>) => checkBuild(dist(overrides), { base: "/kandi/" });

describe("käännöksen tarkistus", () => {
  it("kelvollinen käännös menee läpi", () => {
    expect(check()).toEqual([]);
  });

  it("puuttuva käännös kertoo ajamaan buildin", () => {
    expect(checkBuild(join(tmpdir(), "ei-ole-tata-kansiota-xyz"))[0]).toContain("index.html puuttuu");
  });

  describe("CSP", () => {
    const bad = (csp: string) => checkCsp(page(csp));
    it("puuttuva CSP", () => {
      expect(checkCsp("<html><head></head></html>")[0]).toContain("puuttuu");
    });
    it("eval, inline-skriptit ja ulkoiset lähteet hylätään", () => {
      expect(bad(CSP.replace("script-src &#39;self&#39;", "script-src &#39;self&#39; &#39;unsafe-eval&#39;")).join()).toContain("'unsafe-eval'");
      expect(bad(CSP.replace("script-src &#39;self&#39;", "script-src &#39;self&#39; &#39;unsafe-inline&#39;")).join()).toContain("'unsafe-inline'");
      expect(bad(CSP.replace("script-src &#39;self&#39;", "script-src &#39;self&#39; https://cdn.example.com")).join()).toContain("ulkoisen lähteen https://cdn.example.com");
      expect(bad(CSP.replace("img-src &#39;self&#39;", "img-src *")).join()).toContain("ulkoisen lähteen *");
    });
    it("connect-src saa sallia vain 'self', ja object-src on 'none'", () => {
      expect(bad(CSP.replace("connect-src &#39;self&#39;", "connect-src &#39;self&#39; wss:")).join()).toMatch(/connect-src/);
      expect(bad(CSP.replace("object-src &#39;none&#39;", "object-src &#39;self&#39;")).join()).toContain("object-src");
    });
    it("style-src 'unsafe-inline' on sallittu (tyylit)", () => {
      expect(bad(CSP)).toEqual([]);
    });
  });

  it("inline-skripti ja inline-tapahtumakäsittelijä hylätään", () => {
    expect(check({ "index.html": page(CSP, "<script>alert(1)</script>") }).join()).toContain("inline-skripti");
    expect(check({ "index.html": page(CSP, '<button onclick="x()">a</button>') }).join()).toContain("inline-tapahtumakäsittelijä");
  });

  it("ulkoinen skripti, tyylitiedosto tai fontti hylätään", () => {
    expect(check({ "index.html": page().replace("/kandi/assets/app.js", "https://cdn.example.com/a.js") }).join()).toContain("ulkoinen viittaus https://cdn.example.com/a.js");
    expect(check({ "assets/app.css": "@import url(https://fonts.googleapis.com/css2?family=Archivo);" }).join()).toContain("fonts.googleapis.com");
    expect(check({ "assets/app.js": 'fetch("https://analytics.example.org/collect")' }).join()).toContain("analytics.example.org");
    expect(check({ "assets/app.js": 'import("//cdn.jsdelivr.net/npm/x")' }).join()).toContain("cdn.jsdelivr.net");
  });

  it("sallitut osoitteet (nimiavaruudet, kommentit) eivät aiheuta virhettä", () => {
    const js = Object.keys(ALLOWED_HOSTS).map((h) => `"https://${h}/x"`).join(";");
    expect(check({ "assets/app.js": js })).toEqual([]);
  });

  it("viitattu tiedosto puuttuu tai polku on base-polun ulkopuolella", () => {
    expect(check({ "assets/app.js": null }).join()).toContain("assets/app.js ei ole käännöksessä");
    expect(check({ "index.html": page().replace("/kandi/assets/app.css", "/assets/app.css") }).join()).toContain("ei ole julkaisun alipolun /kandi/ alla");
  });

  it("manifestin start_url ja scope seuraavat alipolkua, ja kuvakkeet ovat olemassa", () => {
    expect(check({ "manifest.webmanifest": JSON.stringify({ start_url: "/", scope: "/", icons: [] }) }).join()).toContain('start_url on "/", odotettiin "/kandi/"');
    expect(check({ "manifest.webmanifest": JSON.stringify({ start_url: "/kandi/", scope: "/kandi/", icons: [{ src: "icons/puuttuu.png" }] }) }).join()).toContain("kuvaketta icons/puuttuu.png ei ole");
    expect(check({ "manifest.webmanifest": null }).join()).toContain("manifest.webmanifest puuttuu");
  });

  it("service worker ja pohjaluettelo vaaditaan", () => {
    expect(check({ "sw.js": null }).join()).toContain("sw.js puuttuu");
    expect(check({ "pohjat/index.json": null }).join()).toContain("pohjat/index.json puuttuu");
  });

  it("komentorivi: virhe palauttaa koodin 1, onnistuminen 0", () => {
    const script = join(import.meta.dirname, "..", "..", "..", "tools", "check-build.mjs");
    const ok = spawnSync(process.execPath, [script, dist(), "--base=/kandi/"], { encoding: "utf8" });
    expect(ok.status, ok.stderr).toBe(0);
    const fail = spawnSync(process.execPath, [script, dist({ "assets/app.js": 'fetch("https://x.example.org/a")' }), "--base=/kandi/"], { encoding: "utf8" });
    expect(fail.status).toBe(1);
    expect(fail.stderr).toContain("x.example.org");
  });
});
