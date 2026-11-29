import { describe, expect, it } from 'vitest';
import { TICKER_MIN_SECONDS, getTickerDurationSeconds } from './ticker-speed';

describe('指数バーの流れる速度', () => {
  it('項目が0件のときはアニメーションしない（0秒）', () => {
    expect(getTickerDurationSeconds(0)).toBe(0);
  });

  it('項目1件でも最低30秒を下回らない', () => {
    expect(getTickerDurationSeconds(1)).toBeGreaterThanOrEqual(TICKER_MIN_SECONDS);
    expect(getTickerDurationSeconds(3)).toBe(TICKER_MIN_SECONDS);
  });

  it('項目8件で48秒になる', () => {
    expect(getTickerDurationSeconds(8)).toBe(48);
  });

  it('項目数が増えると秒数は単調に増える', () => {
    const durations = Array.from({ length: 21 }, (_, count) => getTickerDurationSeconds(count));
    for (let index = 1; index < durations.length; index += 1) {
      expect(durations[index]).toBeGreaterThanOrEqual(durations[index - 1]);
    }
    expect(getTickerDurationSeconds(6)).toBeGreaterThan(getTickerDurationSeconds(5));
    expect(getTickerDurationSeconds(20)).toBeGreaterThan(getTickerDurationSeconds(19));
  });
});
