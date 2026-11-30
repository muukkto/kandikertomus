import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "../Dialog";
import { tr } from "../../i18n";

/** Ilman asettelua (esim. testiympäristö) pitkäksi katsotaan yli tämän pituinen ohje. */
const LONG_WITHOUT_LAYOUT = 160;

/**
 * Lohkon ohjeteksti, joka näytetään enintään kolmella rivillä. Jos teksti katkeaa, sitä voi napauttaa:
 * koko ohje avautuu popupissa.
 *
 * Katkeaminen tarkistetaan napautushetkellä, joten toiminto ei riipu vanhentuneesta mittauksesta. Mittaus
 * (painikkeen ulkoasu ja saavutettavuus) toistetaan jokaisella renderöinnillä sekä elementin tai sen vanhemman
 * koon ja fonttien muuttuessa, koska katkeaminen muuttuu myös silloin, kun elementin oma korkeus ei muutu.
 */
export function HintText({ text, title }: { text: string; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  const [open, setOpen] = useState(false);

  const isCut = () => {
    const el = ref.current;
    if (!el) return false;
    return el.clientHeight > 0 ? el.scrollHeight > el.clientHeight + 1 : text.length > LONG_WITHOUT_LAYOUT;
  };
  const measure = () => setCut(isCut());

  useLayoutEffect(measure);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    ro?.observe(el);
    if (el.parentElement) ro?.observe(el.parentElement);
    window.addEventListener("resize", measure);
    void document.fonts?.ready.then(measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const show = () => {
    if (isCut()) setOpen(true);
  };

  return (
    <>
      <div
        ref={ref}
        className={"hint clamp3" + (cut ? " hint-more" : "")}
        onClick={show}
        {...(cut
          ? {
              role: "button",
              tabIndex: 0,
              title: tr("blockRow.naytaKokoOhje"),
              "aria-label": tr("blockRow.naytaKokoOhjeNimella", { label: title }),
              onKeyDown: (e: React.KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  show();
                }
              },
            }
          : {})}
      >
        {text}
      </div>
      {open &&
        createPortal(
          // Dialogin näppäimet ja napautukset eivät saa nousta lohkorivin käsittelijöille (React-tapahtumat kulkevat portaalin läpi).
          <div onKeyDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <Dialog
              title={title}
              onClose={() => setOpen(false)}
              actions={
                <button className="btn btn-primary" data-close onClick={() => setOpen(false)}>
                  {tr("dialogs.sulje")}
                </button>
              }
            >
              <p className="hint-full">{text}</p>
            </Dialog>
          </div>,
          document.body,
        )}
    </>
  );
}
