# Handoff: Kandikertomussovellus (PWA)

## Yleiskuva
Offline-toimiva PWA, jolla lääketieteen kandidaatti täyttää kandikertomuksen (anamneesi, status, suunnitelma) puhelimella tai läppärillä ja tulostaa sen A4-PDF:ksi. Lomake kootaan **JSON-komponenteista**. Teksti muodostetaan vastauksista lausepohjien avulla, ja käyttäjä voi aina muokata sitä vapaasti.

## Lähteet ja niiden järjestys
| Aineisto | Mitä se määrää |
|---|---|
| **Vaatimusmäärittely** (2026-11-05) | Mitä sovellus tekee. Vaatimukset tunnuksin (esim. NOP-04) ja priorisointi. |
| **JSON-skeemat** (`public/schema/`, ohje `docs/skeemat.md`) | Pohjien, komponenttien, laskurien, teeman ja kertomuksen tallennusmuoto. `npm run validate` tarkistaa tiedostot. |
| **Tämä README** | Käyttöliittymä, vuorovaikutus ja design tokenit. |

Määrittely, skeemat ja tämä asiakirja ovat keskenään yhtenäiset. Jos toteutuksessa ilmenee uusi ristiriita, se ratkaistaan päivittämällä määrittelyä, ei valitsemalla jompaakumpaa.

Versioon 1 ei kuulu roskakoria (poisto on välitön ja pysyvä), varmuuskopiomuistutusta, seurantakäyntiä eikä pohjatason esiasetuksia. Joukkomerkinnät tehdään osiokohtaisesti.

## Teknologia ja periaatteet
- **Teknologia:** Vite + React + TypeScript, `vite-plugin-pwa` (service worker ja manifest), tallennus IndexedDB:hen (`idb` tai Dexie) ja `navigator.storage.persist()`. Julkaisu GitHub Pagesissa, katso **Toteutus ja julkaisu**.
- **PDF:** generoidaan selaimessa `pdfmake`-kirjastolla (valittavaa tekstiä, taulukot ja sivunvaihdot; PDF-01–13).
- **Ei ulkoisia resursseja:** kaikki riippuvuudet ja fontit paketoidaan sovellukseen, eikä sovellus ota yhteyttä muihin kuin omaan palvelimeensa (TS-01, TS-02).

## Toteutus ja julkaisu (GitHub Pages)
GitHub Pages on pelkkä staattinen palvelin: se ei aja palvelinkoodia, ei salli omia HTTP-otsakkeita eikä ohjaa tuntemattomia polkuja `index.html`:ään. Lisäksi sovellus julkaistaan alipolkuun (`https://<käyttäjä>.github.io/<repo>/`). Nämä määräävät seuraavat ratkaisut.

**Repositorion rakenne**
```
/
├─ public/
│  ├─ pohjat/        komponentit, pohjat, teema ja index.json (julkaistaan sellaisenaan)
│  ├─ schema/        JSON-skeemat; komponenttien "$schema": "../schema/…" osoittaa tänne
│  ├─ fonts/         Archivo-TTF:t PDF:ää varten (OFL); theme-1.0.0.json viittaa näihin
│  └─ icons/         PWA-kuvakkeet (192, 512, maskable)
├─ src/              sovellus; src/generated/ syntyy käännöksessä (ei versionhallintaan)
├─ tests/
│  ├─ unit/          Vitest-testit
│  ├─ fixtures/      export.esimerkki-rintakipu.json ym. testiaineisto (ei julkaista)
│  └─ schema/        skeemojen esimerkit (examples/) ja virhetestit (invalid/)
├─ tools/
│  ├─ validate.cjs          JSON-tiedostot skeemoja vasten (npm run validate)
│  ├─ build-validators.mjs  skeemat valmiiksi käännetyiksi validaattoreiksi (Ajv standalone)
│  ├─ update-index.mjs      index.json:n tiivisteet ja uudet tiedostot (npm run index)
│  ├─ check-versions.mjs    julkaistu versiotiedosto on muuttumaton (pull requestin tarkistus)
│  └─ check-build.mjs       käännöksen tarkistus: CSP, ei ulkoisia osoitteita, alipolku (npm run check:build)
├─ docs/             vaatimusmäärittely, tietomalli, tämä tiedosto, skeemojen ohje
├─ .github/          workflows/pages.yml (julkaisu), rulesets/main.json ja security-settings.json (repositorion suojaus)
└─ vite.config.ts
```
Uusi pohja tai komponentti lisätään kansioon `public/pohjat/`, minkä jälkeen ajetaan `npm run index` (POH-02).

**Polut**
- `vite.config.ts`: `base: process.env.BASE_PATH ?? '/'`. Julkaisutyönkulku asettaa `BASE_PATH=/<repo>/`, joten repon nimeä ei kirjoiteta koodiin.
- Kaikki haut tehdään basen suhteen: `fetch(import.meta.env.BASE_URL + 'pohjat/index.json')`. Älä käytä `/`-alkuisia polkuja.
- `index.json`:n `path`-arvot ovat suhteessa `index.json`-tiedostoon.

**Navigointi:** Pages palauttaa 404:n, jos käyttäjä päivittää sivun syväpolussa (esim. `/<repo>/kertomus/123`). Käytä siksi hash-osoitteita (`#/kertomus/<id>`, `#/esikatselu/<id>`) tai pelkkää sovelluksen sisäistä tilaa. React Routerin `BrowserRouter`ia ei käytetä.

