import "fake-indexeddb/auto";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { assembleById } from "../../../src/engine/assemble";
import {
  IntegrityError,
  LibraryError,
  loadStoredLibrary,
  MemoryTemplateStore,
  NetworkError,
  SchemaError,
  syncLibrary,
  type SyncDeps,
  type TemplateStore,
  type Validators,
} from "../../../src/engine/loader";
import type { Index } from "../../../src/engine/types";
import * as validators from "../../../src/generated/validators.js";
import { deleteKandiDb, openKandiDb, DB_VERSION, migrations, type Migration } from "../../../src/storage/db";
import { createIdbTemplateStore } from "../../../src/storage/templateStore";
import { exampleRecord } from "./helpers";

const dir = join(import.meta.dirname, "..", "..", "..", "public", "pohjat");
const enc = new TextEncoder();
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** Palvelin muistissa: polku → tavut. Laskee pyynnöt. */
class FakeServer {
  files = new Map<string, Uint8Array>();
  requests: string[] = [];
  offline = false;
  failOn = new Set<string>();

  constructor() {
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) this.files.set(f, new Uint8Array(readFileSync(join(dir, f))));
  }
  /** Muuttaa tiedoston sisältöä ja päivittää luettelon tiivisteen (kuten npm run index). */
  edit(path: string, fn: (json: Record<string, unknown>) => void, opts: { reindex?: boolean } = {}) {
    const json = JSON.parse(new TextDecoder().decode(this.files.get(path)!));
    fn(json);
    const bytes = enc.encode(JSON.stringify(json, null, 2) + "\n");
    this.files.set(path, bytes);
    if (opts.reindex !== false) this.reindex();
  }
  reindex(touchGenerated = true) {
    const index = JSON.parse(new TextDecoder().decode(this.files.get("index.json")!)) as Index;
    for (const f of index.files) if (this.files.has(f.path)) f.sha256 = sha(this.files.get(f.path)!);
    index.files = index.files.filter((f) => this.files.has(f.path));
    if (touchGenerated) index.generated = new Date(Date.parse(index.generated) + 1000).toISOString();
    this.files.set("index.json", enc.encode(JSON.stringify(index, null, 2) + "\n"));
  }
  remove(path: string) {
    this.files.delete(path);
    this.reindex();
  }
  fetchBytes = async (url: string): Promise<Uint8Array> => {
    const path = url.replace(/^.*\/pohjat\//, "");
    this.requests.push(path);
    if (this.offline || this.failOn.has(path)) throw new NetworkError(url, "ei yhteyttä");
    const f = this.files.get(path);
    if (!f) throw new NetworkError(url, "HTTP 404");
    return f;
  };
}

const deps = (server: FakeServer, store: TemplateStore, extra: Partial<SyncDeps> = {}): SyncDeps => ({
  store,
  baseUrl: "https://example.test/pohjat/",
  validators: async () => validators as unknown as Validators,
  fetchBytes: server.fetchBytes,
  now: () => new Date("2026-11-05T12:00:00Z"),
  ...extra,
});

const fileCount = () => (JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as Index).files.length;

