# Elder Impulse CLI and library v0.1.0

## Goal
Compare closed BTC or ETH candles across Gate.io, KuCoin, Coinbase, Hyperliquid,
Kraken, HTX, Binance, Bybit, OKX and Bitget from Node.js or a terminal.

## Decisions
- Use each Siebly SDK's public REST client with default broker settings and no keys.
  Use spot USDT pairs where possible, USD on Coinbase and Kraken, and Hyperliquid
  perpetuals. Show the instrument for each result.
- Fix one UTC bucket before fetching. Sort by open time, discard open candles,
  and use the contiguous tail ending at that exact bucket. Never fill gaps.
- Seed EMAs with a simple mean. Compare EMA(13) and MACD(12,26,9) histogram
  slopes over the last two candles. Both rising gives green, both falling
  gives red, otherwise blue. Require at least 35 consecutive closed candles.
- Expose typed ESM functions and a CLI with table and JSON output. Report
  individual failures and exit nonzero on any failure.

## Acceptance and tests
- Check math, warm-up, ordering, gaps, boundaries and alignment with offline tests.
  Exercise all ten real SDKs with intercepted fixture responses, including Coinbase.
- Run typecheck, lint, build and tests. Pack, scan contents, install into an
  isolated directory and smoke-test both entry points.
- Gate real public reads behind RUN_LIVE_TESTS=1 and report every venue.
  Standing rule 6 prevents running production requests during this task.
