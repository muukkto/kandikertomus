# JSON-tietomalli

Tämä välilehti kuvaa sovelluksen JSON-tiedostojen ja kertomuksen tietomallin kenttä kentältä. JSON Schema -tiedostot (POH-16) kirjoitetaan tämän kuvauksen mukaan, ja vaatimukset ovat päävälilehdellä.

Skeemat ovat JSON Schema 2020-12 -muodossa kansiossa `schema/`: `common`, `index`, `template`, `component`, `calculator`, `source`, `theme`, `record` ja `export` (kukin päätteellä `.schema.json`). Skripti `tools/validate.js` tarkistaa tiedostot niitä vasten.

## Yleiskuva

```mermaid
flowchart LR
  index["index.json<br/>luettelo"] --> template["Pohja<br/>template"]
  index --> component["Komponentti<br/>component"]
  index --> calculator["Laskuri<br/>calculator"]
  index --> source["Vaihtoehtolähde<br/>source"]
  index --> theme["Teema<br/>theme"]
  index --> interview["Haastattelu<br/>interview"]
  template -- "interview: id@major" --> interview
  template -- "use: id@major" --> component
  component -- "sections / use" --> component
  component -- "kenttä: calculator" --> calculator
  component -- "kenttä: optionsSource" --> source
  template --> resolved["Koottu pohja<br/>ResolvedTemplate"]
  component --> resolved
  resolved -- kopio --> record["Kertomus<br/>record"]
  record --> export["Vientitiedosto<br/>export"]
```
*JSON-tiedostot ja kertomus · 10 tietorakennetta*

Pohja viittaa komponentteihin, ja kyselyn kentät viittaavat laskureihin ja vaihtoehtolähteisiin. Sovellus kokoaa niistä laitteella kootun pohjan, ja kertomus tallentaa siitä kopion. Siksi kertomus aukeaa samanlaisena, vaikka palvelimen tiedostot muuttuisivat.

## Yleiset tietotyypit

Kaikki tiedostot ovat UTF-8-koodattua JSONia. Ominaisuuksien nimet ovat englanniksi (camelCase), ja käyttäjälle näkyvät tekstit ovat suomeksi. Alla määritellyt tyypit toistuvat kaikissa skeemoissa.

| Tyyppi           | Muoto                                                                      | Esimerkki                                             | Käyttö                                                                                                |
|------------------|----------------------------------------------------------------------------|-------------------------------------------------------|-------------------------------------------------------------------------------------------------------|
| `FileId`         | Pienet kirjaimet, numerot, `.` ja `-`: `^[a-z0-9]+([.-][a-z0-9]+)*$`       | `status.app-nervosum`                                 | Tiedoston `id`                                                                                        |
| `LocalId`        | Pienet kirjaimet, numerot ja `_`, ei pisteitä: `^[a-z][a-z0-9_]*$`         | `refleksit`, `sydan_laaja`                            | Käyttökertojen, lohkojen, kenttien, rivien ja sarakkeiden tunnisteet                                  |
| `SemVer`         | `MAJOR.MINOR.PATCH`                                                        | `1.2.0`                                               | Tiedoston `version`                                                                                   |
| `Ref`            | `FileId@MAJOR`                                                             | `status.app-nervosum@1`, `bmi@1`                      | Viittaus komponenttiin, laskuriin tai lähteeseen; käyttää saman pääversion uusinta tiedostoa (POH-14) |
| `Path`           | `LocalId`-osat pisteillä erotettuina, toistuvan ryhmän kohde hakasulkeissa | `nykytila.nervosum.refleksit`, `oire[2].kesto`        | Viittaus osioon, lohkoon tai kenttään (ryhmän kohde indeksillä alkaen nollasta; `oire[].nimi` on kaikkien kohteiden arvot taulukkona)                                                                 |
| `ContextName`    | `nimiavaruus.nimi`                                                         | `potilas.sukupuoli`                                   | Kontekstiarvo                                                                                         |
| `TemplateString` | Merkkijono, jossa on luvun 7 paikkamerkkejä                                | `[{kyllä|part|ja}.]`                                  | Lausepohjat ja tulosteet                                                                              |
| `Binding`        | `{ "live": Path }` tai `{ "copy": Path }`                                  | `{ "copy": "anamneesi.esitiedot.laakitys.taulukko" }` | Arvo toisesta kentästä (KEN-18)                                                                       |
| `Condition`      | Ks. osio Ehdot ja säännöt                                                  | `{ "field": "syke", "gt": 100 }`                      | `showIf`, `when`                                                                                      |

**Polkujen tulkinta**

- Pohjassa polku alkaa pohjan juuresta, esim. `nykytila.nervosum.refleksit`.

- Komponentissa polku alkaa komponentin juuresta. Komponentti ei siis tiedä, millä nimellä se on pohjassa käytössä.

- Lohkon sisällä (lausepohja, laskurin syötteet) pelkkä nimi viittaa lohkon omaan kyselyyn, esim. `pituus`.

- Taulukon sarakkeeseen viitataan muodossa `taulukko.oikea` ja soluun muodossa `taulukko.biceps.oikea`.

## Luettelotiedosto (`index.json`)

Luettelo kertoo, mitä tiedostoja palvelimella on. Sovellus vertaa sitä laitteelle tallennettuun luetteloon ja hakee tiedostot, joiden tiiviste on muuttunut (POH-03). Samasta tiedostosta voi olla luettelossa useita versioita, jotta vanha pääversio ratkeaa vielä uuden rinnalla.

| Ominaisuus      | Tyyppi               | Pakollinen | Kuvaus                                           |
|-----------------|----------------------|------------|--------------------------------------------------|
| `schemaVersion` | integer              | kyllä      | Luettelon muodon versio, nyt 1                   |
| `generated`     | string (ISO 8601)    | kyllä      | Luettelon luontiaika                             |
| `minAppVersion` | SemVer               | ei         | Vanhin sovellusversio, joka osaa lukea tiedostot |
| `files`         | array of `FileEntry` | kyllä      | Palvelimen tiedostot                             |

