import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { prepare, sourceFile, root } from './prepare.mjs';
import { rules } from './rules.mjs';

test('PR snapshot vsebuje le spremenjeno kodo in oba seznama odvisnosti', t => {
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'turnirhub-analysis-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const repository = path.join(temporary, 'repo');
  const names = ['backend/src/changed.js', 'backend/src/unchanged.js',
    'frontend/turnirHub/src/Changed.jsx', 'backend/dist/ignored.js',
    'backend/package.json', 'backend/package-lock.json',
    'frontend/turnirHub/package.json', 'frontend/turnirHub/package-lock.json'];
  for (const name of names) {
    const target = path.join(repository, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, '{}');
  }
  writeFileSync(path.join(repository, 'backend/src/generated.js'), '// @generated\ninvalidCode();');
  const output = path.join(temporary, 'snapshot');
  const manifest = prepare(repository, [names[0], names[2], names[3], 'backend/src/generated.js'], output);
  assert.deepEqual(manifest.files, [names[0], names[2]]);
  assert.deepEqual(readdirSync(path.join(output, 'source/backend/src')), ['changed.js']);
  assert.equal(manifest.dependencies.length, 4);
  for (const name of ['backend/node_modules/no.js', 'backend/generated/no.js',
    'backend/.prisma/no.js', 'backend/coverage/no.js', 'e2e/test-results/no.js',
    'e2e/playwright-report/no.js', 'backend/private/no.js', 'backend/secrets/no.js',
    'backend/../outside.js', 'backend/src/no.min.js']) {
    assert.equal(sourceFile(name), false, name);
  }
});

test('ESLint zavrne neuporabljene spremenljivke, nedosegljivo kodo, catch in kompleksnost', async () => {
  const { ESLint } = await import('../../backend/node_modules/eslint/lib/api.js');
  const eslint = new ESLint({ cwd: path.join(root, 'backend'),
    overrideConfigFile: true, overrideConfig: { rules } });
  const cases = [
    ['const unused = 1;', 'no-unused-vars'],
    ['function f() { return 1; return 2; } f();', 'no-unreachable'],
    ['try { work(); } catch {}', 'no-empty'],
    [`function f(x) { ${Array.from({ length: 21 }, (_, i) => `if (x === ${i}) return ${i};`).join(' ')} } f(0);`, 'complexity'],
  ];
  for (const [source, expected] of cases) {
    const [result] = await eslint.lintText(source, { filePath: 'analysis-example.js' });
    assert.ok(result.messages.some(message => message.ruleId === expected && message.severity === 2), expected);
  }
  const [clean] = await eslint.lintText('function identity(value) { return value; } identity(1);',
    { filePath: 'analysis-example.js' });
  assert.equal(clean.errorCount, 0);
});
