import { useEffect, useId, useRef, type ReactNode } from "react";

/** Modaalinen dialogi: max-width 520px, taustan napautus tai Esc sulkee (HANDOFF: Dialogit). */
export function Dialog({ title, onClose, children, actions, wide }: { title: string; onClose(): void; children: ReactNode; actions?: ReactNode; wide?: boolean }) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    // Kaapataan Esc ennen editorin omaa käsittelijää (dialogi sulkeutuu ensin).
    window.addEventListener("keydown", onKey, true);
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input,textarea,select,button:not([data-close])")?.focus();
    return () => {
      window.removeEventListener("keydown", onKey, true);
      prev?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref} style={wide ? { maxWidth: 640 } : undefined}>
        <h2 className="dialog-title" id={titleId}>
          {title}
        </h2>
        <div className="dialog-body">{children}</div>
        {actions && <div className="dialog-actions">{actions}</div>}
      </div>
    </div>
  );
}
