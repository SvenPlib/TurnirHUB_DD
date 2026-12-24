import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './prepare.mjs';

const read = name => JSON.parse(readFileSync(path.join(root, name), 'utf8'));
const manifest = read('.analysis-work/manifest.json');
// Ensure none of the required linters was silently deactivated by file/config discovery.
for (const tool of ['js', 'jsx', 'jscpd', 'semgrep', 'trivy']) {
  const invocation = read(`megalinter-reports/${tool}/invocation.json`);
  assert.equal(invocation.tool, tool);
  assert.deepEqual(invocation.files, tool === 'trivy' ? manifest.dependencies : manifest.files);
}
if (manifest.files.length) {
  const semgrep = read('megalinter-reports/semgrep/results.json');
  assert.deepEqual(semgrep.errors, [], 'Semgrep must not silently skip parse/scan errors');
  const scanned = semgrep.paths.scanned.map(name => name.replaceAll('\\', '/').replace(/^\.\//, '')).sort();
  assert.deepEqual(scanned, manifest.files, 'Semgrep must scan every selected source file, including tests');
  const jscpd = read('megalinter-reports/jscpd/jscpd-report.json');
  for (const duplicate of jscpd.duplicates) {
    for (const file of [duplicate.firstFile, duplicate.secondFile]) {
      const name = file.name.replaceAll('\\', '/').split('/.analysis-work/source/').pop();
      assert.ok(manifest.files.includes(name), `JSCPD scanned an unexpected file: ${file.name}`);
    }
  }
}
const trivy = read('megalinter-reports/trivy/results.json');
const targets = (trivy.Results || []).filter(result => result.Type === 'npm').map(result =>
  result.Target.replaceAll('\\', '/').split('/.analysis-work/dependencies/').pop()).sort();
assert.deepEqual(targets, ['backend/package-lock.json', 'frontend/turnirHub/package-lock.json'],
  'Trivy must inspect both application lockfiles');
writeFileSync(path.join(root, 'megalinter-reports/scope-verification.txt'),
  'All five linters ran; Semgrep source scope and both Trivy lockfile targets verified.\n');
console.log('Analysis scope and required scanner execution verified.');
