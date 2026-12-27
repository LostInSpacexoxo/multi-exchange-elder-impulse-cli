#!/usr/bin/env node
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { compareVenues, venues, type Asset, type Comparison, type Interval, type Venue } from './index.js';

const help = `Usage: elder-impulse [options]

Compare the latest closed candle across public markets.

  --asset BTC|ETH           Base asset (default BTC)
  --interval 5m|15m|1h|4h   Candle duration (default 1h)
  --venues LIST             Comma-separated venues (default all)
  --json                    Print machine-readable results
  -h, --help                Show this help
  -v, --version             Show the version

Venues: ${venues.join(', ')}`;

function table({ asset, interval, closedAt, results }: Comparison): string {
  const colors = { green: 32, red: 31, blue: 34 };
  const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
  const lines = [
    `${asset} ${interval} closed at ${closedAt}`,
    'Venue        Instrument   Color          Close     EMA slope    Hist slope   Bars',
  ];
  for (const result of results) {
    const market = result.venue.padEnd(13) + result.instrument.padEnd(13);
    if ('error' in result) {
      lines.push(market + 'ERROR  ' + result.error);
      continue;
    }
    const label = result.color.padEnd(7);
    const color = useColor ? `\x1b[${colors[result.color]}m${label}\x1b[0m` : label;
    const numbers = [result.close, result.emaSlope, result.histogramSlope]
      .map(value => value.toFixed(5).padStart(13)).join(' ');
    lines.push(market + color + numbers + String(result.candles).padStart(7));
  }
  return lines.join('\n');
}

async function main() {
  const { values } = parseArgs({
    options: {
      asset: { type: 'string' },
      interval: { type: 'string' },
      venues: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.help) return console.log(help);
  if (values.version) return console.log(createRequire(import.meta.url)('../package.json').version);
  const report = await compareVenues({
    asset: values.asset?.toUpperCase() as Asset | undefined,
    interval: values.interval as Interval | undefined,
    venues: values.venues?.split(',').map(value => value.trim().toLowerCase()) as Venue[] | undefined,
  });
  console.log(values.json ? JSON.stringify(report, null, 2) : table(report));
  if (report.results.some(result => 'error' in result)) process.exitCode = 1;
}

main().catch(error => {
  console.error(`${error.message}\nRun elder-impulse --help for usage.`);
  process.exitCode = 2;
});
