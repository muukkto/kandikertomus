# Kandikertomussovelluksen JSON-skeemat

JSON Schema 2020-12 -skeemat sovelluksen pohjille, komponenteille, laskureille,
vaihtoehtolähteille, teemalle, luettelolle, kertomukselle ja vientitiedostolle.
Skeemat noudattavat tietomallia (`docs/tietomalli.md`).

## Sisältö

| Sijainti | Sisältö |
| --- | --- |
| `public/schema/` | Skeemat. `common.schema.json` sisältää yhteiset tyypit (lohko, kenttä, ehto, sääntö ym.), ja muut skeemat viittaavat siihen. |
| `public/pohjat/` | Sovelluksen pohjat, komponentit, teema ja `index.json`. |
| `tests/schema/examples/` | Määrittelyn esimerkit sekä esimerkit muista tiedostotyypeistä. Kaikki ovat kelvollisia. |
| `tests/schema/invalid/` | Tahallaan virheelliset tiedostot, jotka skeemojen pitää hylätä. |
| `tools/validate.cjs` | Komentorivivalidaattori (Ajv). |
| `tools/build-validators.mjs` | Kääntää skeemat sovelluksen käyttämiksi validaattoreiksi (`src/generated/validators.js`). |

| Skeema | Tiedostot |
| --- | --- |
| `index.schema.json` | `public/pohjat/index.json` |
| `template.schema.json` | pohjat, esim. `yleiskertomus-1.0.0.json` |
| `component.schema.json` | komponentit, esim. `status.app-nervosum-1.0.0.json` |
| `calculator.schema.json` | laskurit, esim. `bmi-1.0.0.json` |
| `source.schema.json` | vaihtoehtolähteet, esim. ICD-10 |
| `interview.schema.json` | haastattelumääritykset, esim. `haastattelu.yleiskertomus-1.0.0.json` (NOP-16, POH-21) |
| `theme.schema.json` | `theme-1.0.0.json` |
| `record.schema.json` | Kertomus IndexedDB:ssä |
| `export.schema.json` | JSON-vientitiedosto |

## Käyttö editorissa

Lisää tiedoston alkuun skeemaviittaus, niin VS Code täydentää ja tarkistaa kentät:

```json
{ "$schema": "../schema/component.schema.json", "schemaVersion": 1, "id": "...", ... }
```

Skeemojen `$id` on suhteellinen tiedostonimi, joten keskinäiset viittaukset
(`common.schema.json#/$defs/...`) ratkeavat, kun skeemat ovat samassa kansiossa.

## Validointi

```sh
npm run validate          # pohjat, esimerkit ja testiaineisto: kaikkien pitää mennä läpi
npm run validate:invalid  # virheelliset: kaikki pitää hylätä
node tools/validate.cjs public/pohjat/status.app-nervosum-1.0.0.json
```

Skeema valitaan tiedoston `$schema`-kentästä tai nimen alusta
(`template.`, `component.`, `calculator.`, `source.`, `theme`, `index`, `record.`, `export.`).

## Mitä skeemat eivät tarkista

Skeema tarkistaa yhden tiedoston rakenteen. Tiedostojen väliset riippuvuudet
tarkistaa sovelluksen kokoaja (määrittelyn POH-10 ja tietomallin kohta
"Kokoajan tarkistukset"), esimerkiksi:

- ratkeavatko `Ref`- ja `Path`-viittaukset
- onko pohjan `context` riittävä komponenttien `requires`-arvoille
- jäsentyvätkö laskurien kaavat ja lausepohjien paikkamerkit
- onko jokaisella kentällä `label`, kun lohkon kyselyssä on useampi kenttä.
