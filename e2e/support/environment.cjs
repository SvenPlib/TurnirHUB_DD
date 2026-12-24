const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const FRONTEND_URL = 'http://localhost:5173';
const BACKEND_URL = 'http://localhost:3000';
// Izmišljene poverilnice izključno za začasno lokalno E2E instanco.
const DEFAULT_DATABASE_URL = 'postgresql://e2e:e2e_local_only@localhost:5440/turnirhub_e2e';

function validateDatabaseUrl(value) {
  const fail = () => { throw new Error('Dovoljena je samo E2E baza na localhost/127.0.0.1:5440/turnirhub_e2e s testnim računom in brez URL parametrov.'); };
  if (typeof value !== 'string' || value !== value.trim()) fail();
  let url;
  try { url = new URL(value); } catch { fail(); }
  if (url.protocol !== 'postgresql:' || !['localhost', '127.0.0.1'].includes(url.hostname)
    || url.port !== '5440' || url.pathname !== '/turnirhub_e2e'
    || url.username !== 'e2e' || url.password !== 'e2e_local_only'
    || url.search || url.hash || value.includes('?') || value.includes('#')) fail();
  return url.href;
}

function databaseUrl(env = process.env) {
  // DATABASE_URL razvojnega okolja se nikoli ne podeduje.
  return validateDatabaseUrl(env.E2E_DATABASE_URL === undefined ? DEFAULT_DATABASE_URL : env.E2E_DATABASE_URL);
}

function applicationEnvironment(env = process.env) {
  const result = {};
  // Samo OS nastavitve za zagon procesov; nobenih podedovanih nastavitev aplikacije.
  for (const key of ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR']) {
    if (env[key] !== undefined) result[key] = env[key];
  }
  return Object.assign(result, {
    NODE_ENV: 'test', DATABASE_URL: databaseUrl(env),
    JWT_SECRET: 'turnirhub-e2e-only-local-jwt-key', PORT: '3000',
    CLIENT_URL: FRONTEND_URL, VITE_API_URL: BACKEND_URL,
  });
}

module.exports = { ROOT, FRONTEND_URL, BACKEND_URL, DEFAULT_DATABASE_URL,
  validateDatabaseUrl, databaseUrl, applicationEnvironment };
