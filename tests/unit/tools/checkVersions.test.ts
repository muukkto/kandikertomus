import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { checkChanges, compareVersions, parseVersionFile } from "../../../tools/check-versions.mjs";

const P = (n: string) => `public/pohjat/${n}.json`;

describe("pohjien versiotarkistus: logiikka", () => {
  it("tunnistaa versiotiedostot ja vertaa versioita numeerisesti", () => {
    expect(parseVersionFile(P("status.app-nervosum-1.2.3"))).toEqual({ id: "status.app-nervosum", version: "1.2.3" });
    expect(parseVersionFile(P("index"))).toBeUndefined();
    expect(parseVersionFile("public/muu/x-1.0.0.json")).toBeUndefined();
    expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareVersions("2.0.0", "10.0.0")).toBeLessThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
  });

  const run = (changes: { status: string; path: string }[], base: string[], head: string[], read: (p: string) => { id?: string; version?: string } | undefined = () => undefined) => checkChanges({ changes, baseFiles: base.map(P), headFiles: head.map(P), read });

  it("olemassa olevan version muutos on virhe, ja virhe ehdottaa uutta versiota", () => {
    const errors = run([{ status: "M", path: P("nykytila-1.0.0") }], ["nykytila-1.0.0"], ["nykytila-1.0.0"]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("nykytila-1.0.0.json");
    expect(errors[0]).toContain("nykytila-1.0.1.json");
  });

  it("index.json ja muut kuin versiotiedostot saavat muuttua", () => {
    expect(run([{ status: "M", path: P("index") }], [], [])).toEqual([]);
    expect(run([{ status: "M", path: "public/pohjat/README.md" }], [], [])).toEqual([]);
  });

  it("uusi versio hyväksytään, kun se on suurempi ja tiedoston id ja version täsmäävät", () => {
    const ok = run([{ status: "A", path: P("nykytila-1.0.1") }], ["nykytila-1.0.0"], ["nykytila-1.0.0", "nykytila-1.0.1"], () => ({ id: "nykytila", version: "1.0.1" }));
    expect(ok).toEqual([]);
    // uusi tunnus ilman aiempia versioita
    expect(run([{ status: "A", path: P("uusi-1.0.0") }], [], ["uusi-1.0.0"], () => ({ id: "uusi", version: "1.0.0" }))).toEqual([]);
  });

  it("uusi versio ei saa olla sama tai pienempi kuin nykyinen", () => {
    const same = run([{ status: "A", path: P("nykytila-1.0.0") }], ["nykytila-1.1.0"], ["nykytila-1.0.0", "nykytila-1.1.0"], () => ({ id: "nykytila", version: "1.0.0" }));
    expect(same[0]).toContain("suurempi kuin nykyinen 1.1.0");
  });

  it("tiedoston sisällön id ja version pitää vastata tiedostonimeä", () => {
    const wrong = run([{ status: "A", path: P("nykytila-1.0.1") }], ["nykytila-1.0.0"], ["nykytila-1.0.0", "nykytila-1.0.1"], () => ({ id: "toinen", version: "1.0.0" }));
    expect(wrong).toHaveLength(2);
    expect(wrong.join("\n")).toContain('id on "toinen"');
    expect(wrong.join("\n")).toContain('version on "1.0.0"');
  });

  it("vanhan version voi poistaa, kun uudempi on jäljellä; viimeistä ei", () => {
    expect(run([{ status: "D", path: P("laakkeet-1.0.0") }], ["laakkeet-1.0.0", "laakkeet-1.1.0"], ["laakkeet-1.1.0"])).toEqual([]);
    expect(run([{ status: "D", path: P("laakkeet-1.1.0") }], ["laakkeet-1.0.0", "laakkeet-1.1.0"], ["laakkeet-1.0.0"])[0]).toContain("viimeisintä versiota ei voi poistaa");
    expect(run([{ status: "D", path: P("yksin-1.0.0") }], ["yksin-1.0.0"], [])).toHaveLength(1);
  });
});

describe("pohjien versiotarkistus: komentorivi oikealla git-repositoriolla", () => {
  const root = mkdtempSync(join(tmpdir(), "kandi-versiot-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const script = join(import.meta.dirname, "..", "..", "..", "tools", "check-versions.mjs");
  const git = (...a: string[]) => execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const write = (name: string, data: object) => writeFileSync(join(root, "public", "pohjat", `${name}.json`), JSON.stringify(data));
  const check = () => spawnSync(process.execPath, [script, "main"], { cwd: root, encoding: "utf8" });

  it("muutettu versiotiedosto kaataa tarkistuksen, uusi versio ja index.json eivät", () => {
    mkdirSync(join(root, "public", "pohjat"), { recursive: true });
    git("init", "-q", "-b", "main");
    git("config", "user.email", "testi@example.invalid");
    git("config", "user.name", "Testi");
    git("config", "commit.gpgsign", "false");
    write("nykytila-1.0.0", { id: "nykytila", version: "1.0.0", title: "A" });
    write("index", { files: [] });
    git("add", "-A");
    git("commit", "-q", "-m", "perusta");

    git("checkout", "-q", "-b", "muutos");
    expect(check().status).toBe(0); // ei muutoksia

    write("index", { files: [1] });
    expect(check().status).toBe(0); // index.json saa muuttua

    write("nykytila-1.0.0", { id: "nykytila", version: "1.0.0", title: "B" });
    git("commit", "-q", "-am", "muutos");
    const bad = check();
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("nykytila-1.0.0.json: olemassa olevaa versiota ei saa muuttaa");

    write("nykytila-1.0.0", { id: "nykytila", version: "1.0.0", title: "A" }); // palautus
    write("nykytila-1.0.1", { id: "nykytila", version: "1.0.1", title: "B" });
    git("add", "-A");
    git("commit", "-q", "-m", "uusi versio");
    const good = check();
    expect(good.status, good.stderr).toBe(0);
    expect(good.stdout).toContain("kunnossa");
  }, 30_000); // käynnistää useita git- ja node-prosesseja, joten rinnakkaisessa ajossa 5 sekuntia ei aina riitä

  it("perushaaraa ei löydy: tarkistus ohitetaan (ensimmäinen julkaisu)", () => {
    const r = spawnSync(process.execPath, [script, "puuttuva-haara"], { cwd: root, encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("ohitetaan");
  });
});
