import assert from 'node:assert/strict';
import test, { after, afterEach } from 'node:test';
import nock from 'nock';
import { compareVenues } from '../dist/index.js';

nock.disableNetConnect();
after(() => nock.enableNetConnect());
afterEach(() => {
  const pending = nock.pendingMocks();
  nock.cleanAll();
  assert.deepEqual(pending, []);
});

const step = 3600000;
const end = Date.parse('2026-01-02T00:00:00Z');
// Newest first with a price reversal in the still open bucket.
const rows = Array.from({ length: 41 }, (_, i) => ({
  t: end - i * step, s: String((end - i * step) / 1000),
  c: i === 0 ? '10' : i === 1 ? '107' : '100',
}));
const coinbasePath = '/api/v3/brokerage/market/products/BTC-USD/candles';
const coinbaseRows = rows.map(({ s, c }) => ({
  start: s, close: c, open: '90', low: '5', high: '120', volume: '12',
}));
const ohlc = rows.map(({ t, c }) => [String(t), '90', '120', '5', c, '12', '13']);

function mockMarkets() {
  nock('https://api.gateio.ws').get('/api/v4/spot/candlesticks')
    .query({ currency_pair: 'BTC_USDT', interval: '1h', limit: '201' })
    .reply(200, rows.map(({ s, c }) => [s, '12', c, '120', '5', '90', '13', 'true']));
  nock('https://api.kucoin.com').get('/api/v1/market/candles')
    .query({ symbol: 'BTC-USDT', type: '1hour', startAt: String((end - 200 * step) / 1000), endAt: String(end / 1000) })
    .reply(200, { code: '200000', data: rows.map(({ s, c }) => [s, '90', c, '120', '5', '12', '13']) });
  nock('https://api.coinbase.com').get(coinbasePath)
    .query({ start: String((end - 200 * step) / 1000), end: String(end / 1000), granularity: 'ONE_HOUR' })
    .reply(200, { candles: coinbaseRows });

  const hl = nock('https://api.hyperliquid.xyz');
  hl.post('/info', { type: 'allPerpMetas' }).reply(200, [{ universe: [{ name: 'BTC', szDecimals: 5 }] }]);
  hl.post('/info', { type: 'spotMeta' }).reply(200, { tokens: [], universe: [] });
  hl.post('/info', { type: 'perpDexs' }).reply(200, [null]);
  hl.post('/info', {
    type: 'candleSnapshot',
    req: { coin: 'BTC', interval: '1h', startTime: end - 200 * step, endTime: end },
  }).reply(200, rows.map(({ t, c }) => ({ t, T: t + step - 1, c, i: '1h', s: 'BTC' })));

  nock('https://api.kraken.com').get('/0/public/OHLC')
    .query({ pair: 'XBTUSD', interval: '60', since: String((end - 200 * step) / 1000) })
    .reply(200, { error: [], result: { last: end / 1000, XXBTZUSD:
      rows.map(({ s, c }) => [Number(s), '90', '120', '5', c, '98', '12', 10]).reverse() } });
  nock('https://api-aws.huobi.pro').get('/market/history/kline')
    .query({ symbol: 'btcusdt', period: '60min', size: '201' })
    .reply(200, { status: 'ok', data: rows.map(({ s, c }) => ({ id: Number(s), close: Number(c) })) });
  nock('https://api.binance.com').get('/api/v3/klines')
    .query({ symbol: 'BTCUSDT', interval: '1h', limit: '201' })
    .reply(200, ohlc.map(([t, ...rest]) => [Number(t), ...rest.slice(0, 5), Number(t) + step - 1, '13', 7, '5', '4', '0']).reverse());
  nock('https://api.bybit.com').get('/v5/market/kline')
    .query({ category: 'spot', symbol: 'BTCUSDT', interval: '60', limit: '201' })
    .reply(200, { retCode: 0, retMsg: 'OK', result: { category: 'spot', symbol: 'BTCUSDT', list: ohlc } });
  nock('https://www.okx.com').get('/api/v5/market/candles')
    .query({ instId: 'BTC-USDT', bar: '1H', limit: '201' })
    .reply(200, { code: '0', msg: '', data: ohlc.map(row => [...row, '14', '1']) });
  nock('https://api.bitget.com').get('/api/v3/market/candles')
    .query({ category: 'SPOT', symbol: 'BTCUSDT', interval: '1H', limit: '201' })
    .reply(200, { code: '00000', msg: 'success', data: ohlc });
}

test('all ten SDKs agree on the latest closed candle at a boundary', async t => {
  t.mock.method(Date, 'now', () => end);
  mockMarkets();
  const report = await compareVenues();
  assert.equal(report.closedAt, new Date(end).toISOString());
  assert.equal(report.results.length, 10);
  for (const result of report.results) {
    assert.equal(result.error, undefined, JSON.stringify(result));
    assert.equal(result.close, 107, result.venue);
    assert.equal(result.candles, 40);
    assert.equal(result.color, 'green');
  }
});

test('a stale venue and an unconfirmed close never fall back to older buckets', async t => {
  t.mock.method(Date, 'now', () => end + step - 1);
  nock('https://api.coinbase.com').get(coinbasePath).query(true)
    .reply(200, { candles: coinbaseRows.slice(2) });
  nock('https://www.okx.com').get('/api/v5/market/candles').query(true)
    .reply(200, { code: '0', msg: '', data: ohlc.map((row, i) => [...row, '14', i < 2 ? '0' : '1']) });
  const report = await compareVenues({ venues: ['coinbase', 'okx'] });
  for (const result of report.results) assert.match(result.error, /missing target/i);
});

test('Coinbase gaps reset warm-up and other venue errors stay isolated', async t => {
  t.mock.method(Date, 'now', () => end + 12345);
  nock('https://api.coinbase.com').get(coinbasePath).query(true)
    .reply(200, { candles: coinbaseRows.filter((_, i) => i !== 35).reverse() });
  nock('https://api.binance.com').get('/api/v3/klines').query(true).reply(503);
  const { results } = await compareVenues({ venues: ['coinbase', 'binance'] });
  assert.match(results[0].error, /found 34/);
  assert.match(results[1].error, /request/i);
});

test('reject invalid inputs before fetching', async () => {
  for (const options of [{ asset: 'XYZ' }, { interval: '7m' }, { venues: [] },
    { venues: ['other'] }, { venues: ['htx', 'htx'] }]) {
    await assert.rejects(compareVenues(options), /asset|interval|venue/i);
  }
});

test('quarter-hour ETH candles stay aligned even when another venue fails', async t => {
  t.mock.method(Date, 'now', () => end + 12345);
  const duration = step / 4;
  nock('https://api.coinbase.com').get('/api/v3/brokerage/market/products/ETH-USD/candles')
    .query({ start: String((end - 200 * duration) / 1000), end: String(end / 1000), granularity: 'FIFTEEN_MINUTE' })
    .reply(200, { candles: coinbaseRows.map((row, i) => ({ ...row, start: String((end - i * duration) / 1000) })).reverse() });
  nock('https://api.gateio.ws').get('/api/v4/spot/candlesticks')
    .query({ currency_pair: 'ETH_USDT', interval: '15m', limit: '201' })
    .reply(200, rows.map(({ c }, i) => [String((end - i * duration) / 1000), '12', c, '120', '5', '90', '13', i > 1]));
  const { results } = await compareVenues({ asset: 'ETH', interval: '15m', venues: ['gateio', 'coinbase'] });
  assert.match(results[0].error, /missing target/i);
  assert.equal(results[1].instrument, 'ETH-USD');
  assert.equal(results[1].close, 107);
});
