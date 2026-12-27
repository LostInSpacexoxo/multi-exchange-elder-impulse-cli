import { SpotClient as Htx } from '@siebly/htx-api';
import { RestClient as Hyperliquid } from '@siebly/hyperliquid-api';
import { SpotClient as Kraken } from '@siebly/kraken-api';
import { MainClient as Binance } from 'binance';
import { RestClientV3 as Bitget } from 'bitget-api';
import { RestClientV5 as Bybit } from 'bybit-api';
import { CBAdvancedTradeClient as Coinbase } from 'coinbase-api';
import { RestClient as Gate } from 'gateio-api';
import { SpotClient as Kucoin } from 'kucoin-api';
import { RestClient as Okx } from 'okx-api';
import { historySize, type Candle } from './indicator.js';

export const intervals = {
  '5m':  { minutes: 5,   kucoin: '5min',   coinbase: 'FIVE_MINUTE',    htx: '5min',  bybit: '5',   bar: '5m' },
  '15m': { minutes: 15,  kucoin: '15min',  coinbase: 'FIFTEEN_MINUTE', htx: '15min', bybit: '15',  bar: '15m' },
  '1h':  { minutes: 60,  kucoin: '1hour',  coinbase: 'ONE_HOUR',       htx: '60min', bybit: '60',  bar: '1H' },
  '4h':  { minutes: 240, kucoin: '4hour',  coinbase: 'FOUR_HOUR',      htx: '4hour', bybit: '240', bar: '4H' },
} as const;

export type Interval = keyof typeof intervals;
export type Asset = 'BTC' | 'ETH';

export function instruments(asset: Asset) {
  const usdt = asset + 'USDT';
  return {
    gateio: asset + '_USDT',
    kucoin: asset + '-USDT',
    coinbase: asset + '-USD',
    hyperliquid: asset + '-PERP',
    kraken: (asset === 'BTC' ? 'XBT' : asset) + 'USD',
    htx: usdt.toLowerCase(),
    binance: usdt,
    bybit: usdt,
    okx: asset + '-USDT',
    bitget: usdt,
  };
}

export type Venue = keyof ReturnType<typeof instruments>;
export const venues = Object.freeze(Object.keys(instruments('BTC')) as Venue[]);

const network = { timeout: 15000 };
const limit = historySize + 1; // Allow for the current, incomplete bucket.

function ohlc(row: (number | string)[]): Candle {
  return { time: Number(row[0]), close: Number(row[4]) };
}

export async function fetchCandles(
  venue: Venue, symbol: string, asset: Asset, interval: Interval, end: number,
): Promise<Candle[]> {
  const units = intervals[interval];
  const start = end - historySize * units.minutes * 60000;
  switch (venue) {
    case 'gateio': {
      const rows = await new Gate({}, network).getSpotCandles({ currency_pair: symbol, interval, limit });
      return rows.filter(row => String(row[7]) !== 'false')
        .map(row => ({ time: Number(row[0]) * 1000, close: Number(row[2]) }));
    }
    case 'kucoin': {
      const { data } = await new Kucoin({}, network).getKlines({
        symbol, type: units.kucoin, startAt: start / 1000, endAt: end / 1000,
      });
      return data.map(row => ({ time: Number(row[0]) * 1000, close: Number(row[2]) }));
    }
    case 'coinbase': {
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: symbol, granularity: units.coinbase,
        start: String(start / 1000), end: String(end / 1000),
      });
      return candles.map(row => ({ time: Number(row.start) * 1000, close: Number(row.close) }));
    }
    case 'hyperliquid': {
      const rows = await new Hyperliquid({}, network).getCandles({
        coin: asset, interval, startTime: start, endTime: end,
      });
      return rows.map(row => ({ time: row.t, close: Number(row.c) }));
    }
    case 'kraken': {
      const { result } = await new Kraken({}, network).getCandles({
        pair: symbol, interval: units.minutes, since: start / 1000,
      });
      // Kraken returns a canonical pair key alongside its numeric "last" cursor.
      const rows = Object.values(result).find(value => Array.isArray(value));
      if (!rows) throw new Error('Missing OHLC data');
      return rows.map(row => ({ time: row[0] * 1000, close: Number(row[4]) }));
    }
    case 'htx': {
      const { data } = await new Htx({}, network).getKlines({ symbol, period: units.htx, size: limit });
      return data.map(row => ({ time: row.id * 1000, close: Number(row.close) }));
    }
    case 'binance': {
      const rows = await new Binance({}, network).getKlines({ symbol, interval, limit });
      return rows.map(ohlc);
    }
    case 'bybit': {
      const { result, retCode } = await new Bybit({}, network).getKline({
        category: 'spot', symbol, interval: units.bybit, limit,
      });
      if (retCode !== 0) throw new Error('Bybit request failed');
      return result.list.map(ohlc);
    }
    case 'okx': {
      const rows = await new Okx({}, network).getCandles({
        instId: symbol, bar: units.bar, limit: String(limit),
      });
      return rows.filter(row => row[8] === '1').map(ohlc);
    }
    case 'bitget': {
      const { data } = await new Bitget({}, network).getCandles({
        category: 'SPOT', symbol, interval: units.bar, limit: String(limit),
      });
      return data.map(ohlc);
    }
  }
}
