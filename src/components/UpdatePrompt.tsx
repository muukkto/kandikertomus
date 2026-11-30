import { useRegisterSW } from "virtual:pwa-register/react";
import { tr } from "../i18n";

// OFF-02: uusi versio otetaan käyttöön vasta käyttäjän luvalla.
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div className="toasts">
    <div className="toast" role="status">
      <span>{tr("updatePrompt.uusiVersioSaatavilla")}</span>
      <button className="btn" onClick={() => updateServiceWorker(true)}>{tr("updatePrompt.paivita")}</button>
      <button className="btn" onClick={() => setNeedRefresh(false)} aria-label={tr("updatePrompt.myohemmin")}>{tr("updatePrompt.myohemmin")}</button>
    </div>
    </div>
  );
}
