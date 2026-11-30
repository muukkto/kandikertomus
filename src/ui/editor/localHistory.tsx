import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { HISTORY_STEPS } from "./useEditor";

/** Kumoa ja tee uudelleen -toiminnot (GEN-10). */
export interface History {
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
}

/** Editori antaa tämän tekstieditorille: aktiivinen paikallinen historia syrjäyttää kertomuksen historian. */
export const LocalHistoryContext = createContext<(h: History | null) => void>(() => {});

const COALESCE_MS = 800;

/** Luonnostekstin historia: peräkkäinen kirjoitus yhdistyy askeleeksi, enintään HISTORY_STEPS askelta. */
export function useDraftHistory(initial: string) {
  const [draft, setDraftState] = useState(initial);
  const [, bump] = useState(0);
  const stacks = useRef<{ undo: string[]; redo: string[]; at: number }>({ undo: [], redo: [], at: 0 });
  const cur = useRef(initial);
  const register = useContext(LocalHistoryContext);

  const set = useCallback((text: string, coalesce: boolean) => {
    const s = stacks.current;
    if (text === cur.current) return;
    const now = Date.now();
    if (!(coalesce && s.undo.length && now - s.at < COALESCE_MS)) {
      s.undo.push(cur.current);
      if (s.undo.length > HISTORY_STEPS) s.undo.shift();
    }
    s.at = coalesce ? now : 0;
    s.redo = [];
    cur.current = text;
    setDraftState(text);
  }, []);

  const move = useCallback((from: "undo" | "redo") => {
    const s = stacks.current;
    const t = s[from].pop();
    if (t === undefined) return;
    const to = from === "undo" ? s.redo : s.undo;
    to.push(cur.current);
    if (to.length > HISTORY_STEPS) to.shift();
    s.at = 0;
    cur.current = t;
    setDraftState(t);
    bump((n) => n + 1);
  }, []);
  const undo = useCallback(() => move("undo"), [move]);
  const redo = useCallback(() => move("redo"), [move]);

  const canUndo = stacks.current.undo.length > 0;
  const canRedo = stacks.current.redo.length > 0;
  useEffect(() => {
    register({ undo, redo, canUndo, canRedo });
  }, [register, undo, redo, canUndo, canRedo, draft]);
  useEffect(() => () => register(null), [register]);

  return { draft, set, undo, redo, canUndo, canRedo };
}
