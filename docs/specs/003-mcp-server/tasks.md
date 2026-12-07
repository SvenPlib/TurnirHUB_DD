# Lastni MCP strežnik TurnirHUB – naloge

Podlaga: [potrjeni načrt](plan.md), zlasti potrjene odločitve v §14. Aktualni zaključni pregled je prvi zapis v razdelku »Vrstni red in poročanje«; starejši zapisi so zgodovina. Poti so relativne na koren repozitorija.

Implementacija v mcp-server/ ostane ločena od backenda, ne spreminja sheme, migracij, AGENTS.md, CI/CD ali varnostnih pravil. Nobena naloga ne vključuje commita, pusha, mergea ali produkcijskih klicev.

## A. Implementacija in avtomatizirana preverjanja brez dejanskih poverilnic

Testi uporabljajo izmišljene podatke in nadzorovani fetch/Response, brez .env, dejanske prijave, API-ja ali baze. Uporabiti node:test in node:assert/strict. Testne primere pripraviti skupaj s pripadajočo implementacijo; naloge se zaključijo šele, ko testi prestanejo. Ob pisanju testov upoštevati projektni skill pisanje-testov v obsegu, ki velja za novo samostojno komponento.

- [x] **T01 – Pripraviti samostojen TypeScript projekt.**
  **Opis:** ustvariti mcp-server/ z ESM, Node 22, strict TypeScript in NodeNext; določiti build, typecheck, start in test po plan.md §2–3. Ne spreminjati obstoječih npm projektov.
  **Predvidene datoteke:** mcp-server/package.json, tsconfig.json, .gitignore.
  **Pogoj za zaključek:** konfiguracija določa src/ → dist/; node_modules/ in dist/ sta izključena iz Git; ni .env ali datoteke s sejo.
  **Način preverjanja:** pregled konfiguracij in npm skript; dejanski typecheck/build se preverita po T02 in po dodatku izvornih datotek. **Odvisnost:** nobena.

- [x] **T02 – Namestiti uradni SDK v2 in minimalne odvisnosti.**
  **Opis:** preveriti stabilne izdaje in peer dependencies; namestiti @modelcontextprotocol/server 2.x in zod 4.x ter razvojne typescript, @types/node za Node 22 in združljivi @modelcontextprotocol/client 2.x. Brez prehoda na SDK v1, dodatnega HTTP ogrodja ali dotenv.
  **Predvidene datoteke:** mcp-server/package.json, package-lock.json; lokalni node_modules/ kot neversioniran rezultat.
  **Pogoj za zaključek:** npm uspešno razreši združljive različice in lockfile; obstoječa lockfile datoteki ostaneta nespremenjeni. Če v2 ni dosegljiv, naloga ostane odprta z razlogom.
  **Način preverjanja:** rezultat namestitve in npm ls za navedene pakete; preveriti dejanske izvoze SDK glede na uradno dokumentacijo. Morebitno omrežno odobritev zahtevati po pravilih okolja. **Odvisnost:** T01.

- [x] **T03 – Dodati validacijo lokalne konfiguracije.**
  **Opis:** prebrati samo TURNIRHUB_API_URL, TURNIRHUB_AGENT_EMAIL in TURNIRHUB_AGENT_PASSWORD iz okolja. API privzeto http://localhost:3000; dovoliti le HTTP origin localhost ali 127.0.0.1 brez userinfo, poti razen korenskega /, query in fragmenta. Gesla ne trimati; napake ne izpisujejo vrednosti.
  **Predvidene datoteke:** mcp-server/src/apiClient.ts, test/apiClient.test.js.
  **Pogoj za zaključek:** veljavna konfiguracija se sprejme; manjkajoče poverilnice in nelokalni/neveljavni URL se zavrnejo brez HTTP klica.
  **Način preverjanja:** avtomatizirani primeri obeh dovoljenih gostiteljev, privzete vrednosti, prepovedanih naslovov in odsotnosti izmišljenega gesla v napakah. **Odvisnost:** T02.

- [x] **T04 – Implementirati prijavo in pomnilniško sejo.**
  **Opis:** POST /api/auth/login z JSON; preveriti odgovor 200, user z vlogo PLAYER ter token iz Headers.getSetCookie(). Hraniti samo token par in potrebni uporabniški ID v pomnilniku; ena deljena obljuba prijave za sočasne klice. Brez JWT_SECRET ali trajne shrambe.
  **Predvidene datoteke:** mcp-server/src/apiClient.ts, test/apiClient.test.js.
  **Pogoj za zaključek:** odložena prijava uspe z nadzorovanim odgovorom; druge vloge, manjkajoči token in neveljavno telo se zavrnejo. Neuspešna prijava ne pusti uporabne seje.
  **Način preverjanja:** prestreženi metoda, pot, telo in glave; Set-Cookie z Expires in dodatnim piškotkom; sočasna prijava natanko enkrat; brez tokena/gesla v rezultatih ali dnevnikih. **Odvisnost:** T03.

