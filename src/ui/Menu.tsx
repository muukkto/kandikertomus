import { useEffect, useId, useRef, useState } from "react";
import { MoreVertical } from "lucide-react";

export interface MenuItem {
  label: string;
  onSelect(): void;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
}

/** ⋮-valikko. Sulkeutuu valinnasta, ulkopuolisesta napautuksesta ja Escistä. */
export function Menu({ items, label, className }: { items: MenuItem[]; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key, true);
    };
  }, [open]);

  if (!items.length) return null;
  return (
    <div className={"menu " + (className ?? "")} ref={ref}>
      <button className="btn btn-ghost btn-icon" aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((o) => !o)}>
        <MoreVertical size={18} aria-hidden />
      </button>
      {open && (
        <div className="menu-pop" role="menu" id={id}>
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              className={"menu-item" + (it.danger ? " danger" : "")}
              disabled={it.disabled}
              title={it.title}
              onClick={() => {
                setOpen(false);
                it.onSelect();
              }}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
