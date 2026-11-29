'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useRouter } from 'next/navigation';
import { detailHref, readJson, useDetailResource } from '@/components/detail/data';
import { toYahooSymbol } from '@/components/holdings/context-menu-items';
import { ContextMenu } from '@/components/shell/context-menu';
import type { WatchlistState } from '@/hooks/use-watchlist';
import { priceKey } from '@/lib/price-key';
import type { SectorKey } from '@/lib/sectors';
import type { StockPrice, TopPickView, WatchlistKey } from '@/types';
import { WatchlistActionModal } from './action-modal';
import type { WatchlistRow } from './columns';
import { WATCHLIST_TABS } from './constants';
import { buildWatchlistMenuItems, hasCurrentWatchlistPick, type WatchlistMenuActions, type WatchlistRecordType } from './context-menu-items';
import { DeleteWatchlistDialog } from './delete-dialog';

type MenuSubject = { row?: WatchlistRow; sector?: SectorKey };
type MenuState = MenuSubject & { x: number; y: number; target: HTMLElement; key: number };

const displayName = ({ item, price }: WatchlistRow) => item.name?.trim() || price?.name?.trim() || item.symbol;

export function useWatchlistContextMenu(watchlist: WatchlistState, onEdit: (row: WatchlistRow) => void, focusList: () => void) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [menu, setMenu] = useState<MenuState>();
  const menuSequence = useRef(0);
  const [actionModal, setActionModal] = useState<{ mode: 'holding' | WatchlistRecordType; row: WatchlistRow }>();
  const [deleting, setDeleting] = useState<WatchlistRow>();
  const [addingPick, setAddingPick] = useState(false);
  const [refreshingPrice, setRefreshingPrice] = useState(false);
  const [refreshedPrices, setRefreshedPrices] = useState<Record<string, StockPrice>>({});
  const picks = useDetailResource<{ topPicks: TopPickView[] }>('/api/top-picks');

  const pendingMove = useRef<WatchlistKey | null>(null);
  const { activeListKey, reorderWithinActiveList, handleDragEnd } = watchlist;
  useLayoutEffect(() => {
    if (pendingMove.current !== activeListKey) return;
    pendingMove.current = null;
    // 移動先と対象IDが反映されてから、既存の末尾ドロップ処理で保存する。
    reorderWithinActiveList(null);
    handleDragEnd();
  }, [activeListKey, reorderWithinActiveList, handleDragEnd]);

  const openMenu = (x: number, y: number, target: HTMLElement, subject: MenuSubject) => {
    target.focus({ preventScroll: true });
    setMenu({ ...subject, x, y, target, key: ++menuSequence.current });
    if (subject.row) void picks.reload();
  };
  const openAt = (event: MouseEvent<HTMLElement>, subject: MenuSubject = {}) => {
    event.preventDefault();
    event.stopPropagation();
    openMenu(event.clientX, event.clientY, event.currentTarget, subject);
  };
  const openFromKey = (event: KeyboardEvent<HTMLElement>, row: WatchlistRow) => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return false;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    openMenu(rect.left + 16, rect.bottom, event.currentTarget, { row });
    return true;
  };
  const requestDelete = (row: WatchlistRow) => {
    setDeleting(row);
    void picks.reload();
  };
  const clearFilters = () => {
    watchlist.setSearchQuery('');
    watchlist.setSectorFilter('all');
  };
  const runMenuAction = (action: () => Promise<void>, failureMessage: string) => {
    setError('');
    void Promise.resolve().then(action).catch(() => setError(failureMessage));
  };

  const row = menu?.row;
  const item = row?.item;
  const actions: WatchlistMenuActions = {
    detail: () => { if (item) router.push(detailHref(item)); },
    memo: () => { if (item) router.push(`/memos?symbol=${encodeURIComponent(item.symbol)}&market=${item.market}&new=1`); },
    edit: () => { if (row) onEdit(row); },
    move: (list) => {
      if (!item || item.list_key === list) return;
      pendingMove.current = list;
      watchlist.setDraggedId(item.id);
      watchlist.setActiveListKey(list);
      watchlist.setSectorFilter('all');
      focusList();
    },
    addHolding: () => { if (row) setActionModal({ mode: 'holding', row }); },
    record: (mode) => { if (row) setActionModal({ mode, row }); },
    pick: () => { if (item) runMenuAction(async () => {
      setAddingPick(true);
      try {
        await readJson('/api/top-picks', undefined, { symbol: item.symbol, market: item.market });
      } finally {
        await picks.reload();
        setAddingPick(false);
      }
    }, 'トップピックに追加できませんでした。'); },
    refresh: () => { if (item) runMenuAction(async () => {
      setRefreshingPrice(true);
      try {
        const { symbol, market, name } = item;
        const result = await readJson<{ prices: Record<string, StockPrice> }>('/api/prices', undefined, { symbols: [{ symbol, market, name }] });
        const key = priceKey(symbol, market);
        const price = result.prices[key];
        if (!price) throw new Error('missing_price');
        setRefreshedPrices((previous) => ({ ...previous, [key]: price }));
      } finally {
        setRefreshingPrice(false);
      }
    }, '価格を取得できませんでした。時間をおいて再試行してください。'); },
    copyCode: () => { if (item) runMenuAction(() => navigator.clipboard.writeText(item.symbol), 'コードをコピーできませんでした。'); },
    copyName: () => { if (row) runMenuAction(() => navigator.clipboard.writeText(displayName(row)), '銘柄名をコピーできませんでした。'); },
    yahoo: () => { if (item) window.open(`https://finance.yahoo.com/quote/${encodeURIComponent(toYahooSymbol(item.symbol, item.market))}`, '_blank', 'noopener,noreferrer'); },
    remove: () => { if (row) requestDelete(row); },
    add: () => watchlist.setShowAddForm(true),
    sort: watchlist.sortActiveListBySector,
    clearFilters,
    filterSector: watchlist.setSectorFilter,
  };
  const menuItems = buildWatchlistMenuItems({
    item, listKey: item?.list_key ?? activeListKey, sector: menu?.sector, currentPrice: row?.price?.price,
    picks: picks.loading || picks.error || addingPick ? undefined : picks.data?.topPicks,
    filters: { searchQuery: watchlist.searchQuery, sectorFilter: watchlist.sectorFilter },
    isEmptyList: watchlist.activeItems.length === 0,
    isSavingLayout: watchlist.isSavingLayout,
    isSavingEdit: watchlist.isSavingEdit,
    isRefreshingPrices: watchlist.isRefreshingPrices || refreshingPrice,
    actions,
  });
  return {
    openAt,
    openFromKey,
    requestDelete,
    clearFilters,
    activeRowId: item?.id,
    refreshedPrices,
    errorElement: error ? <p role="alert" className="text-[11px] text-[var(--pm-danger)]">{error}</p> : null,
    element: <>
      {menu && <ContextMenu key={menu.key} items={menuItems} x={menu.x} y={menu.y} returnFocus={menu.target} onClose={() => setMenu(undefined)} />}
      {actionModal && <WatchlistActionModal mode={actionModal.mode} item={{ ...actionModal.row.item, name: displayName(actionModal.row) }} onClose={() => setActionModal(undefined)} />}
      {deleting && <DeleteWatchlistDialog name={displayName(deleting)}
        listName={WATCHLIST_TABS.find((tab) => tab.key === deleting.item.list_key)?.label ?? deleting.item.list_key}
        picked={hasCurrentWatchlistPick(deleting.item, picks.data?.topPicks ?? [])} checkingPick={picks.loading} pickError={!!picks.error && !picks.loading}
        onClose={() => setDeleting(undefined)} onDelete={async () => {
          await watchlist.deleteWatchItem(deleting.item.id);
          requestAnimationFrame(focusList);
        }} />}
    </>,
  };
}