- [x] **T05 – Dokončati HTTP odjemalca in napake.**
  **Opis:** zaščitenim zahtevam dodajati Cookie; injicirati fetch; timeout 10 sekund za prijavo in ostale zahteve, redirect:error. Ločiti 400/401/403/404/5xx, ne-JSON, napačno uspešno telo, timeout in omrežne napake. Po 401 počistiti sejo brez ponovitve operacije; naslednji izrecni klic se lahko znova prijavi. Ne izvajati avtomatskih ponovitev POST.
  **Predvidene datoteke:** mcp-server/src/apiClient.ts, test/apiClient.test.js.
  **Pogoj za zaključek:** napake imajo varno kodo/status, samo dovoljena fields in po morebitnem POST informacijo o negotovem izidu. Surove glave, telesa in izjeme ne uidejo v izhod.
  **Način preverjanja:** nadzorovani odgovori za vse navedene napake, 401 → nov izrecni klic → prijava, 403 brez prijavne zanke in dokaz brez ponovitve POST. Timeout preveriti z nadzorovanim signalom/časom brez 10-sekundnega čakanja za vsak test. **Odvisnost:** T04.

- [x] **T06 – Pripraviti tovarno MCP strežnika, sheme in varne rezultate.**
  **Opis:** McpServer iz uradnega SDK v2, injicirani HTTP odjemalec in skupna pretvorba rezultatov/operativnih napak v MCP content z isError. Stroge Zod sheme: {} za list, trim name 1–60 in sport najmanj 1 za create, UUID 8-4-4-4-12 za get; neznane argumente zavrniti. Iz izhodov ekip izpustiti e-poštne naslove članov.
  **Predvidene datoteke:** mcp-server/src/server.ts, test/server.test.js.
  **Pogoj za zaključek:** skupna infrastruktura podpira tri orodja brez poljubnih URL-jev ali identitete v argumentih; napake SDK in operativne napake so ločene.
  **Način preverjanja:** pri dodajanju orodij v T07–T10 preveriti neveljavne in neznane argumente prek pravega MCP odjemalca, brez HTTP učinkov; izmišljene skrivnosti niso v serializiranih rezultatih. **Odvisnost:** T05.

- [x] **T07 – Dodati list_my_teams.**
  **Opis:** registrirati bralno orodje s readOnlyHint, brez argumentov; GET /api/teams/mine in preverjanje oblike `{ teams }`.
  **Predvidene datoteke:** mcp-server/src/server.ts, src/apiClient.ts, test/server.test.js, test/apiClient.test.js.
  **Pogoj za zaključek:** vrne prazen ali neprazen seznam s predvidenimi podatki, brez e-pošte; napaka ni prikazana kot prazen uspešen seznam.
  **Način preverjanja:** MCP tools/call z nadzorovanimi HTTP odgovori; pravilna pot, Cookie, filtriranje in napake. **Odvisnost:** T06.

- [x] **T08 – Dodati get_team.**
  **Opis:** registrirati bralno orodje; veljaven teamId preslikati v GET /api/teams/{teamId}. Pravico članstva preverja obstoječi backend.
  **Predvidene datoteke:** mcp-server/src/server.ts, src/apiClient.ts, test/server.test.js, test/apiClient.test.js.
  **Pogoj za zaključek:** vrne `{ team }`, loči 403 od 404 in zavrne neveljaven UUID pred HTTP.
  **Način preverjanja:** uspeh, manjkajoči/neveljavni ID, dodatni argumenti, 403 in 404 prek MCP; preveriti varno obliko rezultatov. **Odvisnost:** T07.

- [x] **T09 – Dodati create_team s potrjeno politiko ujemanja.**
  **Opis:** po validaciji izvesti GET mojih ekip; primerjati name in sport po trim, z razlikovanjem velikih/malih črk. Eno ujemanje tudi pri navadnem članstvu vrne created:false, nič ujemanj sproži en POST /api/teams in created:true, več ujemanj vrne AMBIGUOUS_TEAM s kandidati brez POST. Orodje označiti kot zapisovalno.
  **Predvidene datoteke:** mcp-server/src/server.ts, src/apiClient.ts, test/server.test.js, test/apiClient.test.js.
  **Pogoj za zaključek:** vse tri veje sledijo potrjenemu načrtu; neuspešen predhodni GET ne sproži ustvarjanja; telo POST vsebuje samo name in sport.
  **Način preverjanja:** nadzorovane veje nič/eno/več ujemanj, Test proti test, trim, 60/61 znakov, prazen šport, član brez kapetanske vloge ter natanko pričakovano število POST klicev. **Odvisnost:** T08.

- [x] **T10 – Preveriti sočasnost in negotov izid create_team.**
  **Opis:** odsek preverjanje–ustvarjanje zaporedno izvajati v eni pomnilniški vrsti. Ob napaki vrsto sprostiti. POST ne ponavljati po timeoutu, prekinitvi, 5xx ali napačnem uspešnem telesu; vrniti outcomeUnknown in napotek za list_my_teams.
  **Predvidene datoteke:** mcp-server/src/apiClient.ts oziroma src/server.ts glede na mesto ustvarjalnega toka; test/apiClient.test.js, test/server.test.js.
  **Pogoj za zaključek:** dva enaka sočasna klica v istem procesu ustvarita eno ekipo; naslednji klic po napaki deluje. Omejitev med procesi je izrecno dokumentirana, brez obljube globalne idempotentnosti.
  **Način preverjanja:** nadzorovan dvojnik stanja in vrstnega reda zahtev, dokaz enega POST, sprostitev vrste ter negotovi izidi brez avtomatskega ponavljanja. **Odvisnost:** T09.