**PWA ja offline (OFF-01–02, POH-03)**
- `vite-plugin-pwa`, `registerType: 'prompt'`: uusi versio otetaan käyttöön vasta käyttäjän luvalla (OFF-02). Ilmoitus on lyhyt toast "Uusi versio saatavilla – Päivitä".
- Service worker esitallentaa sovelluksen tiedostot ja fontit (`globPatterns: ['**/*.{js,css,html,woff2,ttf,svg,png}']`). Nosta `maximumFileSizeToCacheInBytes` noin 5 Mt:iin, koska pdfmake ja upotetut fontit ylittävät oletusrajan 2 Mt.
- `public/pohjat/` jätetään pois esitallennuksesta (`globIgnores`). Pohjamoottori hoitaa ne POH-03:n mukaan: käynnistyksessä haetaan `index.json` (`cache: 'no-cache'`), muuttuneet tiedostot tunnistetaan `sha256`-arvosta ja tallennetaan IndexedDB:hen. Ilman verkkoa käytetään tallennettuja.
- Manifestin `scope` ja `start_url` tulevat basesta. Lisäksi `display: 'standalone'`, `lang: 'fi'`, teeman väri `#0f857a`.
- `navigator.storage.persist()` pyydetään ensimmäisen kertomuksen tallennuksen yhteydessä. iPhonessa Safari voi poistaa tallennetut tiedot, jos sivustoa ei käytetä 7 päivään, ellei sovellusta ole lisätty Koti-valikkoon. Asetuksiin lyhyt ohje "Lisää Koti-valikkoon".

**CSP (TS-01):** koska Pages ei salli otsakkeita, käytäntö annetaan `index.html`:ssä meta-tagina. `vite.config.ts` lisää sen vain tuotantokäännökseen, koska kehityspalvelimen React Refresh tarvitsee inline-skriptin:
```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'">
```
- `index.html`:ssä ei saa olla inline-skriptejä. Käytä `vite-plugin-pwa`:n virtuaalimoduulia `virtual:pwa-register/react` (ei `injectRegister: 'inline'`).
- **Ajv vaatii muuten `unsafe-eval`:n.** Kaikki ajonaikainen validointi (pohjat, tuonti `export.schema.json`) tehdään siksi käännöksessä tehdyillä validaattoreilla: `tools/build-validators.mjs` → `src/generated/validators.js` (Ajv standalone, `ajv-formats` mukana). Ajv:n ajonaikaista kääntäjää ei käytetä.
- `font-src data:` tarvitaan, jos fontteja upotetaan base64:nä. Muuten sen voi jättää pois.

**PDF ja fontit:** käyttöliittymä käyttää Archivoa `@fontsource/archivo`-paketista (woff2). pdfmake tarvitsee TTF-tiedostot: ne ovat kansiossa `public/fonts/`, teema (`public/pohjat/theme-1.0.0.json`) kertoo polut, ja ne luetaan pdfmaken `vfs`-tiedostojärjestelmään. Service worker esitallentaa ne. pdfmake ladataan dynaamisella `import()`illa vasta esikatselussa, jotta ensimmäinen avaus on nopea. Se on silti esitallennettu offline-käyttöä varten.

**Julkaisutyönkulku:** `.github/workflows/pages.yml` validoi pohjat, ajaa testit, kääntää sovelluksen oikealla base-polulla ja julkaisee sen. Pull requesteissa ajetaan vain tarkistukset. Repon asetuksista valitaan Settings → Pages → Source: **GitHub Actions**. Tarkista toimintojen uusimmat pääversiot ennen käyttöönottoa.

**Huomioita GitHub Pagesista**
- **Repositorio on julkinen.** GitHubin ilmaisversiossa Pages julkaisee vain julkisista repoista, joten koodi ja pohjat ovat kaikkien nähtävissä. Kertomukset eivät koskaan ole repossa, vaan vain laitteen IndexedDB:ssä.
- **Alkuperä on yhteinen.** Kaikki käyttäjän projektisivut (`<käyttäjä>.github.io/*`) jakavat saman alkuperän, joten ne näkevät toistensa IndexedDB:n ja välimuistit. Nimeä tietokanta yksilöllisesti (`kandikertomus`). "Poista kaikki tiedot" (TS-07) poistaa vain sovelluksen oman tietokannan ja omat välimuistinsa (Workboxin `cacheId: 'kandikertomus'`). Oma verkkotunnus antaisi sovellukselle oman alkuperän.

## Tarkkuus
**High-fidelity.** Värit, typografia, pyöristykset, välit ja vuorovaikutus ovat lopullisia. Toteuta ne tarkasti.

---

## Design tokenit (teema "petrooli")
Määritä CSS-muuttujina `:root`iin. Prototyyppi asettaa nämä Modernist-pohjan päälle (`applyTheme()`, `static THEMES`).

**Pohja ja neutraalit**
| Token | Arvo |
|---|---|
| `--color-bg` | `#ffffff` (sivun pohja, valkoinen) |
| `--color-surface` | `#f5f7fa` (kentät, aktiivinen sisällysrivi, paneeli) |
| `--color-text` | `#1f2430` |
| `--color-divider` | `#e1e5eb` |
| `--rule-w` | `1px` (jakoviivojen paksuus) |
| `--color-neutral-100…900` | `#ffffff #eef0f3 #e4e8ed #c5cbd3 #a1a9b4 #7b8491 #5a6270 #3d4450 #252a33` |

