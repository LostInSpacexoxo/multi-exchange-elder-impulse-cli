export interface Impulse {
  color: 'green' | 'red' | 'blue';
  ema: number;
  emaSlope: number;
  histogram: number;
  histogramSlope: number;
}

// The first element corresponds to input index period - 1.
function emaSeries(values: readonly number[], period: number): number[] {
  const seed = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  const series = [seed];
  const alpha = 2 / (period + 1);
  let current = seed;
  for (let i = period; i < values.length; i++) {
    current += alpha * (values[i] - current);
    series.push(current);
  }
  return series;
}

/** Latest Elder Impulse for consecutive closed prices, oldest first. */
export function elderImpulse(closes: readonly number[]): Impulse {
  if (closes.length < 35) {
    throw new Error(`Need 35 consecutive closed candles, found ${closes.length}`);
  }
  for (const close of closes) {
    if (!Number.isFinite(close) || close <= 0) throw new Error('Invalid close price');
  }

  const trend = emaSeries(closes, 13);
  const fast = emaSeries(closes, 12);
  const slow = emaSeries(closes, 26);
  // Align each series by its first defined candle before subtracting.
  const macd = slow.map((value, i) => fast[i + 26 - 12] - value);
  const signal = emaSeries(macd, 9);
  const ema = trend.at(-1)!;
  const emaSlope = ema - trend.at(-2)!;
  const histogram = macd.at(-1)! - signal.at(-1)!;
  const histogramSlope = histogram - (macd.at(-2)! - signal.at(-2)!);
  const color = emaSlope > 0 && histogramSlope > 0 ? 'green'
    : emaSlope < 0 && histogramSlope < 0 ? 'red' : 'blue';
  return { color, ema, emaSlope, histogram, histogramSlope };
}

export interface Candle {
  time: number;
  close: number;
}

export const historySize = 200;

/** Extract the contiguous run immediately before the exclusive UTC boundary, in ms. */
export function closedCloses(rows: Candle[], end: number, step: number): number[] {
  const prices = new Map<number, number>();
  for (const { time, close } of rows) {
    if (time >= end || time < end - historySize * step) continue;
    if (!Number.isSafeInteger(time) || time % step !== 0) {
      throw new Error('Invalid candle timestamp or interval');
    }
    if (prices.has(time) && prices.get(time) !== close) {
      throw new Error('Conflicting closes for the same candle');
    }
    prices.set(time, close);
  }
  const closes: number[] = [];
  for (let time = end - step; prices.has(time); time -= step) {
    closes.push(prices.get(time)!);
  }
  if (!closes.length) throw new Error('Missing target candle');
  return closes.reverse();
}
