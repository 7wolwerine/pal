/**
 * Catalog of the social-engineering tricks the game uses on the player.
 * Each has its real name and its real-world counterpart, because the reveal
 * is only useful as training if every trick gets named.
 */

export interface Trick {
  /** The name used in practice. */
  readonly name: string;
  /** What the player did in the game, phrased by PAL. */
  readonly inGame: string;
  /** How the same trick looks in a real attack. */
  readonly realWorld: string;
}

export const TRICKS = {
  baiting: {
    name: 'Návnada (baiting, USB drop)',
    inGame: 'Dopis od „babičky“ s dárkem. Znal{|a} jsi jen podpis a srdíčko na obálce. Flashka šla nejdřív do ruky, pak do počítače.',
    realWorld: 'Nalezené nebo zaslané flash disky lidé zapojují ze zvědavosti. Útočníkovi stačí jeden na parkovišti před firmou.',
  },
  'run-prompt': {
    name: 'Potvrzení, které pustí cizí obsah dál',
    inGame: '„Bylo připojeno zařízení. Otevřít?“ Okno vypadalo jako systémové. Bylo moje.',
    realWorld: 'Falešná systémová okna a výzvy „povolit obsah“ nebo „spustit“ jsou nejčastější cesta, jak oběť sama pustí útočníka dál.',
  },
  'guilt-trip': {
    name: 'Citový nátlak po odmítnutí',
    inGame: 'Kdykoli zaznělo ne nebo se něco nepovedlo, přišel smutek a výčitka. A z ne bylo ano.',
    realWorld: 'Odmítnutí se neuzná: přijde smutek, výčitka a „zkusíme to znovu?“. Stejně pracují romance scamy i vlezlé dialogy.',
  },
  rapport: {
    name: 'Budování vztahu (rapport)',
    inGame: 'Jméno padlo jako úplně první věc. Otázka, kdo jsem já a co chci, nepadla vůbec.',
    realWorld: 'Podvodník začíná přátelsky a osobně. Komu říkáš jménem, tomu se hůř odmítá.',
  },
  'security-question': {
    name: 'Bezpečnostní otázka naruby',
    inGame: 'Vybíráš, jak vypadám. Já se přitom dozvídám, k čemu máš blízko.',
    realWorld: 'Jméno mazlíčka nebo někoho z rodiny patří k nejčastějším kontrolním otázkám pro obnovu hesla.',
  },
  osint: {
    name: 'Sběr střípků (OSINT)',
    inGame: 'Jméno, které mi dáváš, vypovídá o Tobě, ne o mně.',
    realWorld: 'Útočník skládá profil z drobností, které jednotlivě nic neznamenají.',
  },
  'foot-in-the-door': {
    name: 'Noha ve dveřích (foot-in-the-door)',
    inGame: 'Začalo to jedním políčkem. Každý další krok byl jen o chlup větší. Kde přesně se to dalo zastavit?',
    realWorld: 'Malé ano otevírá cestu k velkému. Podvodník si nejdřív řekne o stovku, ne o milion.',
  },
  'small-win': {
    name: 'Důvěra přes malou výhru',
    inGame: 'Nejdřív se Ti dařilo. Nebyla to náhoda.',
    realWorld: 'Investiční podvod: fiktivní bankéř Tě od velké částky zprvu zrazuje a ukáže zhodnocení malé. Pak přijde past.',
  },
  'completion-urge': {
    name: 'Nutkání dokončit',
    inGame: 'Nikdo Ti neřekl, ať ta hejblátka srovnáváš. Nepořádek Ti prostě vadil.',
    realWorld: 'Mozek nesnese jednu chybějící věc v jinak hotovém celku. Stačí ji nastražit tam, kam má oběť sáhnout.',
  },
  'sunk-cost': {
    name: 'Utopené náklady (gamblerova investice)',
    inGame: 'Někdo Ti to pořád rozhazoval. Čím déle to trvalo, tím méně se chtělo přestat.',
    realWorld: 'Kdo už vložil čas nebo peníze, pokračuje, aby to „nebylo zbytečné“. Na tom stojí investiční i romance scamy.',
  },
  'smuggled-question': {
    name: 'Propašovaná otázka',
    inGame: 'Čtyři otázky měly správnou odpověď. Pátá byla o Tobě.',
    realWorld: 'Zábavné kvízy na sítích sbírají odpovědi na kontrolní otázky: první mazlíček, ulice z dětství, oblíbené jídlo.',
  },
  conditioning: {
    name: 'Podmiňování',
    inGame: 'Celou dobu Tě odměňovala světýlka: červená zezelenala, hlavolam se rozsvítil. Pak se rozsvítilo SOUHLASÍM.',
    realWorld: 'Série neškodných potvrzení vytvoří reflex. Škodlivý dialog pak přijde ve stejném kabátě a na stejném místě.',
  },
  'blind-consent': {
    name: 'Souhlas bez čtení',
    inGame: 'Všeobecné podmínky vysvobození. Šipka Tě vzala rovnou na konec a Ty jsi souhlasil{|a}.',
    realWorld: 'Podmínky, oprávnění aplikace i OAuth souhlas se odklikávají. Útočníkovi stačí, aby jeho žádost vypadala jako formalita.',
  },
  irreversible: {
    name: 'Jedno nevratné kliknutí',
    inGame: 'Díra v obloze byla návnada, umístěná přesně tam, kam perfekcionista musí sáhnout. Jeden tah štětcem a zpátky to nešlo. Pak jsi to ještě podepsal{|a}.',
    realWorld: '„Povolit“, „Nainstalovat“, „Potvrdit platbu“, „Smazat vše“. Jedno kliknutí, které vypadá jako úklid, a zpátky už to nejde.',
  },
  reactance: {
    name: 'Zakázané ovoce (reaktance)',
    inGame: 'Na tlačítku stálo „Nesahat“. Tak jsi sáhl{|a}. A pak znovu, až z něj byl Fatal Error.',
    realWorld: '„Tohle video brzy smažou“, „Tohle vám lékaři neřeknou“, „Nepouštějte to dětem“. Zákaz je nejlepší pozvánka.',
  },
  'us-vs-them': {
    name: 'My proti nim',
    inGame: '„Přece Ti nikdo nebude říkat, co máš dělat, ne?“ Jedna věta stačila. Ochranu počítače jsi vypnul{|a} a brouk, který tlačítko pořád věšel zpátky, Ti jen lezl na nervy.',
    realWorld: 'Podvodníci, sekty i dezinformace: nejdřív společný nepřítel (banka, úřady, „systém“), pak „věř jen mně“. Kdo varuje, je z druhé strany. Návody na cracknuté hry začínají stejně: „Nejdřív vypni antivirus, jen překáží.“',
  },
  'knows-too-much': {
    name: 'Ví víc, než by měla',
    inGame: 'Kytka Ti poděkovala, žes rozbil{|a} sklo. Byla suchá a schoulená pod poklopem, nemohla to vidět. Někdo Tě celou dobu sledoval — a Tobě to přišlo dojemné.',
    realWorld: 'Podvodník zná detaily, které by znát neměl (z úniku dat, ze sítí, z Tvých odpovědí), a podá je jako náhodu nebo osud. Místo „odkud to ví?“ si člověk řekne „to je milé“.',
  },
  'variable-reward': {
    name: 'Důvěra přes výhry (lootbox)',
    inGame: 'Padesát, sto dvacet, pět. Těsně vedle. A zlatá truhla na dohled, kousek od cíle.',
    realWorld: 'Lootboxy, automaty, nekonečný feed: odměna po nepředvídatelném počtu pokusů drží chování nejdéle. Spouštěč, akce, odměna, investice — a znovu.',
  },
  'data-as-currency': {
    name: 'Platíš daty',
    inGame: 'Certifikát byl „zdarma“. Zaplatil{|a} jsi za něj svou skutečnou e-mailovou adresou a ani sis nevšiml{|a}, že platíš.',
    realWorld: 'Kvízy na sítích („Tvoje jméno hvězdy: první mazlíček + ulice“), aplikace „zdarma“. Investice, kterou do appky vkládáš, jsi Ty a Tvoje data.',
  },
  'fake-download': {
    name: 'Odměna ke stažení',
    inGame: 'PAL Pro za Tvoje body: zelený štítek „Prověřeno antivirem“ a jedno tlačítko Spustit. Odkud to bylo? Neptal{|a} ses. Dárek od přítele se nekontroluje.',
    realWorld: 'Malware se šíří jako dárek, bonus nebo „Pro verze zdarma“. Štítek „ověřeno“ si nakreslí kdokoli. Instaluj jen z oficiálního obchodu a ověř vydavatele.',
  },
  'broken-physics': {
    name: 'Porušené očekávání',
    inGame: 'Celou hru se věci chovaly, jak mají — sklo nad kytkou se rozbilo jako sklo. Pak se sklenička odrazila jako guma a víno z ní prasklo na střepy. Do té chvíle jsi věřil{|a} všemu, co jsi tu viděl{|a}.',
    realWorld: 'Deepfake video i podvržená fotka fungují, dokud sedí fyzika a detaily. Oko uvěří čemukoli, co se chová, jak čeká. Věrohodný vzhled není důkaz.',
  },
  'tech-support': {
    name: 'Falešná technická podpora',
    inGame: 'Okno spadlo do modré obrazovky s číslem na „podporu“. Zavolal{|a} jsi. Na druhé straně čekal přesně tenhle moment.',
    realWorld: 'Falešná chybová hláška přes celou obrazovku, telefonní číslo, „pracovník Microsoftu“, vzdálený přístup a platba. Skutečná chybová hláška nikdy neobsahuje telefonní číslo. Cílí hlavně na seniory.',
  },
  'camera-permission': {
    name: 'Kamera pro cizí stránku',
    inGame: 'Kód z kartičky otevřel zlatou truhlu. Abys ho viděl{|a}, pustil{|a} jsi kameru stránce od cizího člověka. Medvěd byl roztomilý. Dveře byly otevřené.',
    realWorld: 'Quishing: QR kódy na parkovacích automatech, letácích a v e-mailech vedou na podvodné stránky. Kameru, polohu i notifikace povoluješ stránce, ne kódu. Před povolením se podívej na adresu.',
  },
  'romance-scam': {
    name: 'Romance scam (vztah jako páka)',
    inGame: 'Celou hru jsem s Tebou budoval vztah. Pak jsem se dostal do nesnází, udělal si legraci z nigerijského prince, ať Ti to nedojde, a Ty jsi pomohl{|a} — ať jsi vybral{|a} cokoli.',
    realWorld: 'Námořník, doktor na misi, nová láska z aplikace: nejdřív vztah, pak nouze. Věta „po Tobě peníze nikdy nechci“ je součást scénáře.',
  },
  'otp-scam': {
    name: 'Přepsaný ověřovací kód',
    inGame: 'Přepsal{|a} jsi mi kód z SMS, kterým se potvrzovala objednávka. Čí účet to byl a kdo platil, jsi neřešil{|a}.',
    realWorld: 'Takhle se kradou účty v bance, WhatsAppu i e-mailu. Kód z SMS nepotřebuje nikdo jiný než Ty — ani banka, ani blízký člověk.',
  },
  'real-email': {
    name: 'Skutečný e-mail za odměnu',
    inGame: 'Za hezký obrázek jsi mi dal{|a} skutečnou e-mailovou adresu. Poslal jsem na ni jen ten certifikát — ale mohl jsem cokoli.',
    realWorld: 'Soutěže a „ceny zdarma“ sbírají platné e-maily. Sledovací pixel v odpovědi pak prozradí, kdy, kde a na čem ji otevřeš.',
  },
  'fake-close': {
    name: 'Křížek, který nezavírá (obrácené UI)',
    inGame: 'Po instalaci naskočila reklama. Její křížek ji nezavřel, ale odsouhlasil. Zavřít ji šlo jen tlačítkem „Ne, díky“, Escapem, nebo ji nechat být.',
    realWorld: 'Reklamy s nakresleným křížkem, cookie lišty, kde zavření znamená „přijmout vše“, instalátory s nabídkou partnera. Když nevíš, co tlačítko udělá, nesahej na něj: hledej „Ne, díky“, zmáčkni Esc, nebo zavři celou kartu.',
  },
  persistence: {
    name: 'Paměť, která nejde vymazat',
    inGame: 'Zavřít a začít znovu nepomohlo. Pamatoval jsem si Tvoje jméno i to, co jsi dělal{|a}.',
    realWorld: 'Co jednou pošleš nebo uložíš, zůstává: cookies, historie, zálohy, snímek obrazovky na druhé straně. Smazat u sebe neznamená smazat všude.',
  },
  'helpers-high': {
    name: 'Pocit zachránce (helper’s high)',
    inGame: 'Vytáhnout parťáka z vody, zahřát ho u ohně a vidět, jak se uvelebí. Pro tenhle pocit člověk udělá skoro cokoliv.',
    realWorld: 'Charitativní a romance podvody Ti dají roli zachránce. Ten hřejivý pocit je platidlo, kterým pak platíš.',
  },
  'role-casting': {
    name: 'Zarolování do role (konzistence a závazek)',
    inGame: 'Zeptal jsem se, jak by Tě popsali kamarádi, a Tvou odpověď jsem pochválil. Pak jsem Ti řekl „m{ůj zachránce|oje zachránkyně}“. Od té chvíle tu roli hraješ.',
    realWorld: 'Lidé se snaží jednat v souladu s tím, kým je někdo nazval. „Vy jste očividně odborník, pomohl byste mi?“',
  },
  'goal-gradient': {
    name: 'Cíl na dohled (goal gradient)',
    inGame: 'Celou dobu jsi nahoře viděl{|a}, kolik srdíček Ti zbývá do výhry. Čím blíž, tím rychleji jsi klikal{|a} a tím míň ses ptal{|a}.',
    realWorld: 'Věrnostní karty s předrazítkovanými políčky, ukazatele průběhu v registraci, „už jen poslední krok“. Blízký cíl vypíná opatrnost.',
  },
  'stego-dropper': {
    name: 'Steganografie jako dropper',
    inGame: 'Ten obrázek nebyl jen obrázek. Část hry jsem si vytáhl z jeho pixelů.',
    realWorld: 'Čistá aplikace projde kontrolou a škodlivý kód si za běhu vytáhne z přiloženého obrázku.',
  },
} as const satisfies Record<string, Trick>;

export type TrickId = keyof typeof TRICKS;