**Aksentti (petrooli)**
| Token | Arvo |
|---|---|
| `--color-accent-100` | `#e9f6f4` (tintatut pohjat, ilmoitukset) |
| `--color-accent-200` | `#cdece7` |
| `--color-accent-300` | `#a3dcd4` |
| `--color-accent-400` | `#69c2b6` (aksentti tummalla pohjalla, esim. toastin "Kumoa") |
| `--color-accent-500` | `#2fa294` |
| `--color-accent` = `-600` | `#0f857a` (ensisijainen painike, valittu tila, focus) |
| `--color-accent-700` | `#0c6b62` (aksenttiteksti, hover primary) |
| `--color-accent-800` | `#0a534c` (teksti tintatulla pohjalla, pressed) |
| `--color-accent-900` | `#073a35` |

**Muoto ja varjot**
| Token | Arvo |
|---|---|
| `--radius-sm` | `6px` |
| `--radius-md` | `10px` (painikkeet, kentät, kortit, valikot) |
| `--radius-lg` | `16px` (dialogit, mobiilipaneelin yläkulmat) |
| `--shadow-sm` | `0 1px 2px rgba(31,36,48,.06)` |
| `--shadow-md` | `0 4px 16px rgba(31,36,48,.08)` (pudotusvalikot, A4-esikatselu) |
| `--shadow-lg` | `0 16px 40px rgba(31,36,48,.14)` (dialogi, toast, mobiilipaneeli) |

**Typografia:** Archivo 400/600/800. Fonttitiedostot paketoidaan sovellukseen (`@font-face`, OFL-lisenssi). Samaa fonttia käytetään PDF:ssä (PDF-12). Fonttipino `"Archivo", system-ui, sans-serif`.

| Käyttö | Koko | Paino |
|---|---|---|
| H1 "Kertomukset" | 42px (mobiili 32px) | 800 |
| H2 osion otsikko | 32px (mobiili 25px) | 800 |
| Leipäteksti, lohkon teksti | 15px, line-height 1.55 | 400 |
| Lohkon otsikko | 14px | 600 |
| Painikkeet | 14px | 800 |
| Apuvihje | 12px, `--color-neutral-700` | 400 |
| Kicker (esim. "ANAMNEESI") | 11px, letter-spacing .1em, uppercase, `--color-accent-700` | 600 |

**Välit:** 4 / 8 / 12 / 16 / 24 / 32 px.

**Painiketyypit** (labelit tasattu vasemmalle; leveän painikkeen teksti alkaa vasemmasta reunasta):
- `.btn-primary`: tausta `--color-accent`, teksti valkoinen. Hover `-700`, active `-800`.
- `.btn-secondary`: 1px `--color-divider`-reunus, läpinäkyvä tausta. Hover tausta `color-mix(text 7%)`.
- `.btn-ghost`: ei reunusta.
- `.btn-icon`: neliö, vain ikoni.
- **Focus:** `outline: 2px solid var(--color-accent); outline-offset: 2px` (`:focus-visible`).
- **Disabled:** opacity .45.

**Ikonit:** Lucide (`lucide-react`). Käytössä: arrow-left, upload, download, settings, file-text, check, x, more-vertical, list-checks, plus, pencil, eye-off, alert-circle (huutomerkki).

**Kosketusalueet:** mobiilissa kaikki painikkeet ja kentät vähintään 44px korkeita (desktop 36px).

---

## Näkymät

### 1. Kotinäkymä (kertomuslista)
- **Yläpalkki:** brändi "Kandikertomus" vasemmalla. Oikealla "Tuo kertomus" (upload-ikoni; teksti piiloon alle 1100px) ja asetukset (ratas, ikonipainike).
- **Sisältö:** max-width 1040px, padding 32/40px (mobiili 20/16).
  - Otsikkorivi: H1 vasemmalla, "Uusi kertomus" (primary, plus-ikoni, min-width 200px) oikealla.
  - Suodattimet: segmenttikontrolli Kaikki / Keskeneräiset / Valmiit (lukumäärät .65 opacityllä) ja tyyppivalinta (select).
  - **Taulukko (desktop):** sarakkeet `2.4fr | 1fr | 120px | 130px | 44px` = Nimi (tiedostonimi + tunniste alla) | Tyyppi | Tila (tag: Valmis = neutral, Keskeneräinen = outline) | Muokattu | ⋮.
  - **Mobiili:** nimi ja alarivi "tunniste · tila · muokattu" sekä ⋮.
  - Rivin ⋮-valikko: Avaa · Kopioi · Vie JSON-tiedostona · **Poista** (aksenttiteksti). Poisto vahvistetaan dialogissa ja tehdään **välittömästi ja pysyvästi**. Roskakoria ei ole.
- **Alaosa:** "Pysyvä tallennustila käytössä · N kertomusta laitteella".

### 2. Uusi kertomus -dialogi
- Radiolista kertomustyypeistä (nimi + kuvaus).
- Ryhmä, organisaatio ja yksikkö (valinnaisia, ei esitäytetty) tunnisteen alla.
- Tunniste-kenttä (valinnainen), jonka alla aksenttiteksti: "Älä kirjoita nimeä, henkilötunnusta, syntymäaikaa, osoitetta tai kotipaikkakuntaa."
- Tiedostonimen esikatselu `YYYY-MM-DD_HHMM_Tyyppi`; törmäyksessä lisätään `_2`, `_3`…
- Painikkeet: Peru / Aloita täyttö. Avaa editorin pohjan `startSection`-osioon ja asettaa tutkimusajankohdaksi nykyhetken.

