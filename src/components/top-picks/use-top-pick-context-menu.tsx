'use client';

import { useRef, useState } from 'react';
import type { StockPrice, TopPickView } from '@/types';
import { detailHref } from '@/components/detail/data';
import { toYahooSymbol } from '@/components/holdings/context-menu-items';
import { ConfirmDialog } from '@/components/shell/confirm-dialog';
import { ContextMenu } from '@/components/shell/context-menu';
import { priceKey } from '@/lib/price-key';
import { buildTopPickMenuItems, type TopPickMenuActions } from './context-menu-items';
import { pickRequest } from './shared';

type TopPickContextMenuOptions = {
  picks: TopPickView[];
  tab: 'current' | 'removed';
  pickCount: number;
  busy: boolean;
  onSelect: (id: string) => void;
  onNavigate: (href: string) => void | Promise<void>;
  onRemove: (pick: TopPickView) => Promise<void>;
  onReorder: (sourceId: string, targetId: string) => Promise<void>;
  onRefreshed: () => void | Promise<void>;
  onAdd: () => void;
};

export function useTopPickContextMenu({ picks, tab, pickCount, busy, onSelect, onNavigate, onRemove, onReorder, onRefreshed, onAdd }: TopPickContextMenuOptions) {
  const [error, setError] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; pick?: TopPickView; target: HTMLElement; key: number }>();
  const [removing, setRemoving] = useState<TopPickView>();
  const menuSequence = useRef(0);
  const openMenu = (x: number, y: number, target: HTMLElement, pick?: TopPickView) => {
    if (pick) onSelect(pick.id);
    target.focus({ preventScroll: true });
    setMenu({ x, y, pick, target, key: ++menuSequence.current });
  };
  const runMenuAction = (action: () => Promise<void> | void) => {
    setError('');
    void Promise.resolve().then(action).catch((cause) => setError(cause instanceof Error ? cause.message : '操作に失敗しました。'));
  };
  const menuPick = menu?.pick;
  const index = menuPick ? picks.findIndex((pick) => pick.id === menuPick.id) : 0;
  const actions: TopPickMenuActions = {
    detail: () => { if (menuPick) void onNavigate(detailHref(menuPick)); },
    memo: () => { if (menuPick) void onNavigate(`/memos?symbol=${encodeURIComponent(menuPick.symbol)}&market=${menuPick.market}&new=1`); },
    select: () => { if (menuPick) onSelect(menuPick.id); },
    moveUp: () => {
      const target = index > 0 ? picks[index - 1] : undefined;
      if (!menuPick || !target || busy) return;
      void onReorder(menuPick.id, target.id);
    },
    moveDown: () => {
      const target = index >= 0 ? picks[index + 1] : undefined;
      if (!menuPick || !target || busy) return;
      void onReorder(menuPick.id, target.id);
    },
    refresh: () => { if (menuPick) runMenuAction(async () => {
      const result = await pickRequest<{ prices?: Record<string, StockPrice> }>('/api/prices', 'POST',
        { symbols: [{ symbol: menuPick.symbol, market: menuPick.market, name: menuPick.name }] });
      if (!result.prices?.[priceKey(menuPick.symbol, menuPick.market)]) throw new Error('価格を取得できませんでした。時間をおいて再試行してください。');
      await onRefreshed();
    }); },
    copyCode: () => { if (menuPick) runMenuAction(() => navigator.clipboard.writeText(menuPick.symbol)); },
    copyName: () => { if (menuPick) runMenuAction(() => navigator.clipboard.writeText(menuPick.name)); },
    yahoo: () => { if (menuPick) window.open(`https://finance.yahoo.com/quote/${encodeURIComponent(toYahooSymbol(menuPick.symbol, menuPick.market))}`, '_blank', 'noopener,noreferrer'); },
    remove: () => { if (menuPick && !busy) setRemoving(menuPick); },
    add: () => { if (!busy) onAdd(); },
  };
  const menuItems = buildTopPickMenuItems({ pick: menuPick, index, total: picks.length, tab, pickCount, actions });
  return {
    openMenu,
    errorElement: error ? <p role="alert" className="text-[var(--pm-accent)]">{error}</p> : null,
    element: <>
      {menu && <ContextMenu key={menu.key} items={menuItems} x={menu.x} y={menu.y} returnFocus={menu.target} onClose={() => setMenu(undefined)} />}
      {removing && <ConfirmDialog title="ピックから外す" confirmLabel="外す" onClose={() => setRemoving(undefined)}
        onConfirm={() => { const pick = removing; setRemoving(undefined); runMenuAction(() => onRemove(pick)); }}>
        <p>{removing.name}（#{removing.rank}）をトップピックから外します。成績は記録として残ります。</p>
      </ConfirmDialog>}
    </>,
  };
}
