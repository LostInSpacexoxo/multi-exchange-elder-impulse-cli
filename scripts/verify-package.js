import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { accessSync, constants, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const local = resolve('.local');
mkdirSync(local, { recursive: true });
const dir = mkdtempSync(join(local, 'package-'));

function run(command, args, cwd = dir) {
  return execFileSync(command, args, {
    cwd, encoding: 'utf8',
    env: { ...process.env, TMPDIR: dir, TMP: dir, TEMP: dir, NODE_PATH: '' },
  });
}

const checks = [
  /[\\/](?:home|Users|root|workspace|private|tmp)[\\/]/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_|npm_|AKIA|ASIA|sk-)[a-zA-Z0-9_-]{16,}/,
  /(?:api[_-]?key|secret|password|token|passphrase)["']?\s*[:=]\s*["']?[^\s"']{6,}/i,
  /https?:\/\/[^/\s]+:[^/\s]+@/i,
];

try {
  const [pack] = JSON.parse(run('npm', [
    'pack', '--json', '--ignore-scripts', '--pack-destination', dir,
  ], process.cwd()));
  const files = run('tar', ['-tzf', pack.filename]).trim().split('\n');
  for (const file of files) {
    assert.match(file, /^package\/(LICENSE|README\.md|package\.json|dist\/(cli|index|indicator|venues)\.(js|d\.ts))$/);
    const content = run('tar', ['-xOzf', pack.filename, file]);
    for (const pattern of checks) {
      if (pattern.test(content)) throw new Error(`Potential secret or private path in ${file}`);
    }
  }
  console.log(`PASS scanned ${files.length} files in ${pack.filename}`);

  writeFileSync(join(dir, 'package.json'), '{"private":true,"type":"module"}');
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--omit=dev', './' + pack.filename]);
  run('npm', ['ls', '--omit=dev', '--all']);
  // Prevent a missing dependency from resolving through the checkout's node_modules.
  const isolated = ['--permission', '--allow-fs-read=' + dir];
  const bin = join(dir, 'node_modules', '.bin', 'elder-impulse');
  accessSync(bin, constants.X_OK);
  assert.equal(run(process.execPath, [...isolated, bin, '--version']).trim(), pack.version);
  assert.match(run(process.execPath, [...isolated, bin, '--help']), /Usage: elder-impulse/);
  run(process.execPath, [...isolated, '--input-type=module', '-e', `
    import { compareVenues, elderImpulse, venues } from '${pack.name}';
    import assert from 'node:assert/strict';
    assert.equal(typeof compareVenues, 'function');
    assert.equal(venues.length, 10);
    assert.equal(elderImpulse(Array(35).fill(100)).color, 'blue');
  `]);
  console.log('PASS isolated install, CLI and ESM library');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
