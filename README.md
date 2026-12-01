# Šabo stalas – virtuali paroda (paroda.lzb.lt)

Vieno puslapio statinė svetainė. Turinys laikomas atskirai nuo maketo (`content/`),
iš jo `npm run build` sugeneruoja paruoštą įkelti aplanką `dist/`.

## Struktūra

```
content/
  puslapis.yml          visi puslapio tekstai, galerijos, partneriai, poraštė
  objektai/*.md         „kolekcija“: po vieną failą kiekvienam pop-up objektui
media/
  nuotraukos/           originalios nuotraukos (B01__…, C01__… ir t. t.)
  logotipai/            partnerių logotipai
src/
  styles.css, main.js   dizainas ir interaktyvumas (be išorinių bibliotekų)
  fonts/                šriftai savo serveryje (latin + latin-ext)
scripts/
  build.mjs             generatorius: tekstai + nuotraukų optimizavimas → dist/
  serve.mjs             vietinė peržiūra
dist/                   GALUTINĖ SVETAINĖ – šį aplanką įkelti į serverį
```

## Darbas

```bash
npm install        # vieną kartą (Node 18+)
npm run build      # sugeneruoja dist/
npm run dev        # build + peržiūra http://localhost:4173
```

Nuotraukos automatiškai paverčiamos į WebP keliais pločiais (480–2400 px) ir rodomos
pagal ekrano dydį (`srcset`), visos – išskyrus pirmąją – kraunamos tingiai (lazy).
Pakartotinis build'as perdaro tik pasikeitusias nuotraukas.

## Kaip papildyti

**Naujas pop-up objektas (vila, vieta):** nukopijuoti bet kurį `content/objektai/*.md`, pakeisti
laukus (`pavadinimas`, `poantraste` – adresas, `nuotraukos`, `saltinis`, `nuorodos`) ir tekstą
po `---`. Nuotrauką įdėti į `media/nuotraukos/`. Kad objektas atsirastų puslapyje, jį reikia
susieti su sekcija `puslapis.yml` (`objektas: failo-vardas`). Bet kurį objektą galima atidaryti
tiesiogine nuoroda: `paroda.lzb.lt/#o-failo-vardas`.

**Nauja nuotrauka akimirkose (C) ar bendruomenės juostoje (E):** įdėti failą į `media/nuotraukos/`
ir pridėti eilutę atitinkamame `puslapis.yml` sąraše (`failas`, `alt`, nebūtinai `parasas`).

**Pagrindinė galerija (B):** pirmų 10 nuotraukų išdėstymas sukurtas pagal maketą (`.g-1`…`.g-10`
`styles.css`). Papildomos nuotraukos išsirikiuoja dviem stulpeliais po B10.

**Logotipai:** `LAIKINAS_*` failai – laikini. Gavus originalus, įdėti juos į `media/logotipai/`
ir pakeisti failo vardą `puslapis.yml` → `partneriai.logotipai`.

**Antraštės logotipas:** `puslapis.yml` → `nav.logotipas` (LZB horizontalus iš lzb.lt).
`failas_tamsiam` – ta pati versija baltu tekstu, rodoma atidarius mobilųjį meniu (juodas fonas).

## Pastabos

- Tekstai – patvirtinti užsakovės, netaisyti. `alt` aprašymai (neregintiesiems, puslapyje nematomi)
  sudaryti kūrėjo – užsakovė gali juos peržiūrėti `puslapis.yml` ir `objektai/*.md`.
- Su „reduce motion“ nustatymu visos animacijos išjungiamos, slenkanti juosta tampa
  rankiniu būdu slenkama.

## Peržiūra (GitHub Pages)

Kodas: `github.com/mildaslepaviciute/lzb-paroda` (šaka `main`, be `dist/`).
Peržiūros versija: https://mildaslepaviciute.github.io/lzb-paroda/ (šaka `gh-pages`).

```bash
npm run deploy:pages   # sugeneruoja peržiūrą su noindex ir įkelia į gh-pages
```

Peržiūroje įjungtas `noindex`, kad paieškos sistemos jos neindeksuotų vietoj paroda.lzb.lt.
Įprastas `npm run build` šio žymėjimo neprideda.
