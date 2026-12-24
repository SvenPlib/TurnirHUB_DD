import { execFileSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, realpathSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const excluded = /(^|\/)(node_modules|generated|\.prisma|dist|coverage|playwright-report|test-results|reports|megalinter-reports|private|secrets)(\/|$)/;

export function sourceFile(name) {
  return /^(backend\/|frontend\/turnirHub\/|e2e\/)/.test(name)
    && /\.(?:[cm]?js|jsx)$/.test(name) && !excluded.test(name)
    && !name.split('/').some(part => part === '..' || part === '.')
    && !/(^|\/)\.env|\.(min|generated)\.[cm]?js$/.test(name);
}

export function prepare(repository, changed, output) {
  if (existsSync(output)) throw new Error(`Analysis directory already exists: ${output}`);
  const files = [...new Set(changed)].filter(sourceFile).sort();
  const selected = [];
  const copy = (name, destination) => {
    const source = path.resolve(repository, name);
    if (!source.startsWith(`${path.resolve(repository)}${path.sep}`)
      || realpathSync(source) !== source || !lstatSync(source).isFile()) {
      throw new Error(`Unsafe analysis input: ${name}`);
    }
    const target = path.join(output, destination, name);
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(source, target);
  };
  mkdirSync(path.join(output, 'source'), { recursive: true });
  for (const name of files) {
    // Validate before reading; never follow a symlink outside the source tree.
    const source = path.resolve(repository, name);
    if (realpathSync(source) !== source || !lstatSync(source).isFile()) {
      throw new Error(`Unsafe analysis input: ${name}`);
    }
    if (/(?:^|\n)\s*(?:\/\/|\/\*|\*)\s*@generated\b/.test(readFileSync(source, 'utf8'))) continue;
    copy(name, 'source');
    selected.push(name);
  }
  // Override Semgrep's default test/ ignore: skipped/focused tests must be scanned.
  writeFileSync(path.join(output, 'source/.semgrepignore'), '');
  // Dependency scanning is intentionally complete on every PR, even with no source changes.
  const dependencies = ['backend', 'frontend/turnirHub'].flatMap(project =>
    ['package.json', 'package-lock.json'].map(name => `${project}/${name}`));
  for (const name of dependencies) copy(name, 'dependencies');
  const manifest = { files: selected, dependencies };
  writeFileSync(path.join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { PR_BASE_SHA: base, PR_HEAD_SHA: head } = process.env;
  if (![base, head].every(sha => /^[0-9a-f]{40}$/.test(sha || ''))) {
    throw new Error('PR_BASE_SHA and PR_HEAD_SHA must be full commit SHAs');
  }
  const changed = execFileSync('git', ['diff', '--name-only', '-z', '--diff-filter=ACMRT', `${base}...${head}`],
    { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const manifest = prepare(root, changed, path.join(root, '.analysis-work'));
  mkdirSync(path.join(root, 'megalinter-reports'), { recursive: true });
  copyFileSync(path.join(root, '.analysis-work/manifest.json'), path.join(root, 'megalinter-reports/manifest.json'));
  console.log(`Prepared ${manifest.files.length} changed source files and both dependency lockfiles.`);
}
