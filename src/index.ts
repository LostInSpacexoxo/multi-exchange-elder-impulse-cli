import { closedCloses, elderImpulse, type Impulse } from './indicator.js';
import { fetchCandles, instruments, intervals, venues, type Asset, type Interval, type Venue } from './venues.js';

export { elderImpulse, venues, type Asset, type Impulse, type Interval, type Venue };

export interface Options {
  asset?: Asset;
  interval?: Interval;
  venues?: readonly Venue[];
}

export type VenueResult = { venue: Venue; instrument: string } & (
  | (Impulse & { close: number; candles: number })
  | { error: string }
);

export interface Comparison {
  asset: Asset;
  interval: Interval;
  closedAt: string;
  results: VenueResult[];
}

/** Fetch public candles in parallel for a single closed UTC bucket. */
export async function compareVenues({
  asset = 'BTC', interval = '1h', venues: selected = venues,
}: Options = {}): Promise<Comparison> {
  if (asset !== 'BTC' && asset !== 'ETH') throw new Error('Asset must be BTC or ETH');
  if (!Object.hasOwn(intervals, interval)) throw new Error('Invalid interval');
  if (!Array.isArray(selected) || !selected.length || new Set(selected).size !== selected.length ||
      selected.some(venue => !venues.includes(venue))) {
    throw new Error('Choose one or more distinct supported venues');
  }

  const step = intervals[interval].minutes * 60000;
  const end = Math.floor(Date.now() / step) * step;
  const pairs = instruments(asset);
  const results = await Promise.all(selected.map(async (venue: Venue): Promise<VenueResult> => {
    const instrument = pairs[venue];
    let rows;
    try {
      rows = await fetchCandles(venue, instrument, asset, interval, end);
    } catch (error) {
      // SDK errors can include the entire request configuration.
      const status = (error as { status?: number })?.status;
      const detail = Number.isInteger(status) ? ` (HTTP ${status})` : '';
      return { venue, instrument, error: 'Public candle request failed' + detail };
    }
    try {
      const closes = closedCloses(rows, end, step);
      return { venue, instrument, close: closes.at(-1)!, candles: closes.length, ...elderImpulse(closes) };
    } catch (error) {
      return { venue, instrument, error: (error as Error).message };
    }
  }));
  return { asset, interval, closedAt: new Date(end).toISOString(), results };
}
