import type { ContextMenuItem } from '@/components/shell/context-menu';
import type { SectorKey } from '@/lib/sectors';
import type { TopPickView, TransactionType, WatchlistItem, WatchlistKey } from '@/types';
import { WATCHLIST_TABS } from './constants';

type WatchlistSymbol = Pick<WatchlistItem, 'symbol' | 'market'>;
type WatchlistPick = Pick<TopPickView, 'symbol' | 'market' | 'removed_at' | 'deleted_at'>;
export type WatchlistRecordType = Exclude<TransactionType, 'sell'>;

export type WatchlistMenuActions = {
  detail: () => void;
  memo: () => void;
  edit: () => void;
  move: (list: WatchlistKey) => void;
  addHolding: () => void;
  record: (type: WatchlistRecordType) => void;
  pick: () => void;
  refresh: () => void;
  copyCode: () => void;
  copyName: () => void;
  yahoo: () => void;
  remove: () => void;
  add: () => void;
  sort: () => void;
  clearFilters: () => void;
  filterSector: (sector: SectorKey) => void;
};

const isCurrentPick = (pick: WatchlistPick) => !pick.removed_at && !pick.deleted_at;

export function hasCurrentWatchlistPick(item: WatchlistSymbol, picks: WatchlistPick[]) {
  return picks.some((pick) => isCurrentPick(pick) && pick.symbol === item.symbol && pick.market === item.market);
}

export function buildWatchlistMenuItems({
  item, listKey, sector, currentPrice, picks, filters, actions,
  isEmptyList = false, isSavingLayout = false, isSavingEdit = false, isRefreshingPrices = false,
}: {
  item?: WatchlistSymbol;
  listKey: WatchlistKey;
  sector?: SectorKey;
  currentPrice?: number;
  picks?: WatchlistPick[];
  filters: { searchQuery: string; sectorFilter: SectorKey | 'all' };
  actions: WatchlistMenuActions;
  isEmptyList?: boolean;
  isSavingLayout?: boolean;
  isSavingEdit?: boolean;
  isRefreshingPrices?: boolean;
}): ContextMenuItem[] {
  const layoutReason = isSavingLayout ? '並び順を保存しています。' : undefined;
  if (!item) {
    const filterReason = !filters.searchQuery.trim() && filters.sectorFilter === 'all' ? '絞り込みは設定されていません。' : undefined;
    const sortReason = layoutReason ?? (isEmptyList ? 'このリストにはまだ銘柄がありません。' : undefined);
    const items: ContextMenuItem[] = [
      { id: 'add', label: '銘柄を追加…', onSelect: actions.add },
      { id: 'sort', label: 'このリストをセクター順に整列', disabled: !!sortReason, disabledReason: sortReason, onSelect: actions.sort },
      { id: 'clear-filters', label: '絞り込みを解除', disabled: !!filterReason, disabledReason: filterReason, onSelect: actions.clearFilters },
    ];
    if (sector) items.unshift({ id: 'filter-sector', label: 'このセクターだけ表示', onSelect: () => actions.filterSector(sector) });
    return items;
  }

  const pickReason = !picks ? 'ピック状況を確認できていません。メニューを開き直してください。'
    : hasCurrentWatchlistPick(item, picks) ? '既にトップピックに追加されています。'
    : picks.filter(isCurrentPick).length >= 10 ? 'トップピックは最大10件です。'
    : !Number.isFinite(currentPrice) || (currentPrice ?? 0) <= 0 ? '保存済みの現在値がありません。価格を更新してください。' : undefined;
  const editReason = isSavingEdit ? '編集内容を保存しています。' : undefined;
  const changeReason = editReason ?? layoutReason;
  return [
    { id: 'detail', label: '銘柄詳細を開く', onSelect: actions.detail },
    { id: 'memo', label: '銘柄メモを書く', onSelect: actions.memo },
    'separator',
    { id: 'edit', label: '編集…', shortcut: 'Enter', disabled: !!editReason, disabledReason: editReason, onSelect: actions.edit },
    { id: 'move', label: '別のリストへ移動', children: WATCHLIST_TABS.map(({ key, label }) => {
      const current = key === listKey;
      const reason = current ? '既にこのリストに登録されています。' : changeReason;
      return { id: key, label: current ? `✓ ${label}` : label, disabled: !!reason, disabledReason: reason, onSelect: () => actions.move(key) };
    }) },
    { id: 'add-holding', label: '保有に追加…', onSelect: actions.addHolding },
    { id: 'record', label: '売買を記録', children: [
      { id: 'buy', label: '購入', onSelect: () => actions.record('buy') },
      { id: 'dividend', label: '配当', onSelect: () => actions.record('dividend') },
    ] },
    'separator',
    { id: 'pick', label: 'トップピックに追加', disabled: !!pickReason, disabledReason: pickReason, onSelect: actions.pick },
    { id: 'refresh', label: '価格を更新', disabled: isRefreshingPrices, disabledReason: isRefreshingPrices ? '価格を更新しています。' : undefined, onSelect: actions.refresh },
    'separator',
    { id: 'copy-code', label: 'コードをコピー', onSelect: actions.copyCode },
    { id: 'copy-name', label: '銘柄名をコピー', onSelect: actions.copyName },
    { id: 'yahoo', label: 'Yahoo Finance で開く', onSelect: actions.yahoo },
    'separator',
    { id: 'remove', label: '登録を解除…', danger: true, disabled: !!changeReason, disabledReason: changeReason, onSelect: actions.remove },
  ];
}
