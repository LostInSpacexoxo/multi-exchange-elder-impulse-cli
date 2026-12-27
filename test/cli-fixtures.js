import nock from 'nock';

nock.disableNetConnect();
const end = Date.parse('2026-01-02T00:00:00Z');
Date.now = () => end;
const prices = Array.from({ length: 41 }, (_, i) => ({
  start: String(end / 1000 - 3600 * i),
  close: i === 1 ? '107' : '100',
}));
nock('https://api.coinbase.com')
  .get('/api/v3/brokerage/market/products/BTC-USD/candles').query(true)
  .reply(200, { candles: prices });
nock('https://api.kraken.com').get('/0/public/OHLC').query(true)
  .reply(200, { error: [], result: { XXBTZUSD: prices.map(({ start, close }) =>
    [Number(start), '100', '107', '93', String(200 - Number(close)), '98', '12', 10]) } });
nock('https://api.binance.com').get('/api/v3/klines').query(true)
  .reply(200, prices.map(({ start }) => [Number(start) * 1000, '100', '107', '93', '100', '12']));
