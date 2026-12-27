import assert from 'node:assert/strict';
import test from 'node:test';
import { elderImpulse, closedCloses } from '../dist/indicator.js';

const flat = Array(34).fill(100);

test('the 35th close is the first with both slopes', () => {
  assert.throws(() => elderImpulse(flat), /35/);
  const up = elderImpulse([...flat, 107]);
  assert.equal(up.color, 'green');
  assert.equal(up.ema, 101);
  assert.equal(up.emaSlope, 1);
  // A single jump above a constant series moves the signal by 1/5 of MACD.
  assert.ok(Math.abs(up.histogram - 7 * (2 / 13 - 2 / 27) * 0.8) < 1e-12);
  assert.equal(up.histogramSlope, up.histogram);
  assert.equal(elderImpulse([...flat, 93]).color, 'red');
  assert.equal(elderImpulse([...flat, 100]).color, 'blue');
});

test('SMA seeds give a constant MACD of 7 on a unit ramp', () => {
  const result = elderImpulse(Array.from({ length: 35 }, (_, i) => i + 1));
  assert.deepEqual(result, {
    color: 'blue', ema: 29, emaSlope: 1, histogram: 0, histogramSlope: 0,
  });
});

test('opposing slopes are blue', () => {
  const result = elderImpulse([...flat, 114, 105]);
  assert.ok(result.emaSlope > 0 && result.histogramSlope < 0);
  assert.equal(result.color, 'blue');
});

test('invalid closes cannot produce a color', () => {
  for (const close of [NaN, Infinity, -1, 0, '5']) {
    assert.throws(() => elderImpulse([...flat, close]), /close/i);
  }
});

test('walk backwards from the target, ignoring open, future and duplicate rows', () => {
  const rows = [40, 30, 60, 10, 30, 50].map(time => ({ time, close: time }));
  assert.deepEqual(closedCloses(rows, 50, 10), [30, 40]);
  assert.throws(() => closedCloses(rows, 80, 10), /missing/i);
  assert.throws(() => closedCloses([...rows, { time: 40, close: 1 }], 50, 10), /conflict/i);
});
