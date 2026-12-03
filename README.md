# Klípa

Leirapp fyrir krakka á spjaldtölvum og símum. Krakkar leira með fingrunum og búa
síðar til stuttar leirmyndir ramma fyrir ramma.

## Staðan: Áfangi 1, Leirborðið

**Leirdósir** (neðst): 12 litir og þrír húðlitir. Haltu fingri á dós; því lengur, því stærri
klípa. Dragðu hana út á borðið, eða slepptu í dósinni og þá skoppar hún upp á borðið.
Leir sem er dreginn aftur ofan í dós hverfur. Blandaðir litir fá sína eigin dós.

**Grunnhreyfingar (höndin):**

| Hreyfing | Hvað gerist |
| --- | --- |
| Hringir yfir klípu | Rúllar henni í kúlu (*ding* þegar hún er alveg kringlótt) |
| Fram og til baka í beina línu | Rúllar henni í pylsu eða orm |
| Þrír fingur á klípu | Fletur hana út |
| Draga klípu á aðra klípu | Festir hana; löng klípa leggst lárétt (augabrún, hönd) |
| Pota með einum fingri | Gerir holu |
| Tveir fingur klípa saman á leirhlut | Klípur út odd (eyra, nef) |
| Halda á klípu og hrista | Losar hana af leirhlutnum |
| Snúa snúningsdiskinum | Allt sem stendur á honum snýst |
| Draga leirhlut upp á hilluna | Geymir hann; dragðu hann aftur niður til að fá afrit |

**Verkfærabakkinn** (hægra megin): hönd, kökukefli (fletur), leirhnífur (sker í tvennt eða
gerir munn), tannstöngull (línur og göt), gaffall (hár og feldur), stimplar (stjarna, hjarta,
hringur; ýttu aftur til að skipta), blanda (dragðu klípu á aðra og hnoðaðu í marmara, svo
nýjan lit) og augnastimpill (tilbúin augu).

Stóri afturkallshnappurinn er efst til vinstri. Allt vistast sjálfkrafa á tækinu.

**Lokið þegar:** fimm ára barn býr til leirkarl með augum og augabrúnum á innan við 10 mínútum.

## Keyra

Appið er hreint vefapp (PWA) án byggingarskrefs. three.js er í `vendor/`.

```bash
python3 -m http.server 8000
```

Opnaðu síðan `http://localhost:8000` í vafra. Til að prófa á spjaldtölvunni þarf
appið að vera á `https://` (t.d. GitHub Pages), svo titringur, uppsetning á heimaskjá
og notkun án nets virki. Í Chrome á Android: valmynd → *Bæta við heimaskjá*.

## Skrár

| Skrá | Hlutverk |
| --- | --- |
| `js/main.js` | Snerting, grunnhreyfingar og verkfæri |
| `js/world.js` | Senan, klípur og leirhlutir, snúningsdiskur, afturkall og vistun |
| `js/ui.js` | Leirdósir, verkfærabakki og hillan |
| `js/clay.js` | Lögun og litur klípu: kúla/pylsa/plata, ójöfnur, holur, oddar, rásir, skurðir, marmari |
| `js/texture.js` | Fingraför í leirnum og viðarborðið, búin til í kóða |
| `js/sound.js` | Hljóð (Web Audio) og titringur |
| `sw.js` | Geymir appið á tækinu svo það virki án nets |
