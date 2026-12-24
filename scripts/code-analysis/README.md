# Analiza kode na PR

Job `megalinter` teče ob vsakem PR v `main`. Nova analiza ne spreminja običajnih
jobov `lint`, `build`, `test`, `e2e` ali pogojev produkcijskega deploya.
V GitHub Ruleset dodajte `megalinter` med zahtevana preverjanja; konfiguracija
workflowa sama ne spreminja zaščite veje.

## Orodja in meje

- MegaLinter JavaScript **8.8.0**: enaka različica za action in teste v sliki.
- ESLint: različici iz obeh obstoječih `package-lock.json`, z obstoječima
  konfiguracijama in dodatnimi pravili iz `rules.mjs`: potencialne napake,
  neuporabljene spremenljivke, nedosegljiva koda, prazni bloki in kompleksnost **20**.
  Slika vsebuje starejši ESLint 8, zato adapter uporablja projektni ESLint 10.
  Dodatna pravila veljajo za PR analizo, običajni lint ohrani svoje preverjanje.
- JSCPD **4.0.5**: prag **5 %**, najmanj 5 vrstic / 50 tokenov; presežen prag
  vrne neuspešno izhodno kodo. Primerja samo spremenjene datoteke med seboj in
  znotraj njih. Kopiranja iz nespremenjene datoteke ta omejitev ne zazna.
- Semgrep **1.116.0**: `p/expressjs` vključuje JavaScript in Node.js pravila;
  `p/react` doda React varnost. Lokalna pravila zavrnejo prazne catch bloke,
  oznake TODO/FIXME/HACK/XXX, izjave »Not implemented« ter `test/it/describe.skip`
  in `.only`, vključno z veriženjem `.each`. To so hevristike za običajne
  nedokončane implementacije, ne dokaz popolnosti implementacije.
  Pravila iz registra se lahko posodabljajo; prenos zahteva omrežje.
- Trivy **0.63.0**: samo ranljivosti npm odvisnosti, vključno z razvojnimi,
  vse stopnje resnosti in tudi ranljivosti brez popravka; vsaka najdba povzroči
  neuspeh. Pregleda oba lockfila na vsakem PR, tudi ko nista spremenjena.
  Posodobitev baze ranljivosti zahteva omrežje.

## Dejanski obseg

`prepare.mjs` uporabi `git diff base...head` s polnima SHA iz dogodka PR;
v `.analysis-work/source` prekopira samo dodane/spremenjene/preimenovane
JS/JSX/MJS/CJS datoteke backenda, frontenda in E2E. ESLint uporablja spremenjene
datoteke obeh aplikacij z izvirnima konfiguracijama; Semgrep in JSCPD pokrijeta
tudi E2E kodo. Nobene aplikacijske ali E2E datoteke se ne spreminja.

Izključeni so odvisnosti, generirana koda (imeniki, `.generated.js`, oznaka
`@generated`), minificirana koda, dist, coverage in rezultati Playwrighta.
Snapshot nima skrivnosti ali simbolnih povezav. Prazna `.semgrepignore`
zagotovi, da Semgrep ne izloči `backend/test/` s svojimi privzetimi izključitvami.

Pri projektnih linterjih **`VALIDATE_ALL_CODEBASE: false` ne zadostuje**.
Adapter `run.mjs` namerno ne posreduje privzetih ciljnih poti MegaLinterja:
JSCPD in Semgrep dobita samo snapshot, Trivy samo oba manifesta in lockfila.
`MEGALINTER_FILES_TO_LINT` vsebuje le konfiguracijski sidri za zanesljivo
aktivacijo obeh ESLint descriptorjev tudi pri PR, ki spreminja samo dokumentacijo
ali briše datoteke; adapterja analizirata izključno datoteke iz manifesta PR.
Semgrep zaradi omejenega nabora nima konteksta nespremenjenih datotek.

`analysis.test.mjs` preveri izbiro vhodov in dejanske ESLint napake.
`scanners.test.mjs` v pripeti sliki preveri YAML, Semgrep pozitivne/negativne
primere in dejanski JSCPD/Semgrep pregled: nespremenjena napačna datoteka ne
vpliva na rezultat, nova napačna datoteka pa preverjanje podre; JSCPD mora
zavrniti več kot 5 % podvajanja. Preveri tudi testne imenike.
`verify-reports.mjs` nato brez ponovnega skeniranja preveri, da je vseh pet
linterjev dejansko teklo, da Semgrep ni preskočil izbranih datotek in da je
Trivy obdelal oba lockfila. Manjkajoča/neveljavna poročila povzročijo neuspeh.

Lokalno preverjanje brez Dockerja:

```powershell
node --test scripts/code-analysis/analysis.test.mjs
git diff --check
```

## Poročila in preverjanje na PR

Artefakt `megalinter-reports` se shrani tudi ob neuspehu in vsebuje manifest,
izvedene ukaze v dnevnikih, JSON poročila ESLint/Trivy, Semgrep JSON/SARIF in
JSCPD JSON/HTML. `pr-results` vedno objavi stanje joba in povezavo do artefakta.
Za fork/Dependabot PR ostaja obstoječa omejitev žetona: povzetek joba je na
voljo, komentar se ne objavi. Ne uporablja se `pull_request_target`.

Na dejanskem PR preverite uspešen zagon in nato nadzorovano napako v spremenjeni
datoteki: lint napaka, prazen catch, TODO, `test.skip`, `test.only`, podvajanje
nad 5 % in ranljiva odvisnost. Preverite neuspešno stanje, osvežen komentar ter
prenose poročil. Preverite tudi PR brez sprememb izvorne kode, preimenovanje,
brisanje in spremembo v `backend/test/`. Obstoječi stari problemi v nespremenjeni
kodi ne smejo podreti nove analize; običajni lint še vedno preverja celotni aplikaciji.

## Uradni viri nastavitev

- [MegaLinter: spremenljivke in ime konfiguracije](https://megalinter.io/8/config-variables/)
- [MegaLinter: JSCPD in omejitev projektnega filtriranja](https://megalinter.io/8/descriptors/copypaste_jscpd/)
- [MegaLinter: Semgrep](https://megalinter.io/8/descriptors/repository_semgrep/)
- [MegaLinter: Trivy](https://megalinter.io/8/descriptors/repository_trivy/)
- [ESLint: kompleksnost](https://eslint.org/docs/latest/rules/complexity)
- [Semgrep: JavaScript, Node.js in Express pravila](https://semgrep.dev/blog/2021/new-high-signal-rules-for-the-javascript-ecosystem/)
- [Semgrep: testi pravil](https://docs.semgrep.dev/writing-rules/testing-rules)
- [Semgrep: izključitve in pregled testov](https://docs.semgrep.dev/ignoring-files-folders-code)
- [Trivy 0.63: CLI možnosti pregleda odvisnosti](https://trivy.dev/docs/v0.63/guide/references/configuration/cli/trivy_repository/)
