# Yleiskertomuksen arviointi: anamneesi, osa 1 (tulosyy, esitiedot, nykysairaus)

Tila: **päätökset T1–E24, N1–N16, paketit 1 ja 2 sekä H1–H5 on tehty ja toteutettu** uusina versioina `-1.0.1` (`anamneesi.tulosyy`, `anamneesi.esitiedot`, `anamneesi.nykysairaus`, `yleiskertomus`, `haastattelu.yleiskertomus`). Vanhat `-1.0.0`-tiedostot ovat ennallaan. Myös haastattelun rakenne (H1–H5) on uusittu, ks. luku "Haastattelun rakenne" alla.

### Nykysairauden päätökset ja toteutus (N1–N16)

**Rakenne (N9, N12):** oire kysytään vain kerran.

1. **Oireet (pääoireet).** Toistuvassa ryhmässä oire valitaan luettelosta (sama luettelo kuin kyselyssä, haku) tai kirjoitetaan itse. Pääoireelle kuvataan sijainti, laatu, voimakkuus, kesto ja kulku, tekijät, liitännäisoireet ja aiempi vastaava.
2. **Taudinkulku.**
3. **Yleisoireet.** Kuume, vilunväristykset, yöhikoilu, väsymys, ruokahalun heikkeneminen, tahaton laihtuminen ja painon nousu sekä *Painon muutos* -kenttä, joka avautuu vain, jos paino on muuttunut. Näin paino ja ruokahalu kysytään vain kerran.
4. **Oirekysely elinjärjestelmittäin:** Sydän ja verisuonet, Keuhkot ja hengitys, Maha ja suolisto, Virtsa- ja sukuelimet, Tuki- ja liikuntaelimet, Hermosto, Iho, silmät ja korvat sekä Psyyke. Jokainen oire on yhdessä paikassa. Suoli- ja virtsaamisoireet, uni ja ruokahalu ovat nyt kyselyn kysymyksiä (aiemmin vapaita tekstikenttiä "Vaikutus toimintoihin" -lohkossa).
5. **Vaikutus toimintoihin.** Vaikutus arkeen sekä potilaan huolet ja odotukset (ks. alla).

**Pääoireiden merkitseminen:** kun oire valitaan pääoireeksi, sen kyselykysymys piiloutuu (`showIf`: `oireet.oire[].nimi` ei sisällä oiretta). Kyselyn vastaus säilyy, ja kysymys palaa, jos pääoire poistetaan. Oma, luettelon ulkopuolinen pääoire ei piilota mitään. Testi varmistaa, että jokainen kyselyn oire löytyy pääoireen luettelosta. Tähän tarvittiin pieni moottorin laajennus: osoite `ryhmä[].kenttä` palauttaa toistuvan ryhmän kaikkien kohteiden arvot taulukkona (`Path`-skeemaa väljennettiin, `docs/tietomalli.md` ja MAL-03).

| Päätös | Toteutus |
| --- | --- |
| N1–N6 | "Ajallinen kehitys" on nimeltään "Kesto ja ajallinen kehitys", ja kaikilla oirekentillä on ohjeet. Laadulle 12, kululle 6 ja tekijöille 8 pikalausetta (esim. nitroglyseriini, rasituksen määrä hengenahdistuksessa). Voimakkuus on 1–10, ja ohje kertoo, että hengenahdistuksen vaikeus kirjataan rasituksen määränä. |
| N7 | Uusi lausepohja: jokaisella attribuutilla on oma virkkeensä, esim. *"Rintakipu alkoi äkillisesti eilen illalla levossa. Sijainti: rintalastan takana, säteilee vasempaan käsivarteen. Laatu: puristava. Voimakkuus 7/10. Kesto ja kulku: jatkuva. Pahenee rasituksessa. Liitännäisoireina hikoilua ja pahoinvointia."* Puuttuva kenttä ei jätä irrallisia välimerkkejä. |
| N8 | Uusi kenttä "Aiempi vastaava". |
| N10, N11 | Kyselyyn lisättiin pyörtyminen, yöllinen hengenahdistus, veriyskä, oksentelu, nielemisvaikeus, raajakipu kävellessä, ihottuma tai kutina, näköhäiriöt, raajojen heikkous ja ahdistuneisuus. "Masentuneisuus" ja "Ahdistuneisuus" ovat erillisiä. Lisäksi tulivat kuulon heikkeneminen, lihaskivut, selkäkipu, ripuli, ummetus, verinen tai musta uloste, verivirtsaisuus ja unihäiriöt (aiemmin tekstikenttien sisältöä). |
| N13 | "Potenssi" korvattiin kyselyn kohdalla "Seksuaalitoimintojen häiriöt" (Virtsa- ja sukuelimet), joka koskee kaikkia sukupuolia ja jonka tarkenteen pikalauseet ovat erektiohäiriö, yhdyntäkipua ja seksuaalinen halu heikentynyt. Aiempi ratkaisu (kolme sukupuolen mukaan vaihtuvaa tekstikenttää) hävitti vastauksen, jos sukupuoli kysyttiin vasta jälkeenpäin (korvattu, ks. alla). |
| N14 | Normaalia kuvaavat tiedot tulevat kyselyn kielteisistä vastauksista (*"Ei nielemisvaikeutta, ummetusta eikä veristä tai mustaa ulostetta."*) ja jäljelle jääneiden tekstikenttien pikalauseista ("ennallaan, selviytyy arjesta ja työstä itsenäisesti"). |
| N15 | Taudinkulun ohje ja pikalauseet (T3 tehty jo). |
| N16 | Uusi kenttä "Huolenaiheet ja vaikutus arkeen" toimintoihin, ohjeena avoin kysymys *"Miten vaiva on vaikuttanut arkeenne?"* (Potilaan tutkiminen, Sairaus ja elämänlaatu). |

### Paketit 1 ja 2: roolit selviksi, yksi sanasto ja tarkenteet

Nykysairauden kenttien uusi arvio (kuusi realistista tapausta moottorilla) löysi päällekkäisyyttä (alkamisaika neljässä paikassa), ristiriitoja (tulosyy "yskä" ja kyselyn "Ei yskää" samassa tekstissä) ja tietoa hukkaavan virheen (seksuaalitoiminnot). Ne korjattiin näin:

| Ongelma | Ratkaisu |
| --- | --- |
| Alkamisaika tulosyyssä, tulosyyn lisätiedossa, pääoireessa ja taudinkulussa | Tulosyy on otsikkolause: syy, alkamisaika (määrä ja yksikkö) ja lähettäjä. Alkamisajankohta tulee vain tulosyystä. Pääoireen "Alkanut" on nyt "Alkamistapa ja tilanne" ja "Kesto ja kulku" on "Kesto ja kehitys". Taudinkulku on kertomus (aiemmat käynnit, tutkimukset, miksi hoitoon nyt). |
| Tulosyyn lisätieto toisti oireryhmän kenttiä | Lisätieto poistettiin. Oireen yksityiskohdat kirjataan pääoireisiin. |
| Itsehoito ja vaste kolmessa paikassa | Pääoireessa on oma kenttä "Itsehoito ja vaste". Tekijät-kentässä ei ole enää lääkkeitä. |
| Kolme sanastoa (tulosyy 43, pääoire 39, kysely 39), joista vain 18 yhteistä | Yksi tunnistesanasto: tulosyyt nimettiin kyselyn mukaan (esim. `vatsaoire`→`vatsakipu`, `rytmihairio`→`sydamentykytys`, `virtsatie`→`virtsaamisvaivat`), ja jokainen tulosyy ja kyselyn oire voidaan valita pääoireeksi. Testi tarkistaa tämän. |
| Tulosyy ja kysely olivat ristiriidassa | Kyselyn oire piiloutuu, kun se on tulosyynä (konteksti `potilas.tulosyyt`) tai pääoireena. Näin "Tulee yskän vuoksi" ja "Ei yskää" eivät voi olla samassa tekstissä. Vastaus säilyy, ja kysymys palaa, kun tulosyy tai pääoire muuttuu. |
| Seksuaalitoimintojen vastaus katosi, kun sukupuoli kysyttiin vasta jälkeenpäin | Siirrettiin kyselyyn (Virtsa- ja sukuelimet) yhdeksi kyllä/ei-kysymykseksi kaikille, ja tarkenteessa on pikalauseet. Sukupuolesta riippuvia kenttiä ei ole enää. |
| "Toiminta- ja työkyky" ja "Huolenaiheet ja vaikutus arkeen" menivät päällekkäin, ja huolet ja odotukset sekoittuivat | Kenttiä on kaksi: **Vaikutus arkeen** (työ, perhe-elämä, harrastukset, päivittäiset toiminnot) ja **Huolet ja odotukset** (mitä potilas pelkää ja toivoo; ohjeena kysymykset *"Mikä teitä huolestuttaa?"* ja *"Mitä toivoisitte, että tehtäisiin?"*). |
| Säännöt reagoivat vain tulosyyhyn | Sama oire pääoireena vaikuttaa kuten tulosyynä (esim. pääoire rintakipu laajentaa sydänstatuksen). Lisäksi kyselyn kyllä-vastaus tai pääoire korostaa elinjärjestelmän statusosion (`kysely_*`-säännöt; vain korostus, ei laajuuden vaihtoa). |
| Lohkon nimi "Oireet" oli epäselvä | Nimi on "Pääoireet". |
| Kyllä-vastaus ei kantanut yksityiskohtia, joten pieni löydös vaati koko pääoirekuvauksen | **Tarkenne (`detail`)**: jokaisella kyselyn kysymyksellä on tekstikenttä, joka avautuu kyllä-vastauksella ja tulee luetteloon sulkuihin: *"Oksentelua ja ripulia (5 kertaa päivässä, vetistä). Ei nielemisvaikeutta."* Painon muutos on enää tarkenne ("Tahatonta laihtumista (laskenut 5 kg kolmessa kuukaudessa)"). |

