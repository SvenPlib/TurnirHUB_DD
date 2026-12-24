const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./environment.cjs');

// Zaključi samo znana Node procesa tega zagona. Na Windows lahko Playwrightov
// taskkill za drevo procesov odpove, nato čaka na izhod še aktivnega strežnika.
module.exports = async function stopServers(config) {
  for (const target of ['frontend', 'backend']) {
    const file = path.join(ROOT, 'e2e/.server-state', `${target}.json`);
    if (!fs.existsSync(file)) continue;
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (state.runId !== config.metadata.serverRunId) continue;
    if (!Number.isSafeInteger(state.pid) || state.pid <= 0 || state.pid === process.pid) {
      throw new Error('Neveljaven PID E2E strežnika.');
    }
    try { process.kill(state.pid, 'SIGTERM'); } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
    fs.unlinkSync(file);
  }
};
