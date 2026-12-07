# Lastni MCP strežnik TurnirHUB – izvedbeni načrt

## 1. Obseg in podlaga

Uporabnik je potrdil TypeScript, uradni MCP SDK v2, lokalni stdio, tri orodja za ekipe in statični resource ter spodaj navedene odločitve o podvajanju, lokalnem API-ju in timeoutu. Ta dokument je samo načrt; ne pomeni že izvedene implementacije ali preizkusov. Izvedbeni koraki so v [tasks.md](tasks.md); vse naloge so do dejanske izvedbe odprte. Ločen spec.md v tem dokumentacijskem koraku ni zahtevan in se ne ustvarja.

Tok: Codex CLI → MCP prek stdio → HTTP odjemalec → obstoječi Express REST API → Prisma/PostgreSQL. MCP nima neposrednega dostopa do baze, ne uvaža backend kode in ne podvaja poslovnih pravil.

Podlaga: AGENTS.md, README.md, docs/02-funkcionalnosti-in-obseg.md, docs/04-arhitektura-in-tehnoloski-sklad.md, ADR 0002 (ločen REST API), 0003 (Prisma), 0005 (JWT piškotek), 0008 (transakcije), backend/src/routes/teams.js, routes/auth.js, middleware/auth.js, lib/token.js in prisma/schema.prisma. Veljavna pogodba je dejanska koda API-ja.

Brez sprememb backenda, sheme, migracij, Dockerja, CI/CD, AGENTS.md ali varnostnih pravil. Brez avtomatskega ustvarjanja uporabnika, zagona Docker Compose ali produkcijskih klicev. Obstoječi lokalni API in namenski račun PLAYER sta predpogoja demonstracije.

## 2. Predvidena struktura

```text
mcp-server/
  package.json
  package-lock.json
  tsconfig.json
  .gitignore
  README.md
  src/
    index.ts              # konfiguracija in zagon stdio
    server.ts             # tovarna McpServer, tri orodja in resource
    apiClient.ts          # prijava, pomnilniška seja, HTTP in napake
    modelAndRules.ts      # statično besedilo resource
  test/
    apiClient.test.js
    server.test.js
  dist/                   # generiran izhod, izključen iz Git
```

Samostojen npm projekt; obstoječa package.json in lockfile datoteki frontenda/backenda ostaneta nespremenjeni. Lokalni .gitignore izključi node_modules/ in dist/; ne ustvarjamo .env ali datoteke s sejo. Testi so JavaScript ESM, uporabljajo node:test in node:assert/strict ter uvažajo zgrajene module.

## 3. Odvisnosti in skripte

Node.js 22, ESM (`type: module`), TypeScript `strict`, `module` in `moduleResolution` NodeNext, `rootDir: src`, `outDir: dist`. Uvozi lokalnih modulov uporabljajo končnico .js za prevedeni Node izhod.

| Vrsta | Paket | Namen |
|---|---|---|
| Runtime | @modelcontextprotocol/server, stabilna različica 2.x | McpServer in serveStdio |
| Runtime | zod, različica 4.x | sheme argumentov in validacija |
| Razvoj | typescript, @types/node za Node 22 | prevajanje in tipi |
| Razvoj | @modelcontextprotocol/client, združljiva 2.x | preverjanje prek pravega MCP odjemalca |

Ob implementaciji preveriti dejanske stabilne izdaje in peer dependencies; točne različice zamrzniti v package-lock.json. Če zahtevani v2 ni dosegljiv ali se njegova pogodba razlikuje, sporočiti oviro; brez tihega prehoda na SDK v1.

