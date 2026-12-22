# PAL · Play and Learn

**[Zahrát si](https://pal.neotvir.at/)** · asi 7 minut, na počítači i na telefonu, česky

> Nejdřív si zahraj. Zbytek stránky prozrazuje pointu.

![Čtyři scény ze hry: zahrada se schránkou, panel hejblátek, úkryt ve sněhu a odhalení](docs/pal.webp)

PAL je roztomilá hra, ve které je hráč celou dobu obětí sociálního inženýrství, aniž to tuší.
Najde ve schránce flashku, zachrání malého pomocníka a ten ho pak krok za krokem připraví o jméno,
kód z SMS i kontrolu nad počítačem. Na konci mu ukáže záznam toho, co opravdu udělal, a řekne,
jak stejný trik poznat mimo hru.

Hra nic neinstaluje ani nesbírá. Odpovědi zůstávají v prohlížeči. Odejít můžou jen dvě věci, a jen
když si o ně hráč řekne: certifikát na jeho e-mail a výsledek do Stopy na neotvir.at. Hlídá to sám
prohlížeč přes Content-Security-Policy.

## Spuštění

```bash
npm ci
npm run dev
```

Potřebuje Node 24. S `?debug` v adrese se dole ukážou šipky mezi scénami a editor textů,
`?scene=chest` otevře jednu scénu.

| Příkaz | Co udělá |
| --- | --- |
| `npm run check` | typy, testy, sestavení webu i offline `pal.html` |
| `npm run smoke` | otevře všech 16 scén sestavené hry v prohlížeči a schválně tři rozbije |
| `npm run playthrough` | robot dohraje celou hru (`-- --phone` na telefonu, `-- --zena` jako hráčka) |
| `npm run phones`, `npm run windows` | změří rozložení na skutečných velikostech displejů |
| `npm run unused` | najde kód, který nikdo nepoužívá |

Nasazuje se samo z větve `main`, když projdou testy a `smoke`.

## Jak je to postavené

TypeScript a Vite, bez frameworku a bez herního enginu. Obrázky se kreslí kódem do canvasu po
pixelech, okna a tlačítka jsou obyčejné HTML, takže hra jde ovládat i z klávesnice a se čtečkou.

| Složka | Co v ní je |
| --- | --- |
| `src/core` | jádro bez stránky: pořadí scén (`director`), záznam o hráči (`witness`), ukládání, rod hráče |
| `src/scenes` | jedna scéna, jeden soubor nebo složka: pravidla v `model`, kreslení v `art`, průběh v `index` |
| `src/content` | všechny texty, odděleně od kódu |
| `src/ui` | PALovo okno, bubliny, brouk, vlákno na telefonu |
| `src/pixel`, `src/audio` | plátno a jeho hodiny, hudba a zvuky |
| `src/editor` | editor textů přímo ve hře, načte se jen s `?debug` |
| `public/ar` | medvěd v rozšířené realitě: samostatná stránka s A-Frame a AR.js, hra sama je nenačítá |
| `api` | odeslání certifikátu e-mailem |

Tři pravidla, na kterých to stojí:

- **Scény nesoudí, jen svědčí.** Zapisují do záznamu, co hráč udělal, a odhalení se sestaví z něj.
  Nic si nevymýšlí a hráče, který odolal, neobviní.
- **Každá scéna po sobě uklidí** a snese odchod v kteroukoli chvíli.
- **Když se scéna rozbije, hráč nezůstane trčet.** Může ji zkusit znovu, nebo přeskočit.