### 3. Editori
**Yläpalkki:**
- Takaisin-nuoli.
- Kertomuksen nimi (800, 15px, ellipsis) ja sen alla rivi: `Tyyppi · tunniste` + **"Muokkaa"** (kynäikoni, aksenttiteksti) + `· Tallennettu / Tallennetaan…`.
- "Valmis"-tag, jos kertomus on merkitty valmiiksi.
- Esikatselu (secondary) ja Merkitse valmiiksi (primary). Tekstit piilossa alle 1100px.

**Asettelu (grid):**
- **Desktop:** `248px sisällys | 1fr dokumentti`.
- **Kyselypaneeli auki, ≥1100px:** `248px | 1fr | minmax(360px,440px) paneeli`.
- **Paneeli auki, 760–1100px:** sisällys piilotetaan → `1fr | minmax(340px,400px)`.
- **Mobiili (<760px):** yksi sarake. Yläpalkin alla nykyisen osion valitsin (kicker + otsikko + "N puuttuu" + chevron), joka avaa sisällyksen koko näytön overlayna.

**Haastattelunäkymä (NOP-16):** editorin yläreunassa, otsikon alla, on kytkin *Teksti / Haastattelu* (segmentoitu painike, kaksi `btn-sm`-painiketta), joka näkyy vain, jos pohjalla on haastattelumääritys. Haastattelussa ei ole sisällysluetteloa eikä kyselypaneelia. Sisältö on yksi vieritettävä lista (max 880 px):
- Ylhäällä pikahakukenttä ja sen alla **vaihenavigaatio**: pillit (`btn-secondary btn-sm`), joissa vaiheen nimi ja puuttuvien lukumäärä; napautus vierittää vaiheen alkuun. Vaihenavigaatio on `position: sticky` listan yläreunassa.
- **Vaihe:** iso otsikko (`doc-title`) ja oikealla "x / y puuttuu", alla ohje (esim. potilaan asento), alareunassa 2 px:n viiva. Vaiheessa ei ole laajuusvalintoja.
- **Laajuudet:** kytkinrivin (Teksti / Haastattelu) oikeassa reunassa on hammasrataspainike *Laajuudet* (`btn-secondary btn-sm`, mobiilissa pelkkä kuvake), joka näkyy vain haastattelussa ja vain, jos osioilla on laajuuksia. Se avaa dialogin, jossa jokaisen osion laajuus (suppea, laaja) valitaan kerran pudotusvalikolla (`scope-list`); säännön valitsemasta laajuudesta kerrotaan "Valittu tulosyyn perusteella".
- Kortin otsikon yläpuolella on osion nimi pienellä versaalitekstillä (`.block-section`), jotta järjestelmä näkyy, vaikka vaiheet ryhmittelevät lohkot tutkimuksen eikä osion mukaan.
- **Piirrettävä kuva (`figure`-kenttä, KEN-20)** on kyselyn kenttä, jossa on 260 px leveä piirtoalue (`.figure-pad`: valkoinen tausta, 1 px reunaviiva, `--radius-md`, `touch-action: none`, ristikursori) ja sen vieressä ohje sekä painikkeet *Kumoa viimeisin viiva* ja *Tyhjennä kuva* (`btn-secondary btn-sm`). Kapealla näytöllä painikkeet siirtyvät kuvan alle. Piirto tallentuu, kun sormi tai hiiri nousee. Esikatselussa kuva on 130 px leveä tekstin alla, ja kaksisarakkeisessa tulostuksessa se vie koko rivin.
- **Kortti** on tavallinen lohkorivi, jonka alla kysely on auki (`surface`-tausta, kulmat `--radius-md`). Kysely-painiketta ei ole. Normaali, ohitus ja tekstin muokkaus toimivat kuten tekstinäkymässä. Kenttien toiminta on sama kuin paneelissa (`QueryBody`).
- Mobiilissa sisältö on yhdellä sarakkeella eikä vaakavieritystä synny; napautuskohteet 44 px.

**Sisällys (vasen):**
- **Pikahaku (NOP-17)** on sisällyksen ylimpänä: hakukenttä (search-ikoni vasemmalla, vihje Ctrl+K). Kirjoitettaessa tulokset (lohkon otsikko, alla osio ja osuman kysymys) korvaavat osioluettelon; nuolet ja Enter valitsevat, Esc tyhjentää. Mobiilissa osionvalitsimen oikealla puolella on hakupainike (44 px), joka avaa sisällyksen hakukenttä kohdistettuna.
- Ryhmät **Anamneesi / Nykytila / Suunnitelma ja liitteet**. Ryhmäotsikko on kicker-tyylinen.
- Rivi (min-height 40px): osion nimi, minkä jälkeen oikealla:
  - korostuspiste (8px aksenttineliö), jos sääntö korostaa osiota
  - eye-off ja luku, jos lohkoja on piilotettu
  - puuttuvien lohkojen määrä
  - check, kun kaikki on käsitelty
- Aktiivinen rivi: tausta `--color-surface`, teksti `--color-accent-700`, paino 700.
- Piilotettu osio: yliviivattu, `--color-neutral-600` ja eye-off-ikoni.
- Alareunassa "Käsitelty X / Y lohkoa" ja 4px edistymispalkki (täyttö `--color-text`).

