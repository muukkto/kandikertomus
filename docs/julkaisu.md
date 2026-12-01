# Julkaisu ja repositorion asetukset

Sovellus julkaistaan GitHub Pagesiin osoitteeseen `https://<käyttäjä>.github.io/<repositorio>/`. Tämä tiedosto kuvaa, miten julkaisu toimii ja mitkä GitHubin asetukset sen suojaukset vaativat.

## Julkaisun toimintaperiaate

Työnkulku [.github/workflows/pages.yml](../.github/workflows/pages.yml) ajetaan pull requesteille ja `main`-haaran pusheille (sekä käsin: Actions → Julkaisu → Run workflow).

1. **`build`-tehtävä:** validoi pohjat ja skeemat, tarkistaa pull requestissa pohjien versiot, ajaa yksikkötestit, tekee tuotantokäännöksen ja tarkistaa käännöksen (`tools/check-build.mjs`).
2. **`deploy`-tehtävä:** ajetaan vain `main`-haaralle, kun `build` on mennyt läpi. Se julkaisee `dist`-kansion Pagesiin.

GitHub Pages on staattinen palvelin ilman omia HTTP-otsakkeita, joten CSP on `index.html`:n meta-tagissa ja näkymät ovat hash-osoitteita. Sovellus julkaistaan alipolkuun, ja työnkulku asettaa alipolun (`BASE_PATH`) repositorion **nykyisestä nimestä**. Alipolku tallentuu käännöksen tiedostoviitteisiin.

**Jos repositorion nimi muuttuu**, aja julkaisu uudelleen. Muuten vanha käännös hakee tiedostonsa vanhan nimen alta ja sivu jää tyhjäksi (404-virheet `assets`- ja `manifest.webmanifest`-tiedostoista).

## Tarkistukset

| Tarkistus | Missä | Mitä se estää |
| --- | --- | --- |
| `npm run validate`, `npm run validate:invalid` | `build` | Skeemoja vastaan virheelliset pohjat ja esimerkit |
| `tools/check-versions.mjs` | `build`, vain pull request | Julkaistun versiotiedoston muuttaminen, liian pieni uusi versio ja tiedoston `id` tai `version` joka ei vastaa nimeä |
| `npm test` | `build` | Yksikkötestien rikkoutuminen |
| `tools/check-build.mjs` | `build` | Ulkoiset osoitteet, heikennetty CSP, alipolun ulkopuoliset polut ja puuttuvat tiedostot |

## Tarvittavat GitHub-asetukset

Seuraavat ovat repositorion asetuksia. Ne eivät aktivoidu pelkällä tiedostojen pushaamisella, ja asetukset ovat valmiina tiedostoissa `.github/`.

| Asetus | Arvo | Tiedosto |
| --- | --- | --- |
| **Pages** (Settings → Pages) | Source: GitHub Actions | |
| **Ruleset** `main-suojaus` (Settings → Rules → Rulesets) | Estää suoran pushin, haaran poiston ja force-pushin, vaatii pull requestin ja `build`-tarkistuksen läpi sekä ajan tasalla olevan haaran. Hyväksyntöjä ei vaadita, eikä sääntö ohita ketään | `.github/rulesets/main.json` |
| **Secret scanning ja push protection** (Settings → Advanced Security) | Päällä | `.github/security-settings.json` |

Tiedostoista asetukset saa käyttöön GitHubin käyttöliittymän tuonnilla (*Import a ruleset*) tai GitHub CLI:llä:

```sh
gh api repos/<käyttäjä>/<repo>/rulesets --method POST --input .github/rulesets/main.json
gh api repos/<käyttäjä>/<repo> --method PATCH --input .github/security-settings.json
```

Ruleset ei ohita omistajaakaan, joten myös omistaja tekee muutokset pull requestilla: `git switch -c muutos`, commit, `git push -u origin muutos`, pull request ja yhdistäminen, kun `build` on vihreä.

## Commitin tekijätiedot

Commitin tekijän sähköpostiosoite tallentuu julkisen repositorion historiaan. Käytä GitHubin noreply-osoitetta (`<tunnus>@users.noreply.github.com`, Settings → Emails) ja ota käyttöön *Keep my email addresses private* ja *Block command line pushes that expose my email*. Paikallinen asetus: `git config user.email <noreply-osoite>`.
