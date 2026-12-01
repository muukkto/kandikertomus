import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commitText, setAnswer, toggleNormal } from "../../src/engine/actions";
import { evaluate } from "../../src/engine/evaluate";
import { buildLibrary } from "../../src/engine/loader";
import type { Index, RecordData } from "../../src/engine/types";
import * as validators from "../../src/generated/validators.js";
import { createAutosaver, type SaveStatus } from "../../src/storage/autosave";
import { DB_VERSION, migrations, openKandiDb, type Db } from "../../src/storage/db";
import { requestPersistence } from "../../src/storage/persist";
import { migrateRecord, RecordFormatError } from "../../src/storage/recordFormat";
import { getSession, recordName, RecordRepository, RecordValidationError, setSession, uniqueName } from "../../src/storage/records";
import { getSettings, saveSettings } from "../../src/storage/settings";

const dir = join(import.meta.dirname, "..", "..", "public", "pohjat");
const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as Index;
const lib = buildLibrary(index, new Map(index.files.map((f) => [f.sha256, JSON.parse(readFileSync(join(dir, f.path), "utf8"))])));

let n = 0;
const freshName = () => `kandikertomus-storage-${n++}-${Math.random().toString(36).slice(2)}`;

describe("kertomusten tallennus", () => {
  let db: Db;
  let repo: RecordRepository;
  let now = new Date(2026, 10, 5, 12, 30, 15);
  let ids = 0;
  const open = async (name: string) => {
    db = await openKandiDb(name);
    repo = new RecordRepository(db, {
      validate: validators.validateRecord,
      validationErrors: () => validators.validateRecord.errors,
      now: () => now,
      uuid: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
    });
  };
  beforeEach(async () => {
    now = new Date(2026, 10, 5, 12, 30, 15);
    await open(freshName());
  });
  afterEach(() => db.close());

  it("nimi on VVVV-KK-PP_HHMM_Tyyppi paikallisessa ajassa, ja varattu nimi saa juoksevan numeron (KOT-03)", () => {
    expect(recordName(now, "Yleiskertomus", [])).toBe("2026-11-05_1230_Yleiskertomus");
    expect(recordName(now, "Yleiskertomus", ["2026-11-05_1230_Yleiskertomus"])).toBe("2026-11-05_1230_Yleiskertomus_2");
    expect(recordName(now, "Yleiskertomus", ["2026-11-05_1230_Yleiskertomus", "2026-11-05_1230_Yleiskertomus_2"])).toBe("2026-11-05_1230_Yleiskertomus_3");
    expect(recordName(new Date(2026, 0, 2, 3, 4), "X", [])).toBe("2026-01-02_0304_X");
    expect(uniqueName("a", new Set(["b"]))).toBe("a");
  });

  it("uusi kertomus tallentaa kopion kootusta pohjasta ja kelpaa skeemalle (MAL-01, MAL-02, MAL-04)", async () => {
    const rec = await repo.create(lib, "yleiskertomus", { tag: " osasto 4, potilas B " });
    expect(rec).toMatchObject({ recordFormatVersion: 1, name: "2026-11-05_1230_Yleiskertomus", tag: "osasto 4, potilas B", status: "draft", template: { id: "yleiskertomus", version: "1.0.1" } });
    expect(rec.createdAt).toBe(rec.updatedAt);
    expect(rec.resolvedTemplate.sections.length).toBeGreaterThanOrEqual(5);
    expect(rec.answers["nykytila.ajankohta.aika"]).toBe("2026-11-05T12:30"); // defaultNow
    expect(validators.validateRecord(rec), JSON.stringify(validators.validateRecord.errors?.slice(0, 3))).toBe(true);
    expect((await repo.create(lib, "yleiskertomus")).tag).toBeUndefined();
  });

  it("samaan minuuttiin luodut kertomukset saavat eri nimet", async () => {
    const a = await repo.create(lib, "yleiskertomus");
    const b = await repo.create(lib, "yleiskertomus");
    expect([a.name, b.name]).toEqual(["2026-11-05_1230_Yleiskertomus", "2026-11-05_1230_Yleiskertomus_2"]);
  });

  it("tuntematon pohja ei luo kertomusta", async () => {
    await expect(repo.create(lib, "ei-ole")).rejects.toThrow(/ei löydy/);
    expect(await repo.list()).toEqual([]);
  });

  it("tallennus ja luku säilyttävät vastaukset, lohkojen tilat ja tekstit sellaisinaan, myös uudelleenavauksen jälkeen (TAL-04)", async () => {
    const name = db.name;
    let rec = await repo.create(lib, "yleiskertomus");
    const t = rec.resolvedTemplate;
    let state = { answers: rec.answers, blocks: rec.blocks };
    state = setAnswer(t, state, "anamneesi.esitiedot.perustiedot.ika", 64);
    state = setAnswer(t, state, "anamneesi.esitiedot.perustiedot.sukupuoli", "mies");
    state = toggleNormal(t, state, "nykytila.circulatorius.sydan_auskultaatio");
    state = commitText(t, state, "anamneesi.esitiedot.herediteetti", "Isällä sepelvaltimotauti.");
    rec = await repo.put({ ...rec, ...state });
    db.close();
    await open(name);
    const back = (await repo.get(rec.id))!;
    expect(back).toEqual(rec);
    const e = evaluate(back.resolvedTemplate, back);
    expect(e.block("anamneesi.esitiedot.perustiedot")!.text).toBe("64-vuotias mies.");
    expect(e.block("nykytila.circulatorius.sydan_auskultaatio")!.state).toBe("normal");
    expect(e.block("anamneesi.esitiedot.herediteetti")!.text).toBe("Isällä sepelvaltimotauti.");
  });

  it("kertomus aukeaa samanlaisena, vaikka palvelimen pohja muuttuisi (MAL-02, hyväksymiskriteeri 10)", async () => {
    const rec = await repo.create(lib, "yleiskertomus");
    const changed = structuredClone(index);
    changed.files = changed.files.filter((f) => f.id !== "status.app-nervosum");
    const smaller = buildLibrary(changed, new Map());
    expect(smaller.find("component", "status.app-nervosum@1")).toBeUndefined();
    const back = (await repo.get(rec.id))!;
    expect(evaluate(back.resolvedTemplate, back).block("nykytila.nervosum.refleksit")).toBeDefined();
  });

  it("put päivittää updatedAt:n, ellei touch ole false", async () => {
    const rec = await repo.create(lib, "yleiskertomus");
    now = new Date(2026, 10, 5, 13, 0, 0);
    expect((await repo.put(rec)).updatedAt).toBe(now.toISOString());
    const old = { ...rec, updatedAt: "2020-01-01T00:00:00.000Z" };
    expect((await repo.put(old, { touch: false })).updatedAt).toBe("2020-01-01T00:00:00.000Z");
  });

  it("virheellistä kertomusta ei tallenneta", async () => {
    const rec = await repo.create(lib, "yleiskertomus");
    await expect(repo.put({ ...rec, status: "valmis" as never })).rejects.toBeInstanceOf(RecordValidationError);
    expect((await repo.get(rec.id))!.status).toBe("draft");
  });

  it("lista: nimi, tyyppi, tila, tunniste ja viimeisin muokkaus, uusin ensin (KOT-01)", async () => {
    const a = await repo.create(lib, "yleiskertomus", { tag: "A" });
    now = new Date(2026, 10, 5, 14, 0, 0);
    const b = await repo.create(lib, "yleiskertomus", { tag: "B" });
    now = new Date(2026, 10, 5, 15, 0, 0);
    await repo.put({ ...a, status: "done" });
    const list = await repo.list();
    expect(list.map((r) => [r.tag, r.status, r.type])).toEqual([["A", "done", "Yleiskertomus"], ["B", "draft", "Yleiskertomus"]]);
    expect(list[1]!.id).toBe(b.id);
  });

  it("kopio on keskeneräinen, uudella tunnuksella ja nimellä _2, ja vastaukset säilyvät", async () => {
    const rec = await repo.create(lib, "yleiskertomus");
    const done = await repo.put({ ...rec, status: "done", answers: { ...rec.answers, "anamneesi.esitiedot.perustiedot.ika": 70 } });
    const copy = await repo.duplicate(done.id);
    expect(copy).toMatchObject({ status: "draft", name: `${rec.name}_2` });
    expect(copy.id).not.toBe(rec.id);
    expect(copy.answers["anamneesi.esitiedot.perustiedot.ika"]).toBe(70);
    expect((await repo.duplicate(done.id)).name).toBe(`${rec.name}_3`);
    await expect(repo.duplicate("ei-ole")).rejects.toThrow();
  });

  it("poisto on välitön ja pysyvä (KOT-06)", async () => {
    const rec = await repo.create(lib, "yleiskertomus");
    await repo.delete(rec.id);
    expect(await repo.get(rec.id)).toBeUndefined();
    expect(await repo.list()).toEqual([]);
  });

  it("automaattipoisto koskee vain tarpeeksi vanhoja valmiita kertomuksia (TS-06)", async () => {
    const old = new Date(2026, 5, 1).toISOString();
    const base = await repo.create(lib, "yleiskertomus");
    const mk = (id: string, status: RecordData["status"], updatedAt: string, name: string) => repo.put({ ...base, id, name, status, updatedAt }, { touch: false });
    await mk("00000000-0000-4000-8000-0000000000a1", "done", old, "vanha valmis");
    await mk("00000000-0000-4000-8000-0000000000a2", "draft", old, "vanha kesken");
    await mk("00000000-0000-4000-8000-0000000000a3", "done", new Date(2026, 10, 1).toISOString(), "uusi valmis");
    expect(await repo.deleteExpired(90)).toBe(1);
    expect((await repo.names()).sort()).toEqual([base.name, "uusi valmis", "vanha kesken"].sort());
  });

  it("istunto: kertomus aukeaa siitä, mihin jäätiin (TAL-04)", async () => {
    expect(await getSession(db)).toBeUndefined();
    await setSession(db, { recordId: "x", section: "nykytila.nervosum" });
    expect(await getSession(db)).toEqual({ recordId: "x", section: "nykytila.nervosum" });
    await setSession(db, undefined);
    expect(await getSession(db)).toBeUndefined();
  });

  it("asetukset: oletukset, tallennus ja virheellisen automaattipoiston hylkäys (KOT-09, TS-06)", async () => {
    expect(await getSettings(db)).toEqual({ name: "", autoDeleteDays: null });
    await saveSettings(db, { name: "Topias", autoDeleteDays: 90 });
    expect(await getSettings(db)).toEqual({ name: "Topias", autoDeleteDays: 90 });
    // aiemmin tallennettu kurssi ei jää asetuksiin
    await db.put("asetukset", { name: "Topias", course: "K5", autoDeleteDays: 90 } as never, "asetukset");
    expect(await getSettings(db)).toEqual({ name: "Topias", autoDeleteDays: 90 });
    await expect(saveSettings(db, { name: "", autoDeleteDays: 7 as never })).rejects.toThrow();
  });
});

