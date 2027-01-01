# Apulinja-demo

Kuvitteellinen hätäsovellus, jossa soittaja näkee oman ambulanssinsa etenemisen.
**Simulaatio, ei yhteyttä hätäkeskukseen. Oikeassa hädässä soita 112.**

Kaikki pyörii selaimessa, joten palvelinta ei ole. Soittaja ja päivystäjä näkyvät samalla sivulla:
leveällä näytöllä vierekkäin, puhelimella yläreunan valitsimesta.

## Käynnistys omalla koneella

```bash
python3 -m http.server 8000
```

Avaa http://localhost:8000. Tiedostoa ei voi avata suoraan kaksoisklikkaamalla, koska selain estää silloin moduulit.

Testit: `npm test`

## Rakenne

| Tiedosto | Tehtävä |
|---|---|
| `js/simulaatio.js` | Ambulanssit, tehtävät ja se, mitä soittaja saa nähdä |
| `js/reitti.js` | Ajoreitin haku |
| `js/kartta.js` | Google Maps, OpenStreetMap ja varakartta |
| `js/soittaja.js` | Soittajan sovellus |
| `js/paivystys.js` | Päivystäjän näkymä |
| `js/paaohjelma.js` | Käynnistys ja kello |
| `tyyli.css` | Ulkoasu |

## Kartat

Oletuksena kartta tulee OpenFreeMapista ja reitit FOSSGISin OSRM-palvelusta. Avainta ei tarvita.
Reittipalvelu on tarkoitettu kevyeen käyttöön (enintään yksi haku sekunnissa).
Valittu paikka lähetetään reittipalveluun noin 10 metrin tarkkuudella.

### Google Maps käyttöön

1. Ota Google Cloudissa käyttöön **Maps JavaScript API** ja **Routes API**.
2. Luo avain ja rajaa se **ensin**: sallittu sivusto `https://KÄYTTÄJÄ.github.io/*` ja vain nämä kaksi rajapintaa.
3. Aseta päivittäiset käyttörajat ja budjettihälytys.
4. Lisää avain tiedostoon `js/asetukset.js`.

Pages-sivulla avain näkyy aina kaikille, joten rajaukset ovat ainoa suoja.

## Lisenssit

MapLibre GL JS (BSD) ja Onest-fontti (OFL) ovat kansiossa `vendor` lisensseineen.
Karttadata © OpenStreetMapin tekijät.