**`FileEntry`**

| Ominaisuus    | Tyyppi                                                         | Pakollinen     | Kuvaus                                                                        |
|---------------|----------------------------------------------------------------|----------------|-------------------------------------------------------------------------------|
| `kind`        | enum: `template`, `component`, `calculator`, `source`, `theme`, `interview` | kyllä          | Tiedoston laji                                                                |
| `id`          | FileId                                                         | kyllä          | Tiedoston tunniste                                                            |
| `version`     | SemVer                                                         | kyllä          | Tiedoston versio                                                              |
| `path`        | string                                                         | kyllä          | Polku suhteessa luetteloon, esim. `components/status.app-nervosum-1.0.0.json` |
| `sha256`      | string                                                         | kyllä          | Sisällön tiiviste                                                             |
| `title`       | string                                                         | pohjilla kyllä | Nimi kertomustyypin valintalistassa (KOT-07)                                  |
| `description` | string                                                         | ei             | Lyhyt kuvaus valintalistaan                                                   |

## Pohja (`template.schema.json`)

Pohja on lista osioita, joista kukin on joko komponentin käyttökerta tai pohjan oma osio. Lisäksi pohja määrittelee kontekstin, säännöt ja sisällysluettelon ryhmät.

| Ominaisuus      | Tyyppi                         | Pakollinen | Kuvaus                                                                             |
|-----------------|--------------------------------|------------|------------------------------------------------------------------------------------|
| `$schema`       | string                         | ei         | Skeeman polku editoria varten (POH-16)                                             |
| `schemaVersion` | integer                        | kyllä      | Skeeman versio, nyt 1                                                              |
| `id`            | FileId                         | kyllä      | Pohjan tunniste                                                                    |
| `version`       | SemVer                         | kyllä      | Pohjan versio                                                                      |
| `title`         | string                         | kyllä      | Kertomustyypin nimi, esim. "Yleiskertomus"                                         |
| `description`   | string                         | ei         | Lyhyt kuvaus                                                                       |
| `locale`        | string                         | ei         | Kieli, oletus `fi`                                                                 |
| `startSection`  | Path                           | ei         | Täytön aloitusosio (POH-11)                                                        |
| `interview`     | Ref                            | ei         | Haastattelunäkymän järjestys, esim. `haastattelu.yleiskertomus@1` (POH-21, NOP-16)  |
| `skipLabel`     | string                         | ei         | Ohitetun tilan oletusnimi, jos komponentti ei määritä omaansa                      |
| `context`       | object: ContextName → Path     | ei         | Kontekstiarvot ja kentät, joista ne tulevat (POH-12)                               |
| `sections`      | array of `SectionEntry`        | kyllä      | Osiot järjestyksessä                                                               |
| `groups`        | array of `{ title, sections }` | ei         | Sisällysluettelon ryhmät; `sections` luettelee ylimmän tason käyttökerrat (POH-19) |
| `rules`         | array of `Rule`                | ei         | Säännöt (KEN-17)                                                                   |
| `pdf`           | object: `pageSize`, `margins`  | ei         | Sivukoko ja marginaalit; muu ulkoasu tulee teemasta (PDF-12)                       |

**`SectionEntry`: komponentin käyttökerta**

| Ominaisuus | Tyyppi                 | Pakollinen | Kuvaus                                                                                                     |
|------------|------------------------|------------|------------------------------------------------------------------------------------------------------------|
| `use`      | Ref                    | kyllä      | Käytettävä komponentti                                                                                     |
| `as`       | LocalId                | kyllä      | Käyttökerran nimi, yksikäsitteinen samalla tasolla (POH-06)                                                |
| `title`    | string                 | ei         | Otsikko sisällysluettelossa ja editorissa; PDF:n pääotsikkona käytetään komponentin omaa otsikkoa (POH-19) |
| `params`   | object                 | ei         | Arvot komponentin `params`-määrittelyn mukaan                                                              |
| `omit`     | array of Path          | ei         | Poistettavat lohkot tai kentät käyttökerran sisällä                                                        |
| `add`      | array of `AddEntry`    | ei         | Lisättävät lohkot, kentät tai komponentit                                                                  |
| `fields`   | object: Path → `Patch` | ei         | Lohkojen ja kenttien muutokset                                                                             |
| `showIf`   | Condition              | ei         | Näkyvyysehto                                                                                               |
| `hideable` | boolean                | ei         | Saako osion piilottaa käsin, oletus `true`                                                                 |
| `variant`  | LocalId                | ei         | Oletusvariantti tässä käyttökerrassa (ohittaa komponentin `defaultVariant`-arvon)                          |
| `pdf`      | `SectionPdf`           | ei         | Osion tulostusasetukset                                                                                    |

**`SectionEntry`: pohjan oma osio**

| Ominaisuus                               | Tyyppi                  | Pakollinen              | Kuvaus             |
|------------------------------------------|-------------------------|-------------------------|--------------------|
| `as`                                     | LocalId                 | kyllä                   | Osion nimi polussa |
| `title`                                  | string                  | kyllä                   | Osion otsikko      |
| `blocks`                                 | array of `Block`        | `blocks` tai `sections` | Osion lohkot       |
| `sections`                               | array of `SectionEntry` | `blocks` tai `sections` | Alaosiot           |
| `skipLabel`, `showIf`, `hideable`, `pdf` | kuten yllä              | ei                      |                    |

**Apurakenteet**

- **`AddEntry`**: tasan yksi paikka (`after` tai `before`, Path) ja tasan yksi lisättävä: `block` (Block), `field` (Field, lisätään sen lohkon kyselyyn, jossa paikka on) tai `use` ja `as` (komponentti).