describe("tietokannan migraatiot (OFF-03)", () => {
  it("versio 1 → 2: pohjat säilyvät ja kertomusten tallennustilat syntyvät", async () => {
    const name = freshName();
    const v1 = await openKandiDb(name, migrations.slice(0, 1));
    await v1.put("pohjatiedostot", { sha256: "s", path: "p.json", data: { a: 1 } });
    await v1.put("meta", { index: true }, "pohjaluettelo");
    v1.close();
    const v2 = await openKandiDb(name);
    expect(v2.version).toBe(DB_VERSION);
    expect([...v2.objectStoreNames].sort()).toEqual(["asetukset", "kertomukset", "meta", "pohjatiedostot"]);
    expect((await v2.get("pohjatiedostot", "s"))!.data).toEqual({ a: 1 });
    expect(await v2.get("meta", "pohjaluettelo")).toEqual({ index: true });
    expect([...v2.transaction("kertomukset").store.indexNames].sort()).toEqual(["status", "updatedAt"]);
    v2.close();
  });

  it("nykyinen versio vastaa migraatioiden määrää, ja uudelleenavaus ei muuta mitään", async () => {
    expect(DB_VERSION).toBe(migrations.length);
    const name = freshName();
    const a = await openKandiDb(name);
    await a.put("asetukset", { name: "x", autoDeleteDays: null }, "asetukset");
    a.close();
    const b = await openKandiDb(name);
    expect((await b.get("asetukset", "asetukset"))!.name).toBe("x");
    b.close();
  });
});