| Skripta | Predvideni ukaz |
|---|---|
| build | tsc -p tsconfig.json |
| typecheck | tsc -p tsconfig.json --noEmit |
| start | node dist/index.js |
| test | npm run build && node --test test/*.test.js |

Uporabiti vgrajeni fetch, Headers, AbortSignal in node:test. Brez Express, Prisma, dotenv, dodatnega HTTP odjemalca ali testnega ogrodja. V prvi različici zadošča build pred zagonom; posebna razvojna watch skripta ni potrebna.

## 4. SDK v2 in stdio

Uporabiti `McpServer` iz `@modelcontextprotocol/server` in `serveStdio` iz `@modelcontextprotocol/server/stdio`, kot določa dokumentacija v2. Tovarna v server.ts sprejme HTTP odjemalca kot odvisnost in registrira orodja prek registerTool ter resource prek registerResource. index.ts prebere konfiguracijo in tovarno preda serveStdio.

Strežnik ne odpira HTTP vrat. stdout je izključno za MCP protokol. Na stderr smejo samo kratka, varna sporočila brez poverilnic, piškotkov, HTTP glav, teles prijave ali nefiltriranih izjem. Ob zaprtju procesa se pomnilniška seja izgubi. Prijava je odložena do prvega orodja; seznam orodij in statični resource ne potrebujeta dosegljivega API-ja.

## 5. Konfiguracija, HTTP odjemalec in prijava

| Spremenljivka | Pomen |
|---|---|
| TURNIRHUB_API_URL | Privzeto http://localhost:3000; samo lokalni HTTP origin, dovoljena localhost in 127.0.0.1. Brez userinfo, poti, query ali fragmenta. |
| TURNIRHUB_AGENT_EMAIL | Obvezna e-pošta namenskega računa; trim in male črke kot backend. |
| TURNIRHUB_AGENT_PASSWORD | Obvezno neprazno geslo; brez trim ali spreminjanja vsebine. |

Manjkajočo konfiguracijo zavrniti z imenom manjkajoče spremenljivke, brez njene vrednosti. Poverilnice zagotovi uporabnik procesu zunaj repozitorija; brez branja .env. Odjemalec sprejme nadomestni fetch za teste, dejanska orodja pa ne sprejemajo URL-jev, poverilnic ali poljubnih HTTP poti.

Prijava: POST /api/auth/login z JSON `{ email, password }`, Accept in Content-Type application/json. Preveriti HTTP 200, pričakovano telo `{ user }`, vlogo PLAYER ter prisotnost piškotka token. API sicer dovoljuje tudi ORGANIZER, ta adapter pa uporablja potrjeni namenski PLAYER in drugo vlogo zavrne. Uporabniški ID se hrani za prikaz kapetana in preverjanje rezultatov.

Set-Cookie brati z Headers.getSetCookie(); poiskati natančno token in shraniti samo par `token=...` v pomnilnik. Ne razcepiti vseh glav po vejici zaradi atributa Expires. Atributov Path, HttpOnly, SameSite in Max-Age ne pošiljati nazaj kot Cookie. Manjkajoč/neveljaven piškotek je napaka prijavne pogodbe. Ne potrebujemo JWT_SECRET, razčlenjevanja ali podpisovanja JWT.

Naslednjim zahtevam dodati Cookie, saj Node fetch sam ne hrani seje. Ena deljena obljuba prijave prepreči sočasne podvojene prijave. Pri vseh HTTP zahtevah omejiti trajanje na potrjenih 10 sekund in zavrniti preusmeritve (`redirect: error`), da prijava ali seja ne odteče na drug naslov.

Ob 401 zavreči piškotek in vrniti napako trenutnega klica; naslednji izrecni klic lahko ponovno izvede prijavo. Trenutna operacija se nikoli samodejno ne ponovi. Pri 403 ne sprožati ponavljajočih prijav. Backend na vsaki zahtevi ponovno preverja račun, blokado in pravice. Ni samodejnega refresh toka ali trajne shrambe sej.

## 6. Orodja in sheme

Vse sheme so strogi Zod objekti, ki zavrnejo neznane argumente. Validacija se izvede pred HTTP klicem. Opisi in napake so slovenski, imena orodij in API polj ostanejo angleška.

| Orodje | Argumenti | REST zahteva | Uspešen rezultat |
|---|---|---|---|
| list_my_teams | Prazen objekt {} | GET /api/teams/mine | HTTP 200, `{ teams: [...] }` |
| create_team | name: niz, trim, 1–60 znakov; sport: niz, trim, najmanj 1 znak | Najprej GET /api/teams/mine za preverjanje ponovitve; nato po potrebi POST /api/teams z `{ name, sport }` | Pri novem zapisu HTTP 201; MCP vrne `{ team, created: true }`. Ob najdeni ekipi vrne `{ team, created: false }`. |
| get_team | teamId: UUID v obliki, skladni z backend UUID_RE | GET /api/teams/{teamId} | HTTP 200, `{ team }` |

Ne dodajamo omejenega seznama športov, ker ga API ne zahteva. UUID se preveri kot 8-4-4-4-12 šestnajstiških znakov, brez dodatnega omejevanja verzije UUID, ki ga backend ne izvaja. Identiteta uporabnika izhaja samo iz prijave. get_team zahteva članstvo, ne samo poznavanja UUID.

Preveriti osnovno obliko uspešnih HTTP odgovorov, preden jih uporabimo: teams je seznam, team ima ID, name, sport, captainId in members; nepričakovan uspešen odgovor je napaka pogodbe. MCP vrne JSON kot besedilni content; enoten pomočnik skrbi za serializacijo. Iz teams in team se izpustijo e-poštni naslovi članov; ostanejo userId, displayName in isCaptain. Skrivnosti se nikoli ne vračajo.

Za bralni orodji nastaviti readOnlyHint; create_team označiti kot zapisovalno orodje. Oznake so metapodatki, ne nadomestilo za backend avtorizacijo ali uporabnikovo dovoljenje za demonstracijsko ustvarjanje.

## 7. Preprečevanje nenamernega podvajanja

Backend nima enolične omejitve imena ekipe ali idempotency ključa. Brez njegove spremembe ni mogoče zagotoviti globalnega natanko enkratnega ustvarjanja.

Preprosta politika adapterja: pred vsakim create_team pridobiti moje ekipe in primerjati natančno name in sport po trim, z razlikovanjem velikih/malih črk, skladno z obstoječima »Test« in »test«. Ob enem ujemanju vrniti obstoječo ekipo s created:false; ob več ujemanjih vrniti napako AMBIGUOUS_TEAM z ID-ji kandidatov in ne ustvariti nove ekipe. Ujemanje velja tudi, če je namenski uporabnik samo član najdene ekipe; to jasno navesti v opisu orodja.

Celoten odsek preverjanje–ustvarjanje zaporedno izvajati z eno pomnilniško vrsto za create_team klice v istem procesu. Vrsta se sprosti tudi ob napaki. Če predhodni GET ne uspe, POST ne izvesti.

POST se po timeoutu, prekinitvi povezave, 5xx ali neveljavnem uspešnem telesu ne ponovi. Rezultat označiti kot negotov in uporabnika usmeriti na list_my_teams pred novim ustvarjanjem. Ponovni izrecni create_team spet opravi preverjanje. Preverjanje zmanjša ponovitve, ne odpravi tekmovanja med ločenima procesoma ali brskalnikom. Ne uvajamo baze, zaklepnih datotek ali novih argumentov za prisilno podvajanje.

## 8. Napake

| Primer | Vedenje |
|---|---|
| Neveljavni argumenti | SDK zavrne zahtevo pred handlerjem/HTTP; brez stranskih učinkov. |
| 400 | Varna napaka validacije; ohraniti dovoljena fields.name in fields.sport. |
| 401 | AUTH_REQUIRED; počistiti pomnilniško sejo, brez ponovitve trenutnega klica. |
| 403 | FORBIDDEN; pojasniti blokado, neustrezno vlogo ali manjkajoče članstvo, kolikor to pove varna API napaka. |
| 404 | NOT_FOUND; za get_team ekipa ne obstaja. |
| Več enakih ekip | AMBIGUOUS_TEAM; kandidati in brez POST. To je napaka adapterja, ne izmišljen HTTP 409. |
| 5xx, ne-JSON napaka, napačno telo, timeout ali omrežna napaka | Kratko slovensko sporočilo; brez surovega telesa, stack trace ali glav. Po morebitnem POST opozoriti na negotov izid. |

Operativne napake orodij pretvoriti v MCP rezultat z isError:true in varnim JSON besedilom `{ error, code, status?, fields?, outcomeUnknown? }`. Napake JSON-RPC/argumentov prepustiti SDK. Za znane napake uporabiti nadzorovana sporočila; nikoli slepo preslikati poljubnega HTML, celotnega odgovora ali izjeme iz fetch v MCP izhod/dnevnik.

## 9. Resource

Registrirati en statični resource z registerResource: ime `model-and-rules`, URI `turnirhub://docs/model-and-rules`, MIME `text/markdown`. Handler vrne contents z istim URI, MIME in besedilom iz modelAndRules.ts. Branje ne sproži prijave ali HTTP zahteve.

Vsebina: User z vlogo in blokado (brez dejanskih računov); Team in TeamMember ter kapetan kot član; Tournament s formatoma in stanji; Registration s povezavo ekipa–turnir; Match z neobveznima ekipama in scheduledAt. Dodati pravila članstva za ogled ekip, vloge PLAYER/ORGANIZER na API ekip, izključitev ADMIN s teh poti, dejstvo da adapter uporablja samo PLAYER, validacijo imena/športa in politiko create_team. Omeniti sproten izračun lestvice iz potrjenih tekem ter REST kot vir avtorizacije. Brez gesel, hashov, žetonov ali izpisa podatkov uporabnikov.

## 10. Lokalni zagon in registracija v Codex CLI

Po implementaciji uporabnik v mcp-server/ izvede namestitev in build, nato neposredno zažene `node dist/index.js` ali `npm start`. Za Codex uporabiti neposreden node z absolutno potjo, da npm izpis ne vpliva na stdio. Lokalni API mora že delovati; MCP ga ne zaganja.

Primer prihodnje registracije (ni izveden v tem koraku):

```powershell
codex mcp add turnirhub -- node "C:/ABSOLUTNA/POT/TurnirHUB_DD/mcp-server/dist/index.js"
```

V uporabniški konfiguraciji Codex, zunaj repozitorija, nastaviti posredovanje imen spremenljivk. Naslednji TOML je prikaz končnega vnosa iste registracije, ne drugi istoimenski vnos:

```toml
[mcp_servers.turnirhub]
command = "node"
args = ["C:/ABSOLUTNA/POT/TurnirHUB_DD/mcp-server/dist/index.js"]
env_vars = ["TURNIRHUB_AGENT_EMAIL", "TURNIRHUB_AGENT_PASSWORD"]

[mcp_servers.turnirhub.env]
TURNIRHUB_API_URL = "http://localhost:3000"
```

Uporabnik v okolje procesa, ki zažene Codex, varno zagotovi dejanske poverilnice. V README ne navajati ukazov z resničnim geslom, ne uporabljati `--env` z geslom v ukazni vrstici in ne zahtevati spremembe dovoljenj za zaščitene datoteke. Imena spremenljivk niso skrivnosti. Preverjanje registracije: `codex mcp list`, nato v novi seji Codex preveriti seznam treh orodij in resource. Registracija in spreminjanje uporabniške konfiguracije bosta ločena koraka, ne samodejno dejanje implementacije.

## 11. Načrt testiranja

Testi uporabijo izmišljene poverilnice, nadomestni fetch in nadzorovane Response/Headers; ne nalagajo .env, ne kličejo dejanskega API-ja ali baze in ne ustvarjajo uporabnikov. API odjemalca injicirati v tovarno strežnika. MCP pogodbo preveriti s pravim SDK odjemalcem in pomnilniškim transportom, ki ga podpira izbrana v2 izdaja.

| Sklop | Bistveni primeri |
|---|---|
| Prijava | Pravilna metoda/telo/pot, izvleček samo token piškotka tudi z Expires, deljenje sočasne prijave, manjkajoč token, zavrnjen ne-PLAYER, brez skrivnosti v izhodih. |
| HTTP in seja | Cookie na nadaljnjih klicih, 401 počisti sejo in ne ponovi operacije, naslednji klic se znova prijavi; 403 in 404 ostaneta različna; timeout, preusmeritev, 500, ne-JSON ter napačno uspešno telo. |
| Sheme in orodja | Prazen seznam ekip, uspešen list/get, trim in meja 60 znakov, prazni nizi, neveljaven UUID, neznani argumenti; neveljaven vhod ne kliče HTTP. Potrditi vrnjene podatke in izpustitev e-pošte. |
| Ustvarjanje | Brez ujemanja natanko en POST; eno ujemanje created:false; več ujemanj brez POST; razlikovanje Test/test; neuspešen predhodni GET brez POST. |
| Sočasnost in negotov izid | Dva sočasna create_team v istem procesu ustvarita eno ekipo z nadzorovanim stanjem dvojnikov; timeout po POST ne ponovi POST in opozori na negotov izid; vrsta po napaki ostane uporabna. |
| MCP | tools/list vrne natanko tri imena; tools/call pravilno preda argumente, rezultate in isError; resources/list in resources/read vrneta pravi URI, MIME in pravila brez HTTP. |

Ločeno preveriti dejanski zagon prek stdio z SDK odjemalcem: inicializacija, seznam orodij/resource in branje resource, brez API-ja; stdout se mora uspešno razčleniti kot MCP. Ta pregled ne dokazuje dejanskih REST klicev; zanje je potrebna spodnja demonstracija.

Pred zaključkom implementacije izvesti v mcp-server/: typecheck, build in test. Izvesti tudi obvezna obstoječa backend/frontend lint in teste po AGENTS.md; frontend build samo ob vplivu nanj. Pri zaščitenih .env uporabiti že dokumentirane varne ekvivalente (ESLint ignore za .env in Vitest envDir:false), brez spreminjanja varnostnih pravil. Poročati dejanske rezultate in razloge za neizvedena preverjanja.

## 12. Dejanska demonstracija

Predpogoj: lokalni API, uporabnikov namenski PLAYER, poverilnice zunaj repozitorija, zgrajen in registriran MCP. Uporabnik pred demonstracijo izrecno dovoli ustvarjanje demonstracijske ekipe; ne uporabljati produkcije.

Poziv: »Preveri moje ekipe. Če še nimam ekipe MCP demonstracija za šport Nogomet, jo ustvari. Nato z njenim ID-jem preberi podrobnosti ter izpiši ime, šport in kapetana. Ob več enakih ekipah poročaj o dvoumnosti.«

Zabeležiti dejanske MCP klice: (1) list_my_teams, (2) create_team, če je nova ekipa potrebna, (3) get_team z vrnjenim UUID. Če ekipa že obstaja, list_my_teams in get_team še vedno dokazujeta vsaj dve različni dejansko uporabljeni orodji; za dokaz pisanja izbrati vnaprej dogovorjeno novo demonstracijsko ime. Ponoven create_team naj vrne created:false brez druge ekipe.

Zapis demonstracije mora vsebovati datum, lokalno okolje, imena klicev, neskrivne argumente in rezultate ter morebitne napake. Preveriti ekipo tudi v UI »Moje ekipe«. Branje resource prikazati posebej. Nobena prijavna glava, piškotek ali geslo ni del dokazil. Demonstracija in čiščenje njenih podatkov se ne izvajata samodejno; testi z dvojniki ne štejejo kot dejanska demonstracija.

## 13. Predvidena vsebina mcp-server/README.md

1. Namen, trije tools in resource; diagram poteka stdio → REST.
2. Node 22 in lokalni API kot predpogoja; samostojni npm projekt, ukazi namestitve, build, typecheck, test in start.
3. Pregled konfiguracijskih spremenljivk brez realnih vrednosti; namenski PLAYER in uporabnikova priprava računa, brez avtomatskega register/seed/set-role.
4. Pomnilniški piškotek, potek seje in ponovna prijava pri naslednjem klicu; brez .env in brez trajnih sej.
5. Tabela orodij s primeri argumentov in izhodov ter pravice za članstvo.
6. Politika podvajanja, created:false, dvoumnost, negotov izid POST in omejitev med več procesi.
7. Codex CLI registracija, absolutna pot na Windows, uporabniški TOML z env_vars ter preverjanje v novi seji.
8. URI in vsebina resource, ki ne potrebuje prijave.
9. Navodilo za demonstracijo in obrazec dokazil; razlika med nadzorovanimi testi in dejanskim API-jem.
10. Odpravljanje težav: nedosegljiv API, manjkajoča konfiguracija, napačno geslo/401, blokada ali članstvo/403, neobstoječ UUID/404, zastarel dist, stdio dnevniki na stderr.

## 14. Potrjene odločitve in meje uspeha

Uporabnik je izrecno potrdil naslednje odločitve:

1. create_team pred ustvarjanjem preveri obstoječe ekipe prijavljenega agentnega uporabnika.
2. Natanko eno ujemanje po imenu in športu vrne obstoječo ekipo s created:false, tudi kadar je uporabnik samo član. Primerjava ostane natančna po trim in razlikuje velike/male črke.
3. Brez ujemanja ustvari ekipo in vrne created:true.
4. Več ujemanj vrne jasno napako brez ustvarjanja nove ekipe; ni možnosti prisilnega podvajanja.
5. Brez spremembe backenda ni mogoče povsem preprečiti podvojitev med več MCP procesi. Pomnilniška vrsta varuje samo klice v istem procesu.
6. API je omejen na lokalna localhost/127.0.0.1; drugi naslovi niso del prve različice.
7. HTTP timeout je 10 sekund.

Politika create_team je zavestno ožja pogodba od REST POST, ki podvojitve dovoljuje.

Namenski račun in način uporabnikovega varnega vnosa poverilnic sta operativna predpogoja, ne razlog za dodajanje prijavnega orodja ali spreminjanje backenda. Pred dejansko demonstracijo se dogovori še ime ekipe in dovoljenje za zapis. Potrditev zasnove ne pomeni že opravljene registracije, demonstracije ali dovoljenja za zaščitene operacije.

Implementacija je uspešna, ko so tri orodja in resource dosegljivi prek stdio, testi prestanejo, ni sprememb backenda ali shranjenih skrivnosti in je dokumentirana demonstracija najmanj dveh dejanskih MCP klicev. Načrt sam ne potrjuje nobenega od teh prihodnjih rezultatov.

## Uradni viri

- [MCP TypeScript SDK v2](https://ts.sdk.modelcontextprotocol.io/v2/) – McpServer, registerTool, Zod in serveStdio; uporabljati v2 podpise, ne mešati s primeri @modelcontextprotocol/sdk v1.
- [Codex CLI MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) – stdio registracija in env_vars v uporabniški konfiguraciji. Sintaksa codex mcp add je bila preverjena tudi z lokalnim --help v analizi.