- **`Patch`**: kohteen ominaisuudet uusine arvoineen. Yksittäinen arvo korvaa vanhan. Listaa muutetaan aina avaimella `{ "replace": […] }`, `{ "append": […] }` tai `{ "remove": [tunnisteet] }` (POH-09), eikä pelkkää listaa hyväksytä.

  Yhdistämissäännöt: tavallinen arvo korvaa vanhan, ja `null` poistaa ominaisuuden. Oliot `finding`, `output`, `pdf`, `ui` ja `forms` yhdistyvät syvästi, joten patchissa mainitut avaimet muuttuvat ja muut säilyvät (esim. `{ "finding": { "normalText": "…" } }` jättää alalöydökset ennalleen). Muut oliot (`from`, `showIf`, `target`, `normalAnswers`) korvataan kokonaan. Ominaisuuksia `id`, `type`, `as` ja `use` ei voi muuttaa (POH-14).

- **`SectionPdf`**: `pageBreakBefore` (boolean), `order` (integer, PDF-järjestys, jos se poikkeaa lomakkeesta), `style` (`labelColumn` oletuksena, `twoColumn`, `table` tai `prose`) ja `heading` (PDF-otsikko, jos se poikkeaa osion otsikosta). Tyylit: `prose` tulostaa lohkojen tekstit yhtenä kappaleena otsikko lihavoituna tekstin edessä (PDF-16), `labelColumn` tulostaa lohkon otsikon vasemmalle ja sisällön oikealle (PDF-09), `twoColumn` asettaa lohkot kahteen palstaan otsikko sisällön yläpuolella; lohkon `pdf.column` valitsee palstan tai koko rivin, ja ilman sitä leveä lohko vie koko rivin ja kapea menee kevyemmälle palstalle (PDF-17) ja `table` tulostaa osion lohkot ohuilla viivoilla ruudutettuna otsikko–sisältö-taulukkona. Alaosiot perivät tyylin ylemmältä tasolta. `order` järjestää vain ylimmän tason osiot.

## Komponentti (`component.schema.json`)

Komponentti on uudelleenkäytettävä osio. Siinä on lohkoja, alikomponentteja tai molempia, jolloin lohkot tulevat ennen alikomponentteja (esim. Nykytilan tutkimusajankohta ennen statusosioita).

| Ominaisuus                 | Tyyppi                    | Pakollinen              | Kuvaus                                                             |
|----------------------------|---------------------------|-------------------------|--------------------------------------------------------------------|
| `$schema`, `schemaVersion` | string, integer           | `schemaVersion` kyllä   | Kuten pohjassa                                                     |
| `id`                       | FileId                    | kyllä                   | Komponentin tunniste                                               |
| `version`                  | SemVer                    | kyllä                   | Komponentin versio                                                 |
| `title`                    | string                    | kyllä                   | Osion otsikko lomakkeella ja PDF:ssä                               |
| `description`              | string                    | ei                      | Kuvaus, joka näkyy osion otsikon alla                              |
| `requires`                 | array of ContextName      | ei                      | Tarvittava konteksti (POH-13)                                      |
| `params`                   | object: nimi → `ParamDef` | ei                      | Komponentin asetukset                                              |
| `skipLabel`                | string                    | ei                      | Ohitetun tilan nimi, esim. "Ei tutkittu" tai "Ei kysytty" (KEN-11) |
| `layout`                   | enum: `default`, `status` | ei                      | `status` ottaa käyttöön tiiviin tilan ja joukkomerkinnät (POH-20)  |
| `variants`                 | array of `Variant`        | ei                      | Osion laajuudet (vähintään kaksi), esim. suppea ja laaja (KEN-19)  |
| `defaultVariant`           | LocalId                   | ei                      | Oletusvariantti; ilman tätä ensimmäinen                            |
| `blocks`                   | array of `Block`          | `blocks` tai `sections` | Komponentin lohkot                                                 |
| `sections`                 | array of `SectionEntry`   | `blocks` tai `sections` | Alikomponentit tai omat alaosiot (POH-07)                          |
| `showIf`                   | Condition                 | ei                      | Näkyvyysehto                                                       |
| `hideable`                 | boolean                   | ei                      | Saako osion piilottaa käsin, oletus `true`                         |
| `pdf`                      | `SectionPdf`              | ei                      | Oletustulostus                                                     |

**`Variant`**: `id` (LocalId) ja `label`. Osion variantti on laajuus, jonka käyttäjä tai sääntö valitsee. `variants`-merkintä lohkolla, kyselyn kentällä (`Field.variants`) tai alalöydöksellä rajaa kohteen näkyviin vain annetuissa varianteissa, ja ehto `{ "variant": … }` valitsee lausepohjan tai näkyvyyden variantin mukaan. Muiden varianttien lohkot ovat piilossa syystä `variant`: ne eivät ole puuttuvia, eivät tulostu eivätkä näy listoissa, mutta vastaukset säilyvät. Valinta tallentuu kertomukseen (`sections[polku].variant`), ja koottu pohja sisältää kaikkien varianttien sisällön.

**`ParamDef`**: `type` (`string`, `number` tai `boolean`), `default` ja `description`. Parametriin viitataan teksteissä muodossa `{params.nimi}`, esim. ylätunnisteen yksikön nimi.

## Tekstilohko (`Block`)

Lohko on otsikko ja leipäteksti sekä niihin liittyvä kysely. Kun lohkolla on `finding`, siitä tulee löydöslohko, jossa on normaali- ja poikkeava-painikkeet.