describe("yhteisellä alkuperällä jo olemassa oleva samanniminen tietokanta", () => {
  const stores = ["asetukset", "kertomukset", "meta", "pohjatiedostot"];

  it("version 1 tietokanta, jossa on vain muita tallennustiloja, korjataan puuttuvilta osin ja vanha tieto säilyy", async () => {
    const name = freshName();
    const foreign = await openDB(name, 1, { upgrade: (d) => void d.createObjectStore("muu", { keyPath: "id" }) });
    await foreign.put("muu", { id: 1, x: "säilyy" });
    foreign.close();
    const db = await openKandiDb(name);
    expect([...db.objectStoreNames].sort()).toEqual([...stores, "muu"].sort());
    expect(await db.get("muu" as never, 1)).toEqual({ id: 1, x: "säilyy" });
    await db.put("pohjatiedostot", { sha256: "a", path: "a", data: 1 }); // käyttökelpoinen
    await db.put("kertomukset", { id: "k", updatedAt: "t", status: "draft" } as never);
    expect(await db.getAllFromIndex("kertomukset", "status", "draft")).toHaveLength(1);
    db.close();
  });

  it("sovellusta uudemmassa versiossa oleva tietokanta ei kaada avausta (VersionError)", async () => {
    const name = freshName();
    const foreign = await openDB(name, 7, { upgrade: (d) => void d.createObjectStore("muu") });
    foreign.close();
    const db = await openKandiDb(name);
    expect(db.version).toBeGreaterThanOrEqual(8);
    expect([...db.objectStoreNames].sort()).toEqual([...stores, "muu"].sort());
    db.close();
  });

  it("versioon 2 asti ajettu mutta puutteellinen tietokanta korjataan", async () => {
    const name = freshName();
    const partial = await openDB(name, 2, { upgrade: (d) => void d.createObjectStore("meta") });
    partial.close();
    const db = await openKandiDb(name);
    expect([...db.objectStoreNames].sort()).toEqual(stores);
    await db.put("asetukset", { name: "x", autoDeleteDays: null }, "asetukset");
    db.close();
    // korjauksen jälkeen uudelleenavaus on vakaa
    const again = await openKandiDb(name);
    expect([...again.objectStoreNames].sort()).toEqual(stores);
    again.close();
  });

  it("terve tietokanta ei saa korjausta (versio ei nouse)", async () => {
    const db = await openKandiDb(freshName());
    expect(db.version).toBe(DB_VERSION);
    db.close();
  });
});