**Dokumentti (keski), max-width 920px:**
- **Otsikkoalue:**
  - kicker (ryhmä), H2 (osio) ja oikealla osion ⋮-valikko: "Piilota osio tästä kertomuksesta" (ei jos `hideable:false`, esim. Tulosyy)
  - meta: "N / M puuttuu" tai "Kaikki M lohkoa käsitelty"
  - **Laajuus:** pudotusvalikko (`select`, "Suppea" / "Laaja") heti osion otsikon vieressä, kun osiolla on `variants`. Sisällyksessä ei ole valikkoa. Merkintöjä säännön vaikutuksesta ei näytetä otsikossa: sisällyksen piste ("Suositeltu") ja lyhyt ilmoitus riittävät. Käyttäjän valinta voittaa säännön.
  - osiokuvaus (13px, neutral-700)
  - statusosioissa painikkeet "Merkitse muut normaaleiksi" (secondary) ja "Merkitse muut ei tutkituiksi" (ghost). Molemmat koskevat vain puuttuvia lohkoja, ja niiden toastissa on **Kumoa** (6 s).
- **Piilotettu osio:** lohkojen tilalla laatikko (surface, radius-md): "Osio on piilotettu tästä kertomuksesta" + selite ja "Palauta osio" (primary). Vastaukset säilyvät.
- **Lohkorivit** (yksi yhteinen komponentti kaikille lohkotyypeille, katso alla).
- **Piilotetut lohkot:** listana osion lopussa ("Piilotettu tästä kertomuksesta" ja jokaisella "Palauta").
- **Edellinen / Seuraava** -navigointikortit osion lopussa.

#### Lohkorivi — YHTENÄINEN komponentti
Kaikki lohkot (tekstilohko, kyselylohko, löydös, löydös + alalöydökset, taulukko) piirretään samalla komponentilla, ja niiden toiminnot ovat samat.

**Grid:**
- **Desktop:** `196px otsikko | 1fr sisältö | auto toiminnot`. Toiminnot ovat **aina oikeassa reunassa**, `nowrap`.
- **Kapea tai mobiili:** `1fr | auto`. Rivillä 1 otsikko ja toiminnot (oikealla), rivillä 2 sisältö koko leveydeltä.
- **Padding:** 14px 0 (statuksen tiivis tila 8px 0). Rivien välissä 1px divider.

**Otsikkosarake:**
- Tilaikoni 16px otsikon vasemmalla puolella:
  - **check** (`--color-text`), kun lohko on täytetty, normaali, poikkeava tekstin kanssa tai ohitettu
  - **alert-circle** (`--color-accent-700`), kun lohko on käsittelemättä, poikkeavalta puuttuu teksti, lohko on "Vanhentunut" tai lohko on merkitty tarkistettavaksi
  - Käsitellyn lohkon **check** on painike: napautus merkitsee lohkon tarkistettavaksi (alert-circle, ei tekstimerkintää), ja alert-circlen napautus merkitsee sen taas tarkistetuksi (NOP-20)
  - staattisissa lohkoissa ei ikonia
- Otsikko 14px/600.
- Tunnisteet otsikon alla: Poikkeava (accent), Ei tutkittu / Ei kysytty (outline), Muokattu (neutral), Vanhentunut (accent).
- Vihje (`hint`, 12px, max 3 riviä; ei tiiviissä statusrivissä).

**Toimintosarake** (järjestyksessä):
1. **Normaali** — vain löydöslohkoissa (`finding`). Primary kun valittu, muuten secondary; uudelleenklikkaus poistaa valinnan.
2. **Kysely** tai **Taulukko** (list-checks-ikoni + teksti aina näkyvissä) — kun lohkossa on `query`, `finding.subfindings` tai taulukkokenttä.
3. **⋮-valikko:**
   - Ei tutkittu / Ei kysytty (osion `skipLabel`), tai "Peru merkintä"
   - Palauta muodostettu teksti (jos muokattu)
   - Piilota tästä kertomuksesta (jos `hideable` ≠ false)

**Poikkeava-painiketta ei ole.** Poikkeava löydös syntyy kirjoittamalla tekstiä (lausepankki) tai kyselyn alalöydöksistä.

**Sisältösarake:**
- **Teksti:** 15px/1.55, `white-space: pre-line`. Tiiviissä statusrivissä max 2 riviä (line-clamp) kun lohkoa ei muokata.
  - **Napautus avaa AINA tekstieditorin** kaikissa lohkoissa ja tiloissa, myös ohitetuissa ja kyselyn tuottamassa tekstissä. Kysely avataan vain painikkeesta.
  - Hover-tausta `color-mix(text 5%)`.
- **Tyhjä lohko:** neutral-600-värinen teksti, esim. "Ei käsitelty — merkitse normaaliksi tai avaa kysely".
- **Taulukkolohko:**
  - Taulukko (header 11px uppercase, rivit 13px). Taulukon napautus avaa taulukkopaneelin.
  - Taulukon alla "+ Lisää oma teksti", joka on vapaa huomautus. Se tulostuu taulukon alle.
- **Tekstieditori:**
  - textarea (min 110px, autofocus kursori loppuun)
  - henkilötunnusvaroitus, jos teksti vastaa regexiä `\d{6}[-+A-FU-Ya-fu-y]\d{3}[0-9A-Za-z]` (tintattu accent-100-laatikko)
  - "Muodostettu osa: …" -info (kyselylohkoissa)
  - pikalausepainikkeet ("+ lause"; saavat rivittyä ja kutistua: `white-space:normal; flex-shrink:1; max-width:100%`)
  - Valmis / Peru. Kumoa- ja Tee uudelleen -painikkeet (ikonit, GEN-10) ovat toimintorivillä tekstikentän alla oikeassa reunassa, eivätkä vie kentältä kohdistusta. Pikanäppäimet (Ctrl+Enter, Esc, Ctrl+Z, Ctrl+Y) kerrotaan painikkeiden vihjeessä (title), ei erillisenä tekstinä. Luonnoksella on oma historia (vähintään 20 askelta); muissa kentissä Ctrl+Z ja Ctrl+Y käyttävät kertomuksen historiaa.
