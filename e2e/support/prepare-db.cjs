const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { ROOT, applicationEnvironment, validateDatabaseUrl } = require('./environment.cjs');
const { backendRequire } = require('./db.cjs');

// Sinhroni izpis ostane viden tudi ob nenadni prekinitvi native kode na Windows.
function diagnostic(message) {
  fs.writeSync(1, `[e2e db:prepare] ${message}\n`);
}

function copyDirectory(source, destination) {
  const sourceType = fs.lstatSync(source);
  if (sourceType.isSymbolicLink() || !sourceType.isDirectory()) {
    throw new Error('Vir migracij mora biti imenik brez simbolne povezave.');
  }
  const entries = fs.readdirSync(source, { withFileTypes: true });
  if (fs.existsSync(destination)) {
    const destinationType = fs.lstatSync(destination);
    if (destinationType.isSymbolicLink() || !destinationType.isDirectory()) {
      throw new Error('Cilj kopiranja mora biti imenik brez simbolne povezave.');
    }
  } else {
    fs.mkdirSync(destination, { recursive: true });
  }
  for (const entry of entries) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`Simbolna povezava v migracijah ni dovoljena: ${entry.name}`);
    }
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, destinationPath);
    } else {
      throw new Error(`Nepodprt tip datoteke v migracijah: ${entry.name}`);
    }
  }
}

// Izvede se samo ob izrecnem npm run db:prepare, nikoli ob importu ali Playwright zagonu.
function prepareDatabase() {
  diagnostic(`Začetek: Node ${process.version}, ${process.platform}/${process.arch}`);
  diagnostic('Preverjanje izoliranega okolja in dovoljenega cilja baze');
  const env = applicationEnvironment();
  env.PRISMA_GENERATE_SKIP_AUTOINSTALL = '1';
  validateDatabaseUrl(env.DATABASE_URL);
  diagnostic('Ustvarjanje začasnega imenika (mkdtempSync)');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'turnirhub-e2e-'));
  let preparationError;
  try {
    const prismaDirectory = path.join(ROOT, 'backend/prisma');
    diagnostic('Branje izvorne Prisma sheme (readFileSync)');
    const schema = fs.readFileSync(path.join(prismaDirectory, 'schema.prisma'), 'utf8');
    // Meja projekta za iskanje paketov in .env ostane v začasnem imeniku.
    fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify({
      name: 'turnirhub-e2e-preparation', private: true,
    }));
    const quoted = (value) => JSON.stringify(value.replaceAll('\\', '/'));
    diagnostic('Povezovanje že nameščenega backend Prisma Clienta');
    const clientDirectory = path.dirname(backendRequire.resolve('@prisma/client/package.json'));
    const scopeDirectory = path.join(directory, 'node_modules/@prisma');
    fs.mkdirSync(scopeDirectory, { recursive: true });
    // Junction na Windows ne potrebuje pravic za ustvarjanje običajnih symlinkov.
    // To je samo povezava do paketa, ne do sheme, migracij ali projektnega .env.
    fs.symlinkSync(clientDirectory, path.join(scopeDirectory, 'client'),
      process.platform === 'win32' ? 'junction' : 'dir');
    const output = path.join(ROOT, 'backend/node_modules/.prisma/client');
    const isolatedOutput = path.join(directory, 'generated-client');
    const isolatedSchema = schema.replace(/generator client\s*\{[^}]*\}/, () =>
      `generator client {\n  provider = "prisma-client-js"\n  output = ${quoted(isolatedOutput)}\n}`);
    const schemaPath = path.join(directory, 'schema.prisma');
    diagnostic('Zapis izolirane sheme (writeFileSync)');
    fs.writeFileSync(schemaPath, isolatedSchema);
    diagnostic('Kopiranje obstoječih migracij (readdirSync, mkdirSync, copyFileSync)');
    copyDirectory(path.join(prismaDirectory, 'migrations'), path.join(directory, 'migrations'));
    diagnostic('Iskanje nameščenega Prisma CLI');
    const cli = backendRequire.resolve('prisma/build/index.js');
    for (const args of [['generate'], ['migrate', 'deploy']]) {
      diagnostic(`Ponovno preverjanje cilja pred prisma ${args.join(' ')}`);
      validateDatabaseUrl(env.DATABASE_URL);
      diagnostic(`Zagon prisma ${args.join(' ')} (spawnSync)`);
      const result = spawnSync(process.execPath, [cli, ...args, '--schema', schemaPath], {
        cwd: directory, env, stdio: 'inherit', windowsHide: true,
      });
      const hexStatus = typeof result.status === 'number'
        ? `, hex=0x${(result.status >>> 0).toString(16).toUpperCase()}` : '';
      diagnostic(`prisma ${args.join(' ')}: status=${result.status}${hexStatus}, signal=${result.signal || 'none'}, error=${result.error?.code || 'none'}`);
      if (result.error || result.status !== 0) throw new Error('Priprava E2E baze ni uspela.');
      if (args[0] === 'generate') {
        // Prisma išče projektni .env tudi glede na output. Zato generiramo v
        // izolaciji in šele nato prenesemo odjemalca na pričakovano backend pot.
        diagnostic('Kopiranje generiranega odjemalca v backend node_modules/.prisma/client');
        copyDirectory(isolatedOutput, output);
      }
    }
  } catch (error) {
    preparationError = error;
    throw error;
  } finally {
    try {
      diagnostic('Preverjanje dovoljene začasne poti pred čiščenjem');
      // Briše samo novo ustvarjen neposredni podimenik sistemskega temp imenika.
      if (path.dirname(directory) !== path.resolve(os.tmpdir())
        || !path.basename(directory).startsWith('turnirhub-e2e-')
        || fs.lstatSync(directory).isSymbolicLink()) throw new Error('Neveljavna začasna pot.');
      diagnostic('Odstranjevanje začasnega imenika (rmSync, največ 4 ponovitve)');
      // rmSync odstrani povezavo do paketa, ne njene ciljne vsebine.
      fs.rmSync(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 });
      diagnostic('Začasni imenik odstranjen');
    } catch (cleanupError) {
      diagnostic(`Čiščenje ni uspelo (${cleanupError.code || 'napaka'}); začasni imenik: ${directory}`);
      if (!preparationError) throw cleanupError;
      diagnostic('Ohranjena je prvotna napaka priprave baze.');
    }
  }
  diagnostic('Priprava baze zaključena');
}

if (require.main === module) {
  try { prepareDatabase(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { prepareDatabase };
