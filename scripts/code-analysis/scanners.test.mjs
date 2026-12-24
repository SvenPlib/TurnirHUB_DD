// Runs inside the exact MegaLinter image used by CI, with real scanner executables.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { root, prepare } from './prepare.mjs';

const execute = (command, args, cwd) => {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
};

test('Semgrep pravila prepoznajo pozitivne in negativne primere', () => {
  const result = execute('semgrep', ['--test', '--metrics=off',
    '--config', 'scripts/code-analysis/agent-shortcuts.yml',
    'scripts/code-analysis/agent-shortcuts.js'], root);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('YAML konfiguracije imajo veljavno sintakso', () => {
  const result = execute('python', ['-c',
    'import yaml, pathlib; [yaml.safe_load(pathlib.Path(p).read_text(encoding="utf-8")) for p in [".megalinter.yml", ".github/workflows/ci-cd.yml", "scripts/code-analysis/agent-shortcuts.yml"]]'], root);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('Prava JSCPD in Semgrep izločita nespremenjene datoteke in zavrneta nove napake', t => {
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'turnirhub-scanners-'));
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const repository = path.join(temporary, 'repo');
  const write = (name, value) => {
    const target = path.join(repository, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, value);
  };
  for (const project of ['backend', 'frontend/turnirHub']) {
    write(`${project}/package.json`, '{"name":"fixture","version":"1.0.0"}');
    write(`${project}/package-lock.json`, '{"name":"fixture","lockfileVersion":3,"packages":{}}');
  }
  const duplicate = Array.from({ length: 20 }, (_, i) => `console.log("value", ${i}, Math.max(${i}, 1));`).join('\n');
  write('backend/src/changed.js', duplicate);
  write('backend/src/unchanged.js', `${duplicate}\ntest.only('hidden', () => {});`);
  const first = path.join(temporary, 'first');
  prepare(repository, ['backend/src/changed.js'], first);
  const scan = directory => execute('semgrep', ['scan', '--config',
    path.join(root, 'scripts/code-analysis/agent-shortcuts.yml'), '--error', '--strict',
    '--metrics=off', '--no-git-ignore', '--json', '.'], path.join(directory, 'source'));
  const copy = directory => execute('jscpd', ['--config', path.join(root, '.jscpd.json'),
    '--output', path.join(directory, 'report'), path.join(directory, 'source')], root);
  const clean = scan(first);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.equal(JSON.parse(clean.stdout).results.length, 0);
  const unique = copy(first);
  assert.equal(unique.status, 0, unique.stdout + unique.stderr);
  write('backend/test/new.test.js', `${duplicate}\ntest.only('introduced', () => {});`);
  const second = path.join(temporary, 'second');
  prepare(repository, ['backend/src/changed.js', 'backend/test/new.test.js'], second);
  const bad = scan(second);
  assert.equal(bad.status, 1, bad.stdout + bad.stderr);
  assert.ok(JSON.parse(bad.stdout).results.some(result => result.check_id.endsWith('focused-test')));
  const copied = copy(second);
  assert.equal(copied.status, 1, copied.stdout + copied.stderr);
  const report = JSON.parse(readFileSync(path.join(second, 'report/jscpd-report.json'), 'utf8'));
  assert.ok(report.statistics.total.percentage > 5);
});