describe("kertomuksen tallennusmuodon versiointi (OFF-03)", () => {
  it("nykyinen muoto kulkee sellaisenaan läpi", () => {
    const r = { recordFormatVersion: 1, id: "x" };
    expect(migrateRecord(r)).toEqual(r);
  });

  it("vanha muoto päivitetään vaihe vaiheelta nykyiseen", () => {
    const steps = [
      (r: { a?: number }) => ({ ...r, b: (r.a ?? 0) + 1 }), // 1 → 2
      (r: { b?: number }) => ({ ...r, c: (r.b ?? 0) * 10 }), // 2 → 3
    ];
    expect(migrateRecord({ recordFormatVersion: 1, a: 1 }, steps)).toEqual({ recordFormatVersion: 3, a: 1, b: 2, c: 20 });
    expect(migrateRecord({ recordFormatVersion: 2, b: 5 }, steps)).toEqual({ recordFormatVersion: 3, b: 5, c: 50 });
    expect(migrateRecord({ recordFormatVersion: 3, c: 1 }, steps)).toEqual({ recordFormatVersion: 3, c: 1 });
  });

  it("uudempaa tai virheellistä muotoa ei yritetä lukea", () => {
    expect(() => migrateRecord({ recordFormatVersion: 2 })).toThrow(RecordFormatError);
    expect(() => migrateRecord({ recordFormatVersion: 0 })).toThrow(RecordFormatError);
    expect(() => migrateRecord({})).toThrow(RecordFormatError);
    expect(() => migrateRecord(null)).toThrow(RecordFormatError);
  });
});