- [x] **T11 – Dodati statični resource.**
  **Opis:** pripraviti opis modela in pravil po plan.md §9 ter registrirati turnirhub://docs/model-and-rules z MIME text/markdown. Brez dejanskih podatkov, gesel, hashov ali HTTP klicev.
  **Predvidene datoteke:** mcp-server/src/modelAndRules.ts, src/server.ts, test/server.test.js.
  **Pogoj za zaključek:** resources/list in resources/read vrneta pravi URI, MIME in vsebino; resource je dosegljiv brez prijave in dosegljivega API-ja.
  **Način preverjanja:** pravi SDK odjemalec s pomnilniškim transportom, preverjanje pravil in nič klicev nadomestnega fetch. **Odvisnost:** T10.

- [x] **T12 – Dodati stdio vstopno točko in avtomatiziran pregled zagona.**
  **Opis:** index.ts poveže konfiguracijo, tovarno McpServer in serveStdio iz SDK v2. stdout ostane samo MCP, stderr samo varna sporočila. Prijava je odložena do orodja.
  **Predvidene datoteke:** mcp-server/src/index.ts, test/server.test.js; src/server.ts po potrebi.
  **Pogoj za zaključek:** zgrajen proces se inicializira prek stdio, tools/list vrne natanko tri imena, resource se bere brez dejanskega API-ja; proces se čisto zapre in izpis ne pokvari protokola.
  **Način preverjanja:** SDK stdio odjemalec zažene node dist/index.js z izmišljenimi poverilnicami; initialize, tools/list, resources/list/read in zaprtje. Ločeno preveriti varno zavrnitev manjkajoče konfiguracije. **Odvisnost:** T11.

- [x] **T13 – Pripraviti README za uporabnika in demonstracijo.**
  **Opis:** napisati vsebino po plan.md §13: predpogoji, skripte, okolje brez skrivnosti, pomnilniška seja, tri orodja, resource, podvajanje/omejitve, Windows poti, Codex registracija in odpravljanje težav. Ročne korake jasno označiti.
  **Predvidene datoteke:** mcp-server/README.md.
  **Pogoj za zaključek:** navodila ustrezajo dejanski implementaciji; ne vsebujejo resničnih poverilnic, avtomatskega ustvarjanja računa, zagona migracij ali implicitne objave. Vsebujejo predlogo za zapis demonstracije.
  **Način preverjanja:** primerjava ukazov s package.json in lokalnim codex mcp add --help, pregled shem/izhodov in povezav; dejanska registracija ostane T16. **Odvisnost:** T12.

- [x] **T14 – Izvesti končna avtomatizirana preverjanja in zapisati rezultate.**
  **Opis:** v mcp-server/ izvesti npm run typecheck, npm run build in npm test. V backend/ in frontend/turnirHub/ izvesti zahtevana lint in teste po AGENTS.md. Frontend build samo ob vplivu nanj; ne odpirati zaščitenih .env.
  **Predvidene datoteke:** mcp-server/ iz prejšnjih nalog kot predmeti preverjanja; ta tasks.md za dejanske rezultate. Brez načrtovanih sprememb backenda/frontenda.
  **Pogoj za zaključek:** zahtevana preverjanja uspejo; dejanski izhodi in števila testov so zapisani, brez slabitve testov ali zamenjave dvojnikov z resničnimi računi. Neizveden obvezen pregled pomeni odprto nalogo z razlogom.
  **Način preverjanja:** poročila ukazov, ponovljen stdio test T12 in pregled obsega sprememb. Za obstoječa preverjanja uporabiti dokumentirane varne ekvivalente iz plan.md §11, če bi običajni ukazi brali .env. **Odvisnost:** T13.

## B. Ročni koraki z lokalnim okoljem in dejanskimi poverilnicami

Ti koraki niso del avtomatiziranih testov in se ne označijo kot opravljeni na podlagi dvojnikov. Poverilnice zagotovi uporabnik zunaj repozitorija; ne berejo se .env ali zaščitene datoteke. Registracija v uporabniško konfiguracijo in zapis demonstracijske ekipe zahtevata ustrezno uporabnikovo dovoljenje; potrditev zasnove sama tega ne dokazuje. Morebitni Docker Compose, seed ali druge zaščitene operacije niso vključene in zahtevajo ločeno dovoljenje.

- [x] **T15 – ROČNO: pripraviti lokalni API in namenski račun PLAYER.**
  **Opis:** uporabnik zagotovi delujoč lokalni API, namenski PLAYER in varno posredovanje TURNIRHUB_AGENT_EMAIL/PASSWORD procesu, ki zažene Codex; dogovoriti demonstracijsko ime in dovoljenje za ustvarjanje. MCP ne ustvarja računa.
  **Predvidene datoteke:** brez projektnih sprememb; dejansko okolje procesa izven repozitorija. Ta tasks.md za neskrivni zapis predpogojev.
  **Pogoj za zaključek:** lokalni origin je preverjen, račun PLAYER pripravljen in dovoljenje za demonstracijski zapis jasno. Poverilnice niso v dokazilih ali Git.
  **Način preverjanja:** uporabnikova potrditev okolja in vloge; po registraciji dejanski prijavni tok preveri T17. Brez izpisovanja okolja ali gesla. **Odvisnost:** T14.