function suite(name: string, makeStore: () => Promise<TemplateStore>) {
  describe(`pohjien lataus: ${name}`, () => {
    let server: FakeServer;
    let store: TemplateStore;
    beforeEach(async () => {
      server = new FakeServer();
      store = await makeStore();
    });

    it("ensimmäinen lataus hakee luettelon ja kaikki tiedostot ja tallentaa ne (POH-01, POH-03)", async () => {
      const r = await syncLibrary(deps(server, store));
      expect(r.status).toBe("updated");
      expect(server.requests).toHaveLength(1 + fileCount());
      expect(server.requests[0]).toBe("index.json");
      const lib = await loadStoredLibrary(store);
      expect(lib?.index.files).toHaveLength(fileCount());
      expect(lib?.syncedAt).toBe("2026-11-05T12:00:00.000Z");
    });

    it("tallennetut pohjat ovat käytössä ilman verkkoa (hyväksymiskriteeri 1, OFF-01)", async () => {
      await syncLibrary(deps(server, store));
      server.offline = true;
      server.requests.length = 0;
      const lib = await loadStoredLibrary(store);
      expect(server.requests).toEqual([]); // tallennettujen avaus ei käytä verkkoa
      const resolved = assembleById(lib!, "yleiskertomus");
      expect(resolved).toEqual(exampleRecord().resolvedTemplate);
      expect(lib!.templates().map((t) => t.id)).toContain("yleiskertomus");
    });

    it("kun verkkoa ei ole, päivitys ilmoittaa offline-tilan ja tallennettu kirjasto säilyy", async () => {
      await syncLibrary(deps(server, store));
      server.offline = true;
      const r = await syncLibrary(deps(server, store));
      expect(r.status).toBe("offline");
      expect(r.library?.index.files).toHaveLength(fileCount());
      expect(r.status === "offline" && r.error).toBeInstanceOf(NetworkError);
    });

    it("ilman tallennettuja pohjia ja ilman verkkoa kirjastoa ei ole", async () => {
      server.offline = true;
      const r = await syncLibrary(deps(server, store));
      expect(r).toMatchObject({ status: "offline", library: undefined });
      expect(await loadStoredLibrary(store)).toBeUndefined();
    });

    it("muuttumaton luettelo: haetaan vain index.json (POH-03)", async () => {
      await syncLibrary(deps(server, store));
      server.requests.length = 0;
      const r = await syncLibrary(deps(server, store));
      expect(r.status).toBe("unchanged");
      expect(server.requests).toEqual(["index.json"]);
    });

    it("vain muuttuneet tiedostot haetaan sha256-tiivisteen perusteella (POH-03, POH-15)", async () => {
      await syncLibrary(deps(server, store));
      server.edit("status.app-nervosum-1.0.0.json", (j) => {
        j.title = "App. nervosum (päivitetty)";
      });
      server.requests.length = 0;
      const r = await syncLibrary(deps(server, store));
      expect(r).toMatchObject({ status: "updated", changed: ["status.app-nervosum-1.0.0.json"], removed: [] });
      expect(server.requests).toEqual(["index.json", "status.app-nervosum-1.0.0.json"]);
      const lib = await loadStoredLibrary(store);
      expect((lib!.find("component", "status.app-nervosum@1")!.data as { title: string }).title).toBe("App. nervosum (päivitetty)");
      // päivitys näkyy koottuna pohjana seuraavassa latauksessa (POH-15)
      const resolved = assembleById(lib!, "yleiskertomus");
      expect(JSON.stringify(resolved)).toContain("App. nervosum (päivitetty)");
    });

    it("luettelosta poistuneet tiedostot poistetaan laitteelta", async () => {
      await syncLibrary(deps(server, store));
      server.remove("laakelista-1.0.0.json");
      // laakelista on pohjan käyttämä komponentti, joten poistetaan myös viittaus ei tarvita: tässä vain tallennus
      const r = await syncLibrary(deps(server, store));
      expect(r).toMatchObject({ status: "updated", removed: ["laakelista-1.0.0.json"] });
      const lib = await loadStoredLibrary(store);
      expect(lib!.index.files.map((f) => f.path)).not.toContain("laakelista-1.0.0.json");
      const all = JSON.stringify(lib!.index);
      expect(all).not.toContain("laakelista-1.0.0.json");
    });

    it("uusi tiedosto lisätään luetteloon ilman sovelluskoodin muutosta (POH-02)", async () => {
      await syncLibrary(deps(server, store));
      const src = JSON.parse(new TextDecoder().decode(server.files.get("yleiskertomus-1.0.0.json")!));
      server.files.set("sisataudit-1.0.0.json", enc.encode(JSON.stringify({ ...src, id: "sisataudit", title: "Sisätaudit" })));
      const index = JSON.parse(new TextDecoder().decode(server.files.get("index.json")!)) as Index;
      index.files.push({ kind: "template", id: "sisataudit", version: "1.0.0", path: "sisataudit-1.0.0.json", sha256: "x", title: "Sisätaudit" });
      server.files.set("index.json", enc.encode(JSON.stringify(index)));
      server.reindex();
      const r = await syncLibrary(deps(server, store));
      expect(r).toMatchObject({ status: "updated", changed: ["sisataudit-1.0.0.json"] });
      expect(r.library!.templates().map((t) => t.title)).toEqual(["Sisätaudit", "Yleiskertomus"]);
    });

    it("tiedosto, jonka sisältö ei vastaa tiivistettä, hylätään eikä mikään muutu laitteella", async () => {
      await syncLibrary(deps(server, store));
      const before = await store.getIndex();
      server.edit("status.app-nervosum-1.0.0.json", (j) => { j.title = "Muutettu"; }, { reindex: false }); // luettelo jää vanhaksi
      server.edit("suunnitelma-1.0.0.json", (j) => { j.title = "Muutettu"; }, { reindex: false });
      // luettelon tiiviste muutetaan, mutta tiedosto ei vastaa sitä
      const index = JSON.parse(new TextDecoder().decode(server.files.get("index.json")!)) as Index;
      index.files.find((f) => f.id === "suunnitelma")!.sha256 = "0".repeat(64);
      index.generated = "2030-01-01T00:00:00Z";
      server.files.set("index.json", enc.encode(JSON.stringify(index)));
      const r = await syncLibrary(deps(server, store));
      expect(r.status).toBe("failed");
      expect(r.status === "failed" && r.error).toBeInstanceOf(IntegrityError);
      expect(await store.getIndex()).toEqual(before);
      expect(r.library).toBeDefined(); // vanha kirjasto pysyy käytössä
    });

    it("skeemaa vastaamaton tiedosto hylätään (kertoo tiedoston)", async () => {
      await syncLibrary(deps(server, store));
      server.edit("status.app-nervosum-1.0.0.json", (j) => {
        delete j.title;
      });
      const r = await syncLibrary(deps(server, store));
      expect(r.status).toBe("failed");
      expect(r.status === "failed" && r.error).toBeInstanceOf(SchemaError);
      expect((r.status === "failed" && (r.error as SchemaError).file) || "").toBe("status.app-nervosum-1.0.0.json");
      expect((await loadStoredLibrary(store))!.index.generated).not.toBe((JSON.parse(new TextDecoder().decode(server.files.get("index.json")!)) as Index).generated);
    });

    it("luettelon tunniste, joka ei vastaa tiedoston sisältöä, hylätään", async () => {
      server.edit("status.app-nervosum-1.0.0.json", (j) => {
        j.id = "status.app-muu";
      });
      const r = await syncLibrary(deps(server, store));
      expect(r.status).toBe("failed");
      expect(r.status === "failed" && r.error.message).toContain("status.app-nervosum-1.0.0.json");
    });

    it("virheellinen luettelo hylätään", async () => {
      server.files.set("index.json", enc.encode(JSON.stringify({ schemaVersion: 1, files: "ei lista" })));
      const r = await syncLibrary(deps(server, store));
      expect(r).toMatchObject({ status: "failed" });
      expect(r.status === "failed" && (r.error as SchemaError).file).toBe("index.json");
      server.files.set("index.json", enc.encode("ei JSONia"));
      expect((await syncLibrary(deps(server, store))).status).toBe("failed");
    });

    it("verkko katkeaa kesken päivityksen: luetteloa ei vaihdeta ja vanha kirjasto toimii", async () => {
      await syncLibrary(deps(server, store));
      const before = await store.getIndex();
      server.edit("status.app-nervosum-1.0.0.json", (j) => { j.title = "A"; });
      server.edit("suunnitelma-1.0.0.json", (j) => { j.title = "B"; });
      server.failOn.add("suunnitelma-1.0.0.json");
      const r = await syncLibrary(deps(server, store, { concurrency: 1 }));
      expect(r.status).toBe("offline");
      expect(await store.getIndex()).toEqual(before);
      const lib = await loadStoredLibrary(store);
      expect((lib!.find("component", "status.app-nervosum@1")!.data as { title: string }).title).toBe("App. nervosum");
      // seuraava yritys onnistuu ja hakee vain puuttuvan tiedoston
      server.failOn.clear();
      server.requests.length = 0;
      expect((await syncLibrary(deps(server, store))).status).toBe("updated");
      expect(server.requests).toEqual(["index.json", "suunnitelma-1.0.0.json"]);
    });

    it("luettelon minAppVersion estää liian vanhan sovelluksen päivityksen", async () => {
      await syncLibrary(deps(server, store));
      const index = JSON.parse(new TextDecoder().decode(server.files.get("index.json")!)) as Index;
      index.minAppVersion = "2.0.0";
      server.files.set("index.json", enc.encode(JSON.stringify(index)));
      const r = await syncLibrary(deps(server, store, { appVersion: "1.5.0" }));
      expect(r.status).toBe("failed");
      expect(r.status === "failed" && r.error.message).toContain("2.0.0");
      expect((await syncLibrary(deps(server, store, { appVersion: "2.0.0" }))).status).not.toBe("failed");
    });

    it("tallennetusta kirjastosta puuttuva tiedosto on LibraryError, ja päivitys korjaa sen", async () => {
      await syncLibrary(deps(server, store));
      const lib = (await loadStoredLibrary(store))!;
      const victim = lib.index.files.find((f) => f.id === "suunnitelma")!;
      if (store instanceof MemoryTemplateStore) store.files.delete(victim.sha256);
      else {
        const db = await openKandiDb(dbName);
        await db.delete("pohjatiedostot", victim.sha256);
        db.close();
      }
      await expect(loadStoredLibrary(store)).rejects.toBeInstanceOf(LibraryError);
      server.requests.length = 0;
      const r = await syncLibrary(deps(server, store));
      expect(server.requests).toEqual(["index.json", "suunnitelma-1.0.0.json"]);
      expect(r.status).toBe("unchanged"); // luettelo ei muuttunut, mutta tiedosto haettiin takaisin
      expect(await loadStoredLibrary(store)).toBeDefined();
    });
  });
}

