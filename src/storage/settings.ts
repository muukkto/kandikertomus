// Asetukset (KOT-09, TS-06): käyttäjän nimi PDF:n ylätunnisteeseen sekä automaattipoisto.

import type { Settings } from "../engine/types";
import type { Db } from "./db";

export const defaultSettings: Settings = { name: "", autoDeleteDays: null };

export async function getSettings(db: Db): Promise<Settings> {
  const stored = (await db.get("asetukset", "asetukset")) as Partial<Settings> | undefined;
  // Vain tunnetut kentät: aiemmin tallennettu `course` (nyt kertomuskohtainen ryhmä) pudotetaan.
  return { name: stored?.name ?? defaultSettings.name, autoDeleteDays: stored?.autoDeleteDays ?? defaultSettings.autoDeleteDays };
}

export async function saveSettings(db: Db, settings: Settings): Promise<void> {
  if (settings.autoDeleteDays !== null && ![30, 90, 180].includes(settings.autoDeleteDays)) throw new Error("autoDeleteDays on null, 30, 90 tai 180");
  await db.put("asetukset", settings, "asetukset");
}
