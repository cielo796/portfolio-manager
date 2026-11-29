'use client';

import { useState } from 'react';
import type { Portfolio, TickerPreset, WatchlistItem } from '@/types';
import { AddHoldingModal } from '@/components/add-holding-modal';
import { AddTransactionModal } from '@/components/add-transaction-modal';
import { useDetailResource } from '@/components/detail/data';
import { ConfirmDialog } from '@/components/shell/confirm-dialog';
import type { WatchlistRecordType } from './context-menu-items';

export function WatchlistActionModal({ mode, item, onClose }: {
  mode: 'holding' | WatchlistRecordType;
  item: WatchlistItem;
  onClose: () => void;
}) {
  const portfolio = useDetailResource<{ portfolios: Portfolio[] }>('/api/portfolio-data');
  const tickers = useDetailResource<{ tickerPresets: TickerPreset[] }>('/api/tickers');
  const [error, setError] = useState('');
  const loadError = portfolio.error || tickers.error;
  if (loadError || !portfolio.data || !tickers.data) return <ConfirmDialog title="入力フォーム" confirmLabel="再読み込み" disabled={portfolio.loading || tickers.loading}
    onClose={onClose} onConfirm={() => { void portfolio.reload(); void tickers.reload(); }}>
    <p role={loadError ? 'alert' : 'status'}>{loadError || '読み込み中…'}</p>
  </ConfirmDialog>;

  const submit = async (url: string, input: unknown) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: string } | null;
      throw new Error(body?.error ?? '保存できませんでした。');
    }
  };
  const { symbol, market, name, sector } = item;
  const { portfolios } = portfolio.data;
  const { tickerPresets } = tickers.data;

  if (mode !== 'holding') return <AddTransactionModal isOpen portfolios={portfolios} tickerPresets={tickerPresets}
    initial={{ symbol, market, name, type: mode }} onClose={onClose} onSubmit={(input) => submit('/api/transactions', input)} />;

  return <>
    <AddHoldingModal isOpen portfolios={portfolios} tickerPresets={tickerPresets}
      initial={{ symbol, market, name, sector }} onClose={onClose} onSubmit={async (input) => {
        setError('');
        try {
          await submit('/api/holdings', input);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : '保存できませんでした。');
          throw cause;
        }
      }} />
    {error && <p role="alert" className="fixed bottom-4 left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded border border-[var(--pm-border)] bg-[var(--pm-panel)] p-3 text-xs text-[var(--pm-danger)]">{error}</p>}
  </>;
}