- [x] **T16 – ROČNO: registrirati strežnik v Codex CLI.**
  **Opis:** po dovoljenju izvesti codex mcp add turnirhub -- node z absolutno potjo do dist/index.js in v uporabniški konfiguraciji dodati env_vars z imenoma poverilnic, po README. Ne zapisati dejanskih skrivnosti v TOML ali argumente ukaza.
  **Predvidene datoteke:** uporabniški ~/.codex/config.toml zunaj repozitorija (samo potreben vnos); ta tasks.md za rezultat. Brez sprememb varnostnih pravil.
  **Pogoj za zaključek:** codex mcp list pokaže registracijo, nova seja Codex doseže tri orodja in resource; proces ima dostop do potrebnih spremenljivk. Vnos ne podvoji obstoječe registracije.
  **Način preverjanja:** neskrivni rezultat registracije in dejanski pregled orodij/resource v Codex CLI. Celotne uporabniške konfiguracije ne izpisovati. **Odvisnost:** T15 in dovoljenje za registracijo.

- [x] **T17 – ROČNO: demonstrirati dejanske MCP klice proti lokalnemu API-ju.**
  **Opis:** v Codex uporabiti list_my_teams, create_team za vnaprej dogovorjeno novo ime ter get_team z vrnjenim UUID. Ponoviti create_team za isti name/sport in preveriti created:false; prebrati še resource. Prijava uporablja dejanske poverilnice samo interno v procesu.
  **Predvidene datoteke:** ta tasks.md za neskrivne rezultate; mcp-server/README.md samo za popravek navodil, če praksa pokaže napako. Lokalna baza dobi demonstracijsko ekipo samo ob odobrenem klicu.
  **Pogoj za zaključek:** dokazani sta vsaj dve različni dejansko uporabljeni MCP orodji; za celoten prikaz pisanja tudi create_team → created:true ter ponovitev → created:false brez druge ekipe. Če je obstoječa ekipa uporabljena samo za list/get, se bralna demonstracija zabeleži, zapisovalni del pa ostane nepreverjen. Ekipa je potrjena tudi v UI »Moje ekipe«.
  **Način preverjanja:** zapis datuma, lokalnega okolja, odjemalca, imen MCP klicev, neskrivnih argumentov, UUID in dejanskih rezultatov; preveriti pravilen kapetan/članstvo. Brez gesla, piškotka, prijavnih glav ali surovih dnevnikov. Napake in neizvedene dele zapisati; čiščenje podatkov ni avtomatski del naloge. **Odvisnost:** T16 in izrecno dovoljenje za demonstracijski zapis.

## Vrstni red in poročanje

### Zaključni pregled pred commitom – 7. 12. 2026

**Pripravljeno za Pull Request.** V tem koraku sta dopolnjena samo tasks.md in
mcp-server/README.md. Produkcijska koda in Git indeks nista spremenjena;
commit, push in merge niso izvedeni. Dokazila dejanske demonstracije v naslednjem
razdelku so povzeta po uporabnikovem poročilu, brez ponavljanja zapisovalnih klicev.

Ponovno izvedena preverjanja na Node **25.8.1**:

- `mcp-server/`: `npm run typecheck` in `npm test` uspeta; slednji vključuje
  `npm run build`, **47/47** testov, tudi SDK in stdio preverjanja.
- `backend/`: `npm run lint -- --ignore-pattern '**/.env*'` in `npm test`
  uspeta, **74/74** testov.
- `frontend/turnirHub/`: enak lint in Vitest prek
  `startVitest('test', [], { run: true }, { envDir: false })` s preverjanjem
  neuspešnih datotek, neobravnavanih napak in `ctx.close()` uspeta,
  **67/67** testov v šestih datotekah. Varni ekvivalenti preprečijo branje .env.
  Frontend build ni izveden, ker sprememba nanj ne vpliva.
- `git diff --check` in `git diff --cached --check` uspeta. Vseh 15 novih
  datotek je dodatno preverjenih z `git -c core.autocrlf=false
  -c core.whitespace=trailing-space,space-before-tab,cr-at-eol diff --no-index
  --check -- /dev/null <datoteka>`: brez izpisa napak; koda 1 pri no-index
  pomeni razliko nove datoteke, ne napake presledkov.
- Pregled imen in vsebine teh datotek za zasebne ključe, značilne oblike
  dostopnih žetonov/JWT in URL-je s poverilnicami ni pokazal resničnih skrivnosti.
  Edino vzorčno ujemanje je izmišljeni URL v testu zavračanja konfiguracije
  (`test/apiClient.test.js`, vrstica 31). Testne poverilnice in piškotki so
  izmišljeni. Zaščitene datoteke niso bile brane; Git opozori na nedostopni
  mapi private/secrets, zato njuna vsebina ni predmet pregleda.
- `git status`: samo dve novi mapi spodaj; nobenih sprememb sledljivih datotek
  ali pripravljenih datotek v indeksu. `dist/` in `node_modules/` sta potrjeno
  izključena z `git check-ignore`. Uporabiti izrecni seznam datotek za dodajanje.

Celotni seznam **15 datotek za commit**:

```text
docs/specs/003-mcp-server/plan.md
docs/specs/003-mcp-server/tasks.md
mcp-server/.gitignore
mcp-server/README.md
mcp-server/package-lock.json
mcp-server/package.json
mcp-server/src/apiClient.ts
mcp-server/src/index.ts
mcp-server/src/modelAndRules.ts
mcp-server/src/server.ts
mcp-server/test/apiClient.test.js
mcp-server/test/foundation.test.js
mcp-server/test/sdkIntegration.test.js
mcp-server/test/server.test.js
mcp-server/tsconfig.json
```