describe("pysyvä tallennustila (TAL-02)", () => {
  it("pyytää pysyvyyttä ja kertoo tuloksen", async () => {
    expect(await requestPersistence({ persist: async () => true, persisted: async () => false })).toEqual({ supported: true, persisted: true });
    expect(await requestPersistence({ persist: async () => false, persisted: async () => false })).toEqual({ supported: true, persisted: false });
  });

  it("ei pyydä uudelleen, jos pysyvyys on jo myönnetty", async () => {
    const persist = vi.fn(async () => true);
    expect(await requestPersistence({ persist, persisted: async () => true })).toEqual({ supported: true, persisted: true });
    expect(persist).not.toHaveBeenCalled();
  });

  it("ilmoittaa, ellei selain tue sitä, ja kestää virheen", async () => {
    expect(await requestPersistence({})).toEqual({ supported: false, persisted: false });
    expect(await requestPersistence(undefined as never)).toMatchObject({ persisted: false });
    expect(await requestPersistence({ persist: async () => { throw new Error("x"); } })).toEqual({ supported: true, persisted: false });
  });
});

describe("automaattitallennus (TAL-01)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("tallentaa viimeisimmän arvon, kun muokkauksesta on kulunut viive, ja kokoaa nopeat muutokset yhteen", async () => {
    const saved: number[] = [];
    const statuses: SaveStatus[] = [];
    const a = createAutosaver(async (v: number) => void saved.push(v), { delayMs: 700, onStatus: (s) => statuses.push(s) });
    a.schedule(1);
    await vi.advanceTimersByTimeAsync(300);
    a.schedule(2);
    await vi.advanceTimersByTimeAsync(300);
    a.schedule(3);
    expect(saved).toEqual([]);
    expect(a.status).toBe("pending");
    await vi.advanceTimersByTimeAsync(700);
    expect(saved).toEqual([3]);
    expect(a.status).toBe("saved");
    expect(statuses).toEqual(["pending", "pending", "pending", "saving", "saved"]);
  });

  it("viive on enintään sekunti (oletus alle 1000 ms)", async () => {
    const saved: number[] = [];
    const a = createAutosaver(async (v: number) => void saved.push(v));
    a.schedule(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(saved).toEqual([1]);
  });

  it("flush tallentaa heti ja odottaa", async () => {
    const saved: string[] = [];
    const a = createAutosaver(async (v: string) => void saved.push(v), { delayMs: 5000 });
    a.schedule("x");
    await a.flush();
    expect(saved).toEqual(["x"]);
    await vi.advanceTimersByTimeAsync(10000);
    expect(saved).toEqual(["x"]); // ajastettua tallennusta ei tehdä toiseen kertaan
    await a.flush(); // ei mitään tallennettavaa
    expect(saved).toEqual(["x"]);
  });

  it("tallennukset ajetaan peräkkäin, eikä vanhempi ylikirjoita uudempaa", async () => {
    const log: string[] = [];
    const a = createAutosaver(
      async (v: number) => {
        log.push(`alku ${v}`);
        await new Promise((r) => setTimeout(r, v === 1 ? 500 : 10));
        log.push(`loppu ${v}`);
      },
      { delayMs: 100 },
    );
    a.schedule(1);
    await vi.advanceTimersByTimeAsync(100); // 1 käynnissä
    a.schedule(2);
    await vi.advanceTimersByTimeAsync(100); // 2 jonossa
    await vi.advanceTimersByTimeAsync(1000);
    expect(log).toEqual(["alku 1", "loppu 1", "alku 2", "loppu 2"]);
  });

  it("virhe näkyy tilassa, ja seuraava tallennus yrittää uudelleen", async () => {
    let fail = true;
    const errors: unknown[] = [];
    const a = createAutosaver(
      async () => {
        if (fail) throw new Error("levy täynnä");
      },
      { delayMs: 10, onStatus: (s, e) => s === "error" && errors.push(e) },
    );
    a.schedule(1);
    await vi.advanceTimersByTimeAsync(10);
    expect(a.status).toBe("error");
    expect((errors[0] as Error).message).toBe("levy täynnä");
    fail = false;
    a.schedule(2);
    await vi.advanceTimersByTimeAsync(10);
    expect(a.status).toBe("saved");
  });

  it("cancel perutaan odottava tallennus", async () => {
    const saved: number[] = [];
    const a = createAutosaver(async (v: number) => void saved.push(v), { delayMs: 10 });
    a.schedule(1);
    a.cancel();
    await vi.advanceTimersByTimeAsync(100);
    expect(saved).toEqual([]);
  });
});
