# PAL

## Jak odpovídat

Vlastu zajímá, jestli to jede. Ne co se pokazilo a proč.

- **Žádné vysvětlivky.** Nepopisuj příčinu chyby, co jsi zkusil, cos pokazil ani jak to bylo předtím. Napiš, co je hotové, a jdi dál.
- Ideální odpověď je jedna až tři řádky: co se změnilo, kde to je, a případně jediná otázka, pokud bez ní nejde pokračovat.
- Technický detail uveď jen tehdy, když se na něj Vlasta zeptá, nebo když kvůli němu musí sama něco udělat.
- Příčiny a rozbory patří do commit message, ne do chatu.
- Žádné souhrny už řečeného, žádné omluvy, žádné sebemrskání.

## Jak pracovat

- Pushovat na `main`, jakmile je něco k otestování — stránka se nasazuje jen odtud.
- Ověřovat na skutečných rozměrech telefonů (`npm run phones`), ne na jednom.
- Po úpravě stylů restartovat dev server, jinak měření čte starou CSS.
