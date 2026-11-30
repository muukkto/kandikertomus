// TS-05: varoitus, jos vapaaseen tekstiin kirjoitetaan henkilötunnuksen näköinen merkkijono
// (muoto PPKKVV-XXXX tai PPKKVVAXXXX).
import { tr } from "../i18n";

const HETU = /\d{6}[-+A-FU-Ya-fu-y]\d{3}[0-9A-Za-z]/;

export const looksLikeHetu = (text: string): boolean => HETU.test(text);

export const HETU_WARNING = tr("hetu.warning");
export const PRIVACY_NOTE = tr("hetu.privacyNote");