- **Muokattu-tila:** pieni rivi "Muokattu käsin — vastausten muutokset eivät päivitä tekstiä." + "Palauta muodostettu teksti".
- **Vanhentunut-tila** (vastaukset muuttuivat käsin muokatun tekstin jälkeen): accent-100-laatikko.
  - Painikkeet "Säilytä oma teksti" / "Korvaa uudella" / "Näytä erot".
  - Erot näytetään kahtena sarakkeena: Oma teksti | Uusi muodostettu.

### 4. Kysely-/taulukkopaneeli
**Sijainti:**
- **Desktop:** oikea sarake. Vasen 1px reunus, tausta `--color-surface`, täysi korkeus, vieritettävä.
- **Mobiili:** bottom sheet. Max-height 86%, yläkulmat `--radius-lg`, `--shadow-lg`, taustalla tummennus (neutral-900 45%), napautus taustaan sulkee.

**Rakenne:**
- **Sticky-yläosa:**
  - kicker "Osio · Kysely/Taulukko/Löydös", otsikko 20px/800 ja sulje-x
  - **live-esikatselu** muodostetusta tekstistä (bg-pohja, max-height 120px)
- **Kentät** pohjan `query`-määrittelyn mukaan:
  - `choice`: painikerypäs (enintään 12 vaihtoehtoa), valittu on primary; `multiple` mahdollinen; uudelleenklikkaus poistaa valinnan. Yli 12 vaihtoehtoa: pudotusvalikko, jossa on haku (`combobox`): valitut ovat poistettavia merkkejä (×), lista suodattuu kirjoittaessa, nuolet ja Enter valitsevat ja Esc sulkee vain listan. `allowOther`: painikkeiden perässä "Muu…" (kenttä ja Lisää), haussa "Lisää “teksti”"; henkilötunnusvaroitus koskee myös niitä.
  - `yes_no`: rivi "Label  [Kyllä][Ei][Ei kysytty]". Kun yes_no-kenttiä on 4 tai enemmän, ylhäällä painike "Merkitse vastaamattomat: Ei".
  - `number`: input (inputmode decimal, max 120px) + yksikkö. `pair` (RR) = kaksi kenttää ja "/". Jos arvo on `range`-alueen ulkopuolella, varoitus "Tarkista arvo — odotettu a–b yks." (accent-700, 12px).
  - `datetime`: datetime-local ja "Nyt"-painike
  - `text`: input tai textarea (`multiline`) + pikalauseet (ghost-painikkeet, 1px reunus). `{params.x}`-paikkamerkit korvataan.
  - `group`: toistettava ryhmä. Kortteja (bg, otsikko = 1. kentän arvo, "Poista"), "+ addLabel".
  - `table` kiinteillä riveillä: rivit, joiden sarakkeissa (esim. oikea/vasen, columnGroups) painikevalinnat. Disabled-solut piilotetaan paneelista.
  - `table` + `repeat` (esim. lääkkeet, laboratorio): rivikortit, solut gridissä `auto-fill minmax(140px,1fr)` ja ehdotuspainikkeet (`suggestions`), jotka lisäävät valmiin rivin.
  - `static`: ei näytetä paneelissa (tulostuu tyhjänä täyttöalueena).
- **Alalöydökset** (`finding.subfindings`):
  - ohje "Alalöydökset ovat valmiiksi normaaleja — muuta vain poikkeavat."
  - jokaisella rivillä Normaali/Poikkeava, normaaliteksti harmaana tai poikkeavana pikalauseet ja tekstikenttä
- **Sticky-alaosa:** "Valmis" (primary, koko leveys).

### 5. Esikatselu (PDF)
- **Yläpalkki:** takaisin-nuoli, "Esikatselu" + tiedostonimi, "JSON" (secondary) ja "Tallenna PDF" (mobiilissa "Jaa PDF" → Web Share API).
- **Sivut:** neutral-300-pohjalla A4-sivut (max-width 794px, min-height 1123px, padding 56/64px, `--shadow-md`), 12.5px/1.35.
  - **Ylätunniste joka sivulla:** organisaatio ja yksikkö, kertomuksen tyyppi · tunniste; oikealla kandidaatin nimi ja ryhmä. Tyhjät osat jäävät pois.
  - **Alatunniste:** "Luotu pvm" ja "sivu / yht.".
  - **Sisältö:** pääosiot isoina otsikkoina (15px/700, uppercase). Alaosiot 12px/700, alla viiva. Osion `pdf.style` määrää lohkojen asettelun (PDF-09, PDF-16, PDF-17):
    - `labelColumn`: gridi `25% otsikko | 1fr teksti`.
    - `prose`: lohkojen tekstit jatkuvat yhtenä kappaleena (`.pv-proseblock`), lohkon otsikko lihavoituna tekstin edessä; taulukko tai kuva katkaisee kappaleen ja saa otsikon yläpuolelleen. Tyhjä `pdfLabel` jättää otsikon pois.
    - `twoColumn`: kaksi palstaa (`.pv-two` > `.pv-lane`, 1fr 1fr, väli 20 px), lohkon otsikko sisällön yläpuolella. Lohko valitsee palstan `pdf.column`-asetuksella; koko rivin lohko (`full`, tai ilman asetusta taulukko, kuva tai yli 240 merkin teksti) katkaisee jakson. Alle 760 px palstat ovat allekkain.
    - `table`: otsikko–sisältö-ruudukko.
  - Taulukot taulukkoina; soveltumaton solu (`cells.<sarake>.disabled`) tulostuu viivana "—". `pdf.pageBreakBefore` (esim. Nykytila) aloittaa uuden sivun.
  - Staattiset lohkot: tyhjä täyttöviiva (korkeus `height × 0.6px`) tai checkbox-rivi.
  - **Piirretyt kuvat (KEN-20, PDF-15):** SVG (`.pv-figure`, 130 px leveä, ääriviiva harmaana ja käyttäjän viivat tekstin värillä) lohkon tekstin alla. Sama data piirretään PDF:ään vektoreina.
  - **Puuttuvat lohkot eivät tulostu.** Ohitetut tulostuvat skip-tekstillä. Piilotetut lohkot ja osiot eivät tulostu.