**Moottorin muutokset:** `yes_no`-kentän `detail` (skeema, kokoajan tarkistus 4, tekstin muodostus). Pohjan kontekstiin lisättiin `potilas.tulosyyt`, ja `nykysairaus` vaatii sen (`requires`). Siksi pohja `yleiskertomus-1.0.0` ei enää kokoonnu uusilla komponenteilla. Sovellus tarjoaa vain uusimman pohjaversion, ja vanhat kertomukset käyttävät tallennettua kopiota.

**Huomioitavaa:** vanha lohko `nykysairaus.oirekysely` poistui, joten vanhat kertomukset avautuvat entisellä rakenteellaan (tallennettu kopio pohjasta), mutta uudet kertomukset käyttävät uutta. Esimerkkipotilas on siirretty uuteen rakenteeseen. Sukupuolesta riippuvia kenttiä ei ole enää nykysairaudessa. H1 (ikä ja sukupuoli ensin) koskee vielä gynekologisia tietoja.

### Päätökset ja miten ne toteutettiin

| Päätös | Toteutus |
| --- | --- |
| T1 alkoi numerona ja yksikkönä | Kentät `alkoi` (1–999) ja `alkoi_yksikko` (minuutti, tunti, päivä, viikko, kuukausi, vuosi). Yksikkö taipuu: "1 päivä", "2 päivää". Pelkkä määrä tai pelkkä yksikkö ei tuota aikamäärettä. |
| T2 tietolähde esitietoihin | Uusi lohko `esitiedot.tietolahde` heti ikä ja sukupuoli -rivin jälkeen (tulostuu ilman otsikkoa, esim. "Tiedot saatu omaiselta. Potilas on sekava, tiedot ovat rajalliset."). Haastattelussa perustiedot-lohkon jälkeen. |
| T3 miksi hakeutui hoitoon nyt | Taudinkulun (`nykysairaus.kulku`) ohje ja pikalauseet, koska se on kertomus, jossa asia luontevasti kerrotaan. Tulosyyhyn ei lisätty. |
| T4–T6 tulosyyt | 7 uutta tulosyytä, "Kuume tai infektio" on "Kuume" (arvo `kuume`), mielialaoireiden teksti sisältää ahdistuksen. Säännöt: nielemisvaikeus ja keltaisuus korostavat ruoansulatuksen, veriyskä hengityselimistön, kuukautis- tai raskausoire virtsa- ja sukuelimet ja näköhäiriö hermoston ja yleisstatuksen (laaja laajuus, silmänpohjat mukaan). |
| T7 | Ei toteutettu. |
| T8, T9 | Lähettäjät: terveysasema, erikoissairaanhoidon poliklinikka, hoivayksikkö. Uusi lyhyempi ohjeteksti. |
| E1–E5 | Ohjetekstit sairauksille (ilman rokotuksia), leikkauksille (implantit, verensiirrot), lääkitykselle ja yliherkkyyksille. Lääkitykseen sarake "Aloitettu". Allergioiden pikalause kattaa lääke-, ruoka- ja muut allergiat. |
| E6, E7 herediteetti kyselynä | Toistuva ryhmä "sukulaisen sairaus" (sukulainen, sairaus, sairastumisikä, lisätiedot) ja kyllä/ei-lista yleisimmistä suvun sairauksista. Varhaisen sairastumisen rajat ohjeessa: **mies alle 55 v, nainen alle 60 v** (Lääkärin käsikirja, Dyslipidemioiden määritelmä ja diagnostiikka, familiaalinen hyperkolesterolemia). Aiempi arvioni "nainen alle 65 v" oli väärä. |
| E8, E10 kyselynä | Sosiaalinen tilanne sai kentät "Lapsia" ja "Tukiverkosto ja hoivavastuu". Päivittäiset toiminnot ovat kysely: suoriutuminen, liikkuminen, kaatuilu, apu ja palvelut, muisti. |
| E9, E11, E12 | Harrastukset saavat otsikon, työn ohje ja pikalauseet kattavat vuorotyön, altisteet ja sairauslomat, ja turha kielto poistettiin ohjeesta. |
| E13–E17 | Alkoholi 0 tulostuu "Ei käytä alkoholia." Muut nikotiinituotteet (nuuska, sähkösavuke, nikotiinikorvaushoito) ovat oma kenttänsä, tupakoimaton on "Ei ole koskaan tupakoinut." Kertajuominen (AUDIT-C:n kolmas kysymys) kysytään alkoholin käyttäjältä. Päihteiden pikalause kattaa huumeet ja lääkkeiden väärinkäytön. |
| E18–E22 | Raskauden mahdollisuus, keskenmenot, raskaudenkeskeytykset, kuukautisvuoto ja kivut sekä vaihdevuosien ikä. Nolla raskautta tulostuu "Ei raskauksia." ja ehkäisy "Ehkäisy tai hormonihoito: …". "Sukupuolikäyttäytyminen" on nyt "Sukupuolielämä", ja lohkolla on pikalauseet. Gynekologisen lohkon ohje kertoo, milloin se näkyy. |
| E23, E24 | Matkojen pikalause kattaa viimeisen vuoden ja ohje ulkomailla saadun hoidon. Ikää alle 2 vuotta ei käsitellä, koska lomake on aikuisille. |

Tämän jälkeen esimerkkipotilas (`tests/fixtures/export.esimerkki-rintakipu.json`) on päivitetty uusiin versioihin: alkoi on 14 tuntia ja tietolähde on potilas.

Arvioitu: `anamneesi.tulosyy-1.0.0`, `anamneesi.esitiedot-1.0.0`, `anamneesi.nykysairaus-1.0.0` ja näiden lohkojen paikka haastattelumäärityksessä `haastattelu.yleiskertomus-1.0.0` (askel "Anamneesi"). Osioiden ja lohkojen otsikot jätettiin ennalleen, paitsi jos otsikko on terminologisesti harhaanjohtava (merkitty erikseen).

## Lähteet ja merkinnät

| Lyhenne | Lähde |
| --- | --- |
| **Bates** | Bates' Guide to Physical Examination and History Taking, luku 1 (Health history: structure and purposes), s. 3–7 |
| **T&O'C** | Talley & O'Connor, Clinical Examination, 8. painos, luku 1 (The general principles of history taking), s. 7–20. Sivunumerot ovat kirjan painetut sivut. |
| **MacLeod** | Macleod's Clinical Examination, luku 2 (Gathering information), s. 12–14 |
| **PT** | Potilaan tutkiminen (Duodecim, Oppiportti), luku "Anamneesi (esitiedot)": ptn00010 Nykysairaus, ptn00011 Sairaus ja elämänlaatu, ptn00012 Yleiset elintoiminnot, ptn00013 Aiempi terveydentila ja sairaudet, ptn00014 Suku, ptn00015 Sosiaaliset olot ja elämäntavat |
| **KH** | Käypä hoito: Alkoholiongelmat (2018) |

Tärkeysjärjestys:

- **A** = kliinisesti tai toiminnallisesti virheellinen tai harhaanjohtava, korjataan ensin.
- **B** = selvä parannus.
- **C** = hienosäätö.

Esimerkit "Nyt" ovat sovelluksen moottorin oikeaa tulostetta (ajettu pohjakirjastolla `yleiskertomus`). Esimerkit "Ehdotus" ovat suunniteltua tulostetta, jota ei ole vielä ajettu.

Kaikissa ehdotuksissa normaalia kuvaavat pikalauseet kuvaavat nimenomaan normaalit löydökset (ei pelkkää "normaali").

---

## 1. Tulosyy (`anamneesi.tulosyy`)

### Mitä komponentissa on

