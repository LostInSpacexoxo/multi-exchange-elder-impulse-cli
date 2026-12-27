import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';

function run(...args) {
  return spawnSync(process.execPath, ['--import', './test/cli-fixtures.js', 'dist/cli.js', ...args],
    { encoding: 'utf8' });
}

test('table displays the exact close time, instrument and colors without ANSI in pipes', () => {
  const { status, stdout } = run('--venues', 'coinbase,kraken,binance');
  assert.equal(status, 0);
  assert.match(stdout, /2026-01-02T00:00:00.000Z/);
  assert.match(stdout, /coinbase\s+BTC-USD\s+green/);
  assert.match(stdout, /kraken\s+XBTUSD\s+red/);
  assert.match(stdout, /binance\s+BTCUSDT\s+blue/);
  assert.ok(!stdout.includes('\x1b'));
});

test('JSON retains success and failure details and exits nonzero', () => {
  const { status, stdout } = run('--json', '--venues', 'coinbase,bitget');
  assert.equal(status, 1);
  const { results } = JSON.parse(stdout);
  assert.equal(results[0].color, 'green');
  assert.match(results[1].error, /request failed/);
});

test('invalid options produce a usage error', () => {
  const { status, stderr } = run('--interval', '2h');
  assert.equal(status, 2);
  assert.match(stderr, /interval/i);
});

test('live script skips by default', () => {
  const { status, stdout } = spawnSync(process.execPath, ['--import', './test/cli-fixtures.js', 'scripts/live.js'],
    { env: { ...process.env, RUN_LIVE_TESTS: '' }, encoding: 'utf8' });
  assert.equal(status, 0);
  assert.match(stdout, /^SKIP/);
});
