import type { CSSProperties } from 'react';
import type { MarketItem, MarketSnapshot } from '@/types';
import { formatPercent, getProfitLossColor } from '@/lib/utils';
import { pickTickerItems } from '@/components/market/symbols';
import { getTickerDurationSeconds } from './ticker-speed';

function TickerGroup({ items, failed, copyId, hidden = false }: {
  items: MarketItem[];
  failed: string[];
  copyId: string;
  hidden?: boolean;
}) {
  return <div className="pm-ticker-group" aria-hidden={hidden || undefined}>
    {items.map((item) => <div key={`${copyId}-${item.key}`} className="pm-tick" title={`${item.name} ${item.updatedAt}${failed.includes(item.key) ? '（取得失敗・前回値）' : ''}`}>
      <span className="pm-muted">{item.name}</span>
      <span className="num">{item.value.toLocaleString('ja-JP', { minimumFractionDigits: item.key === '^TNX' ? 3 : 2, maximumFractionDigits: item.key === '^TNX' || item.key.endsWith('=X') ? 3 : 2 })}{item.key === '^TNX' ? '%' : ''}</span>
      <span className={`num ${getProfitLossColor(item.changePercent)}`}>{formatPercent(item.changePercent)}</span>
      {failed.includes(item.key) && <span className="pm-stale">前回値</span>}
    </div>)}
  </div>;
}

export function Ticker({ market, error }: { market: MarketSnapshot | null; error: boolean }) {
  const items = pickTickerItems(market?.items ?? []);
  const failed = market?.failed ?? [];
  const duration = getTickerDurationSeconds(items.length);
  const trackStyle = { '--pm-ticker-duration': `${duration}s` } as CSSProperties;
  return <div className="pm-ticker" role="region" aria-label="主要指数" tabIndex={0}>
    {items.length > 0
      ? <div className="pm-ticker-track" style={trackStyle}>
        <TickerGroup items={items} failed={failed} copyId="primary" />
        <TickerGroup items={items} failed={failed} copyId="duplicate" hidden />
      </div>
      : <span className="pm-muted px-3">{error || market ? '指数を取得できませんでした' : '指数を取得中…'}</span>}
  </div>;
}
