import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Settings } from "../engine/types";
import { openTemplates, type TemplateLibrary } from "../lib/pohjat";
import { openKandiDb, type Db } from "../storage/db";
import { requestPersistence, type PersistenceState } from "../storage/persist";
import { RecordRepository } from "../storage/records";
import { defaultSettings, getSettings, saveSettings } from "../storage/settings";
import { tr } from "../i18n";

export interface ToastInput {
  msg: string;
  /** Kumoa-painike (NOP-08). Kumoa-ilmoitus näkyy 6 s, muu 3,2 s. */
  undo?: () => void;
  ms?: number;
}

export interface AppValue {
  db: Db;
  repo: RecordRepository;
  /** Pohjakirjasto: tallennettu heti, päivitetty taustalla. Null, kunnes ensimmäinen lataus on valmis. */
  library: TemplateLibrary | null;
  libraryNote: string | null;
  settings: Settings;
  updateSettings(s: Settings): Promise<void>;
  persistence: PersistenceState | null;
  toast(t: ToastInput): void;
  /** Kasvaa, kun kertomusten lista on voinut muuttua. */
  listVersion: number;
  bumpList(): void;
}

const Ctx = createContext<AppValue | null>(null);

/** Testejä varten: antaa sovelluksen kontekstin ilman AppProvideria. */
export const AppValueContext = Ctx;

export function useApp(): AppValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp: AppProvider puuttuu");
  return v;
}

interface ToastItem extends ToastInput {
  id: number;
}

/** Vasen alakulma, vaalea teksti tummalla pohjalla (HANDOFF: Toast). */
function Toasts({ items, dismiss }: { items: ToastItem[]; dismiss(id: number): void }) {
  return (
    <div className="toasts" aria-live="polite">
      {items.map((t) => (
        <div className="toast" role="status" key={t.id}>
          <span>{t.msg}</span>
          {t.undo && (
            <button
              className="btn toast-undo"
              onClick={() => {
                t.undo?.();
                dismiss(t.id);
              }}
            >{tr("appContext.kumoa")}</button>
          )}
        </div>
      ))}
    </div>
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<{ db: Db; repo: RecordRepository } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [library, setLibrary] = useState<TemplateLibrary | null>(null);
  const [libraryNote, setLibraryNote] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [persistence, setPersistence] = useState<PersistenceState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [listVersion, setListVersion] = useState(0);
  const nextId = useRef(1);

  // Tietokanta ja validaattorit. Validaattorit ladataan omana osanaan (~50 kt gzip).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [db, v] = await Promise.all([openKandiDb(), import("../generated/validators.js")]);
      const repo = new RecordRepository(db, { validate: v.validateRecord, validationErrors: () => v.validateRecord.errors });
      const s = await getSettings(db);
      if (s.autoDeleteDays) await repo.deleteExpired(s.autoDeleteDays); // TS-06
      if (cancelled) return;
      setSettings(s);
      setBoot({ db, repo });
      void requestPersistence().then((p) => !cancelled && setPersistence(p)); // TAL-02
    })().catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, []);

  // Pohjat: tallennetut heti, päivitys taustalla (POH-03).
  useEffect(() => {
    let cancelled = false;
    openTemplates()
      .then(async (source) => {
        const stored = await source.stored();
        if (stored && !cancelled) setLibrary(stored);
        const r = await source.sync();
        if (cancelled) return;
        if (r.library) setLibrary(r.library);
        if (r.status === "offline") setLibraryNote(r.library ? tr("appContext.eiVerkkoyhteyttaKaytossaLaitteelle") : tr("appContext.pohjiaEiOleViela"));
        else if (r.status === "failed") setLibraryNote(tr(r.library ? "appContext.pohjienPaivitysEpaonnistuiKaytossaTallennetut" : "appContext.pohjienPaivitysEpaonnistui", { message: r.error.message }));
        else setLibraryNote(null);
      })
      .catch((e: unknown) => !cancelled && setLibraryNote(tr("appContext.pohjienLatausEpaonnistui", { message: e instanceof Error ? e.message : String(e) })));
    return () => {
      cancelled = true;
    };
  }, []);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (t: ToastInput) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      setTimeout(() => dismiss(id), t.ms ?? (t.undo ? 6000 : 3200));
    },
    [dismiss],
  );
  const bumpList = useCallback(() => setListVersion((v) => v + 1), []);

  const value = useMemo<AppValue | null>(
    () =>
      boot && {
        ...boot,
        library,
        libraryNote,
        settings,
        updateSettings: async (s) => {
          await saveSettings(boot.db, s);
          setSettings(s);
        },
        persistence,
        toast,
        listVersion,
        bumpList,
      },
    [boot, library, libraryNote, settings, persistence, toast, listVersion, bumpList],
  );

  if (error) return <p role="alert" style={{ padding: 24 }}>{tr("appContext.tallennustilanAvaaminenEpaonnistui")}{error}</p>;
  if (!value) return <p className="hint" style={{ padding: 24 }}>{tr("appContext.avataan")}</p>;
  return (
    <Ctx.Provider value={value}>
      {children}
      <Toasts items={toasts} dismiss={dismiss} />
    </Ctx.Provider>
  );
}