| Ominaisuus  | Tyyppi                    | Pakollinen | Kuvaus                                                                                        |
|-------------|---------------------------|------------|-----------------------------------------------------------------------------------------------|
| `id`        | LocalId                   | kyllä      | Lohkon tunniste                                                                               |
| `label`     | string                    | kyllä      | Otsikko lomakkeella ja PDF:ssä                                                                |
| `pdfLabel`  | string                    | ei         | Lyhyempi PDF-otsikko (PDF-14). Tyhjä merkkijono jättää otsikon pois (`prose`)                                                                 |
| `hint`      | string                    | ei         | Ohjeteksti, joka ei tulostu                                                                   |
| `query`     | array of `Field`          | ei         | Lohkon kysely                                                                                 |
| `template`  | TemplateString            | ei         | Lausepohja; ilman sitä vaihtoehtojen tekstit tulevat peräkkäin                                |
| `output`    | `Output`                  | ei         | Esitystapa ja ehdolliset lausepohjat                                                          |
| `snippets`  | array of string           | ei         | Pikalauseet                                                                                   |
| `finding`   | `Finding`                 | ei         | Löydöslohkon asetukset (KEN-13)                                                               |
| `skipLabel` | string                    | ei         | Ohittaa komponentin `skipLabel`-arvon                                                         |
| `skipText`  | TemplateString            | ei         | Ohitetun lohkon tulosteteksti, esim. "Per rectum ei tutkittu." Oletus `{label}: {skipLabel}.` |
| `showIf`    | Condition                 | ei         | Näkyvyysehto                                                                                  |
| `hideable`  | boolean                   | ei         | Saako lohkon piilottaa käsin, oletus `true`                                                   |
| `variants`  | array of LocalId          | ei         | Variantit, joissa lohko näkyy; ilman tätä kaikissa (KEN-19)                                   |
| `pdf`       | object: `joinWith` (Path), `column` (`left`, `right` tai `full`) | ei | `joinWith` tulostaa lohkon toisen lohkon otsikon alle (PDF-06). `column` sijoittaa lohkon kaksisarakkeisessa tulostuksessa vasemmalle tai oikealle palstalle tai koko riville (PDF-17) |

**`Output`**

| Ominaisuus | Tyyppi                                  | Pakollinen | Kuvaus                                                                               |
|------------|-----------------------------------------|------------|--------------------------------------------------------------------------------------|
| `style`    | enum: `text`, `table`, `value`          | ei         | Esitystapa, oletus `text`                                                            |
| `variants` | array of `{ when?, template?, style? }` | ei         | Ensimmäinen, jonka ehto täyttyy, valitaan. Viimeinen ilman ehtoa on oletus (GEN-02). |

**`Finding`**

| Ominaisuus      | Tyyppi                | Pakollinen                                | Kuvaus                                                                                               |
|-----------------|-----------------------|-------------------------------------------|------------------------------------------------------------------------------------------------------|
| `normalText`    | string                | kyllä, ellei lohkolla ole `normalAnswers` | Teksti, kun lohko on normaali. Alalöydöslohkossa käytetään, kun kaikki alalöydökset ovat normaaleja. |
| `subfindings`   | array of `Subfinding` | ei                                        | Alalöydökset                                                                                         |
| `normalAnswers` | object: Path → arvo   | ei                                        | Kyselyn vastaukset, jotka normaalimerkintä asettaa, esim. refleksitaulukko                           |

**`Subfinding`**: `id` (LocalId), `label`, `normalText` (pakollinen), `snippets` ja `hint`. Kertomukseen tallennetaan kunkin alalöydöksen tila (`normal` tai `abnormal`) ja poikkeava teksti.

## Kyselyn kentät (`Field`)

Kaikilla kentillä on samat yhteiset ominaisuudet, ja `type` määrää, mitkä lisäominaisuudet ovat käytössä. Taulukon viimeinen sarake kertoo, missä muodossa vastaus tallentuu kertomukseen.

**Yhteiset ominaisuudet**

| Ominaisuus | Tyyppi                                                                                           | Pakollinen                                                 | Kuvaus                                                                        |
|------------|--------------------------------------------------------------------------------------------------|------------------------------------------------------------|-------------------------------------------------------------------------------|
| `id`       | LocalId                                                                                          | kyllä                                                      | Kentän tunniste lohkon sisällä                                                |
| `type`     | enum: `text`, `choice`, `number`, `yes_no`, `datetime`, `table`, `calculator`, `group`, `static`, `figure` | kyllä                                                      | Kentän tyyppi                                                                 |
| `label`    | string                                                                                           | ei; oletus on lohkon otsikko, kun kyselyssä on yksi kenttä | Kysymys kyselyssä                                                             |
| `hint`     | string                                                                                           | ei                                                         | Ohjeteksti                                                                    |
| `showIf`   | Condition                                                                                        | ei                                                         | Näkyvyysehto                                                                  |
| `from`     | Binding                                                                                          | ei                                                         | Arvo toisesta kentästä: `live` seuraa lähdettä, `copy` kopioi kerran (KEN-18) |
| `ui`       | object: `widget` ja tyyppikohtaiset vihjeet                                                      | ei                                                         | Esitystapa, esim. `buttons`, `select`, `search`, `textarea`                   |

**Tyyppikohtaiset ominaisuudet**

| Tyyppi       | Lisäominaisuudet                                                                                                                                            | Vastaus kertomuksessa                                                    |
|--------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------|
| `text`       | `snippets`, `multiline` (oletus `false`), `maxLength`                                                                                                       | string                                                                   |
| `choice`     | `options` (array of `Option`) tai `optionsSource` (Ref), `multiple` (oletus `false`), `allowOther` (oletus `false`)                                         | `value` tai lista arvoja; lähteestä `{ code, label }`; käsin kirjoitettu vaihtoehto tallentuu tekstinä |
| `number`     | `unit`, `range` (\[min, max\]), `decimals` (oletus 0), `pair` (numeropari, esim. 120/80; `range` on silloin kaksi väliä)                                    | number tai \[number, number\]                                            |
| `yes_no`     | `forms` (muodon nimi → teksti), `textYes`, `textNo`, `detail` (saman lohkon tekstikentän tunniste: tarkenne kyllä-vastauksen perään)                                                                                                         | `"yes"`, `"no"` tai `"skipped"`                                          |
| `datetime`   | `precision` (`date` tai `minute`, oletus `minute`), `defaultNow` (oletus `false`)                                                                           | ISO 8601 -merkkijono                                                     |
| `table`      | `columns` (array of `Column`), `columnGroups` (array of `{ label, columns }`), `rows` (array of `Row`) tai `repeat: true`, `suggestions` (array of `Row`) ja `lookup` (`{ source, label?, fill }`, vain toistuvalle) | Kiinteät rivit: rivin id → sarakkeen id → arvo. Toistuvat: lista rivejä. |
| `calculator` | `calculator` (Ref), `inputs` (syötteen id → Binding), `target` (`Target`), `output` (laskurin oletusmuodon ohitus)                                          | `{ inputs? }`: käsin annetut syötteet (syötteen id → arvo; `live`-viittauksella tulevia ei tallenneta). Tulos ja tulkinta lasketaan aina uudelleen                   |
| `group`      | `fields` (array of `Field`), `repeat` (oletus `false`), `addLabel`, `minItems`, `maxItems`, `template`, `itemTemplate`                                      | Objekti, toistuvana lista objekteja                                      |
| `figure`     | `figure` (`thorax` tai `abdomen`, pakollinen). Vastaus on lista viivoja: viiva on pisteparien lista `[x0, y0, x1, y1, …]` kuvan koordinaatistossa (rintakehä 100 × 120, vatsa 100 × 100); yhden pisteen viiva on piste (KEN-20) | Piirtoalue |
| `static`     | `content` (`text`, `blank` tai `checkboxes`), `text`, `height` (pt), `options` (ruutujen nimet)                                                             | Ei vastausta                                                             |

