import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { buildLibrary } from "../../../src/engine/loader";
import type { Index, RecordData, Settings } from "../../../src/engine/types";
import * as validators from "../../../src/generated/validators.js";
import { openKandiDb, type Db } from "../../../src/storage/db";
import { RecordRepository } from "../../../src/storage/records";
import { AppValueContext, type AppValue, type ToastInput } from "../../../src/ui/AppContext";

const dir = join(import.meta.dirname, "..", "..", "..", "public", "pohjat");
const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")) as Index;
export const library = buildLibrary(index, new Map(index.files.map((f) => [f.sha256, JSON.parse(readFileSync(join(dir, f.path), "utf8"))])), "2026-11-05T10:00:00Z");

let n = 0;

export interface Harness {
  db: Db;
  repo: RecordRepository;
  rec: RecordData;
  toasts: ToastInput[];
  bumps: { n: number };
  /** updateSettings-kutsut. */
  settingsUpdates: Settings[];
  wrap(children: ReactNode): ReactNode;
}

/** Kontekstin arvo ilman AppProvideria: tallennus on oikea (fake-indexeddb), pohjat luetaan public/pohjat-kansiosta. */
export async function harness(opts: { create?: boolean; settings?: Partial<Settings> } = {}): Promise<Harness> {
  const db = await openKandiDb(`kandikertomus-ui-${n++}-${Math.random().toString(36).slice(2)}`);
  const repo = new RecordRepository(db, { validate: validators.validateRecord, validationErrors: () => validators.validateRecord.errors });
  const toasts: ToastInput[] = [];
  const bumps = { n: 0 };
  const settingsUpdates: Settings[] = [];
  const settings: Settings = { name: "Testi Kandidaatti", autoDeleteDays: null, ...opts.settings };
  const value: AppValue = {
    db,
    repo,
    library,
    libraryNote: null,
    settings,
    updateSettings: async (s) => void settingsUpdates.push(s),
    persistence: { supported: true, persisted: true },
    toast: (t) => toasts.push(t),
    listVersion: 0,
    bumpList: () => void bumps.n++,
  };
  const rec = opts.create === false ? (undefined as never) : await repo.create(library, "yleiskertomus", { tag: "osasto 4, potilas B" });
  return { db, repo, rec, toasts, bumps, settingsUpdates, wrap: (c) => <AppValueContext.Provider value={value}>{c}</AppValueContext.Provider> };
}