Tilanne (oire, suunniteltu, kontrolli, jatkohoito), 36 tulosyytä (+ vapaa muu), alkoi-aikamääre, lisätieto ja lähettävä taho. Tuottaa yhden lauseen: *"Tulee eilen illalla alkaneen rintakivun ja hengenahdistuksen vuoksi. Kipu on puristavaa. Tuotu ensihoidon kuljettamana."*

### Hyvää

- Lause on suomenkielisessä kandikertomuksessa tyypillinen ("Tulee … vuoksi."), taivutusmuodot ovat oikein ja luettelo ("ja") toimii.
- Rakenne vastaa Batesia ja T&O'C:ta: syy + alku + lähde. Tilanne-valinta (kontrolli, jatkohoito) on käytännössä hyödyllinen.
- Ajankohta suhteellisena (TS-04) on oikea ratkaisu, ja tulosyyt ohjaavat statuksen korostuksia.

### Löydökset

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| T1 | B | Ohjeteksti lupaa "kuinka kauan se on kestänyt", mutta kestoa ei kysytä. Alkoi-valinnat ovat karkeita: 3 päivän ja viikon, kuukauden ja "vuosia" väliin jää aukkoja. | PT ptn00010: alku ja ajallinen kehitys ovat taudinmäärityksen ydintä. T&O'C s. 8: ajoita alku mahdollisimman tarkasti. | Täydennä alkoi-lista (ks. alla) ja korjaa ohjeteksti. |
| T2 | B | Tietolähde ja tietojen luotettavuus puuttuvat. Sekavalta tai afaattiselta potilaalta tiedot tulevat omaiselta tai asiakirjoista. | Bates s. 4: kirjaa tietojen lähde ja luotettavuus. | Lisää lisätiedon pikalauseisiin "Tiedot saatu omaiselta, potilas on sekava." ja "Anamneesi vaikeasti saatavissa, tiedot lähetteestä.". Mainitse ohjetekstissä. |
| T3 | B | Miksi hakeutui hoitoon *nyt* ei ole tuettu. | T&O'C s. 8: kysy, miksi potilas päätti hakeutua lääkäriin juuri nyt. | Pikalause: "Hakeutui hoitoon, koska oire ei helpottanut itsehoidolla." ja "Hakeutui hoitoon läheisen kehotuksesta." |
| T4 | B | Tulosyylistan selvät aukot: nielemisvaikeus, näköhäiriö, ihon tai silmien keltaisuus, veriyskä, poikkeava tutkimuslöydös (laboratorio, EKG, kuvantaminen), itsetuhoisuus, kuukautis- tai raskauteen liittyvä oire. Moni näistä on käyttäjälle sekä lääketieteellisesti että kandikertomuksessa tavallinen tulosyy. | PT ptn00012 (elinjärjestelmäkysymykset: silmät, korva-nenä-suu, virtsa- ja sukuelimet, psyyke). T&O'C s. 9–12. | Lisää 6–8 tulosyytä, ks. lista alla. Jokaisesta päätetään erikseen, korostaako se statusosiota (`rules`) vai ei. Korostus ei ole pakollinen. |
| T5 | B | Valinnan "Kuume tai infektio" tekstimuoto on pelkkä "kuumeen", joten infektio ilman kuumetta tuottaa väärän lauseen. | Kliininen tarkkuus. | Nimeä valinta "Kuume" (teksti "kuumeen"). Infektio-oire ilman kuumetta kirjataan vapaaseen muuhun syyhyn. |
| T6 | B | Valinnan "Mielialaoireet tai ahdistus" lauseteksti on "mielialaoireiden", ahdistus katoaa lauseesta. | Johdonmukaisuus. | Teksti: "mielialaoireiden tai ahdistuksen". |
| T7 | B | Yksi alkoi-arvo koskee kaikkia valittuja syitä ("Tulee tänään alkaneen rintakivun ja hengenahdistuksen vuoksi"), mutta syiden alku on usein eri. | Kliininen tarkkuus. | Lisää lisätiedon ohjetekstiin: "Jos syiden alku on eri, jätä aikamääre pois ja kirjoita ne tähän." |
| T8 | C | Lähettävän tahon vaihtoehdoista puuttuvat erikoissairaanhoidon poliklinikka ja hoivayksikkö. "Terveyskeskus" on osin vanhentunut (terveysasema). | PT ptn00012–13, käytännön lähetetahot. | Lisää "Lähete erikoissairaanhoidon poliklinikalta", "Lähete hoivayksiköstä" ja "Lähete terveysasemalta" (arvo voi pysyä `terveyskeskus`). |
| T9 | C | Ohjeteksti on pitkä ja tekee kolme asiaa. | Käyttöliittymän selkeys. | Ks. uusi ohjeteksti alla. |

### Ehdotettu ohjeteksti (`syy.hint`)

> Miksi ja mistä potilas tulee: pääoire tai syy, milloin se alkoi (suhteellisena, esim. "eilen illalla", ei päivämääriä) ja lähettävä taho. Oireen yksityiskohdat kirjataan nykysairauteen. Jos tiedot eivät ole potilaalta, kirjaa tietolähde.

### Ehdotettu alkoi-lista

Tänään · Tänä aamuna · Viime yönä · Muutama tunti sitten · Eilen · Eilen illalla · 2 päivää sitten · 3 päivää sitten · Muutama päivä sitten · Viikko sitten · 2 viikkoa sitten · Muutama viikko sitten · Kuukausi sitten · Muutama kuukausi sitten · Puoli vuotta sitten · Vuosia sitten.

Lauseessa ("… alkaneen") toimii kaikki. Esimerkki: *"Tulee muutama kuukausi sitten alkaneen väsymyksen vuoksi."*

### Ehdotetut lisättävät tulosyyt

| Valinta | Teksti | Korostaa (ehdotus, tarkistettava) |
| --- | --- | --- |
| Nielemisvaikeus | nielemisvaikeuden | digestorius |
| Näköhäiriö | näköhäiriön | nervosum, universalis (silmät) |
| Ihon tai silmien keltaisuus | ihon tai silmien keltaisuuden | digestorius |
| Veriyskä | veriyskän | respiratorius |
| Poikkeava tutkimuslöydös | poikkeavan tutkimuslöydöksen | ei korostusta |
| Itsetuhoisuus | itsetuhoisuuden | ei korostusta (psyykkinen tila kuuluu aina universalisiin) |
| Kuukautis- tai raskausoire | kuukautis- tai raskausoireen | urogenitalis |

### Esimerkit

Nyt:

- *"Tulee muutama tunti sitten alkaneen vamman vuoksi. Lähete terveyskeskuksesta."*
- *"Tullut päivystyksen kautta."* (kun vain lähettävä taho on valittu)

Ehdotus:

- *"Tulee muutama kuukausi sitten alkaneen väsymyksen ja painon laskun vuoksi. Hakeutui hoitoon, koska oire ei helpottanut itsehoidolla. Lähete terveysasemalta."*
- *"Tulee sekavuuden vuoksi. Tiedot saatu omaiselta, potilas on sekava. Tuotu ensihoidon kuljettamana."*

---

## 2. Esitiedot (`anamneesi.esitiedot`)

### Mitä komponentissa on

Sukupuoli ja ikä (konteksti), herediteetti, päivittäiset toiminnot, sosiaalinen tilanne, aiemmat sairaudet ja leikkaukset, lääkitys (taulukko), yliherkkyydet, elintavat, sukupuolikäyttäytyminen, kuukautiset, raskaudet ja synnytykset, ulkomaanmatkat.

### Hyvää

- Sisältö kattaa PT:n kolme esitietoryhmää (aiempi terveydentila, suku, sosiaaliset olot ja elämäntavat) ja Batesin, T&O'C:n ja MacLeodin vastaavat ydinosat.
- Askivuosi-laskenta ja annoskoko (12 cl viiniä, 4 cl väkevää, 33 cl keskiolutta) ovat suomalaisen käytännön mukaiset. Käypä hoito määrittelee annoksen 12 g alkoholia (KH, riskitasot).
- Gynekologiset tiedot näkyvät vain naiselle ja sukupuolta koskeva konteksti toimii.
- Lääkitystaulukko ja lääkelistan esitäyttö ovat hyvä ratkaisu.

### Löydökset