**Apurakenteet**

- **`Option`**: `value` (string, yksikäsitteinen kentässä), `label`, `text` (lauseessa käytettävä teksti, oletus `label`), `forms` (muodon nimi → teksti) ja `tags` (tunnisteet, joihin ehto `tag` viittaa, esim. oiretyyppi `kipu`). Lyhyt muoto on pelkkä merkkijono, jolloin arvo, nimi ja teksti ovat samat, esim. `"++"`.

- **`Column`**: `id`, `label`, `answer` (`text`, `choice`, `number` tai `yes_no`) ja vastaustyypin ominaisuudet, esim. `options`, `unit` ja `range`.

- **`Row`**: `id`, `label`, `options` (korvaa choice-sarakkeiden vaihtoehdot tällä rivillä, esim. Babinski) ja `cells` (sarakkeen id → `Cell`).

- **`Cell`**: solun asetukset. Sallitut avaimet ovat seuraavat, eikä muita hyväksytä:

  - `disabled: true` – solu ei sovellu tälle riville, esim. A. radialiksen suhina. Solua ei voi täyttää, sitä ei lasketa puuttuvaksi, se ei näy kyselypaneelissa, ja PDF:ään siihen tulostuu viiva (—). Avain ei yhdisty muihin avaimiin.

  - `default` – oletusarvo, joka asetetaan, kun rivi luodaan, esim. laboratorioehdotuksen yksikkö `g/l`. Arvo tallentuu vastaukseksi ja on muokattavissa. Pelkillä oletusarvoilla täytetty rivi ei tee lohkosta täytettyä. Oletusarvoja kannattaa käyttää vain kuvaaviin sarakkeisiin, kuten yksikköön tai viitearvoon, ei löydöksiin.

  - `options`, `optionsSource`, `unit`, `range` ja `decimals` – korvaavat sarakkeen ominaisuudet tällä rivillä.

- **`Target`**: `block` (Path, oletus oma lohko), `mode` (`self`, `prepend`, `append` tai `cell`) ja `cell` (`{ row, column }`, kun `mode` on `cell`) (LAS-08).

## Ehdot ja säännöt

**`Condition`.** Ehdossa on tasan yksi kohde ja yksi vertailu, tai se yhdistää muita ehtoja. Ehdot ovat dataa, eikä niissä suoriteta koodia (KEN-16).

| Avain          | Rooli      | Arvo                                                       | Merkitys                                                      |
|----------------|------------|------------------------------------------------------------|---------------------------------------------------------------|
| `field`        | kohde      | Path                                                       | Kentän vastaus                                                |
| `context`      | kohde      | ContextName                                                | Kontekstiarvo                                                 |
| `block`        | kohde      | Path                                                       | Lohkon tila; käytetään `state`-vertailun kanssa               |
| `equals`       | vertailu   | arvo                                                       | Yhtä suuri                                                    |
| `includes`     | vertailu   | arvo                                                       | Monivalinta sisältää arvon                                    |
| `tag`          | vertailu   | tunniste                                                   | Kentän (`field`) valitulla vaihtoehdolla on tunniste (`tags`) |
| `gt`, `lt`     | vertailu   | number                                                     | Suurempi tai pienempi kuin                                    |
| `empty`        | vertailu   | boolean                                                    | `true`: vastaus puuttuu, `false`: vastaus on annettu          |
| `state`        | vertailu   | enum: `missing`, `filled`, `normal`, `abnormal`, `skipped` | Lohkon tila                                                   |
| `columnsEqual` | erillinen  | \[Path, Path\]                                             | Taulukon kahden sarakkeen arvot ovat jokaisella rivillä samat |
| `variant`      | erillinen  | LocalId tai array of LocalId                               | Lohkon osion aktiivinen variantti on jokin annetuista (vain lohkon, kentän tai alalöydöksen ehdossa) |
| `all`, `any`   | yhdistelmä | array of Condition                                         | Kaikki tai jokin täyttyy                                      |
| `not`          | yhdistelmä | Condition                                                  | Ehto ei täyty                                                 |

**`Rule`**

| Ominaisuus | Tyyppi            | Pakollinen | Kuvaus                                                   |
|------------|-------------------|------------|----------------------------------------------------------|
| `id`       | LocalId           | ei         | Säännön nimi kehitysnäkymää varten                       |
| `when`     | Condition         | kyllä      | Milloin sääntö on voimassa                               |
| `then`     | array of `Action` | kyllä      | Toimet, jotka ovat voimassa niin kauan kuin ehto täyttyy |

