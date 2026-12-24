const path = require('node:path');
const { createRequire } = require('node:module');
const { ROOT, databaseUrl, validateDatabaseUrl } = require('./environment.cjs');

const backendRequire = createRequire(path.join(ROOT, 'backend/package.json'));

function createDatabase(url = databaseUrl()) {
  // Preveri pred nalaganjem odjemalca; eksplicitni URL preglasi podedovani DATABASE_URL.
  const safeUrl = validateDatabaseUrl(url);
  const { PrismaClient } = backendRequire('@prisma/client');
  return new PrismaClient({ datasources: { db: { url: safeUrl } } });
}

module.exports = { backendRequire, createDatabase };