#### Aiemmat sairaudet, leikkaukset, lääkitys, yliherkkyydet

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| E1 | B | "Aiemmat sairaudet" ja "Aiemmat leikkaukset" -lohkoilla ei ole ohjetekstiä, vaikka niiden pitäisi muistuttaa helposti unohtuvista asioista. | PT ptn00013: kysy erikseen vähäoireiset sairaudet (kohonnut verenpaine, tablettihoitoinen diabetes). Bates s. 5: lapsuuden sairaudet, mielenterveys, sairaalahoidot, rokotukset. T&O'C s. 14: verensiirrot, sairaalahoidot, tarkista diagnoosin peruste. | Lisää ohjeteksti, ks. alla. |
| E2 | B | Leikkauksiin ei muistuteta implanteista (tahdistin, tekonivel, läppäproteesi). | T&O'C s. 14: implantit vaikuttavat tulevaan kuvantamiseen (MRI) ja infektioriskiin. | Ohjeteksti, ks. alla. |
| E3 | B | Lääkitystaulukosta puuttuu aloitusajankohta, vaikka lääkelista esitäytetään tästä. Ohjeteksti ei muistuta inhalaattoreista, silmätipoista, voiteista ja pistoksista, joita potilas ei miellä "lääkkeiksi". Lääkkeenoton toteutumista ei kysytä. | PT ptn00013: lääke, annos, aloitusajankohta, itsehoito- ja luontaistuotteet. MacLeod s. 13: älä unohda inhalaattoreita ja paikallislääkkeitä, kysy toteutuminen. | Lisää valinnainen sarake "Aloitettu" (tarkistettava `laakelista`-esitäytön yhteensopivuus) ja päivitä ohjeteksti. |
| E4 | B | Yliherkkyyslohkon pikalause koskee vain lääkeaineita. Ohjetekstiä ei ole. Todellinen allergia ja haittavaikutus eivät eroa. | PT ptn00013: lääkeaine- ja *muut merkittävät* allergiat, osa ilmoitetuista reaktioista ei ole allergiaa. MacLeod s. 13: allergia ja intoleranssi eroavat, kirjaa todelliset allergiat näkyvästi. | Lisää ohjeteksti ja uusi pikalause (ks. alla). Lisää reaktio-pikalauseisiin "hengitysvaikeus", "kasvojen turvotus", "ripuli". |
| E5 | C | Sairaus-ryhmän kenttien ohjeteksti "Hoito ja nykytila" voisi kertoa, mitä kirjataan. | Käyttökelpoisuus. | Ohjeteksti: "Lääkitys, seuranta ja komplikaatiot, viimeisin kontrolli." |

Ehdotettu ohjeteksti, "Aiemmat sairaudet":

> Pitkäaikaissairaudet, sairaalahoidot ja vammat sekä mielenterveyden sairaudet. Kysy erikseen helposti unohtuvat: kohonnut verenpaine, diabetes, kilpirauhasen sairaus, astma, migreeni, masennus, aiemmat tromboosit, verensiirrot ja lapsuuden sairaudet (esim. reumakuume). Rokotukset kirjataan vain, jos ne liittyvät vaivaan.

Ehdotettu ohjeteksti, "Aiemmat leikkaukset":

> Myös tähystykset, sektiot ja muut toimenpiteet. Kirjaa implantit (tekonivel, sydämentahdistin, läppäproteesi, verisuoniproteesi): ne vaikuttavat kuvantamiseen ja infektioriskiin.

Ehdotettu ohjeteksti, "Lääkitys":

> Säännölliset ja tarvittaessa otettavat lääkkeet, myös itsehoitolääkkeet, luontaistuotteet, inhalaattorit, silmätipat, voiteet ja pistokset (esim. insuliini). Vaikuttava aine, vahvuus, annostus ja aloitusajankohta. Kysy lääkkeenoton toteutumista.

Ehdotettu ohjeteksti, "Yliherkkyydet ja haittavaikutukset":

> Lääke-, ruoka-, lateksi-, varjoaine- ja muut allergiat sekä merkittävät haittavaikutukset. Kirjaa reaktio ja milloin se tuli. Erota todellinen allergia (ihottuma, hengitysvaikeus, anafylaksia) lääkehaitasta (esim. pahoinvointi).

Pikalause: "Ei tiedossa lääke-, ruoka- tai muita allergioita." (nykyisen "Ei tiedossa olevia lääkeaineyliherkkyyksiä." tilalle).

#### Herediteetti

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| E6 | B | Ohjeteksti on hyvä, mutta jättää pois äkkikuolemat, aivohalvauksen, tromboosit, muistisairaudet, mielenterveyden sairaudet ja samanlaisen vaivan suvussa. | Bates s. 5–6: lista suvun sairauksista (mm. aivohalvaus, kilpirauhas- ja munuaissairaus, mielenterveys, päihteet). T&O'C s. 19: nuorena alkanut sairaus ja samanlainen vaiva suvussa. PT ptn00014: ensimmäisen asteen sukulaiset. | Päivitä ohjeteksti ja pikalauseet, ks. alla. |
| E7 | C | "Varhain sairastunut" on ohjetekstissä tulkinnanvarainen. | Lääkärin käsikirja (Dyslipidemioiden määritelmä ja diagnostiikka, FH): varhainen sepelvaltimotauti mies alle 55 v, nainen alle 60 v. **Korjaus:** alkuperäinen ehdotukseni "nainen alle 65 v" oli väärä. | Raja ohjetekstiin: mies alle 55 v, nainen alle 60 v. |

Ehdotettu ohjeteksti:

> Ensimmäisen asteen sukulaisten (vanhemmat, sisarukset, lapset) sairaudet ja sairastumisikä: sydän- ja verisuonitaudit (sepelvaltimotauti, aivohalvaus, äkkikuolema), diabetes, syövät (laatu ja ikä), kohonnut kolesteroli, tromboosit, muistisairaudet, mielenterveyden sairaudet ja perinnölliset sairaudet. Kysy myös, onko suvussa samaa vaivaa.

Pikalauseet:

- "Suvussa ei tiedetä esiintyvän sydän- ja verisuonisairauksia, diabetesta eikä syöpiä." (säilytetään)
- "Isällä sepelvaltimotauti, sydäninfarkti 52-vuotiaana."
- "Äidillä aivohalvaus 78-vuotiaana ja tyypin 2 diabetes."
- "Veljellä paksusuolen syöpä 50-vuotiaana."
- "Vanhemmat terveitä, isä elossa, äiti kuollut 80-vuotiaana sydämen vajaatoimintaan."

#### Toimintakyky ja sosiaalinen tilanne

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| E8 | B | Perhe ja tukiverkosto puuttuvat. Kuka auttaa kotona, onko omainen hoivavastuussa, onko potilas menettänyt läheisen. | MacLeod s. 14: kuka on kotona, onko potilas toisen hoitaja, surun merkitys. T&O'C s. 15: kuka on pääasiallinen hoitaja. PT ptn00015: perhe ja asuminen. | Lisää tekstikenttä `perhe` ("Perhe ja läheiset", pikalauseet: "Lapsia kaksi, tytär käy viikoittain.", "Ei lähiomaisia.", "Huolehtii vaimostaan.") ja lisää se lauseeseen. |
| E9 | B | "Harrastukset ja liikunta" tulostuu ilman otsikkoa: *"… Kävelyä."* Lause on irrallinen. | Todettu moottorin tulosteesta. | Lausepohja `[Harrastukset: {harrastukset}.]` tai pikalauseet muotoon "Harrastaa kävelyä.". |
| E10 | B | Ohjeteksti "Päivittäiset toiminnot" luettelee asiat, mutta pikalauseet kattavat vain kolme tasoa. | Bates s. 6 ja T&O'C s. 15: perustaso erityisesti iäkkäillä, liikkuminen, ravitsemus, kodinhoito. | Lisää pikalauseet, ks. alla. |
| E11 | C | Työ-kenttä ei kysy altisteita, vuorotyötä ja sairauslomia, vaikka ohjeteksti kysyy altisteita. | PT ptn00015, ptn00013: altisteet (kemikaalit, melu), vuorotyö, sairauspoissaolot. T&O'C s. 16: WHACS. | Pikalauseet: "Vuorotyö.", "Altistuu pölylle työssään.", "Pitkällä sairauslomalla." |
| E12 | C | "Älä kirjaa työnantajaa tai paikkakuntaa" on oikea tietosuojaohje, mutta se jää hintin loppuun. | TS-03. | Siirrä ohjeen alkuun. |

Ehdotetut pikalauseet, "Päivittäiset toiminnot":

- "Omatoiminen päivittäisissä toimissa, asuu kotona ilman apua."
- "Liikkuu ilman apuvälineitä, kävelee ulkona itsenäisesti."
- "Liikkuu rollaattorin kanssa, tarvitsee apua kaupassa käynnissä."
- "Kotihoito käy kerran päivässä lääkkeiden jaossa."
- "Muisti hyvä, ei muistiongelmia."
- "Ei kaatuiluja viime aikoina."