**Sääntöjen järjestys.** Kaikki voimassa olevat säännöt vaikuttavat yhtä aikaa. `add`, `addBlock` ja `highlight` yhdistyvät, joten järjestyksellä ei ole väliä. Jos säännöt asettavat saman yksiarvoisen asian eri tavoin (`variant` samalle osiolle tai `show` ja `hide` samalle kohteelle), **myöhempi sääntö voittaa**: kirjoita yleiset säännöt ensin ja poikkeukset perään. Käyttäjän oma valinta voittaa aina säännön.

**`Action`** on yksi seuraavista:

- `{ "add": Ref, "as": LocalId, "after" tai "before": Path }` lisää komponentin.

- `{ "addBlock": Block, "after" tai "before": Path }` lisää lohkon.

- `{ "show": [Path] }` ja `{ "hide": [Path] }` näyttävät tai piilottavat osioita ja lohkoja.

- `{ "highlight": [Path] }` merkitsee osiot suositelluiksi.

- `{ "variant": { "section": Path, "to": LocalId } }` valitsee osion variantin niin kauan kuin ehto täyttyy. Käyttäjän oma valinta voittaa säännön (KEN-19).

Kun ehto lakkaa täyttymästä, toimet perutaan. Säännön lisäämän lohkon vastaukset säilyvät, ja käsin tehty valinta ohittaa säännön (KEN-14).

## Laskuri (`calculator.schema.json`)

| Ominaisuus                 | Tyyppi                   | Pakollinen                | Kuvaus                                                                      |
|----------------------------|--------------------------|---------------------------|-----------------------------------------------------------------------------|
| `$schema`, `schemaVersion` | string, integer          | `schemaVersion` kyllä     | Kuten pohjassa                                                              |
| `id`, `version`            | FileId, SemVer           | kyllä                     | Tunniste ja versio                                                          |
| `title`                    | string                   | kyllä                     | Laskurin nimi, esim. "Painoindeksi"                                         |
| `method`                   | enum: `score`, `formula` | kyllä                     | Pisteytys tai kaava (LAS-01)                                                |
| `inputs`                   | array of `CalcInput`     | kyllä                     | Syötteet                                                                    |
| `formula`                  | string                   | kun `method` on `formula` | Lauseke rajatulla kielioppilla (LAS-03)                                     |
| `decimals`                 | integer                  | ei                        | Pyöristys, oletus 0                                                         |
| `unit`                     | string                   | ei                        | Tuloksen yksikkö, esim. `kg/m²`                                             |
| `thresholds`               | array of `Threshold`     | ei                        | Päätösrajat (LAS-04)                                                        |
| `output`                   | `{ mode, template? }`    | ei                        | `mode`: `value` (oletus), `valueWithInterpretation` tai `template` (LAS-05) |
| `reference`                | `{ title, url? }`        | ei                        | Lähdeviite                                                                  |

- **`CalcInput`**: `id` (LocalId), `label`, `type` (`number` tai `choice`), `unit`, `range`, `options` ja `optional` (oletus `false`). Pisteytyksessä vaihtoehto on `{ label, points, value? }`.

- **`Threshold`**: `min` (kuuluu väliin), `max` (ei kuulu väliin) ja `text`. Vähintään toinen rajoista on pakollinen.

## Vaihtoehtolähde (`source.schema.json`)

| Ominaisuus                       | Tyyppi                                           | Pakollinen | Kuvaus                                                                                     |
|----------------------------------|--------------------------------------------------|------------|--------------------------------------------------------------------------------------------|
| `schemaVersion`, `id`, `version` | integer, FileId, SemVer                          | kyllä      | Kuten muissa tiedostoissa                                                                  |
| `title`                          | string                                           | kyllä      | Esim. "ICD-10"                                                                             |
| `origin`                         | `{ name, oid?, url?, version?, retrieved }`      | kyllä      | Alkuperä ja latauspäivä, esim. THL:n Tautiluokitus ICD-10, OID 1.2.246.537.6.1 (KEN-10)    |
| `textTemplate`                   | TemplateString                                   | ei         | Miten valinta kirjoitetaan tekstiin, oletus `{label} ({code})`                             |
| `items`                          | array of `{ code, label, search?, deprecated?, data? }` | kyllä      | Kohteet; `search` sisältää lisähakusanoja, `deprecated` piilottaa poistuneen koodin hausta, `data` on merkkijonopareja taulukon `lookup.fill`-täyttöä varten |

Kertomukseen tallennetaan valitun kohteen `code` ja `label` valintahetkellä, joten teksti säilyy, vaikka lähde päivittyisi.

## Haastattelumääritys (`interview.schema.json`)

Haastattelunäkymän järjestys (NOP-16). Tiedostossa ei ole omaa sisältöä: se vain järjestää pohjan lohkot vaiheittain, esimerkiksi potilaan asennon mukaan. Pohja viittaa tiedostoon kentällä `interview`.

| Ominaisuus                       | Tyyppi                  | Pakollinen | Kuvaus                                                                                                       |
|----------------------------------|-------------------------|------------|--------------------------------------------------------------------------------------------------------------|
| `schemaVersion`, `id`, `version` | integer, FileId, SemVer | kyllä      | Kuten muissa tiedostoissa                                                                                    |
| `title`                          | string                  | kyllä      | Esim. "Haastattelu vuoteen vierellä"                                                                         |
| `description`                    | string                  | ei         | Lyhyt kuvaus                                                                                                 |
| `steps`                          | array of `Step`         | kyllä      | Vaiheet järjestyksessä; vaiheiden otsikot jakavat haastattelun vieritettävän listan                          |

**`Step`**

| Ominaisuus | Tyyppi          | Pakollinen | Kuvaus                                                                                                 |
|------------|-----------------|------------|--------------------------------------------------------------------------------------------------------|
| `id`       | LocalId         | kyllä      | Vaiheen tunniste, yksikäsitteinen tiedostossa                                                          |
| `title`    | string          | kyllä      | Vaiheen otsikko, esim. "Rintakehä ja sydän"                                                            |
| `hint`     | string          | ei         | Ohje vaiheen alussa, esim. potilaan asento                                                             |
| `blocks`   | array of Path   | kyllä      | Lohkojen polut kootussa pohjassa. Lohko voi olla vain yhdessä vaiheessa. Listaamattomat jäävät pois     |

