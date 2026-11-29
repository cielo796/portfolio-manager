import { Children, isValidElement, type ComponentProps, type ComponentType, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '@/components/shell/confirm-dialog';
import { ContextMenu, type ContextMenuItem } from '@/components/shell/context-menu';
import type { WatchlistState } from '@/hooks/use-watchlist';
import type { StockPrice, WatchlistKey } from '@/types';
import type { WatchlistRow } from './columns';
import { DeleteWatchlistDialog } from './delete-dialog';
import { useWatchlistContextMenu } from './use-watchlist-context-menu';

const mocks = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  layoutEffects: [] as Array<() => void>,
  useDetailResource: vi.fn(),
  picksReload: vi.fn(),
  fetch: vi.fn<typeof fetch>(),
}));

// フックの状態をレンダー間で保持し、依存値が変わったレイアウト効果をレンダー後に実行する。
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = mocks.cursor++;
    if (!(index in mocks.slots)) mocks.slots[index] = initial;
    return [mocks.slots[index], (value: unknown) => {
      mocks.slots[index] = typeof value === 'function' ? value(mocks.slots[index]) : value;
    }];
  },
  useRef: (initial: unknown) => {
    const index = mocks.cursor++;
    if (!(index in mocks.slots)) mocks.slots[index] = { current: initial };
    return mocks.slots[index];
  },
  useLayoutEffect: (effect: () => void, dependencies?: readonly unknown[]) => {
    const index = mocks.cursor++;
    const previous = mocks.slots[index] as readonly unknown[] | undefined;
    if (!dependencies || !previous || dependencies.some((value, dependencyIndex) => !Object.is(value, previous[dependencyIndex]))) {
      mocks.slots[index] = dependencies;
      mocks.layoutEffects.push(effect);
    }
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/detail/data', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/components/detail/data')>(),
  useDetailResource: mocks.useDetailResource,
}));

const stock = { symbol: '7203', market: 'JP', name: 'トヨタ自動車' } as const;
const savedPrice: StockPrice = {
  ...stock, price: 2500, change: 0, change_percent: 0, currency: 'JPY', updated_at: '2026-11-27T06:30:00Z',
};
const row: WatchlistRow = {
  item: { ...stock, id: 'watch-1', list_key: 'main', sort_order: 0, created_at: savedPrice.updated_at, updated_at: savedPrice.updated_at },
  price: savedPrice,
};
const watchlist = {
  activeItems: [row.item, { ...row.item, id: 'watch-2', symbol: '6758', name: 'ソニーグループ', sort_order: 1 }],
  isRefreshingPrices: false,
  isSavingEdit: false,
  isSavingLayout: false,
  searchQuery: '',
  sectorFilter: 'all',
  setSearchQuery: vi.fn(),
  setSectorFilter: vi.fn(),
  setShowAddForm: vi.fn(),
  sortActiveListBySector: vi.fn(),
  setDraggedId: vi.fn(),
  setActiveListKey: vi.fn(),
  reorderWithinActiveList: vi.fn(),
  handleDragEnd: vi.fn(),
  deleteWatchItem: vi.fn().mockResolvedValue(undefined),
} satisfies Partial<WatchlistState>;
const focusList = vi.fn();

function MenuHarness(activeListKey: WatchlistKey) {
  const state: Partial<WatchlistState> = { ...watchlist, activeListKey };
  return useWatchlistContextMenu(state as WatchlistState, vi.fn(), focusList);
}

function renderMenu(activeListKey: WatchlistKey = 'main') {
  mocks.cursor = 0;
  mocks.layoutEffects = [];
  const menu = MenuHarness(activeListKey);
  for (const effect of mocks.layoutEffects) effect();
  return menu;
}