#### Elintavat

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| E13 | A | Alkoholin arvo 0 tulostuu muodossa *"Alkoholia 0 annosta/vko."* | Todettu moottorin tulosteesta. Raittius on kliinisesti eri tieto kuin tuntematon käyttö. | Lisää lause "Ei käytä alkoholia." arvolle 0 (variant `when alkoholi equals 0`) tai valinta "Ei käytä". |
| E14 | A | Tupakointi-valinnan "Tupakoi" kanssa nuuska ja sähkösavuke tulostuvat *"Tupakoi (nuuskaa)."* | Nuuska ja sähkösavuke eivät ole tupakointia. PT ptn00015 luettelee tuotteet erikseen. | Nimeä valinnat "Ei koskaan", "Lopettanut", "Käyttää" ja päivitä tekstit: "Tupakoi", "Käyttää nuuskaa". Vaihtoehtoisesti lisää erillinen kenttä "Muut nikotiinituotteet". |
| E15 | B | Tupakoimattomuuden teksti on *"Ei ole tupakoinut."*, joka voi tarkoittaa kuluvaa jaksoa. | T&O'C s. 16: kysy aina "onko koskaan tupakoinut". PT ptn00015: myös aiempi tupakointi. | Teksti: "Ei ole koskaan tupakoinut.". |
| E16 | B | Alkoholin käytön kysymys on vain viikkokulutus. Humalajuominen jää kysymättä, vaikka se on Suomessa keskeinen riski. | KH: "keskeinen ongelma on runsas kertakulutus eli humalajuominen". T&O'C s. 18: AUDIT-C, kolme kysymystä. PT ptn00015: AUDIT. | Lisää valinnainen kenttä "Humalajuominen" (esim. "ei koskaan", "harvemmin kuin kuukausittain", "kuukausittain", "viikoittain") tai ohjetekstiin AUDIT-C-viittaus. |
| E17 | C | Ohjeteksti sanoo "muut päihteet ja lääkkeiden väärinkäyttö", mutta pikalauseessa lääkkeitä ei erotella. | PT ptn00015: rauhoittavat, vahvat kipulääkkeet, anaboliset steroidit. T&O'C s. 18–19: kysymys "kuinka monta kertaa viime vuonna". | Pikalause: "Ei huumeiden käyttöä eikä lääkkeiden väärinkäyttöä." |

Esimerkit, "Elintavat":

Nyt:

- *"Ei ole tupakoinut. Alkoholia 0 annosta/vko."*
- *"Tupakoi (nuuskaa). Alkoholia 14 annosta/vko."*
- *"Lopettanut tupakoinnin 5 vuotta sitten (savukkeita 20/vrk), 1 askivuosi. Alkoholia 1 annosta/vko."*

Ehdotus:

- *"Ei ole koskaan tupakoinut. Ei käytä alkoholia. Ei huumeiden käyttöä eikä lääkkeiden väärinkäyttöä."*
- *"Käyttää nuuskaa. Alkoholia 14 annosta/vko, humalajuominen kuukausittain."*
- *"Lopettanut tupakoinnin 5 vuotta sitten, 15 askivuotta. Alkoholia 1 annos/vko."*

#### Sukupuolielämä ja gynekologiset tiedot

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| E18 | B | Raskauden mahdollisuutta ei kysytä. Se vaikuttaa kuvantamiseen ja lääkevalintoihin. | T&O'C s. 15: "jokainen hedelmällisessä iässä oleva nainen on raskaana, kunnes toisin todistetaan". | Lisää kenttä "Raskauden mahdollisuus" (ei mahdollista · mahdollinen · raskaana), näkyy vain jos kuukautiset eivät ole "vaihdevuosien jälkeen". |
| E19 | B | Kuukautistiedoista puuttuvat sykli, vuodon runsaus, kivut, vaihdevuosien ikä. Keskenmenoja ja keskeytyksiä ei kysytä erikseen. | T&O'C s. 15: ikä kuukautisten alkaessa, säännöllisyys, vaihdevuodet, keskenmenot, raskaudet ja synnytykset. Bates s. 5: raskaudet, kuukautiset, ehkäisy, seksuaalitoiminnot, seulonnat. | Lisää kentät "Keskenmenot ja keskeytykset" ja tarvittaessa "Vaihdevuosien ikä". Vuoto ja kivut kirjataan ehkäisykenttään tai vapaaseen kenttään. |
| E20 | B | Tuloste on irrallinen: *"Hormonikierukka."* Raskaudet 0 tulostuu *"Raskauksia 0."* | Todettu moottorin tulosteesta. | Lausepohja: "Ehkäisy: {ehkaisy}." ja "Ei raskauksia." arvolle 0. |
| E21 | C | "Sukupuolikäyttäytyminen" on vanhentunut ilmaus. PT:n termi on "Sukupuolielämä". Lohkolla on vain ohjeteksti, ei pikalauseita. | PT ptn00015 (otsikko "Sukupuolielämä"). | Harkitse otsikon vaihtoa (tunniste `sukupuolielama` on jo oikea). Pikalauseet: "Ei suojaamattomia kontakteja.", "Vakituinen parisuhde, ei suojaamattomia kontakteja muiden kanssa." |
| E22 | C | Lohko näkyy vain jos sukupuoli on "nainen". "Muu"-sukupuoli ei saa tietoja ilman manuaalista palautusta. | Käytettävyys ja kattavuus. | Ohjeteksti: "Näkyy, kun sukupuoleksi on valittu nainen. Muille tarvittaessa palauta piilotettujen listasta." |

Esimerkki, "Gynekologiset":

Nyt: *"Kuukautiset säännölliset. Viimeiset kuukautiset kaksi viikkoa sitten. Raskauksia 2. Synnytyksiä 2. Hormonikierukka."*

Ehdotus: *"Kuukautiset säännölliset, viimeiset kaksi viikkoa sitten. Raskauksia 2, synnytyksiä 2, ei keskenmenoja. Ehkäisynä hormonikierukka. Raskauden mahdollisuus: ei."*

#### Matkat ja perustiedot

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| E23 | C | Pikalause "Ei ulkomaanmatkoja viime kuukausina." on liian lyhyt aikaikkuna trooppisten tautien kannalta. Ulkomailla saatu sairaanhoito puuttuu. | PT ptn00015: matkatiedot ovat tärkeitä pitkittyvässä kuumeessa ja ripulissa. T&O'C s. 16: ulkomailla saatu sairaalahoito voi tuoda vastustuskykyisiä bakteereja. | Pikalause: "Ei ulkomaanmatkoja viimeisen vuoden aikana." Ohjetekstiin: "ja ulkomailla saatu sairaanhoito". |
| E24 | C | Ikä 0 tulostuu *"0-vuotias nainen."* Alle 2-vuotiaille tarvittaisiin kuukausia. | Moottorin tuloste. | Ei tarvitse korjata yleiskertomuksessa. Huomioi erikoisalapohjassa (lapsi). |

---

## 3. Nykysairaus (`anamneesi.nykysairaus`)

### Mitä komponentissa on

Oireet (toistuva oireryhmä: alkanut, sijainti, laatu, voimakkuus, kulku, tekijät, liitännäisoireet), taudinkulku, yleisoireet (kyllä/ei), muut oireet (kyllä/ei-kysely, 14 kysymystä) ja vaikutus toimintoihin.

### Hyvää

- Oireryhmä vastaa PT:n seitsemää kuvailutapaa (sijainti, laatu, voimakkuus, ajallinen kehitys, yhteydet, myötävaikuttavat tekijät, liitännäiset) ja Batesin sekä T&O'C:n attribuutteja.
- Kyllä/ei-kysely tuottaa luontevaa suomea: *"Ei kuumetta, vilunväristyksiä, yöhikoilua, väsymystä eikä tahatonta laihtumista."*
- "Yleisoireet" kokoaa ns. B-oireet (kuume, yöhikoilu, laihtuminen) ja väsymyksen, mikä on kliinisesti hyvä ryhmittely.

### Löydökset