Preostala omejitev: izvajanje na dejanskem Node 22 še ni preverjeno; tipi so
za Node 22.20.7. Preprečevanje podvojitev velja za isti proces in ni globalno
jamstvo med več procesi ali brskalnikom. Obvezna PR preverjanja ostajajo veljavna.

### Zaključek T15–T17 – 7. 12. 2026

**Aktualno stanje: T15–T17 so zaključene, vključno s preverjanjem preprečevanja podvojitev, branjem vira in uporabnikovim pregledom v UI.** Ta zapis dokumentira demonstracijo v Codex proti lokalnemu API-ju po uporabnikovih dokazilih; v tem dokumentacijskem koraku dejanski klici niso bili ponovljeni.

- **T15:** delujoče lokalno okolje, namenski račun in posredovanje poverilnic procesu so omogočili uspešno prijavo in ustvarjanje dogovorjene ekipe. Kapetan je **MCP Agent**. Poverilnice niso del dokazil.
- **T16:** registrirani MCP je v Codex omogočil vse tri spodaj navedene klice. Za pisalni klic je bil začasno omogočen `approval_mode = "approve"` in nato odstranjen. V tem koraku uporabniška konfiguracija ni bila brana ali spreminjana.
- **T17:** `list_my_teams` z `{}` je vrnil **0 ekip** (`teams: []`). `create_team` z `{"name":"MCP demonstracija","sport":"Nogomet"}` je ustvaril ekipo (`created: true`) z ID **fc9922c5-16a8-4498-8a5f-9eada8b479f8**. `get_team` z `{"teamId":"fc9922c5-16a8-4498-8a5f-9eada8b479f8"}` je uspešno vrnil njene podatke: **MCP demonstracija**, **Nogomet**, kapetan **MCP Agent**.

S tem sta dokazana dejansko branje in pisanje prek treh različnih MCP orodij. Uporabnik je za zaključni pregled dodatno potrdil:

- Ponovni `create_team` z `{"name":"MCP demonstracija","sport":"Nogomet"}` je vrnil `created:false` in obstoječi ID `fc9922c5-16a8-4498-8a5f-9eada8b479f8`. Preverjanje preprečevanja podvojitev je uspešno; klic je uporabil obstoječo ekipo.
- Vir `turnirhub://docs/model-and-rules` je bil uspešno prebran prek MCP.
- Uporabnik je v aplikaciji »Moje ekipe« preveril ekipo **MCP demonstracija**, šport **Nogomet**, **en član**, kapetan **MCP Agent**.

Izpis `codex mcp list` ni priložen; delujoča povezava je dokazana z dejanskimi MCP klici in branjem vira. Starejši zapisi spodaj opisujejo stanje pred demonstracijo.

Reproducibilen primer je v [README](../../../mcp-server/README.md). Spremenjena sta samo tasks.md in README; brez produkcijske kode, poverilnic ali commit/push/merge.

### Zaključek T07–T14 – 7. 12. 2026

**Stanje ob zaključku tega koraka: T07–T14 so dokončane.** Spodnji starejši razdelki so zgodovina posameznih korakov, ne trenutne omejitve ali rezultati. T15–T17 so bile takrat še odprte; njihov zaključek je dokumentiran zgoraj.

| Naloga | Dokaz zaključka |
| --- | --- |
| T07 | Obstoječi list_my_teams vrne prazen/neprazen seznam, filtrira e-pošto in varno ločuje napako od praznega uspeha. Preverjeno prek uradnega SDK Client in nadzorovanega ApiClient/fetch. |
| T08 | getTeam po validaciji normalizira UUID poti ter primerja UUID odgovora neodvisno od velikosti črk. SDK regresija preveri velik vhod/mali odgovor, mali vhod/velik odgovor in zavrnitev resnično drugega ID. SDK testi pokrijejo manjkajoč/neveljaven ID, dodatne argumente ter ločitev HTTP 403/404. |
| T09 | SDK testi preverijo 0/1/več ujemanj, trim, Test/test, navadnega člana, mejo 60/61 znakov, prazen šport, dovoljena polja POST in neuspešen predhodni GET brez ustvarjanja. AMBIGUOUS_TEAM vrne oba kandidata brez POST. |
| T10 | Sočasna SDK klica z nadzorovanim stanjem izvedeta en POST in vrneta created:true/false. Dva nova deterministična timeout testa prekineta POST med čakanjem na odgovor oziroma med branjem JSON, potem ko je dvojnik zapis že sprejel. Oba vrneta OUTCOME_UNKNOWN/outcomeUnknown z napotkom za list_my_teams, ne razkrijeta surove izjeme, ne ponovita POST in sprostita vrsto. Naslednji izrecni klic ponovno bere seznam ter vrne created:false brez drugega POST. Obstoječi testi dodatno pokrivajo 5xx, omrežno napako in napačen uspešen odgovor. |
| T11 | Uradni SDK preveri resources/list/read, URI turnirhub://docs/model-and-rules, text/markdown in vsebino modela/pravil brez HTTP klicev ali prijave. |
| T12 | SDK StdioClientTransport zažene dist/index.js, inicializira povezavo, prebere tri orodja ter vir in se zapre brez stderr ali protokolnih napak. Dodatni test strogo razčleni celoten stdout in potrdi samo štiri pričakovane MCP odgovore JSON-RPC, brez drugih izpisov; proces po EOF konča s kodo 0. Manjkajoča konfiguracija je ločeno preverjena z varno napako. |
| T13 | README je posodobljen: dejanske odvisnosti, namestitev, typecheck/build/test, neposreden node in npm start, konfiguracija, seja, tri orodja, vir, primer poziva, ročna registracija, podvajanje/negotov izid, omejitev med procesi ter trenutne kode napak. Avtomatizirani testi in dejanska demonstracija z namenskim računom so jasno ločeni. Sintaksa registracije je ponovno primerjana z lokalnim codex mcp add --help; registracija ni izvedena. |
| T14 | Vsa spodaj navedena preverjanja so uspešna, brez sprememb obstoječih projektov ali slabitve testov. |