function openRow() {
  const event = { clientX: 30, clientY: 50, currentTarget: { focus: vi.fn() }, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  renderMenu().openAt(event as unknown as MouseEvent<HTMLElement>, { row });
  return event;
}

function childProps<Props>(element: ReactElement<{ children: ReactNode }>, type: ComponentType<Props>) {
  const child = Children.toArray(element.props.children).find((entry) => isValidElement(entry) && entry.type === type);
  if (!isValidElement<Props>(child)) throw new Error('要素がありません');
  return child.props;
}

function menuItem(items: ContextMenuItem[], id: string) {
  const item = items.find((entry) => entry !== 'separator' && entry.id === id);
  if (!item || item === 'separator') throw new Error(`項目がありません: ${id}`);
  return item;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.slots = [];
  mocks.useDetailResource.mockReturnValue({ data: { topPicks: [] }, loading: false, reload: mocks.picksReload });
  mocks.fetch.mockReset().mockRejectedValue(new Error('予期しないリクエスト'));
  vi.stubGlobal('fetch', mocks.fetch);
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('登録銘柄のメニュー制御', () => {
  it('右クリックの位置にメニューを開いて対象行を選択する', () => {
    const event = openRow();
    const menu = renderMenu();
    const contextMenu = childProps(menu.element, ContextMenu);
    expect(contextMenu).toMatchObject({ x: 30, y: 50, returnFocus: event.currentTarget });
    expect(menu.activeRowId).toBe(row.item.id);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(event.currentTarget.focus).toHaveBeenCalledWith({ preventScroll: true });
    contextMenu.onClose();
    expect(renderMenu().activeRowId).toBeUndefined();
  });

  it('移動対象を設定し、移動先のリストに切り替わってから末尾に移動する', () => {
    openRow();
    const { items } = childProps(renderMenu().element, ContextMenu);
    const destination = menuItem(menuItem(items, 'move').children ?? [], 'sub2');
    expect(destination.disabled).toBe(false);
    destination.onSelect?.();

    expect(watchlist.setDraggedId).toHaveBeenCalledExactlyOnceWith(row.item.id);
    expect(watchlist.setActiveListKey).toHaveBeenCalledExactlyOnceWith('sub2');
    expect(watchlist.setDraggedId).toHaveBeenCalledBefore(watchlist.setActiveListKey);
    renderMenu('sub1');
    expect(watchlist.reorderWithinActiveList).not.toHaveBeenCalled();
    expect(watchlist.handleDragEnd).not.toHaveBeenCalled();

    renderMenu('sub2');
    expect(watchlist.reorderWithinActiveList).toHaveBeenCalledExactlyOnceWith(null);
    expect(watchlist.handleDragEnd).toHaveBeenCalledExactlyOnceWith();
    expect(watchlist.reorderWithinActiveList).toHaveBeenCalledBefore(watchlist.handleDragEnd);
  });

  it('対象銘柄だけの価格を取得して refreshedPrices に反映する', async () => {
    openRow();
    const { items } = childProps(renderMenu().element, ContextMenu);
    const price = { ...savedPrice, price: 2550, change: 50, change_percent: 2, updated_at: '2026-11-29T06:30:00Z' };
    mocks.fetch.mockResolvedValueOnce(Response.json({ prices: { '7203|JP': price } }));
    menuItem(items, 'refresh').onSelect?.();

    await vi.waitFor(() => expect(renderMenu().refreshedPrices).toEqual({ '7203|JP': price }));
    expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith('/api/prices', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ symbols: [stock] }),
    }));
  });

  it('価格更新に失敗すると errorElement にエラーを表示する', async () => {
    openRow();
    const { items } = childProps(renderMenu().element, ContextMenu);
    mocks.fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    menuItem(items, 'refresh').onSelect?.();

    await vi.waitFor(() => expect(renderMenu().errorElement?.props).toMatchObject({
      role: 'alert', children: '価格を取得できませんでした。時間をおいて再試行してください。',
    }));
    expect(renderMenu().refreshedPrices).toEqual({});
  });

  it('トップピックに銘柄コードと市場を送信し、成功後にピック一覧を再取得する', async () => {
    openRow();
    expect(mocks.useDetailResource).toHaveBeenCalledWith('/api/top-picks');
    mocks.picksReload.mockClear();
    const { items } = childProps(renderMenu().element, ContextMenu);
    const pick = menuItem(items, 'pick');
    let respond!: (response: Response) => void;
    mocks.fetch.mockImplementationOnce(() => new Promise<Response>((resolve) => { respond = resolve; }));
    expect(pick.disabled).toBe(false);
    pick.onSelect?.();

    await vi.waitFor(() => expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith('/api/top-picks', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ symbol: stock.symbol, market: stock.market }),
    })));
    expect(mocks.picksReload).not.toHaveBeenCalled();
    respond(Response.json({}));
    await vi.waitFor(() => expect(mocks.picksReload).toHaveBeenCalledOnce());
  });

  it('登録解除の確認ダイアログで確定すると対象行の ID を渡す', async () => {
    const requestFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', requestFrame);
    openRow();
    const { items } = childProps(renderMenu().element, ContextMenu);
    menuItem(items, 'remove').onSelect?.();

    const props = childProps(renderMenu().element, DeleteWatchlistDialog);
    expect(props).toMatchObject({ name: row.item.name, listName: 'メイン' });
    const dialog = DeleteWatchlistDialog(props);
    expect(dialog.type).toBe(ConfirmDialog);
    const confirmation = dialog.props as ComponentProps<typeof ConfirmDialog>;
    expect(confirmation).toMatchObject({ title: '登録を解除', disabled: false });
    expect(watchlist.deleteWatchItem).not.toHaveBeenCalled();

    confirmation.onConfirm();
    await vi.waitFor(() => expect(requestFrame).toHaveBeenCalledExactlyOnceWith(focusList));
    expect(watchlist.deleteWatchItem).toHaveBeenCalledExactlyOnceWith(row.item.id);
  });
});