### 6. Dialogit
Kaikissa: `.dialog`, max-width 520px, radius-lg, shadow-lg, taustan napautus tai Esc sulkee.
- **Kertomuksen tiedot** (yläpalkin "Muokkaa"):
  - Tunniste (+ hetu-varoitus + yksityisyysohje)
  - Ryhmä tai kurssi, Sairaala/organisaatio ja Yksikkö/osasto (kaikki valinnaisia)
  - Pelkkänä tietona: kertomustyyppi (pohja + versio), tiedostonimi, kandidaatti ("muuta asetuksissa"-linkki)
  - Peru / Tallenna. Tallennus päivittää tunnisteen myös listaan.
  - Nämä tiedot ovat vain tässä ja PDF:n ylätunnisteessa. Ne tallentuvat kertomukselle (`group`, `organisation`, `unit`), eivät vastauksiksi (KOT-10).
- **Merkitse valmiiksi:** jos lohkoja puuttuu, teksti "N lohkoa on vielä käsittelemättä…" ja klikattava lista (osio | lohko), josta pääsee lohkoon. Jatka täyttöä / Merkitse valmiiksi.
- **Poista kertomus?:** "…poistetaan pysyvästi tältä laitteelta. Toimintoa ei voi perua." Peru / Poista.
- **Tuo kertomus:** vientitiedosto validoidaan `export.schema.json`-skeemalla (tiedosto sisältää yhden tai useamman kertomuksen `record.schema.json`-muodossa). Jos nimi on jo käytössä: Peru / Tuo kopiona / Korvaa.
- **Asetukset:**
  - nimi (PDF-ylätunnisteeseen)
  - automaattipoisto valmiille (Ei koskaan / 30 / 90 / 180 pv)
  - tallennustilan tila ja "Poista kaikki tiedot"

### Toast
Vasen alakulma, tausta neutral-900, teksti valkoinen, radius-md, shadow-lg. Näkyy 3,2 s, Kumoa-toastit 6 s. Valinnainen "Kumoa" (accent-400, 800).

---

## Pohjamoottori (tärkein logiikka)
Toteutus on tiedostoissa `src/engine/`. Sitova kuvaus on määrittelyn luvuissa 4–8 ja tiedostossa `docs/tietomalli.md`.

**1. Kokoaminen**
- Kertomustyyppi (`template.schema.json`) listaa `sections: [{use:'id@major', as, title?, params?, hideable?}]` ja sisällysluettelon ryhmät `groups: [{title, sections:[as]}]` (POH-19).
- Komponentit (`component.schema.json`) voivat sisältää `blocks` ja `sections` (alikomponentit, rekursiivisesti).
- Polku muodostuu `as`-nimistä, esim. `anamneesi.esitiedot`. Lohkon avain on `polku.lohkonId`.
- Statusosio tunnistetaan komponentin ominaisuudesta `layout: "status"`, ei polusta (POH-20). Prototyypin `path.startsWith('nykytila.')` korvataan tällä.
- Prototyypissä kertomustyyppi on kovakoodattu (`TPL`). Toteutuksessa pohjat, komponentit ja laskurit ladataan `index.json`-luettelon kautta (POH-01–03), ei suoraan tiedostonimellä. Prototyypin `TPL.groups` vastaa pohjan `groups`-ominaisuutta, ja `TPL.titles` vastaa käyttökerran `title`-ominaisuutta.

**2. Lausepohjat** (`block.template`, `group.itemTemplate`, GEN-01–05)
- `{kenttä}` lisää arvon. Valinnoissa käytetään `text`-arvoa tai labelia, monivalinnoissa ne yhdistetään "a, b ja c".
- Modifierit:
  - `|part`: vaihtoehdon `forms.part`
  - `|yksikkö`: liittää yksikön
  - `|luku:yks:mon`: valitsee yksikkö- tai monikkomuodon luvun mukaan
  - `|ja` / `|eikä`: liitossana
- `{kyllä}`, `{ei}` ja `{ohitetut}` listaavat yes_no-kentät (`forms.part`), esim. "Ei kuumetta eikä yskää.". `{normaalit}` ja `{poikkeavat}` listaavat alalöydökset.
- `{params.x}` ja `{potilas.ika}`.
- `[ … ]` on valinnainen osa: se poistetaan, jos jokin sen paikkamerkeistä on tyhjä.
- `output.variants` valitsee lausepohjan ehdon mukaan (GEN-02).
- Siivous: tyhjät välit ja ", ." pois, tuplapisteet pois, virkkeen alkukirjain isoksi.