Izvedena preverjanja:

- mcp-server/: `npm run typecheck` uspe, `npm run build` uspe, celotni `npm test` (vključuje build) uspe: **47/47**. Ciljani SDK sklop ima **14/14** testov. Novi primeri dopolnjujejo obstoječe teste, ne podvajajo implementacije orodij.
- backend/: `npm run lint -- --ignore-pattern '**/.env*'` in `npm test` uspeta: **74/74**.
- frontend/turnirHub/: enak lint uspe; testi prek `startVitest('test', [], { run: true }, { envDir: false })` s preverjanjem padlih datotek in `ctx.close()` uspejo: **67/67 v šestih datotekah**. To prepreči nalaganje .env. Frontend build ni izveden, ker ni vpliva nanj.
- `git diff --check` uspe. Ker sta mcp-server/ in specifikacija še neversionirana, je vsebina 15 izrecno navedenih izvornih/testnih/konfiguracijskih/dokumentacijskih datotek dodatno preverjena z `git -c core.autocrlf=false -c core.whitespace=trailing-space,space-before-tab,cr-at-eol diff --no-index --check -- /dev/null <datoteka>`, brez spreminjanja indeksa. Nastavitev cr-at-eol pravilno obravnava obstoječe Windows CRLF konce vrstic.

Izvajanje ostaja na Node **25.8.1**, tipi so za Node **22.20.7**; preizkus na dejanskem Node 22 ni bil izveden. Testi timeouta uporabljajo nadzorovan AbortController, ne desetsekundnega čakanja. Pripravljenost za registracijo in demonstracijo pomeni uspešno preverjeno lokalno implementacijo; ne pomeni že preverjenega resničnega API-ja ali računa.

Spremenjene datoteke tega koraka: mcp-server/src/apiClient.ts, mcp-server/test/sdkIntegration.test.js, mcp-server/test/server.test.js, mcp-server/README.md in ta tasks.md. MCP je pripravljen za ločeno pripravo namenskega računa/lokalnega API-ja, registracijo v Codex CLI in dogovorjeno demonstracijo. Nobena dejanska prijava ali ustvarjanje ekipe ni izvedeno. Ni dostopa do .env, sprememb backenda, sheme, migracij, CI/CD ali varnostnih pravil, ni commit/push/merge.

### Zaključek T02 in pregled obstoječih T07–T14 – 7. 12. 2026

**T02 je dokončana.** Uporabnik je namestil manjkajoče razvojne odvisnosti. `npm ls --depth=0` potrjuje @modelcontextprotocol/server@2.4.0, @modelcontextprotocol/client@2.4.0, @types/node@22.20.7, typescript@7.0.2 in zod@4.6.7; package.json in package-lock.json se ujemata. Oba SDK paketa uporabljata core 2.4.0 in zahtevata zod ^4.2.0; nameščena različica ustreza. Preverjeni so dejanski izvozi in deklaracije nameščenega klienta: Client, connect, listTools, callTool, listResources, readResource in StdioClientTransport iz ločenega /stdio izvoza. Brez novih namestitev ali sprememb produkcijske kode v tem koraku.

Dodan je `mcp-server/test/sdkIntegration.test.js` z dvema integracijskima testoma:

1. Uradni Client 2.4.0 in obstoječa tovarna McpServer prek SDK InMemoryTransport: inicializacija, identiteta/protokol strežnika, seznam treh orodij z oznakami, seznam/branje vira brez HTTP, uspešni list/create/get skozi dejanski ApiClient z nadzorovanim fetch, filtriranje e-pošte, ena prijava, neveljavni argumenti brez dodatnih HTTP učinkov ter varen isError za HTTP 403. Vse poverilnice, piškotek in podatki so izmišljeni; dejanskega REST prometa ni.
2. Uradni StdioClientTransport zažene zgrajeni dist/index.js: inicializacija, tools/list, resources/list/read, pravilna URI in MIME, zaprtje ter prazen stderr. Lokalni API ni potreben; nobeno orodje se v tem procesu ne kliče. Odjemalec uporablja privzeti initialize tok SDK v2; pogajanje novega protokola prek server/discover ni predmet teh testov.

Preverjanja tega koraka na Node 25.8.1: `npm run typecheck` uspe, `npm run build` uspe, `node --test test/sdkIntegration.test.js` uspe (2/2), celotni `npm test` uspe (35/35, vključuje build). Backend `npm run lint -- --ignore-pattern '**/.env*'` in `npm test` uspeta (74/74). Frontend enak lint in Vitest prek `startVitest('test', [], { run: true }, { envDir: false })`, preverjanja padlih datotek ter `ctx.close()` uspeta (67/67 v šestih datotekah). Frontend build ni izveden, ker spremembe nanj ne vplivajo. Tipi so zdaj za Node 22; izvajanje na dejanskem Node 22 še ni preverjeno.

