// IndexedDB-toteutus pohjien tallennukselle (POH-03).

import type { StoredFile, StoredIndex, TemplateStore } from "../engine/loader";
import type { Db } from "./db";

const INDEX_KEY = "pohjaluettelo";

export function createIdbTemplateStore(db: Db): TemplateStore {
  return {
    async getIndex() {
      return (await db.get("meta", INDEX_KEY)) as StoredIndex | undefined;
    },
    async getFile(sha256) {
      return (await db.get("pohjatiedostot", sha256)) as StoredFile | undefined;
    },
    async putFile(file) {
      await db.put("pohjatiedostot", file);
    },
    async commitIndex(stored) {
      const keep = new Set(stored.index.files.map((f) => f.sha256));
      const tx = db.transaction(["meta", "pohjatiedostot"], "readwrite");
      await tx.objectStore("meta").put(stored, INDEX_KEY);
      const files = tx.objectStore("pohjatiedostot");
      for (const key of await files.getAllKeys()) if (!keep.has(key as string)) await files.delete(key);
      await tx.done;
    },
  };
}