let dbName = "";
suite("muisti", async () => new MemoryTemplateStore());
suite("IndexedDB", async () => {
  dbName = `kandikertomus-test-${Math.random().toString(36).slice(2)}`;
  const db = await openKandiDb(dbName);
  return createIdbTemplateStore(db);
});

describe("IndexedDB-tietokanta ja migraatiot (OFF-03)", () => {
  const names: string[] = [];
  const fresh = () => {
    const n = `kandikertomus-mig-${Math.random().toString(36).slice(2)}`;
    names.push(n);
    return n;
  };

  it("luo tallennustilat ensimmäisellä avauksella", async () => {
    const db = await openKandiDb(fresh());
    expect([...db.objectStoreNames].sort()).toEqual(["asetukset", "kertomukset", "meta", "pohjatiedostot"]);
    expect(db.version).toBe(DB_VERSION);
    db.close();
  });

  it("tiedot säilyvät, kun tietokanta avataan uudelleen", async () => {
    const name = fresh();
    const s1 = createIdbTemplateStore(await openKandiDb(name));
    await s1.putFile({ sha256: "abc", path: "a.json", data: { x: 1 } });
    await s1.commitIndex({ index: { schemaVersion: 1, generated: "2026-01-01T00:00:00Z", files: [{ kind: "component", id: "a", version: "1.0.0", path: "a.json", sha256: "abc" }] }, syncedAt: "t" });
    const s2 = createIdbTemplateStore(await openKandiDb(name));
    expect((await s2.getFile("abc"))?.data).toEqual({ x: 1 });
    expect((await s2.getIndex())?.syncedAt).toBe("t");
  });

  it("commitIndex poistaa tiedostot, joita luettelo ei enää listaa", async () => {
    const store = createIdbTemplateStore(await openKandiDb(fresh()));
    await store.putFile({ sha256: "vanha", path: "v.json", data: 1 });
    await store.putFile({ sha256: "uusi", path: "u.json", data: 2 });
    await store.commitIndex({ index: { schemaVersion: 1, generated: "g", files: [{ kind: "component", id: "u", version: "1.0.0", path: "u.json", sha256: "uusi" }] }, syncedAt: "t" });
    expect(await store.getFile("vanha")).toBeUndefined();
    expect(await store.getFile("uusi")).toBeDefined();
  });

  it("uusi migraatio ajetaan vanhan tietokannan päälle ja vanhat tiedot säilyvät", async () => {
    const name = fresh();
    const v1 = await openKandiDb(name, migrations.slice(0, 1));
    await v1.put("pohjatiedostot", { sha256: "s", path: "p.json", data: { säilyy: true } });
    await v1.put("meta", "arvo", "avain");
    v1.close();
    const log: number[] = [];
    const migrations2: Migration[] = [
      (db) => {
        db.createObjectStore("pohjatiedostot", { keyPath: "sha256" });
        db.createObjectStore("meta");
      },
      // v2: uusi tallennustila ja vanhan tiedon muunnos
      async (db, tx) => {
        log.push(2);
        (db as unknown as { createObjectStore(n: string, o: object): void }).createObjectStore("uusi", { keyPath: "id" });
        const meta = tx.objectStore("meta");
        await meta.put("migroitu", "merkki");
      },
    ];
    const v2 = await openKandiDb(name, migrations2);
    expect(v2.version).toBe(2);
    expect([...v2.objectStoreNames].sort()).toEqual(["meta", "pohjatiedostot", "uusi"]);
    expect(((await v2.get("pohjatiedostot", "s")) as { data: unknown }).data).toEqual({ säilyy: true });
    expect(await v2.get("meta", "avain")).toBe("arvo");
    expect(await v2.get("meta", "merkki")).toBe("migroitu");
    expect(log).toEqual([2]); // vain puuttuva migraatio ajettiin
    v2.close();
    // uusi avaus ei aja migraatiota uudelleen
    (await openKandiDb(name, migrations2)).close();
    expect(log).toEqual([2]);
  });

  it("poistaa tietokannan", async () => {
    const name = fresh();
    (await openKandiDb(name)).close();
    await deleteKandiDb(name);
    const db = await openKandiDb(name);
    expect(await db.getAllKeys("meta")).toEqual([]);
    db.close();
  });
});