Kokoaja tarkistaa polut tarkistuksilla 1 (viittaus), 3 (päällekkäisyys), 4 (olematon lohko) ja 5 (pohjan `omit` poistanut lohko). Koottu pohja sisältää määrityksen kopion kentässä `interview` (MAL-02), joten kertomus säilyy muuttumattomana, vaikka määritys päivittyisi.

## Teema (`theme.schema.json`)

Teema on yksi tiedosto (`theme.json`), ja kaikki pohjat käyttävät sitä (PDF-12).

| Ominaisuus                       | Tyyppi                                                     | Pakollinen | Kuvaus                                                     |
|----------------------------------|------------------------------------------------------------|------------|------------------------------------------------------------|
| `schemaVersion`, `id`, `version` | integer, FileId, SemVer                                    | kyllä      | `id` on `theme`                                            |
| `fonts`                          | `{ family, files: { regular, bold, italic, boldItalic } }` | kyllä      | Fonttiperhe ja polut fonttitiedostoihin                    |
| `sizes`                          | `{ body, label, heading, header }` (pt)                    | kyllä      | Esim. 10, 9, 12 ja 8                                       |
| `lineHeight`                     | number                                                     | kyllä      | Esim. 1,3                                                  |
| `labelColumnWidth`               | number (0–1)                                               | kyllä      | Otsikkosarakkeen osuus tekstialueesta, esim. 0,25 (PDF-09) |
| `colors`                         | `{ text, muted, rule }` (heksavärit)                       | kyllä      | Tekstin, toissijaisen tekstin ja viivojen värit            |
| `table`                          | `{ lineWidth, cellPadding }`                               | kyllä      | Taulukoiden viivat ja välit                                |
| `page`                           | `{ size, margins }`                                        | kyllä      | Oletussivukoko ja -marginaalit, jotka pohja voi muuttaa    |
| `header`, `footer`               | `{ left?, center?, right? }` (TemplateString)              | ei         | Ylä- ja alatunnisteen tekstit (PDF-08)                     |

Ylä- ja alatunnisteissa voi käyttää järjestelmän paikkamerkkejä: `{kertomus.nimi}`, `{kertomus.tunniste}`, `{kertomus.tyyppi}`, `{kertomus.ryhma}`, `{kertomus.organisaatio}`, `{kertomus.yksikko}`, `{asetukset.nimi}`, `{sivu}`, `{sivuja}` ja `{luotu}`.

## Kertomus ja vientitiedosto (`record.schema.json`, `export.schema.json`)

Kertomus tallentuu IndexedDB:hen, ja sama rakenne on vientitiedostossa. Kertomus sisältää kootun pohjan kopion, joten se ei tarvitse palvelimen tiedostoja auetakseen (MAL-02).

**`Record`**

| Ominaisuus               | Tyyppi                                              | Pakollinen | Kuvaus                                                    |
|--------------------------|-----------------------------------------------------|------------|-----------------------------------------------------------|
| `recordFormatVersion`    | integer                                             | kyllä      | Kertomuksen tallennusmuodon versio (OFF-03)               |
| `id`                     | string (UUID)                                       | kyllä      | Kertomuksen tunniste                                      |
| `name`                   | string                                              | kyllä      | Esim. `2026-11-05_1230_Yleiskertomus` (KOT-03)            |
| `tag`                    | string                                              | ei         | Käyttäjän lyhyt tunniste (KOT-04)                         |
| `group`                  | string                                              | ei         | Ryhmä tai kurssi (KOT-10, PDF-08)                         |
| `organisation`           | string                                              | ei         | Sairaala tai organisaatio (KOT-10, PDF-08)                |
| `unit`                   | string                                              | ei         | Yksikkö tai osasto (KOT-10, PDF-08)                       |
| `status`                 | enum: `draft`, `done`                               | kyllä      | Keskeneräinen tai valmis (MAL-04)                         |
| `createdAt`, `updatedAt` | string (ISO 8601)                                   | kyllä      | Aikaleimat                                                |
| `template`               | `{ id, version }`                                   | kyllä      | Käytetty pohja                                            |
| `resolvedTemplate`       | `ResolvedTemplate`                                  | kyllä      | Kopio kootusta pohjasta                                   |
| `answers`                | object: Path → vastaus                              | kyllä      | Vastaukset kenttien tyyppien mukaisessa muodossa (MAL-03) |
| `blocks`                 | object: Path → `BlockRecord`                        | kyllä      | Lohkojen tilat ja tekstit                                 |
| `sections`               | object: Path → `{ skipped?, skipReason?, hidden? }` | ei         | Osioiden ohitukset ja käsin tehdyt piilotukset            |
| `ruleOverrides`          | object: Path → `show` tai `hide`                    | ei         | Käsin tehdyt valinnat, jotka ohittavat säännön (KEN-14)   |

**`BlockRecord`**

| Ominaisuus    | Tyyppi                                          | Pakollinen                   | Kuvaus                                                                         |
|---------------|-------------------------------------------------|------------------------------|--------------------------------------------------------------------------------|
| `state`       | enum: `missing`, `filled`, `skipped`            | kyllä                        | Lohkon tila (KEN-11)                                                           |
| `finding`     | enum: `normal`, `abnormal`                      | löydöslohkossa, kun `filled` | Normaali tai poikkeava                                                         |
| `subfindings` | object: id → `{ state, text? }`                 | ei                           | Alalöydösten tilat ja poikkeavat tekstit                                       |
| `skipReason`  | string                                          | ei                           | Ohituksen syy                                                                  |
| `skipText`    | string                                          | ei                           | Käsin muokattu ohitusteksti, joka korvaa lohkon `skipText`-oletuksen           |
| `prevState`   | enum: `missing`, `filled`, `normal`, `abnormal` | ei                           | Tila ennen ohitusta, jotta ohituksen voi perua                                 |
| `review`      | boolean                                         | ei                           | Käsitelty lohko on merkitty tarkistettavaksi (NOP-20); lasketaan puuttuvaksi    |
| `hidden`      | boolean                                         | ei                           | Käsin piilotettu                                                               |
| `text`        | `TextRecord`                                    | ei                           | Lohkon teksti; taulukkolohkossa `suffix` on taulukon alle tulostuva oma teksti |

