import { describe, expect, it, vi } from 'vitest';
import type { ContextMenuItem } from '@/components/shell/context-menu';
import { buildWatchlistMenuItems, type WatchlistMenuActions } from './context-menu-items';

const makeActions = (): WatchlistMenuActions => ({
  detail: vi.fn(), memo: vi.fn(), edit: vi.fn(), move: vi.fn(), addHolding: vi.fn(), record: vi.fn(), pick: vi.fn(),
  refresh: vi.fn(), copyCode: vi.fn(), copyName: vi.fn(), yahoo: vi.fn(), remove: vi.fn(), add: vi.fn(), sort: vi.fn(),
  clearFilters: vi.fn(), filterSector: vi.fn(),
});
const stock = { symbol: 'AAPL', market: 'US' as const };
const pick = { ...stock, removed_at: null, deleted_at: null };
const defaults = () => ({ listKey: 'sub2' as const, filters: { searchQuery: '', sectorFilter: 'all' as const }, actions: makeActions() });
const ids = (items: ContextMenuItem[]) => items.map((item) => item === 'separator' ? item : item.id);
const entry = (items: ContextMenuItem[], id: string) => {
  const result = items.find((item) => item !== 'separator' && item.id === id);
  if (!result || result === 'separator') throw new Error(`項目がありません: ${id}`);
  return result;
};

describe('登録銘柄の右クリックメニュー', () => {
  it('空白部分には追加・整列・絞り込み解除を表示する', () => {
    const options = defaults();
    const items = buildWatchlistMenuItems(options);
    expect(ids(items)).toEqual(['add', 'sort', 'clear-filters']);
    expect(entry(items, 'add').label).toBe('銘柄を追加…');
    expect(entry(items, 'sort').label).toBe('このリストをセクター順に整列');
    entry(items, 'add').onSelect?.();
    entry(items, 'sort').onSelect?.();
    expect(options.actions.add).toHaveBeenCalledOnce();
    expect(options.actions.sort).toHaveBeenCalledOnce();
  });

  it('セクター見出しではセクター絞り込みを先頭に表示する', () => {
    const options = defaults();
    const items = buildWatchlistMenuItems({ ...options, sector: 'other' });
    expect(ids(items)).toEqual(['filter-sector', 'add', 'sort', 'clear-filters']);
    expect(entry(items, 'filter-sector').label).toBe('このセクターだけ表示');
    entry(items, 'filter-sector').onSelect?.();
    expect(options.actions.filterSector).toHaveBeenCalledWith('other');
  });

  it('検索語やセクターの指定が無いときは絞り込み解除を無効にする', () => {
    const options = defaults();
    const inactive = buildWatchlistMenuItems({ ...options, filters: { searchQuery: '  ', sectorFilter: 'all' } });
    expect(entry(inactive, 'clear-filters')).toMatchObject({ disabled: true, disabledReason: expect.any(String) });
    for (const filters of [{ searchQuery: 'AAPL', sectorFilter: 'all' }, { searchQuery: '', sectorFilter: 'other' }] as const) {
      const clear = entry(buildWatchlistMenuItems({ ...options, filters }), 'clear-filters');
      expect(clear.disabled).toBe(false);
      clear.onSelect?.();
    }
    expect(options.actions.clearFilters).toHaveBeenCalledTimes(2);
  });

  it('移動先のメニューで現在のリストをチェック付きの無効項目にする', () => {
    const options = defaults();
    const items = buildWatchlistMenuItems({ ...options, item: stock });
    const lists = entry(items, 'move').children!;
    expect(ids(lists)).toEqual(['main', 'sub1', 'sub2', 'sub3', 'sub4']);
    expect(entry(lists, 'sub2')).toMatchObject({ label: '✓ サブ2', disabled: true, disabledReason: expect.any(String) });
    for (const list of ['main', 'sub1', 'sub3', 'sub4']) {
      const destination = entry(lists, list);
      expect(destination.disabled).toBe(false);
      destination.onSelect?.();
      expect(options.actions.move).toHaveBeenLastCalledWith(list);
    }
  });

  it.each([stock, { symbol: 'USDJPY', market: 'FX' as const }])('銘柄行の項目順と購入・配当の操作を固定する ($symbol)', (item) => {
    const options = defaults();
    const items = buildWatchlistMenuItems({ ...options, item, currentPrice: 200, picks: [] });
    expect(ids(items)).toEqual(['detail', 'memo', 'separator', 'edit', 'move', 'add-holding', 'record', 'separator',
      'pick', 'refresh', 'separator', 'copy-code', 'copy-name', 'yahoo', 'separator', 'remove']);
    expect(entry(items, 'detail')).not.toHaveProperty('shortcut');
    expect(entry(items, 'edit').shortcut).toBe('Enter');
    expect(entry(items, 'remove')).toMatchObject({ label: '登録を解除…', danger: true });
    const records = entry(items, 'record').children!;
    expect(ids(records)).toEqual(['buy', 'dividend']);
    entry(records, 'buy').onSelect?.();
    entry(records, 'dividend').onSelect?.();
    expect(options.actions.record).toHaveBeenCalledTimes(2);
    expect(options.actions.record).toHaveBeenNthCalledWith(1, 'buy');
    expect(options.actions.record).toHaveBeenNthCalledWith(2, 'dividend');
  });

  it.each([
    { picks: [pick], currentPrice: 200, reason: '既にトップピックに追加されています。' },
    { picks: Array.from({ length: 10 }, (_, index) => ({ ...pick, symbol: `TEST${index}` })), currentPrice: 200, reason: 'トップピックは最大10件です。' },
    { picks: [], currentPrice: undefined, reason: '保存済みの現在値がありません。価格を更新してください。' },
    { picks: [], currentPrice: 0, reason: '保存済みの現在値がありません。価格を更新してください。' },
    { picks: undefined, currentPrice: 200, reason: 'ピック状況を確認できていません。メニューを開き直してください。' },
  ])('条件を満たさないピックの追加を理由付きで無効にする ($reason)', ({ picks, currentPrice, reason }) => {
    const items = buildWatchlistMenuItems({ ...defaults(), item: stock, currentPrice, picks });
    expect(entry(items, 'pick')).toMatchObject({ disabled: true, disabledReason: reason });
  });

  it('除外・削除済みのピックを件数に含めず、同一コードでも市場を区別する', () => {
    const picks = [{ ...pick, market: 'JP' as const }, ...Array.from({ length: 5 }, () => ({ ...pick, removed_at: '2026-11-01' })),
      ...Array.from({ length: 5 }, () => ({ ...pick, deleted_at: '2026-11-01' }))];
    const items = buildWatchlistMenuItems({ ...defaults(), item: stock, currentPrice: 200, picks });
    expect(entry(items, 'pick')).toMatchObject({ disabled: false, disabledReason: undefined });
  });
});