#### Pregled obstoječe implementacije (brez zaključevanja T07–T17)

| Naloga | Kaj že obstaja in skladnost z načrtom | Preostale ugotovitve |
| --- | --- | --- |
| T07 | Registriran list_my_teams, stroga prazna shema, readOnlyHint, GET /mine, validacija in filtriranje članov. | Osnovni uspeh in napake so pokriti z obstoječimi testi; zdaj preverjen tudi dejanski SDK klic. |
| T08 | Registriran get_team, UUID 8-4-4-4-12, GET /teams/{id}, pogodba, ločitev 403/404. | Potrjena robna napaka: shema dopušča velike črke, primerjava `parsed.data.team.id !== teamId` pa zavrne enakovreden ID z drugačno velikostjo črk. Nadzorovani pregled z velikim vhodnim UUID in malim odzivnim UUID vrne CONTRACT. Naslednji poseg naj normalizira oba ID-ja in doda regresijski test. |
| T09 | Registriran create_team, trim in meje, primerjava name/sport z razlikovanjem črk, veje 0/1/več ujemanj, članstvo brez kapetanstva, dovoljena polja POST in zapisovalne oznake. | Jedro obstaja; celotna matrika vej še ni pokrita prek uradnega SDK klienta (obstoječi enotni testi preverjajo odjemalca). |
| T10 | Pomnilniška vrsta, sproščanje po napaki, brez ponavljanja POST, outcomeUnknown za omrežje/5xx/neveljaven uspeh in napotek za list_my_teams. | Manjka namenski avtomatiziran primer timeouta med POST; obstoječi timeout testi preverjajo prijavo/branje. Omejitev na isti proces je dokumentirana. |
| T11 | Statično besedilo in registerResource z dogovorjenim URI/MIME, modelom in pravili. | Branje brez prijave/HTTP zdaj preverita tudi uradna SDK klienta; implementacija ni bila dodajana ali spreminjana. |
| T12 | index.ts, serveStdio s tovarno, odložena prijava, varne napake na stderr, ločen test manjkajoče konfiguracije. | Zagon/seznami/branje/zaprtje zdaj uspejo tudi z uradnim StdioClientTransport; implementacija ostaja obstoječa. |
| T13 | README vsebuje pripravo, okolje, sejo, orodja, vir, podvajanje, registracijo in predlogo demonstracije. | Zastareli so odstavki o EACCES, tipih Node 26 in odsotnosti uradnega SDK testa. Odpravljanje težav navaja API_ERROR namesto sedanjih NETWORK/TIMEOUT/INVALID_JSON/CONTRACT. README v tem koraku ni popravljen. |
| T14 | Skripte typecheck/build/test in obstoječi regresijski sklopi obstajajo; zgoraj so aktualni rezultati. | Starejši zapisi pod tem razdelkom so zgodovinski. Preizkus na dejanskem Node 22 še manjka. |

Projekt je pripravljen za naslednji omejeni korak: odpraviti ugotovljeno napako UUID, dopolniti manjkajoče regresijske primere in uskladiti README. Za dejansko demonstracijo ostajajo priprava lokalnega API-ja in namenskega PLAYER, registracija v Codex ter odobrena demonstracija T15–T17. Noben od teh ročnih korakov ni izveden. Nova funkcionalnost T07–T17 ni implementirana; njihove obstoječe oznake so ostale nespremenjene in niso nova potrditev zaključka v tem koraku. Spremenjena sta samo ta dokument in nova integracijska testna datoteka. Brez .env, dejanske prijave, sprememb backenda/sheme/migracij/CI/CD/varnostnih pravil ali commit/push/merge.

### Omejeni korak T02–T06 – 7. 12. 2026

Ob začetku tega koraka so že obstajali tudi koda, testi, README in oznake nalog po T06. Te implementacije in njihove oznake v tem koraku niso bile razširjene ali na novo potrjene. Spremembe so omejene na konfiguracijo, prijavo, HTTP napake, skupne MCP sheme/rezultate in njihove teste. Nobena dejanska prijava v TurnirHUB ni izvedena.

**T02 ostaja odprta.** `npm ls --depth=0` potrjuje @modelcontextprotocol/server 2.4.0, zod 4.6.7, typescript 7.0.2 in @types/node 26.6.11. Nameščeni SDK zahteva zod ^4.2.0 in uporablja @modelcontextprotocol/core 2.4.0; nameščeni Zod ustreza. Lokalni package exports, deklaracije in uradna dokumentacija https://ts.sdk.modelcontextprotocol.io/v2/ potrjujejo McpServer, registerTool, registerResource, InMemoryTransport in serveStdio(factory, options?). Neskladja s predvidenimi strežniškimi API-ji SDK v2 ni. Namestitev načrtovanega razvojnega odjemalca @modelcontextprotocol/client@2.4.0 in @types/node@^22 je ponovno odpovedala z EACCES do registry.npmjs.org, tudi po odobreni eskalaciji. Package.json in lockfile nista spremenjena. Najmanjši potrebni naslednji korak je v uporabnikovem delujočem terminalu izvesti `npm install --save-dev @modelcontextprotocol/client@2.4.0 @types/node@^22`; nadomestitev SDK v2 ali dodajanje drugega ogrodja ni potrebno. To sta že načrtovani razvojni odvisnosti.