**`TextRecord`**

| Ominaisuus         | Tyyppi                            | Pakollinen                              | Kuvaus                                         |
|--------------------|-----------------------------------|-----------------------------------------|------------------------------------------------|
| `generated`        | string                            | kyllä                                   | Viimeksi muodostettu osa                       |
| `prefix`, `suffix` | string                            | ei                                      | Käyttäjän lisäykset alkuun ja loppuun (GEN-06) |
| `edited`           | string                            | kun `textState` on `edited` tai `stale` | Koko teksti käsin muokattuna                   |
| `textState`        | enum: `synced`, `edited`, `stale` | kyllä                                   | Tekstin tila (luku 7)                          |

Lohkon lopullinen teksti on synkronoidussa tilassa `prefix` + `generated` + `suffix` ja muuten `edited`.

**`ResolvedTemplate`** on pohja kokoamisen jälkeen. Siinä ei ole avaimia `use`, `omit`, `add` eikä `fields`, ja jokaisella osiolla on `as`, `title`, `description` (jos komponentilla on kuvaus), `origin` (käytetyn komponentin `id` ja tarkka `version`), `blocks` ja `sections`. Mukana ovat myös käytettyjen laskurien määrittelyt ja pohjan haastattelumäärityksen kopio (`interview`, NOP-16). Vaihtoehtolähteitä ei kopioida, koska valitut kohteet tallentuvat vastauksiin.

Kootun pohjan osiolla voi lisäksi olla `requires` ja `addedByRule`, joka kertoo säännön tunnisteen, jos sääntö lisäsi osion. Laskurien määrittelyt ovat objektissa `calculators` avaimella `id@version`, esim. `bmi@1.0.0`.

**Asetukset ja vientitiedosto**

- **`Settings`** (IndexedDB): `name` (KOT-09), `autoDeleteDays` (`null`, 30, 90 tai 180; TS-06) .

- **Vientitiedosto**: `exportFormatVersion` (nyt 1), `appVersion`, `exportedAt`, `records` (yksi tai useampi `Record`; SIIR-01 ja SIIR-02) ja `settings` (vain kaikkien kertomusten varmuuskopiossa). Tuonti tarkistaa tiedoston `export.schema.json`-skeemalla, päivittää vanhemmat tallennusmuodot migraatioilla ja hylkää uudemmat. Ristiriita on samanniminen tai samatunnuksinen kertomus laitteella: käyttäjä valitsee Korvaa, Tuo kopiona (uusi tunnus ja nimi `<nimi>_2`) tai Peru (mitään ei tuoda). Varmuuskopion asetukset palautetaan vain, jos laitteella ei ole vielä nimeä.

## Kokoajan tarkistukset

JSON Schema tarkistaa yksittäisen tiedoston rakenteen. Tiedostojen väliset riippuvuudet tarkistaa kokoaja, kun pohja ladataan (POH-10). Virhe keskeyttää kokoamisen, ja ilmoitus kertoo tiedoston ja polun. Samat tarkistukset ajetaan esikatselussa (POH-17).

1.  Jokainen `Ref` ratkeaa luettelon tiedostoon, jolla on sama pääversio.

2.  Viittaukset eivät muodosta kehää (POH-07).

3.  `as` on yksikäsitteinen samalla tasolla, lohkojen ja kenttien `id` komponentin sisällä ja vaihtoehtojen `value` kentän sisällä.

4.  Jokainen `Path` osoittaa kootussa pohjassa olemassa olevaan osioon, lohkoon tai kenttään. Tämä koskee avaimia `omit`, `fields`, `add`, `after`, `before`, `showIf`, `when`, `from`, `inputs`, `target`, `startSection, groups`, `context`, `show`, `hide` ja `highlight`.

5.  Poistettuun lohkoon tai kenttään ei viitata muualta.

6.  Komponentin `requires`-arvot löytyvät pohjan `context`-määrittelystä.

7.  `params`-arvot vastaavat komponentin `ParamDef`-tyyppejä.

8.  Lausepohjien paikkamerkit ratkeavat, ja suodattimet sopivat kentän tyyppiin, esim. `\|ja` vain monivalintaan tai ryhmään.

9.  Laskurin kaava jäsentyy rajatulla jäsentimellä ja käyttää vain määriteltyjä syötteitä. Päätösrajat ovat nousevassa järjestyksessä eivätkä mene päällekkäin.

10. `Binding`-lähteen tyyppi sopii kohteeseen, esim. numero numerokenttään.

11. `Patch`-listamuutokset kohdistuvat listaominaisuuksiin, ja `remove` viittaa olemassa oleviin tunnisteisiin.

12. Jos lohkon kyselyssä on useampi kuin yksi kenttä, jokaisella kentällä on `label`, paitsi `static`- ja `calculator`-kentillä.

13. Solun `default` sopii sarakkeen vastaustyyppiin ja vaihtoehtoihin, ja `cells`-avaimet viittaavat olemassa oleviin sarakkeisiin. Samoin `lookup.fill`-avaimet viittaavat olemassa oleviin tekstisarakkeisiin, `lookup`-haku on vain toistuvassa taulukossa, ja lähde `lookup.source` löytyy (viittaus puuttuvaan lähteeseen raportoidaan tarkistuksena 4).

14. Poissa käytöstä olevaan soluun (`disabled`) ei viitata normaalivastauksissa, ehdoissa eikä lausepohjissa, eikä kertomukseen tallennu sille vastausta.