#### Oireet (oireryhmä)

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| N1 | B | "Ajallinen kehitys" ei kysy kestoa ja toistuvuutta (kohtauksen kesto, monta kertaa viikossa). | T&O'C s. 8: ajoitus (milloin alkoi, jatkuva vai jaksoittainen), vaikeusaste. PT ptn00010: ajallinen kehitys, jatkuva vai välillä poissa. | Nimeä kenttä "Kesto ja ajallinen kehitys". Pikalauseet, ks. alla. |
| N2 | B | Kentillä ei ole omia ohjetekstejä, vaikka PT antaa kullekin käytännön vihjeen. | PT ptn00010: pyydä näyttämään paikka (sormenpäällä vai kämmenellä), kysy myös "Onko koskaan aiemmin ollut näin voimakasta?" ja "estääkö nukkumisen". | Lisää kenttien ohjetekstit, ks. alla. |
| N3 | B | Laadun pikalauseita on vain viisi. | PT ptn00010: puristava, terävä, puukonpistomainen, aaltoileva. T&O'C s. 8: sharp, dull, stabbing, boring, burning, cramp-like. | Laajenna lista, ks. alla. |
| N4 | B | Pahentavien ja lievittävien tekijöiden pikalauseet ovat kaksi. | PT ptn00010: rasitus, ruokailu, asento. T&O'C s. 8: hengitys, liike, asento, lääkkeet. | Laajenna lista, ks. alla. |
| N5 | B | Voimakkuus-kenttä sallii arvon 0 ja tulostaa sen *"Päänsärky, voimakkuus 0/10."*, eli kirjaa oireen, jota ei ole. Kenttä on 0–10-kipuasteikko, vaikka sitä käytetään myös hengenahdistukseen ja yskään. | Todettu tulosteesta. T&O'C s. 8: rasituksen kesto (esim. hengenahdistus 10 m tasamaalla) kuvaa vaikeutta paremmin kuin numero. | Raja 1–10. Ohjeteksti: "Kipu: NRS 0–10. Hengenahdistus: kirjaa rasituksen määrä (esim. 100 m tasamaalla, yksi kerros portaita)." |
| N6 | B | Alkanut-kentän pikalauseet sekoittavat alkamistavan ja ajankohdan. | T&O'C s. 7–8: alkamistapa (äkillinen, vähitellen) ja ajoitus ovat eri asioita. | Ohjeteksti: "Alkamistapa ja ajankohta, esim. 'äkillisesti eilen illalla levossa'." Pikalauseet: "äkillisesti", "vähitellen", "eilen illalla levossa", "viikko sitten rasituksessa". |
| N7 | B | Lausepohja tuottaa raskaan, pilkkujen täyttämän jonon. | Todettu tulosteesta. | Ehdotettu uusi lausepohja alla (kokeiltava moottorilla ennen versiota). |
| N8 | C | Aiempi vastaava vaiva puuttuu oirekentistä. Se on vain tulosyyn pikalauseessa. | T&O'C s. 8: oliko samanlaista aiemmin, milloin viimeksi voinut täysin hyvin. | Lisää "Aiempi vastaava" tekstikenttä tai pikalause kulku-kenttään. |

Ehdotetut kenttien ohjetekstit:

- **Sijainti ja säteily:** "Pyydä potilasta näyttämään kohta (yhdellä sormella vai koko kädellä). Säteileekö kipu muualle?"
- **Laatu:** "Potilaan omin sanoin, älä tarjoa vaihtoehtoja ensin."
- **Voimakkuus:** ks. N5.
- **Kesto ja ajallinen kehitys:** "Jatkuva vai kohtauksittainen? Kuinka kauan kohtaus kestää ja kuinka usein se tulee? Pahenemassa vai helpottamassa?"
- **Pahentavat ja lievittävät tekijät:** "Rasitus, ruokailu, asento, hengitys, liike, lääkkeet. Mikä on auttanut?"
- **Liitännäisoireet:** "Muut oireet, jotka tulevat samaan aikaan (esim. hikoilu, pahoinvointi, rytmihäiriön tunne)."

Ehdotetut laadun pikalauseet:

puristava · painava · pistävä · terävä · polttava · repivä · jomottava · sykkivä · vihlova · kouristava · aaltoileva · tylppä

Ehdotetut kesto ja ajallinen kehitys -pikalauseet:

jatkuva · ajoittainen, kestää minuutteja · kohtauksittainen, 2–3 kertaa viikossa · pahenemassa · helpottanut · aaltoileva

Ehdotetut tekijöiden pikalauseet:

- "Pahenee rasituksessa, helpottaa levossa."
- "Pahenee syvään hengittäessä tai liikkuessa."
- "Helpottaa istuma-asennossa tai eteen taivuttaessa."
- "Helpottaa ruokailun jälkeen." / "Pahenee ruokailun jälkeen."
- "Helpottuu nitroglyseriinistä." (vain jos potilaalla on käytössä)
- "Herättää yöllä."

Esimerkki, oirekentän tuloste:

Nyt:

> *Rintakipu, alkanut eilen illalla äkillisesti, sijainti rintalastan takana, säteilee vasempaan käsivarteen, laadultaan puristava, voimakkuus 7/10, jatkuva. Pahenee rasituksessa. Hikoilua ja pahoinvointia.*

Ehdotus (uusi `itemTemplate` + 1–10-asteikko):

> *Rintakipu alkoi eilen illalla äkillisesti. Sijainti rintalastan takana, säteilee vasempaan käsivarteen. Laadultaan puristava, voimakkuus 7/10, jatkuva. Pahenee rasituksessa. Liitännäisoireina hikoilua ja pahoinvointia.*

Ehdotettu lausepohja:

```
{nimi}[ alkoi {alku}]. [Sijainti {sijainti}.] [Laadultaan {laatu}][, voimakkuus {voimakkuus}/10][, {kulku}]. [{tekijat}.] [Liitännäisoireina {liitannaiset}.]
```

(Tarkistettava: pilkkujen ja pisteiden siivous `cleanText`illa, kun jokin kentistä jää tyhjäksi.)

#### Taudinkulku, yleisoireet, oirekysely ja toiminnot

| # | Pri | Löydös | Perustelu ja lähde | Ehdotus |
| --- | --- | --- | --- | --- |
| N9 | A | Oirekysely toistaa pääoireen: jos potilaan pääoire on rintakipu ja siihen vastataan oirekyselyssä "kyllä", teksti sisältää molemmat: *"Rintakipu, alkanut … Rintakipua ja hengenahdistusta."* Ohjeteksti sanoo "joita ei ole kuvattu edellä", mutta sovellus ei estä päällekkäisyyttä. Esimerkkipotilaalla (`export.esimerkki-rintakipu.json`) sama päällekkäisyys on todettavissa. | Selkeys ja kliininen tarkkuus (kirjaus ei saa vaikuttaa kahden eri oireen kuvaukselta). | **Päätös tarvitaan**, ks. ratkaisuvaihtoehdot alla. |
| N10 | B | Kyselyn peitto on kapea. PT:n elinjärjestelmäkysymykset kattavat myös silmät, korvat-nenä-suu, ihon, hermoston lisäoireet ja psyyken kaksi puolta (masennus ja ahdistus). | PT ptn00012 (taulukko 1). T&O'C s. 9–12 (Questions box 1.1, systems review). MacLeod s. 13. | Lisää 10 kysymystä, ks. alla. |
| N11 | B | "Masentuneisuus" kattaa vain toisen PT:n kysymyksistä ("Oletteko masentunut tai ahdistunut?"). | PT ptn00012: psyyke. T&O'C s. 19: mieliala ja anhedonia. | Nimeä "Masentuneisuus", lisää erillinen "Ahdistuneisuus". |
| N12 | B | "Yleisoireet" ja "Toiminnot" menevät osittain päällekkäin (tahaton laihtuminen ja paino, väsymys ja toimintakyky). Ristiriita on mahdollinen (*"Ei tahatonta laihtumista."* ja *"Paino: laskenut 5 kg kolmessa kuukaudessa."*). | Todettu rakenteesta. | Lisää yleisoireiden ohjeteksti ja täsmennä "Paino"-kentän ohje, ks. alla. |
| N13 | B | "Potenssi" on vanhentunut ja kattaa vain miehet. Naisten seksuaalitoiminnot jäävät kokonaan kysymättä, vaikka ohjeteksti mainitsee seksuaalitoiminnot. | PT ptn00012: "sukupuolitoimintojen häiriöitä". PT ptn00011: kysy avoimesti ("Miten sairaus on vaikuttanut sukupuolielämäänne?"). | Nimeä kenttä "Seksuaalitoiminnot", näytä kaikille. Pikalauseet sukupuolen mukaan (ks. alla). |
| N14 | B | Normaalin kuvauksen pikalauseet ovat pelkkiä "normaali" ja "hyvä", eli lause ei kerro mitä on kysytty. | Käyttäjän vaatimus: normaalit pikalauseet kuvaavat normaalit löydökset. PT ptn00012: kysymykset ruokahalusta, suolesta, virtsaamisesta, unesta. | Uudet pikalauseet, ks. alla. |
| N15 | B | Taudinkulku-lohkolla ei ole pikalauseita. | Käytettävyys. PT ptn00010: kerro, miten vaiva on kehittynyt ja miten se vaikuttaa elämään. Bates s. 4: hoidot ja potilaan vaste. | Lisää ohjeteksti ja pikalauseet, ks. alla. |
| N16 | C | Potilaan oma käsitys ja huolet puuttuvat. | Bates s. 5: kirjaa potilaan reaktio oireisiin ja vaikutus elämään. PT ptn00011. | Lisää kenttä "Potilaan huolenaiheet" "Vaikutus toimintoihin" -lohkoon (tai pikalause toimintakykyyn). |

**N9: ratkaisuvaihtoehdot** (valitse yksi, moottorin muutos on tarpeen vain vaihtoehdossa B)

