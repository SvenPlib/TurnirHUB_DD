# TurnirHUB MCP

Samostojen TypeScript strežnik z uradnim [MCP SDK v2](https://ts.sdk.modelcontextprotocol.io/v2/).
Pot: Codex → MCP stdio → lokalni Express REST API → Prisma/PostgreSQL.
Adapter ne dostopa neposredno do baze.

## Priprava

Potrebuje Node.js 22 ali novejši. Za dejansko uporabo potrebuje obstoječi lokalni
API; avtomatizirani testi ga ne potrebujejo. Ukaze izvajaj v `mcp-server/`:

```powershell
npm ci
npm run typecheck
npm run build
npm test
```

Lockfile določa SDK server in client 2.4.0, Zod 4.6.7, TypeScript 7.0.2
ter tipe Node 22.20.7. `npm ci` uporabi te različice; če so odvisnosti že
pripravljene, ponovna namestitev ni potrebna. Zadnja preverjanja so tekla na
Node 25.8.1; izvajanje na dejanskem Node 22 še ni preverjeno.

Uporabnik pripravi namenski račun PLAYER. Adapter uporabnikov ne ustvarja in ne spreminja vlog.
Okolje procesu zagotovi zunaj repozitorija; program ne nalaga `.env`.

| Spremenljivka | Pomen |
| --- | --- |
| TURNIRHUB_API_URL | Privzeto `http://localhost:3000`; samo HTTP origin localhost ali 127.0.0.1 |
| TURNIRHUB_AGENT_EMAIL | Obvezno; trim in male črke |
| TURNIRHUB_AGENT_PASSWORD | Obvezno neprazno geslo; vsebina se ne spreminja |

`npm start` zažene zgrajeno različico. Po spremembah ponovno izvedi build.
Za neposreden zagon oziroma MCP gostitelja uporabi `node dist/index.js`.
Proces komunicira prek stdio in ne odpre HTTP vrat ali zažene lokalnega API-ja.
Prijava je odložena do prvega orodja, piškotek ostane v pomnilniku. Vse zahteve
imajo 10-sekundni timeout in zavrnejo preusmeritve. Ob 401 se seja počisti;
naslednji izrecni klic se lahko znova prijavi. Trenutni klic se ne ponovi.

## Orodja in vir

| Orodje | Argumenti | Rezultat |
| --- | --- | --- |
| list_my_teams | `{}` | `{ teams: [...] }` |
| get_team | `{ "teamId": "11111111-1111-1111-1111-111111111111" }` | `{ team }`; samo za člane |
| create_team | `{ "name": "MCP demonstracija", "sport": "Nogomet" }` | `{ team, created: true/false }` |

Ime po trim zahteva 1–60 znakov, šport neprazen niz. Neznani argumenti so zavrnjeni.
UUID ima obliko 8-4-4-4-12 šestnajstiških znakov; velikost črk ne spremeni identitete.
Ekipe vsebujejo id, name, sport, captainId in members (userId, displayName,
isCaptain); e-poštni naslovi se odstranijo. Napake orodij imajo `isError:true`
in JSON `{ error, code, status?, fields?, outcomeUnknown?, candidates? }`.

Pred ustvarjanjem adapter preveri moje ekipe. Eno natančno ujemanje imena in športa
po trim vrne created:false, tudi če uporabnik ni kapetan. Primerjava razlikuje
velikost črk. Več ujemanj vrne AMBIGUOUS_TEAM s kandidati brez nove ekipe.
Vrsta varuje sočasne klice v istem procesu; ne zagotavlja preprečevanja podvojitev
med procesi ali brskalnikom. Po negotovem izidu POST uporabi list_my_teams pred
novim ustvarjanjem. Samodejnih ponovitev POST ni.

Statični vir `turnirhub://docs/model-and-rules` (`text/markdown`) opisuje model,
vloge, članstvo, lestvico in politiko ustvarjanja. Bere se brez prijave in API-ja.

## Ročna registracija v Codex (ločeni korak T16)

Po pripravi okolja uporabi absolutno pot do zgrajene datoteke:

```powershell
codex mcp add turnirhub -- node "C:/ABSOLUTNA/POT/TurnirHUB_DD/mcp-server/dist/index.js"
codex mcp list
```

Končni vnos v uporabniški konfiguraciji zunaj repozitorija (isti vnos, ne podvojen):

```toml
[mcp_servers.turnirhub]
command = "node"
args = ["C:/ABSOLUTNA/POT/TurnirHUB_DD/mcp-server/dist/index.js"]
env_vars = ["TURNIRHUB_AGENT_EMAIL", "TURNIRHUB_AGENT_PASSWORD"]

[mcp_servers.turnirhub.env]
TURNIRHUB_API_URL = "http://localhost:3000"
```

Poverilnice varno zagotovi okolju procesa, ki zažene Codex; gesla ne vpisuj v
ukazno vrstico ali repozitorij. V novi seji preveri tri orodja in statični vir.
Za stdio uporabi neposreden node, da npm izpis ne moti protokola.

## Avtomatizirano preverjanje

Avtomatizirani testi uporabljajo izmišljene podatke in nadomestni fetch. MCP
preverjajo z uradnim SDK odjemalcem 2.4.0 prek pomnilniškega transporta in
StdioClientTransport, dodatno pa z JSON-RPC testnim gonilnikom. Pokrivajo tri
orodja, stroge argumente, varne rezultate/napake, resource brez API-ja,
sočasnost, podvajanje in negotov izid POST. Timeout nadzorujejo s signali brez
čakanja deset sekund. Testi se ne prijavijo v TurnirHUB in ne ustvarjajo ekip
v dejanski bazi. Stdio preverjanje zažene samo lokalni zgrajeni MCP proces.

Celotni sklop: `npm test` (vključuje build). Samo SDK integracija po buildu:
`node --test test/sdkIntegration.test.js`.

## Dejanska uporaba in demonstracija (ločeni koraki T15–T17)

Dejanska demonstracija zahteva že delujoč lokalni API, namenski PLAYER, registriran
MCP in izrecno dovoljenje za ustvarjanje dogovorjene demonstracijske ekipe.
Nato: list_my_teams, po potrebi create_team, get_team z vrnjenim UUID; ponoven
create_team mora vrniti created:false. Preveri ekipo tudi v UI »Moje ekipe« in
posebej preberi statični vir.

Primer poziva po pripravi okolja in dovoljenju za zapis:

> Preveri moje ekipe. Če še nimam ekipe MCP demonstracija za šport Nogomet,
> jo ustvari. Nato z njenim ID-jem preberi podrobnosti ter izpiši ime, šport
> in kapetana. Ob več enakih ekipah poročaj o dvoumnosti. Preberi še
> turnirhub://docs/model-and-rules.

Pri enem ujemanju `create_team` vrne `{ team, created: false }`; pri več
ujemanjih napako `AMBIGUOUS_TEAM` brez novega zapisa. Po `outcomeUnknown:true`
najprej uporabi `list_my_teams`, ker je zapis morda že nastal.

### Uspešna demonstracija – 7. 12. 2026

Uporabnik je potrdil uspešno demonstracijo v Codex proti lokalnemu API-ju z
namenskim računom. Po zgornji pripravi izvedi naslednje tri MCP `tools/call`
zahteve zaporedno; za tretji klic uporabi ID iz odgovora drugega:

```json
{"name":"list_my_teams","arguments":{}}
{"name":"create_team","arguments":{"name":"MCP demonstracija","sport":"Nogomet"}}
{"name":"get_team","arguments":{"teamId":"fc9922c5-16a8-4498-8a5f-9eada8b479f8"}}
```

Dejanski rezultati: prvi klic je vrnil `teams: []` (0 ekip); drugi je ustvaril
ekipo (`created: true`) z ID `fc9922c5-16a8-4498-8a5f-9eada8b479f8`; tretji je
uspešno vrnil podatke ekipe **MCP demonstracija**, šport **Nogomet** in kapetana
**MCP Agent**. Potrjeni ponovni `create_team` z istim imenom in športom je vrnil
`created: false` in obstoječi ID `fc9922c5-16a8-4498-8a5f-9eada8b479f8`;
v drugem okolju uporabi tam vrnjeni ID.

Za pisalni klic je bil v uporabniški konfiguraciji zunaj repozitorija začasno
omogočen `approval_mode = "approve"` in nato odstranjen. Poverilnice niso del
primera. Uporabnik je dodatno potrdil uspešno branje vira
`turnirhub://docs/model-and-rules` prek MCP in v aplikaciji »Moje ekipe« preveril
ekipo **MCP demonstracija**, šport **Nogomet**, **en član**, kapetan **MCP Agent**.
Ta dokazila so povzeta po uporabnikovem poročilu; pri zaključnem dokumentacijskem
pregledu dejanski klici niso bili ponovljeni. Podrobnejši zapis je v
[tasks.md](../docs/specs/003-mcp-server/tasks.md).

Za nadaljnja dokazila zabeleži datum, lokalno okolje, dovoljenje in dogovorjeno
ime, imena klicev, neskrivne argumente, rezultate in morebitno potrditev v UI
ali napake. Ne zapisuj prijavnih glav, piškotkov ali gesel.

Težave: pri CONFIG preveri imenovane spremenljivke; pri AUTH_REQUIRED preveri
poverilnice; pri FORBIDDEN preveri PLAYER, blokado in članstvo; pri NOT_FOUND
preveri UUID. Pri NETWORK preveri lokalni API in zavrnjene preusmeritve; TIMEOUT
pomeni prekinjeno zahtevo ali preseženo časovno omejitev. INVALID_JSON in CONTRACT
pomenita nepričakovan odgovor API-ja. Pri OUTCOME_UNKNOWN najprej preveri seznam
ekip in ne ponavljaj zapisa na slepo. Ob zastarelem dist izvedi build.
Stdout je namenjen izključno MCP, kratka operativna sporočila gredo na stderr.
