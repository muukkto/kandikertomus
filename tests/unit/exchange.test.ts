import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openDB } from "idb";
import { describe, expect, it, vi } from "vitest";
import type { RecordData, Settings } from "../../src/engine/types";
import * as validators from "../../src/generated/validators.js";
import { applyImport, buildExport, exportFileName, ImportError, parseImport, planImport, serializeExport, type ExportFile } from "../../src/storage/exchange";
import { deleteKandiDb, openKandiDb } from "../../src/storage/db";
import { RecordRepository } from "../../src/storage/records";
import { wipeAllData } from "../../src/storage/wipe";

const root = join(import.meta.dirname, "..", "..");
const fixtureText = readFileSync(join(root, "tests", "fixtures", "export.esimerkki-rintakipu.json"), "utf8");
const validator = { validate: validators.validateExport, errors: () => validators.validateExport.errors };
const parse = (t: string) => parseImport(t, validator);
const fixture = () => JSON.parse(fixtureText) as ExportFile;

let n = 0;
async function repoOf() {
  const db = await openKandiDb(`kandikertomus-exchange-${n++}-${Math.random().toString(36).slice(2)}`);
  let ids = 0;
  return new RecordRepository(db, {
    validate: validators.validateRecord,
    validationErrors: () => validators.validateRecord.errors,
    uuid: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
  });
}

const settings: Settings = { name: "Topias", autoDeleteDays: 90 };
const rec = (over: Partial<RecordData> = {}): RecordData => ({ ...fixture().records[0]!, ...over });

describe("vienti (SIIR-01, SIIR-02, SIIR-04)", () => {
  it("yksi kertomus: versiotunnisteet, kertomus kokonaan ja nimi tiedostonimenä; ei asetuksia", () => {
    const r = rec();
    const f = buildExport([r], { appVersion: "0.1.0", now: new Date("2026-11-05T10:00:00Z") });
    expect(f).toMatchObject({ exportFormatVersion: 1, appVersion: "0.1.0", exportedAt: "2026-11-05T10:00:00.000Z" });
    expect(f.records[0]).toBe(r);
    expect(f.settings).toBeUndefined();
    expect(exportFileName([r])).toBe(`${r.name}.json`);
    expect(validators.validateExport(JSON.parse(serializeExport(f)))).toBe(true);
  });

  it("varmuuskopio: kaikki kertomukset ja asetukset, päivämäärä nimessä", () => {
    const f = buildExport([rec(), rec({ id: "00000000-0000-4000-8000-000000000002", name: "toinen" })], { appVersion: "0.1.0", settings });
    expect(f.settings).toEqual(settings);
    expect(exportFileName(f.records, new Date(2026, 10, 5))).toBe("kandikertomus-varmuuskopio_2026-11-05.json");
    expect(validators.validateExport(JSON.parse(serializeExport(f)))).toBe(true);
  });

  it("vienti ja tuonti säilyttävät kertomuksen sellaisenaan (kierto)", async () => {
    const r = await repoOf();
    const src = rec();
    await r.put(src, { touch: false });
    const text = serializeExport(buildExport(await r.all(), { appVersion: "0.1.0", settings }));
    await r.delete(src.id);
    const plan = planImport(parse(text), await r.identities());
    expect(plan.conflicts).toHaveLength(0);
    expect(plan.settings).toEqual(settings);
    await applyImport(r, plan, "copy");
    expect(await r.get(src.id)).toEqual(src);
  });
});

describe("tuonnin tarkistus (SIIR-03)", () => {
  it("esimerkkipotilas kelpaa", () => {
    expect(parse(fixtureText).records).toHaveLength(1);
  });

  it("hylkää tiedoston, joka ei ole JSON tai vientitiedosto", () => {
    expect(() => parse("{ei json")).toThrow(/ei ole kelvollista JSON/);
    expect(() => parse("[1,2]")).toThrow(/ei ole Kandikertomus-sovelluksen vientitiedosto/);
    expect(() => parse('{"records": []}')).toThrow(/ei ole Kandikertomus-sovelluksen vientitiedosto/);
    expect(() => parse('{"exportFormatVersion": "x"}')).toThrow(ImportError);
  });

  it("hylkää uudemman vientimuodon ja uudemman tallennusmuodon ehdottaen päivitystä", () => {
    expect(() => parse(JSON.stringify({ ...fixture(), exportFormatVersion: 2 }))).toThrow(/uudemmassa vientimuodossa \(2\).*Päivitä sovellus/);
    const f = fixture();
    f.records[0]!.recordFormatVersion = 2;
    expect(() => parse(JSON.stringify(f))).toThrow(/uudemmassa tallennusmuodossa \(2\).*päivitä sovellus/);
  });

  it("hylkää rakenteeltaan virheellisen tiedoston ja kertoo mikä kohta on väärin", () => {
    expect(() => parse(JSON.stringify({ ...fixture(), records: [] }))).toThrow(/rakenne ei vastaa vientimuotoa: \/records/);
    const f = fixture();
    (f.records[0] as unknown as { status: string }).status = "valmis";
    expect(() => parse(JSON.stringify(f))).toThrow(/\/records\/0\/status/);
    const g = fixture();
    delete (g as Partial<ExportFile>).appVersion;
    expect(() => parse(JSON.stringify(g))).toThrow(ImportError);
  });
});