**3. Ehdot** (`showIf`, säännöt; KEN-15–16)
- `field`, `context`, `block` + `equals`, `includes`, `gt`, `lt`, `empty`, `state`; `all` / `any` / `not`; `columnsEqual`.
- Prototyypistä puuttuu `columnsEqual`.

**4. Säännöt** (KEN-17)
- `when` → `then`, jossa toimet `add` (komponentti), `addBlock`, `show`, `hide` ja `highlight`. Kaikki neljä toimea kuuluvat versioon 1.
- Toimet ovat voimassa niin kauan kuin ehto täyttyy. Säännön lisäämän tai piilottaman lohkon vastaukset säilyvät, ja käsin tehty valinta ohittaa säännön (`ruleOverrides`).
- Korostus näkyy sisällyksessä pisteenä ja osiossa tagina. Lisätystä tai korostetusta osiosta näytetään toast (NOP-12).
- Prototyyppi toteuttaa vain `highlight`-toimen.

**5. Lohkon tila** (KEN-11–14)
- Prototyypin `bstate` palauttaa yhden arvon kahdeksasta: `hidden`, `cond`, `static`, `skipped`, `normal`, `abnormal`, `filled` tai `missing`.
- Tallennuksessa tilaa vastaavat `state` (`missing`, `filled`, `skipped`) ja löydöslohkon `finding` (`normal`, `abnormal`).
- `hidden` tallentuu kenttään `hidden: true`. `cond` ja `static` lasketaan ajossa, eikä niitä tallenneta.

**6. Tekstin rakenne** (GEN-06–09)
- Teksti on `oma alku + muodostettu + oma loppu`. Kun käyttäjä muokkaa tekstiä ja muodostettu osa löytyy muokatusta tekstistä sellaisenaan, sen edellä oleva osa tallennetaan omaksi aluksi ja jäljessä oleva omaksi lopuksi, ja muodostettu osa päivittyy jatkossa.
- Muuten tila on *muokattu*. Kun muodostettu teksti myöhemmin muuttuu, tila on *vanhentunut*.
- Löydös ilman alalöydöksiä:
  - muokattu teksti = normaaliteksti → `normal`
  - muu teksti → `abnormal`
  - tyhjä → käsittelemätön
- Ohitettu: oletuksena `skipText` tai "Label: ei tutkittu."; käsin muokattu ohitusteksti tallentuu erikseen. Ohituksen peruminen palauttaa aiemman tilan.

**7. Tallennus**
- Autosave joka muutoksesta (debounce noin 700 ms; tilateksti "Tallennetaan…" → "Tallennettu"; TAL-01).
- Kertomus tallennetaan `record.schema.json`-muodossa. Vienti ja tuonti noudattavat `export.schema.json`-skeemaa.

## Tallennusmuoto
Kertomus tallennetaan `record.schema.json`-muodossa (kenttä kentältä `docs/tietomalli.md`). Vastaukset ovat avaimella `answers["lohko.kenttä"]`, lohkon tila ja löydös kentissä `blocks[polku].state` ja `finding`, teksti kentissä `text.prefix`, `text.edited`, `text.textState` ja `text.generated`, ja ylätunnisteen ryhmä, organisaatio ja yksikkö kentissä `group`, `organisation` ja `unit`.

Tallennettuun kertomukseen kuuluu myös kopio kootusta pohjasta (`resolvedTemplate`), jotta kertomus aukeaa samanlaisena, vaikka pohja muuttuisi (MAL-02).

UI-tila (ei tallenneta): nykyinen osio, auki oleva paneeli tai editori, avoin valikko, dialogi ja toast.

## Responsiivisuus
| Raja | Muutos |
|---|---|
| <760px | Mobiili: yksi sarake, osiovalitsin, bottom sheet, 44px kosketusalueet, ikonipainikkeet ilman tekstiä yläpalkissa |
| 760–1100px | Sisällys + dokumentti; kyselyn ollessa auki sisällys piiloon ja lohkorivit kapeaan asetteluun |
| ≥1100px | Kolme saraketta paneelin kanssa, painikkeiden tekstit näkyvissä |

## Pikanäppäimet
- **Esc** sulkee kerroksittain: dialogi → editori → paneeli → valikot.
- **Ctrl/Cmd+Enter** tallentaa tekstieditorissa.
- Lisäksi NOP-13: Tab siirtää valinnan seuraavaan lohkoon tai kenttään, Enter aloittaa tekstin muokkauksen, pikanäppäin avaa lohkon kyselyn, ja kyselyssä numeronäppäimet valitsevat vaihtoehdon.

## Tiedostot
- `docs/vaatimusmaarittely.md`: vaatimusmäärittely (vienti Claude Docsista; alkuperäinen on Claude Docsissa).
- `docs/tietomalli.md`: JSON-tietomalli kenttä kentältä ja kokoajan tarkistukset.
- `docs/skeemat.md`: skeemojen ja validaattorin ohje.

## Aloitus Claude Codella
Ohjeet ja työjärjestys ovat repositorion juuren tiedostossa `CLAUDE.md`. Avaa repositorio Claude Codessa ja pyydä: "Lue CLAUDE.md ja docs/vaatimusseuranta.md." Työjärjestyksen vaiheet 1–6 on tehty.
