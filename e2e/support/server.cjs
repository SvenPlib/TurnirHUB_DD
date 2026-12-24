const path = require('node:path');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { ROOT, applicationEnvironment } = require('./environment.cjs');

async function main(target) {
  if (!['backend', 'frontend'].includes(target)) throw new Error('Izberi backend ali frontend.');
  const runId = process.env.E2E_SERVER_RUN_ID;
  const env = applicationEnvironment();
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, env);
  if (runId) {
    const stateDirectory = path.join(ROOT, 'e2e/.server-state');
    fs.mkdirSync(stateDirectory, { recursive: true });
    fs.writeFileSync(path.join(stateDirectory, `${target}.json`), JSON.stringify({ pid: process.pid, runId }));
  }

  if (target === 'backend') {
    require(path.join(ROOT, 'backend/server.js'));
    return;
  }

  const frontend = path.join(ROOT, 'frontend/turnirHub');
  const frontendRequire = createRequire(path.join(frontend, 'package.json'));
  const { build, preview } = await import(pathToFileURL(frontendRequire.resolve('vite')).href);
  const { default: react } = await import(pathToFileURL(frontendRequire.resolve('@vitejs/plugin-react')).href);
  const options = {
    root: frontend, configFile: false, envDir: false, mode: 'e2e',
    plugins: [react()],
    build: { outDir: path.join(ROOT, 'e2e/.frontend-dist'), emptyOutDir: true },
    preview: { host: 'localhost', port: 5173, strictPort: true },
  };
  await build(options);
  const server = await preview(options);
  server.printUrls();
}

if (require.main === module) main(process.argv[2]).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { main };
