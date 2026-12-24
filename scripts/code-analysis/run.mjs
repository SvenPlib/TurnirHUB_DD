import { spawnSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './prepare.mjs';
import { rules } from './rules.mjs';

const tool = process.argv[2];
const report = path.join(root, 'megalinter-reports', tool);
const workspace = path.join(root, '.analysis-work');
const manifest = JSON.parse(readFileSync(path.join(workspace, 'manifest.json'), 'utf8'));
const run = (command, args, cwd = root) => {
  console.log(JSON.stringify({ command, args, cwd }));
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
};
mkdirSync(report, { recursive: true });

// MegaLinter adds its own default arguments and targets. Never forward them:
// project-mode defaults would otherwise widen the scan back to the repository.
if (process.argv.slice(3).some(arg => ['--version', '-V', 'version'].includes(arg))) {
  const command = ['js', 'jsx'].includes(tool)
    ? ['node', [path.join(root, 'backend/node_modules/eslint/bin/eslint.js'), '--version']]
    : [tool, ['--version']];
  process.exit(run(...command));
}
writeFileSync(path.join(report, 'invocation.json'), JSON.stringify({
  tool, files: tool === 'trivy' ? manifest.dependencies : manifest.files,
}, null, 2));

if (['js', 'jsx'].includes(tool)) {
  let failures = 0;
  for (const project of ['backend', 'frontend/turnirHub']) {
    const files = manifest.files.filter(name => name.startsWith(`${project}/`)
      && (tool === 'jsx' ? name.endsWith('.jsx') : /\.[cm]?js$/.test(name)));
    if (!files.length) continue;
    const { ESLint } = await import(pathToFileURL(path.join(root, project, 'node_modules/eslint/lib/api.js')));
    const eslint = new ESLint({ cwd: path.join(root, project), overrideConfig: { rules }, fix: false });
    const results = await eslint.lintFiles(files.map(name => path.join(root, name)));
    const formatter = await eslint.loadFormatter('stylish');
    console.log(formatter.format(results));
    writeFileSync(path.join(report, `${project === 'backend' ? 'backend' : 'frontend'}.json`), JSON.stringify(results, null, 2));
    failures += results.reduce((sum, result) => sum + result.errorCount + result.warningCount, 0);
  }
  process.exit(failures ? 1 : 0);
}

if (tool !== 'trivy' && !manifest.files.length) {
  writeFileSync(path.join(report, 'scope.txt'), 'No changed source files; nothing to analyze.\n');
  process.exit(0);
}

if (tool === 'jscpd') {
  process.exit(run('jscpd', ['--config', path.join(root, '.jscpd.json'), '--output', report,
    path.join(workspace, 'source')]));
}
if (tool === 'semgrep') {
  process.exit(run('semgrep', ['scan', '--config', 'p/expressjs', '--config', 'p/react',
    '--config', path.join(root, 'scripts/code-analysis/agent-shortcuts.yml'),
    '--error', '--strict', '--metrics=off', '--disable-version-check', '--no-git-ignore',
    '--json-output', path.join(report, 'results.json'),
    '--sarif-output', path.join(report, 'results.sarif'), '.'], path.join(workspace, 'source')));
}
if (tool === 'trivy') {
  process.exit(run('trivy', ['fs', '--scanners', 'vuln', '--pkg-types', 'library',
    '--include-dev-deps', '--severity', 'UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL', '--exit-code', '1',
    '--format', 'json', '--output', path.join(report, 'results.json'),
    path.join(workspace, 'dependencies')]));
}
throw new Error(`Unknown analysis tool: ${tool}`);
