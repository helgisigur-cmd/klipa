# Klípa

Leirapp fyrir krakka á spjaldtölvum og símum. Krakkar leira með fingrunum og búa
síðar til stuttar leirmyndir ramma fyrir ramma.

## Staðan: Áfangi 0, leirtilfinningin

Þetta er fyrsta prófunarútgáfan. Hún á bara að svara einni spurningu: *líður
leirinn eins og leir?*

- **Tvær leirdósir** neðst á skjánum, rauð og hvít (t.d. fyrir augu).
- **Klípa:** haltu fingri á dósinni. Því lengur sem haldið er, því stærri verður klípan.
  Dragðu hana út á borðið, eða slepptu henni í dósinni og þá skoppar hún út.
- **Rúlla:** strjúktu fram og til baka yfir klípu. Hún snýst undir fingrinum og verður
  smám saman að sléttri kúlu (*ding* þegar hún er orðin alveg kringlótt).
- **Festa:** dragðu klípu á aðra klípu. Hún sest þar sem fingurinn er, þrýstist
  aðeins saman við hina og festist (*plopp*). Klípur sem eru fastar saman færast saman.
- **Aftur í dósina:** dragðu klípu (eða leirhlut) aftur ofan í dósina.
- **Afturkall:** stóri hnappurinn niðri til vinstri. Allt vistast sjálfkrafa á tækinu.
- Leiráferð með fingraförum, hljóð búin til í rauntíma og titringur (á Android).

**Lokið þegar:** barn sem prófar brosir og vill halda áfram að klípa og festa, án
þess að vera sýnt hvernig.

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
| `js/main.js` | Senan, snerting, dósin, rúllun, festing, afturkall og vistun |
| `js/clay.js` | Lögun klípu: ójöfnur, oddur og flatir snertifletir með bólginni brún |
| `js/texture.js` | Fingraför í leirnum og viðarborðið, búin til í kóða |
| `js/sound.js` | Hljóð (Web Audio) og titringur |
| `sw.js` | Geymir appið á tækinu svo það virki án nets |