- **A. Pelkkä ohjeteksti.** "Kirjaa tähän vain oireet, joista ei ole kerrottu edellä. Oireet, jotka on kuvattu 'Oireet'-lohkossa, jätä tyhjäksi." Ei koodimuutosta, mutta luottaa käyttäjään.
- **B. Esitäyttö.** Oirekyselyn kohta täytetään automaattisesti (`copy`-sidonta tai sääntö) ja piilotetaan, kun oireryhmässä on samanniminen oire. Vaatii todennäköisesti moottorin tai säännön muutoksen, jolloin myös määrittelyä pitäisi päivittää.
- **C. Käännetään kysely "relevantteihin negatiiveihin".** Kysely sisältää vain "Ei"-vastauksiksi tarkoitettuja kysymyksiä, ja ohjeteksti kertoo sen.

Suositus: A heti, B jos päällekkäisyys haittaa käytössä. Tämä on päätös, jonka teet sinä.

Ehdotetut oirekyselyn lisäykset (jokaiselle `forms.part`):

| Kysymys | Osatekstinen muoto | Järjestelmä | Peruste |
| --- | --- | --- | --- |
| Pyörtyminen | pyörtymisiä | sydän | PT ptn00012, T&O'C s. 9 |
| Yöllinen hengenahdistus | yöllistä hengenahdistusta | sydän | T&O'C s. 9 (paroxysmal nocturnal dyspnoea) |
| Veriyskä | veriyskää | hengitys | T&O'C s. 9–10 |
| Oksentelu | oksentelua | ruoansulatus | PT ptn00012 |
| Nielemisvaikeus | nielemisvaikeutta | ruoansulatus | T&O'C s. 10 |
| Raajakipu kävellessä | raajakipua kävellessä | verisuonet | T&O'C s. 9 (claudication) |
| Ihottuma tai kutina | ihottumaa tai kutinaa | iho | PT ptn00012 |
| Näköhäiriöt | näköhäiriöitä | silmät | PT ptn00012 |
| Raajojen heikkous | raajojen heikkoutta | hermosto | T&O'C s. 11 |
| Ahdistuneisuus | ahdistuneisuutta | psyyke | PT ptn00012 |

(Kuulon heikkeneminen, mustelmataipumus ja jano ovat seuraava valinta, jos kysely halutaan vielä laajemmaksi. Ripuli ja ummetus kysytään jo "Suolen toiminta" -kentässä.)

Ehdotettu yleisoireiden ohjeteksti:

> Kuume, yöhikoilu ja tahaton laihtuminen (ns. B-oireet) sekä väsymys. Painon muutoksen suuruus ja aika kirjataan "Vaikutus toimintoihin" -lohkon painokenttään.

Ehdotetut pikalauseet, "Vaikutus toimintoihin":

| Kenttä | Ehdotus |
| --- | --- |
| Ruokahalu | "hyvä, syö säännöllisesti" · "heikentynyt, syö vähän" · "lisääntynyt" |
| Paino | "ennallaan" · "laskenut 5 kg kolmessa kuukaudessa" · "noussut 3 kg kuukaudessa" |
| Suolen toiminta | "säännöllinen, ei verta tai limaa ulosteessa" · "ripulia, 5 kertaa päivässä" · "ummetusta" · "mustia ulosteita" · "veriulosteita" |
| Virtsaaminen | "normaali, ei kirvelyä eikä yöllistä virtsaamista" · "tihentynyt" · "kirvelyä virtsatessa" · "yöllä herää virtsaamaan 2 kertaa" · "virtsasuihku heikko" |
| Uni | "hyvä, nukkuu yöt heräämättä" · "heikentynyt, herää yöllä" · "herää hengenahdistukseen" |
| Seksuaalitoiminnot | mies: "ennallaan, erektio normaali" · "erektiohäiriö"; nainen: "ennallaan" · "haluttomuutta" · "yhdyntäkipua"; kaikille: "ei kysytty potilaan toiveesta" |
| Toiminta- ja työkyky | "ennallaan, selviytyy arjesta ja työstä itsenäisesti" · "heikentynyt" · "sairauslomalla" |

Ehdotettu ohjeteksti ja pikalauseet, "Taudinkulku":

> Aikajärjestyksessä: aiemmat käynnit, tutkimukset ja hoidot ennen tuloa sekä niiden vaste. Kirjaa myös itsehoito ja vaste.

- "Ei aiempia käyntejä tämän vaivan vuoksi."
- "Kävi ensin terveysasemalla, jossa aloitettiin [lääke], vaste puutteellinen."
- "Oireet pahenivat vähitellen, ja potilas hakeutui hoitoon, kun [syy]."

---

## 4. Haastattelunäkymän looginen järjestys (anamneesi-askel)

Nykyinen askel "Anamneesi" sisältää 21 lohkoa: tulosyy, nykysairaus (5), esitiedot (11) ja tutkimustulokset (3).

### Hyvää

- Järjestys seuraa PT:n anamneesiluvun kulkua: nykysairaus ensin, sitten elintoiminnot, sitten aiempi terveydentila, suku ja sosiaaliset olot. Potilas ei joudu odottamaan tärkeintä.
- Konteksti-ohjaus (sukupuoli → gynekologiset tiedot, potenssi) on huomioitu rakenteessa.

### Löydökset

| # | Pri | Löydös | Perustelu | Ehdotus |
| --- | --- | --- | --- | --- |
| H1 | A | `perustiedot` (ikä ja sukupuoli) on vasta 6. lohko ja sijaitsee oireiden jälkeen. Sukupuolta tarvitsevat kentät (nykysairauden "Potenssi/Seksuaalitoiminnot", gynekologiset tiedot) kysytään sen edellä, jolloin ne eivät näy kysyttäessä. Johdettu järjestyksestä ja `showIf`-ehdoista, ei ajettu käyttöliittymässä. | `potenssi.showIf` käyttää `potilas.sukupuoli`-kontekstia, joka tulee lohkosta `perustiedot`. | Siirrä `perustiedot` askeleen ensimmäiseksi (ennen tulosyytä). Ikä ja sukupuoli tiedetään heti ja ne ovat tulosyyn kuvauksen taustaa. |
| H2 | B | Askel on yksi pitkä lista. Tulosyyn, kyselyn ja esitietojen välillä ei ole välitilinpäätöstä. | Käytettävyys. | Jaa kolmeen: (1) "Tulosyy ja nykysairaus" (perustiedot, tulosyy, oireet, taudinkulku), (2) "Yleisoireet ja elinjärjestelmäkysely" (yleisoireet, oirekysely, toiminnot), (3) "Esitiedot" (loput). Vaatii kokeilun käyttöliittymässä. |
| H3 | C | Askelen ohjeteksti on lyhyt ("Potilas istuu tai makaa. Tulosyy ja nykysairaus ensin, sitten esitiedot."). | T&O'C s. 7: ensin potilas johtaa keskustelua, sitten lääkäri kysyy täsmentäviä kysymyksiä. | Lisää ohjeteksti: "Anna potilaan kertoa ensin omin sanoin, kysy sitten täsmentäen. Arkaluonteiset kysymykset (alkoholi, sukupuolielämä) vasta, kun luottamus on syntynyt." (PT ptn00015). |
| H4 | C | Lohko `anamneesi.sairaalassa` puuttuu haastattelusta, vaikka se on anamneesin osa. Määrityksen kuvaus ei mainitse sitä. | Johdonmukaisuus. | Palaan asiaan, kun käsittelemme `sairaalassa` ja `tutkimustulokset`. |
| H5 | C | PDF-järjestys (perustiedot, herediteetti, toimintakyky, sosiaalinen, aiemmat sairaudet, …) poikkeaa haastattelujärjestyksestä (aiemmat sairaudet ensin, suku ja sosiaalinen perässä). PDF-järjestyksen on tarkoitus noudattaa HUS:n lomaketta (vaatimusmäärittely, luku "Yleiskertomuksen komponentit"). | Haastattelujärjestys noudattaa PT:tä, PDF HUS-lomaketta. | **Kysymys sinulle:** pidetäänkö PDF-järjestys ennallaan? Jos HUS-lomakkeen järjestys ei ole sitova, PT:n järjestys (sairaudet, leikkaukset, lääkitys, allergiat, suku, sosiaaliset olot, elintavat) olisi kliinisesti luontevampi. |

### Ehdotettu uusi järjestys (askel 1–3)

1. **Tulosyy ja nykysairaus:** `esitiedot.perustiedot`, `tulosyy.syy`, `nykysairaus.oireet`, `nykysairaus.kulku`
2. **Yleisoireet ja elinjärjestelmäkysely:** `nykysairaus.yleisoireet`, `nykysairaus.oirekysely`, `nykysairaus.toiminnot`
3. **Esitiedot:** `sairaudet`, `leikkaukset`, `laakitys`, `yliherkkyydet`, `herediteetti`, `toimintakyky`, `sosiaalinen`, `elintavat`, `sukupuolielama`, `gynekologiset`, `matkat`, sitten `tutkimustulokset.*`