**T03–T06 so dokončane v obsegu infrastrukture tega koraka.** Konfiguracija preveri tudi izvirni zapis lokalnega origina pred URL normalizacijo, prijava zavrne podvojene ali neveljavne token piškotke. HTTP napake zdaj razlikujejo NETWORK, TIMEOUT, INVALID_JSON in CONTRACT ter varne HTTP kode; 401 počisti sejo, 403 ne sproža ponovne prijave, poljubna API besedila se ne prenašajo v napake. Tovarna sprejema minimalni vmesnik HTTP odjemalca; skupne stroge list/get/create sheme in pretvorba rezultatov so posebej preverljive. Obstoječe registracije orodij in vira ostajajo iz predhodnega stanja. Preverjanje s pravim SDK client še ni mogoče; test shem/rezultatov in obstoječi JSON-RPC gonilnik nista predstavljena kot njegova zamenjava. Povezani MCP client integracijski primeri ostajajo za korak dodajanja orodij, kot določa T06.

Preverjeno na Node 25.8.1: `npm run typecheck` uspe, `npm run build` uspe, ciljani `node --test test/foundation.test.js test/apiClient.test.js` uspe (30/30), celotni `npm test` uspe (33/33; vključuje obstoječe teste brez dejanskega API-ja). Novi foundation.test.js vsebuje osem testov za T03–T06, vključno s preverjanjem 10.000 ms za prijavo in branje prek nadzorovanega AbortSignal.timeout ter prekinitvijo med branjem telesa. Združljivost na dejanskem Node 22 še ni izvedbeno preverjena.

Obvezna regresijska preverjanja: backend `npm run lint -- --ignore-pattern '**/.env*'` in `npm test` uspeta (74/74); frontend enak lint in Vitest prek `startVitest('test', [], { run: true }, { envDir: false })` s preverjanjem padlih datotek ter `ctx.close()` uspeta (67/67 v šestih datotekah). Frontend build ni potreben, ker ni vpliva nanj. Ni branja .env, sprememb backenda, sheme, migracij, CI/CD ali varnostnih pravil, ni commit/push/merge.

### Nadaljevanje implementacije – 7. 12. 2026

Dodani so apiClient.ts, server.ts, modelAndRules.ts, index.ts, README in dva sklopa testov. SDK server 2.4.0, Zod 4.6.7 in TypeScript 7.0.2 so bili ob nadaljevanju že nameščeni, z lockfile. Uradna dokumentacija v2 in lokalni izvozi potrjujejo McpServer, registerTool, registerResource ter serveStdio. Konfiguracija TypeScript zdaj izrecno vključuje tipe node.

T03–T05, T07–T10 in T13 so implementirane in preverjene. T06, T11 in T12 so implementirane ter preverjene z JSON-RPC testnim gonilnikom prek SDK InMemoryTransport in dejanskega procesa stdio. Ostajajo neoznačene, ker njihovi pogoji zahtevajo tudi pravi SDK odjemalec. T02 ostaja odprta: npm install --save-dev @modelcontextprotocol/client@^2 @types/node@^22 --fetch-retries=0 --fetch-timeout=15000 vrne EACCES do registry.npmjs.org tudi po odobreni eskalaciji. Trenutno ostaja nameščeni @types/node 26.6.11. Ni prehoda na SDK v1. Preverjanja so tekla na Node 25.8.1; združljivost na dejanskem Node 22 še ni preverjena.

T14: npm run typecheck in npm test v mcp-server/ uspeta; npm test vključuje npm run build. Vseh 25 testov uspe. Pokriti so konfiguracija, seja, sočasna prijava, Cookie z Expires, 401 brez ponovitve in ponovna prijava pri naslednjem klicu, druge HTTP napake, varno filtriranje izhodov, neveljavne pogodbe, stroge sheme, tri orodja, vir, podvajanje/članstvo/velikost črk, sočasno ustvarjanje, negotov POST in sproščanje vrste. Timeout je preverjen z injiciranim prekinjenim signalom; to ni meritev dejanskega 10-sekundnega timeouta. MCP testi preverijo tudi uspešne rezultate vseh treh handlerjev, inicializacijo stdio, branje vira brez API-ja in varen izhod ob manjkajoči konfiguraciji. Ti testi niso uradni SDK client integracijski test.

Backend npm run lint -- --ignore-pattern '**/.env*' in npm test uspeta (74 testov). Frontend enak lint uspe; frontend testi uspejo prek startVitest('test', [], { run: true }, { envDir: false }) in ctx.close() (67 testov v šestih datotekah). Poskus CLI --envDir false ni podprt, zato je uporabljen programski API brez nalaganja .env. Frontend build ni izveden, ker spremembe nanj ne vplivajo. codex mcp add --help potrjuje dokumentirano sintakso registracije.

T15–T17 niso izvedene: ni registracije v uporabniško konfiguracijo, dejanske prijave, API klicev ali demonstracijskih zapisov. Noben backend/frontend, shema, migracija, Docker, CI/CD ali varnostno pravilo ni spremenjeno. Pred dejansko demonstracijo ostajata potrebna lokalno okolje ter izrecno dovoljenje za dogovorjeno ekipo, kot določa načrt.
