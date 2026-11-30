// Automaattitallennus (TAL-01): viimeisin muutos tallennetaan viimeistään `delayMs` ms muokkauksen jälkeen.

export type SaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

export interface Autosaver<T> {
  /** Ajastaa tallennuksen; uusin arvo korvaa aiemmat. */
  schedule(value: T): void;
  /** Tallentaa heti (esim. sivua suljettaessa) ja odottaa valmistumista. */
  flush(): Promise<void>;
  cancel(): void;
  readonly status: SaveStatus;
}

export function createAutosaver<T>(save: (value: T) => Promise<unknown>, opts: { delayMs?: number; onStatus?: (s: SaveStatus, error?: unknown) => void } = {}): Autosaver<T> {
  const delay = opts.delayMs ?? 700;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { value: T } | undefined;
  let inflight: Promise<void> = Promise.resolve();
  let status: SaveStatus = "idle";
  const set = (s: SaveStatus, e?: unknown) => {
    status = s;
    opts.onStatus?.(s, e);
  };

  const run = (): Promise<void> => {
    clearTimeout(timer);
    timer = undefined;
    if (!pending) return inflight;
    const { value } = pending;
    pending = undefined;
    set("saving");
    // Tallennukset ajetaan peräkkäin, jotta vanhempi ei ylikirjoita uudempaa.
    inflight = inflight.then(() => save(value)).then(
      () => set(pending ? "pending" : "saved"),
      (e) => set("error", e),
    );
    return inflight;
  };

  return {
    schedule(value) {
      pending = { value };
      set("pending");
      clearTimeout(timer);
      timer = setTimeout(() => void run(), delay);
    },
    flush: async () => {
      await run();
      await inflight;
    },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      pending = undefined;
    },
    get status() {
      return status;
    },
  };
}
