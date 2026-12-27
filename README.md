# multi-exchange-elder-impulse-cli

Compare the latest closed candle across ten venues using the Elder Impulse
System. Version 0.1.0 provides a Node.js CLI and a typed ESM library.
All market reads are public and keyless. There is no order placement.

## Install and run

Use Node.js 22.14+ and npm. From the repository root, install the locked
dependencies and build the CLI.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands read public market data. The first uses all venues, BTC and
one-hour candles. The second selects three venues and prints JSON.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --interval 15m --venues coinbase,kraken,binance --json
```

To install the CLI from this checkout, pack it and install the tarball.

```sh
npm pack
npm install --global ./multi-exchange-elder-impulse-cli-0.1.0.tgz
elder-impulse --asset BTC --interval 1h --venues gateio,kucoin,okx
```

Choose `BTC` or `ETH` with `--asset` and `5m`, `15m`, `1h` or `4h` with
`--interval`. Pass comma-separated venue IDs to `--venues`. Color names
always appear in the table. Set `NO_COLOR=1` to suppress terminal colors.
Exit codes are 0 for success, 1 for any failed venue and 2 for invalid usage.
If a request fails, the other venues still appear in the report.

## Reproduce an offline comparison

Run this from the checkout after building. The fixture fixes the clock and
intercepts HTTP requests from three real SDK clients. The prices are synthetic.

```sh
node --import ./test/cli-fixtures.js dist/cli.js --venues coinbase,kraken,binance
```

Captured output follows.

```text
BTC 1h closed at 2026-01-02T00:00:00.000Z
Venue        Instrument   Color          Close     EMA slope    Hist slope   Bars
coinbase     BTC-USD      green      107.00000       1.00000       0.44672     40
kraken       XBTUSD       red         93.00000      -1.00000      -0.44672     40
binance      BTCUSDT      blue       100.00000       0.00000       0.00000     40
```

## How to read a color

| Color | EMA(13) and MACD histogram |
| --- | --- |
| Green | Both slopes are positive |
| Red | Both slopes are negative |
| Blue | The slopes have opposite signs or either slope is zero |

Each slope is the current value minus the previous value. The comparison uses
unrounded numbers. The table rounds to five decimal places and JSON preserves
full precision.

- Each EMA starts at the simple mean of its first *n* inputs. Each subsequent
  update adds `2 / (n + 1)` times the difference between the new input and the
  previous EMA.
- MACD is EMA(12) minus EMA(26) on closing prices. The signal is EMA(9) of
  MACD. Subtract the signal from MACD to obtain the histogram. MACD starts
  on candle 26, the histogram on 34, and both slopes are available on 35.
- One local clock reading fixes the exclusive UTC end time before requests
  start. For example, at 10:37 UTC an hourly report uses the 09:00–10:00
  candle everywhere. Keep the system clock accurate. The CLI respects
  explicit completion flags from OKX and Gate.io.
- The library indexes rows by open time, so newest-first and oldest-first
  responses work alike. It uses up to 200 consecutive closed candles ending
  at the target. A missing bucket resets warm-up. No prices are interpolated.
  `Bars` shows how much history contributed. A missing target, fewer than 35
  consecutive closes or conflicting duplicate prices produce a venue error.
  A delayed venue never silently shifts the comparison to an older candle.

The adapters translate each venue's time units and response shape. For example,
[Coinbase public candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles)
use named fields such as `start` and `close`, while
[Bitget candles](https://www.bitget.com/docs/catalog/market/market-data)
use arrays. The [HTX interval names](https://huobiapi.github.io/docs/spot/v1/en/)
include `60min` for one hour.

## ESM library

Run this example in an ESM file in the built checkout. To use it in another
project, install the tarball there with `npm install ./multi-exchange-elder-impulse-cli-0.1.0.tgz`.

```js
import { compareVenues, elderImpulse } from 'multi-exchange-elder-impulse-cli';

// Supply consecutive closed prices, oldest first, for offline calculations.
const impulse = elderImpulse([...Array(34).fill(100), 107]);
console.log(impulse.color); // green

// This call makes public requests.
const report = await compareVenues({
  asset: 'BTC',
  interval: '1h',
  venues: ['coinbase', 'kraken'],
});
for (const row of report.results) {
  console.log(report.closedAt, row.venue, 'error' in row ? row.error : row.color);
}
```

The CLI's `--json` output has the same shape as `compareVenues()`. The report
includes `asset`, `interval`, `closedAt` and ordered `results`. Successful rows
include `venue`, `instrument`, `close`, `candles`, `ema`, `emaSlope`, `histogram`,
`histogramSlope` and `color`. Failed rows have `venue`, `instrument` and `error`.

## Markets and SDKs

This project uses the Siebly SDKs because their typed REST clients make
venue-specific parameters easy to check and handle request serialization.
The SDKs handle signing for authenticated calls. These public candle reads
need no credentials and leave SDK broker and referral defaults intact.

The time window is shared. Quote currencies and contract types differ,
so prices can diverge even at the same close.

| Venue ID | BTC example | npm | GitHub |
| --- | --- | --- | --- |
| gateio | BTC_USDT spot | [gateio-api](https://www.npmjs.com/package/gateio-api) | [source](https://github.com/sieblyio/gateio-api) |
| kucoin | BTC-USDT spot | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [source](https://github.com/sieblyio/kucoin-api) |
| coinbase | BTC-USD spot | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [source](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | BTC perpetual | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [source](https://github.com/sieblyio/hyperliquid-api) |
| kraken | XBTUSD spot | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [source](https://github.com/sieblyio/kraken-api) |
| htx | btcusdt spot | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [source](https://github.com/sieblyio/htx-api) |
| binance | BTCUSDT spot | [binance](https://www.npmjs.com/package/binance) | [source](https://github.com/sieblyio/binance) |
| bybit | BTCUSDT spot | [bybit-api](https://www.npmjs.com/package/bybit-api) | [source](https://github.com/sieblyio/bybit-api) |
| okx | BTC-USDT spot | [okx-api](https://www.npmjs.com/package/okx-api) | [source](https://github.com/sieblyio/okx-api) |
| bitget | BTCUSDT spot | [bitget-api](https://www.npmjs.com/package/bitget-api) | [source](https://github.com/sieblyio/bitget-api) |

## Checks

```sh
npm run typecheck
npm run lint
npm run build
npm test
npm run verify:package
npm run test:live
```

Offline tests block network access and intercept SDK requests. Package
verification requires `tar` and npm registry access or a populated cache.
It scans packed contents for unexpected files, common secrets and private
paths, then installs in a temporary directory and tests both entry points.

The live check skips by default. Where production reads are authorized, run
the following to request public BTC hourly candles from all ten venues.
Each venue prints PASS or FAIL. Any failure sets a nonzero exit code.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

[MIT license](LICENSE)