---

## Pääoireen mukautuvat lisäkysymykset (komponentti 1.0.2)

Pääoireen kentät (sijainti, laatu, voimakkuus 1–10, tekijät) sopivat vain kivulle. Kentät näkyvät nyt oireen tyypin mukaan.

**Toteutus (vaihtoehto A + tags):** oiretyyppi määritellään kerran pääoirelistan vaihtoehdon `tags`-ominaisuudessa, ja kentät käyttävät ehtoa `{ "field": "nimi", "tag": "kipu" }`. Uuden oireen tyypitys on yksi rivi. Ryhmän kentän `showIf` arvioidaan nyt kohteen omilla vastauksilla myös tekstissä (aiemmin vain lomakkeella), joten tyypin vaihtaminen ei tuo vanhoja vastauksia tekstiin.

| Tyyppi (`tags`) | Oireet | Lisäkysymykset |
| --- | --- | --- |
| `kipu` | rintakipu, vatsakipu, päänsärky, selkäkipu, nivelkivut, lihaskivut, raajakipu kävellessä, muu kipu | sijainti ja säteily, laatu (monivalinta), voimakkuus 1–10, tekijät |
| `hengenahdistus` | hengenahdistus, yöllinen hengenahdistus | rasituksen määrä (valinta), pahenee makuulla, vinkuva hengitys |
| `yska` | yskä | yskän laatu, ysköksen väri (limaiselle yskälle), pahenee yöllä |
| `kuume` | kuume | mitattu lämpö (°C), kuumeen kulku |
| `ruoansulatus` | pahoinvointi, oksentelu, ripuli | kertoja vuorokaudessa, oksennuksen tai ulosteen laatu, yhteys ruokaan |
| `huimaus` | huimaus | huimauksen luonne, asentoriippuvuus |
| `pyortyminen` | pyörtyminen | asentoriippuvuus, ennakko-oireet |
| (ei tyyppiä) | väsymys, muut oireet ja oma teksti | kuvaus |

Perusosa kuuluu kaikille: alkamistapa ja tilanne, kesto ja kehitys, itsehoito ja vaste, aiempi vastaava. Kuumeella "kuumeen kulku" korvaa "kesto ja kehityksen", jotta kulkua ei kysytä kahdesti.

### Päällekkäisyys oirekyselyn kanssa ja kyselyn kulku

Periaate: **pääoireen lisäkysymykset kuvaavat vain sitä oiretta. Muiden oireiden esiintyminen, myös liitännäisoireet, kysytään oirekyselyssä kerran.** Tarkistuksen löydökset ja korjaukset:

| Löydös | Korjaus |
| --- | --- |
| "Liitännäisoireet" -tekstikenttä toisti oirekyselyn kyllä-vastaukset | Kenttä poistettiin. Oirekyselyn ohje: "Pääoireen liitännäisoireet kysytään tässä, kerran." |
| Kuumeen lisäkysymys vilunväristyksistä oli myös yleisoireissa | Poistettu, ohje viittaa yleisoireisiin |
| Ysköksen väri ja ruoansulatuksen laatu sisälsivät vaihtoehdon "verta", mutta veriyskä ja verinen uloste ovat kyselyn omia kohtia | Veri poistettu vaihtoehdoista. Uusi kyselyn kohta **Verioksennus** (aiemmin oksentelun tarkenteen pikalause), ja oksentelun tarkenteesta poistettiin "oksennuksessa verta" |
| Huimauksen luonteessa oli tajunnan menetys ja pyörtyminen, mikä on kyselyn oma kohta | Poistettu. Pyörtyminen on oma oiretyyppinsä (ennakko-oireet). Kuulo-oireet poistettu (kyselyn "Kuulon heikkeneminen") |
| Kuumeen kuumekäyrä ja yleinen "kesto ja kehitys" olivat päällekkäisiä | Kuumeella vain kuumeen kulku |
| Yskän "kesto (akuutti/krooninen)" olisi toistanut tulosyyn alkamisajan | Ei lisätty |

Kyselyn kulku (haastattelussa vaiheet 1 ja 2):

1. **Tulosyy:** syy, alkamisaika ja lähettäjä.
2. **Pääoireet:** oire valitaan, ja lisäkysymykset mukautuvat tyyppiin. Valittu oire piiloutuu kyselystä.
3. **Taudinkulku:** kertomus (aiemmat käynnit, miksi hoitoon nyt).
4. **Oirekysely:** yleisoireet ja elinjärjestelmät. Tulosyynä tai pääoireena kuvattu oire ei näy, ja kaikki muut oireet kysytään tässä kerran (myös pääoireen liitännäisoireet), tarvittaessa tarkenteella.

Testit tarkistavat, ettei lisäkysymys ole nimeltään kuin kyselyn oire, ettei lisäkysymysten vaihtoehdoissa kysytä verta, pyörtymistä, vilunväristyksiä tai kuuloa, ja että kyselyn oire ja sen kanssa liitännäisenä kysyttävä oire ovat edelleen näkyvissä.

## Haastattelun rakenne (H1–H5)

Haastattelun anamneesi-vaihe oli yksi 29 lohkon lista, jonka järjestys oli vanhentunut nykysairauden uudistuksen jälkeen. Uusi rakenne:

| Vaihe | Lohkot | Peruste |
| --- | --- | --- |
| **1. Perustiedot ja pääoire** | ikä ja sukupuoli, tietolähde, tulosyy, pääoireet, taudinkulku | H1: sukupuoli ja lähde ensin (Bates s. 3–4), ja pääoireet kuvataan ennen kyselyä, jotta kysely voi piilottaa jo kuvatut oireet |
| **2. Oirekysely** | yleisoireet, kahdeksan elinjärjestelmää, lähtötason toimintakyky, vaikutus toimintoihin | Lähtötaso heti ennen muutosta, johon sitä verrataan (C9) |
| **3. Esitiedot** | sairaudet, leikkaukset, lääkitys, yliherkkyydet, herediteetti, sosiaalinen tilanne, elintavat, sukupuolielämä, gynekologiset tiedot, matkat | Potilaan tiedot Potilaan tutkimisen järjestyksessä |
| **4. Tutkimustulokset ja hoito** | EKG, laboratorio, kuvantaminen, aloitetut hoidot, hoitovaste | H4: luetaan asiakirjoista, ei potilaalta, joten ne ovat omana vaiheenaan, ja `sairaalassa`-lohkot ovat nyt mukana |
| 5–11 | Alkutarkastelu ja mittaukset … Lopuksi | Ennallaan |

| Päätös | Toteutus |
| --- | --- |
| H1 | `esitiedot.perustiedot` on koko haastattelun ensimmäinen lohko. Testi varmistaa, että jokainen lohko, joka käyttää kontekstia (sukupuoli, tulosyyt), tulee vasta sen lähteen jälkeen. |
| H2 | Anamneesi on neljässä vaiheessa, ja yksikään vaihe ei ole yli 18 lohkoa (testi). |
| H3 | Jokaisella vaiheella on ohje: pääoire ennen kyselyä, kysely elinjärjestelmittäin (Merkitse vastaamattomat: Ei), arkaluonteiset kysymykset vasta luottamuksen synnyttyä ja asiakirjat omana vaiheenaan. |
| H4 | Kaikki anamneesin ja statuksen lohkot ovat haastattelussa tasan kerran. Vain suunnitelma (5 lohkoa), lääkelista ja opettajan palaute jäävät tekstinäkymään, ja haastattelun kuvaus kertoo sen. |
| H5 | PDF:n järjestys (tulosyy, esitiedot, nykysairaus) pidettiin ennallaan, koska se noudattaa HUS:n lomaketta. Haastattelu on erillinen järjestys, joka ei vaikuta PDF:ään (testi). `startSection` (tekstinäkymän aloitusosio) ei muuttunut. |

## 5. Avoimet asiat

Ei avoimia päätöksiä tämän arvioinnin osalta. Kaikki löydökset on käsitelty:

- Tulosyy ja esitiedot: T1–T9 (T7 jätettiin tekemättä) ja E1–E24 (E24 ei vaatinut muutosta, koska lomake on aikuisille).
- Nykysairaus: N1–N16, rakenteen uudistus (paketit 1 ja 2).
- Haastattelun rakenne: H1–H5.

Käsittelemättä ovat vielä tämän arvioinnin ulkopuoliset osat: statuksen osiot (`universalis` ja kuusi elinjärjestelmää), suunnitelma, lääkelista, tutkimustulokset ja sairaalassa-osio sekä opettajan palaute.
