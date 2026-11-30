// IndexedDB-tietokanta `kandikertomus` (alkuperä on yhteinen muiden <käyttäjä>.github.io -sivujen kanssa,
// joten tietokannan nimi on sovelluskohtainen). Rakenne muuttuu vain versioiduilla migraatioilla (OFF-03):
// migraatio i muuttaa version i rakenteen versioksi i + 1. Vanhoja migraatioita ei koskaan muokata.

import type { RecordData, Settings } from "../engine/types";
import { openDB, deleteDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from "idb";

export const DB_NAME = "kandikertomus";

export interface KandiDB extends DBSchema {
  /** Pohjat, komponentit, laskurit ja teema; avaimena sisällön sha256 (POH-03). */
  pohjatiedostot: { key: string; value: { sha256: string; path: string; data: unknown } };
  /** Pienet yksittäiset arvot: pohjaluettelo ym. */
  meta: { key: string; value: unknown };
  /** Kertomukset record.schema.json-muodossa (MAL-01–04). */
  kertomukset: { key: string; value: RecordData; indexes: { updatedAt: string; status: string } };
  /** Asetukset (KOT-09, TS-06), avaimena "asetukset". */
  asetukset: { key: string; value: Settings };
}

export type Db = IDBPDatabase<KandiDB>;
export type Migration = (db: Db, tx: IDBPTransaction<KandiDB, StoreNames<KandiDB>[], "versionchange">) => void | Promise<void>;

/** Luo tallennustilan vain, jos sitä ei ole. Migraatiot ovat näin idempotentteja, ja puutteellisen tietokannan voi korjata ajamalla ne uudelleen. */
const ensure = (db: Db, name: StoreNames<KandiDB>, params?: IDBObjectStoreParameters) => (db.objectStoreNames.contains(name) ? undefined : db.createObjectStore(name, params));

export const migrations: Migration[] = [
  // 1: pohjatiedostot ja meta
  (db) => {
    ensure(db, "pohjatiedostot", { keyPath: "sha256" });
    ensure(db, "meta");
  },
  // 2: kertomukset ja asetukset
  (db) => {
    if (!db.objectStoreNames.contains("kertomukset")) {
      const records = db.createObjectStore("kertomukset", { keyPath: "id" });
      records.createIndex("updatedAt", "updatedAt");
      records.createIndex("status", "status");
    }
    ensure(db, "asetukset");
  },
];

export const DB_VERSION = migrations.length;

/** Sovelluksen tallennustilat. Jos jokin puuttuu avatusta tietokannasta, se korjataan (ks. openKandiDb). */
export const REQUIRED_STORES: StoreNames<KandiDB>[] = ["pohjatiedostot", "meta", "kertomukset", "asetukset"];

async function openAt(name: string, version: number | undefined, list: Migration[]): Promise<Db> {
  let db: Db | undefined;
  db = await openDB<KandiDB>(name, version, {
    async upgrade(d, oldVersion, newVersion, tx) {
      for (let v = oldVersion; v < (newVersion ?? list.length); v++) await list[v]!(d, tx);
    },
    // Toinen välilehti odottaa päivitystä: vapautetaan yhteys, jotta päivitys ei jää jumiin.
    blocking: () => db?.close(),
  });
  return db;
}

/**
 * Avaa tietokannan ja ajaa puuttuvat migraatiot. Alkuperä (esim. localhost tai <käyttäjä>.github.io) on yhteinen
 * muiden sovellusten kanssa, joten samannimisessä tietokannassa voi olla jo muuta: jos sen versio on uudempi tai
 * jos tallennustiloja puuttuu, ne luodaan puuttuvilta osin (olemassa olevaan tietoon ei kosketa).
 * `name` ja `migrationList` ovat vain testejä varten.
 */
export async function openKandiDb(name = DB_NAME, migrationList: Migration[] = migrations): Promise<Db> {
  let db: Db;
  try {
    db = await openAt(name, migrationList.length, migrationList);
  } catch (e) {
    if ((e as { name?: string }).name !== "VersionError") throw e;
    db = await openAt(name, undefined, migrationList); // tietokanta on uudemmassa versiossa kuin sovellus tuntee
  }
  if (migrationList !== migrations) return db;
  const missing = REQUIRED_STORES.filter((n) => !db.objectStoreNames.contains(n));
  if (!missing.length) return db;
  const next = db.version + 1;
  db.close();
  return openAt(name, next, new Array(next).fill(async (d: Db, tx: Parameters<Migration>[1]) => {
    for (const m of migrationList) await m(d, tx);
  }));
}

/** `onBlocked` kutsutaan, jos toinen välilehti pitää tietokantaa auki; poisto valmistuu, kun se sulkeutuu. */
export function deleteKandiDb(name = DB_NAME, onBlocked?: () => void): Promise<void> {
  return deleteDB(name, { blocked: () => onBlocked?.() });
}
