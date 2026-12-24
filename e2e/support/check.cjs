// Samo sintaksa in čiste funkcije: brez povezave z bazo, strežnikov ali migracij.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { DEFAULT_DATABASE_URL, validateDatabaseUrl, databaseUrl, applicationEnvironment } = require('./environment.cjs');
const { createDatabase } = require('./db.cjs');

for (const file of ['../playwright.config.cjs', ...fs.readdirSync(__dirname).filter((f) => f.endsWith('.cjs'))]) {
  const result = spawnSync(process.execPath, ['--check', path.resolve(__dirname, file)], { encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
}
assert.equal(validateDatabaseUrl(DEFAULT_DATABASE_URL), DEFAULT_DATABASE_URL);
assert.equal(databaseUrl({ DATABASE_URL: 'postgresql://ignored.invalid/production' }), DEFAULT_DATABASE_URL);
assert.equal(validateDatabaseUrl(DEFAULT_DATABASE_URL.replace('localhost', '127.0.0.1')),
  DEFAULT_DATABASE_URL.replace('localhost', '127.0.0.1'));
const invalid = [undefined, null, '', 'not-a-url',
  DEFAULT_DATABASE_URL.replace('localhost', 'db'),
  DEFAULT_DATABASE_URL.replace('localhost', 'example.invalid'),
  DEFAULT_DATABASE_URL.replace('5440', '5432'),
  DEFAULT_DATABASE_URL.replace(':5440', ''),
  DEFAULT_DATABASE_URL.replace('turnirhub_e2e', 'turnirhub'),
  DEFAULT_DATABASE_URL.replace('postgresql:', 'https:'),
  DEFAULT_DATABASE_URL.replace('e2e:', 'postgres:'),
  DEFAULT_DATABASE_URL.replace('e2e_local_only', 'other'),
  `${DEFAULT_DATABASE_URL}?host=example.invalid`, `${DEFAULT_DATABASE_URL}?schema=other`,
  `${DEFAULT_DATABASE_URL}?`, `${DEFAULT_DATABASE_URL}#fragment`, ` ${DEFAULT_DATABASE_URL}`,
];
for (const url of invalid) assert.throws(() => validateDatabaseUrl(url), /Dovoljena/);
// Neveljaven cilj zavrnjen pred nalaganjem Prisma ali povezovanjem.
for (const url of invalid.filter((url) => url !== undefined)) assert.throws(() => createDatabase(url), /Dovoljena/);
assert.throws(() => databaseUrl({ E2E_DATABASE_URL: '' }), /Dovoljena/);
const env = applicationEnvironment({ DATABASE_URL: 'ignored', JWT_SECRET: 'ignored', NODE_ENV: 'production',
  NODE_OPTIONS: '--require=untrusted', VITE_API_URL: 'https://example.invalid' });
assert.equal(env.DATABASE_URL, DEFAULT_DATABASE_URL);
assert.equal(env.NODE_ENV, 'test');
assert.equal(env.VITE_API_URL, 'http://localhost:3000');
assert.equal(env.NODE_OPTIONS, undefined);
assert.notEqual(env.JWT_SECRET, 'ignored');
const config = require('../playwright.config.cjs');
assert.equal(config.workers, 1);
assert.equal(config.retries, 0);
assert.equal(config.use.video, 'retain-on-failure');
assert.equal(config.use.screenshot, 'only-on-failure');
assert.deepEqual(config.projects.map((project) => project.use.browserName), ['chromium']);
assert.ok(config.webServer.every((server) => server.reuseExistingServer === false));
assert.equal(config.webServer.length, 2);
assert.ok(config.reporter.some(([name]) => name === 'html'));
assert.ok(config.reporter.some(([name]) => name === 'json'));
// Importi nimajo učinkov (fixture ni aktivirana in main funkciji nista poklicani).
require('./fixtures.cjs');
require('./login.cjs');
require('./server.cjs');
require('./prepare-db.cjs');
console.log(`Preverjeno: sintaksa, konfiguracija, izolirano okolje in ${invalid.length} zavrnjenih DB URL; brez povezave z bazo.`);
