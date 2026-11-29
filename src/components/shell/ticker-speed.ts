// 指数バーの流れる速度。項目1件あたり6秒、最低30秒にする。
export const TICKER_SECONDS_PER_ITEM = 6;
export const TICKER_MIN_SECONDS = 30;

// 項目が無いときは 0 を返し、アニメーションしない（0秒）ことを表す。
export function getTickerDurationSeconds(itemCount: number): number {
  if (itemCount <= 0) return 0;
  return Math.max(TICKER_MIN_SECONDS, itemCount * TICKER_SECONDS_PER_ITEM);
}