describe("nimiristiriita: korvaa, tuo kopiona, peru (SIIR-03)", () => {
  const incoming = () => parse(fixtureText);

  it("ristiriita syntyy samasta nimestä tai tunnuksesta", () => {
    const f = incoming();
    const r = f.records[0]!;
    expect(planImport(f, []).fresh).toHaveLength(1);
    expect(planImport(f, [{ id: "muu", name: r.name }]).conflicts[0]!.existing).toEqual([{ id: "muu", name: r.name }]);
    expect(planImport(f, [{ id: r.id, name: "toinen nimi" }]).conflicts).toHaveLength(1);
    expect(planImport(f, [{ id: "muu", name: "muu nimi" }]).conflicts).toHaveLength(0);
  });

  it("Korvaa: tiedoston versio tulee tilalle ja vanha samanniminen katoaa; aikaleima säilyy", async () => {
    const r = await repoOf();
    const old = rec({ id: "00000000-0000-4000-8000-0000000000aa", tag: "vanha" });
    await r.put(old, { touch: false });
    await r.put(rec({ id: "00000000-0000-4000-8000-0000000000bb", name: "toinen" }), { touch: false });
    const f = incoming();
    f.records[0]!.tag = "tuotu";
    const plan = planImport(f, await r.identities());
    expect(plan.conflicts).toHaveLength(1);
    const res = await applyImport(r, plan, "replace");
    expect(res).toEqual({ imported: 0, replaced: 1, copied: 0 });
    expect((await r.names()).sort()).toEqual([f.records[0]!.name, "toinen"].sort());
    const got = await r.get(f.records[0]!.id);
    expect(got?.tag).toBe("tuotu");
    expect(got?.updatedAt).toBe(f.records[0]!.updatedAt);
    expect(await r.get(old.id)).toBeUndefined();
  });

  it("Tuo kopiona: uusi tunnus ja nimi _2, nykyinen säilyy ennallaan", async () => {
    const r = await repoOf();
    const old = rec({ tag: "vanha" });
    await r.put(old, { touch: false });
    const f = incoming();
    f.records[0]!.tag = "tuotu";
    const res = await applyImport(r, planImport(f, await r.identities()), "copy");
    expect(res).toEqual({ imported: 0, replaced: 0, copied: 1 });
    expect((await r.names()).sort()).toEqual([old.name, `${old.name}_2`]);
    expect((await r.get(old.id))?.tag).toBe("vanha");
    const copy = (await r.all()).find((x) => x.name === `${old.name}_2`)!;
    expect(copy.id).not.toBe(old.id);
    expect(copy.tag).toBe("tuotu");
  });

  it("Peru: mitään ei tallenneta, kun applyImportia ei kutsuta", async () => {
    const r = await repoOf();
    await r.put(rec(), { touch: false });
    planImport(incoming(), await r.identities());
    expect(await r.all()).toHaveLength(1);
  });

  it("varmuuskopio: uudet tuodaan sellaisinaan, saman tiedoston samannimiset saavat juoksevan numeron", async () => {
    const r = await repoOf();
    const a = rec();
    const b = rec({ id: "00000000-0000-4000-8000-0000000000cc" });
    const f = buildExport([a, b], { appVersion: "0.1.0" });
    const res = await applyImport(r, planImport(f, await r.identities()), "copy");
    expect(res.imported).toBe(2);
    expect((await r.names()).sort()).toEqual([a.name, `${a.name}_2`]);
  });
});

describe("Poista kaikki tiedot (TS-07)", () => {
  const registration = (scope: string) => ({ scope, unregister: vi.fn(async () => true) });

  it("poistaa vain sovelluksen tietokannan, välimuistit ja oman service workerin", async () => {
    const deleted: string[] = [];
    const mine = registration("https://x.github.io/kandi/");
    const other = registration("https://x.github.io/muu/");
    const calls: string[] = [];
    const res = await wipeAllData({
      closeDb: () => calls.push("close"),
      deleteDb: async () => void calls.push("delete"),
      caches: { keys: async () => ["kandikertomus-precache-v2-x", "kandikertomus-runtime", "muu-precache", "workbox-precache"], delete: async (k) => (deleted.push(k), true) },
      serviceWorker: { getRegistrations: async () => [mine, other] as never },
      scope: "https://x.github.io/kandi/",
    });
    expect(calls).toEqual(["close", "delete"]); // yhteys suljetaan ennen poistoa
    expect(deleted).toEqual(["kandikertomus-precache-v2-x", "kandikertomus-runtime"]);
    expect(res).toEqual({ caches: deleted, registrations: 1 });
    expect(mine.unregister).toHaveBeenCalled();
    expect(other.unregister).not.toHaveBeenCalled();
  });

  it("tietokanta poistuu oikeasti, muut samassa alkuperässä säilyvät", async () => {
    const other = await openDB("jonkun-muun-sovellus", 1, { upgrade: (d) => void d.createObjectStore("x") });
    await other.put("x", 1, "k");
    other.close();
    const db = await openKandiDb("kandikertomus-wipe-test");
    await db.put("asetukset", { name: "x", autoDeleteDays: null }, "asetukset");
    await wipeAllData({ closeDb: () => db.close(), deleteDb: (b) => deleteKandiDb("kandikertomus-wipe-test", b), scope: "x" });
    const names = (await indexedDB.databases()).map((d) => d.name);
    expect(names).not.toContain("kandikertomus-wipe-test");
    expect(names).toContain("jonkun-muun-sovellus");
  });
});
