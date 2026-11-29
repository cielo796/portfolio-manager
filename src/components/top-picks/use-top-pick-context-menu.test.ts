import { Children, isValidElement, type ComponentProps, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '@/components/shell/confirm-dialog';
import { ContextMenu, type ContextMenuItem } from '@/components/shell/context-menu';
import type { StockPrice, TopPickView } from '@/types';
import { PickDetail, type PickDetailHandle } from './pick-detail';
import { TopPicksWorkspace } from './top-picks-workspace';
import { useTopPickContextMenu } from './use-top-pick-context-menu';

const mocks = vi.hoisted(() => ({
  slots: [] as unknown[],
  cursor: 0,
  effects: [] as Array<() => void>,
  push: vi.fn(),
  fetch: vi.fn<typeof fetch>(),
}));

// DOMを使わず、レンダー間で状態を持ち越してイベントの接続を確認する。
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
  useEffect: (effect: () => void) => { mocks.effects.push(effect); },
  useCallback: (callback: unknown) => callback,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/detail/data', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/components/detail/data')>(),
  useDetailCatalog: () => ({ holdings: [], watchlist: [] }),
  useDetailResource: () => ({ loading: false, reload: vi.fn() }),
}));
vi.mock('@/components/shell/refresh-context', () => ({ usePageRefresh: vi.fn() }));

const stock = { symbol: '7203', market: 'JP', name: 'トヨタ自動車' } as const;
const timestamp = '2026-11-27T06:30:00Z';
const pick: TopPickView = {
  ...stock, id: 'pick-2', rank: 2, state: '登録', theme: null, conviction: null, horizon: null,
  picked_at: '2026-11-27', picked_price: 2500, benchmark_at_pick: null, target_price: null,
  review_on: null, thesis: null, catalysts: null, risks: null, exit_rule: null,
  removed_at: null, removed_price: null, benchmark_at_remove: null, created_at: timestamp,
  updated_at: timestamp, deleted_at: null, updated_by: null, current_price: null,
  current_benchmark: null, next_earnings_date: null,
};
const above = { ...pick, id: 'pick-1', symbol: '6758', name: 'ソニーグループ', rank: 1 };
const below = { ...pick, id: 'pick-3', symbol: '8306', name: '三菱UFJフィナンシャル・グループ', rank: 3 };
const picks = [above, pick, below];
const options = {
  picks, tab: 'current' as const, pickCount: picks.length, busy: false,
  onSelect: vi.fn(), onNavigate: vi.fn(), onRemove: vi.fn().mockResolvedValue(undefined),
  onReorder: vi.fn().mockResolvedValue(undefined), onRefreshed: vi.fn(), onAdd: vi.fn(),
};
const detailUrl = '/detail?symbol=7203&market=JP';
const memoUrl = '/memos?symbol=7203&market=JP&new=1';

function findElement(tree: ReactNode, type: ReactElement['type']): ReactElement | undefined {
  for (const element of Children.toArray(tree)) {
    if (!isValidElement<{ children?: ReactNode }>(element)) continue;
    if (element.type === type) return element;
    const child = findElement(element.props.children, type);
    if (child) return child;
  }
}

function elementProps<Props>(tree: ReactNode, type: ReactElement['type']) {
  const element = findElement(tree, type);
  if (!element) throw new Error('要素がありません');
  return element.props as Props;
}

function menuItem(items: ContextMenuItem[], id: string) {
  const item = items.find((entry) => entry !== 'separator' && entry.id === id);
  if (!item || item === 'separator') throw new Error(`項目がありません: ${id}`);
  return item;
}

function MenuHarness() {
  return useTopPickContextMenu(options);
}

function renderMenu() {
  mocks.cursor = 0;
  return MenuHarness();
}

function openRow() {
  const target = { focus: vi.fn() };
  renderMenu().openMenu(30, 50, target as unknown as HTMLElement, pick);
  return target;
}

const menuProps = () => elementProps<ComponentProps<typeof ContextMenu>>(renderMenu().element, ContextMenu);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.slots = [];
  mocks.effects = [];
  mocks.fetch.mockReset().mockRejectedValue(new Error('予期しないリクエスト'));
  vi.stubGlobal('fetch', mocks.fetch);
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('トップピックのメニュー制御', () => {
  it('指定座標でメニューを開き、対象行のIDで選択する', () => {
    const target = openRow();
    expect(menuProps()).toMatchObject({ x: 30, y: 50, returnFocus: target });
    expect(options.onSelect).toHaveBeenCalledExactlyOnceWith(pick.id);
    expect(target.focus).toHaveBeenCalledWith({ preventScroll: true });
    menuProps().onClose();
    expect(findElement(renderMenu().element, ContextMenu)).toBeUndefined();
  });

  it.each([['detail', detailUrl], ['memo', memoUrl]])('%s の遷移を呼び出し側に渡す', (id, href) => {
    openRow();
    menuItem(menuProps().items, id).onSelect?.();
    expect(options.onNavigate).toHaveBeenCalledExactlyOnceWith(href);
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('順位変更では対象行のIDと上下それぞれの隣のIDを順に渡す', () => {
    openRow();
    const { items } = menuProps();
    menuItem(items, 'move-up').onSelect?.();
    menuItem(items, 'move-down').onSelect?.();
    expect(options.onReorder.mock.calls).toEqual([[pick.id, above.id], [pick.id, below.id]]);
  });

  it('対象銘柄だけの価格を取得し、成功後に onRefreshed を呼ぶ', async () => {
    const price: StockPrice = { ...stock, price: 2550, change: 50, change_percent: 2, currency: 'JPY', updated_at: timestamp };
    mocks.fetch.mockResolvedValueOnce(Response.json({ prices: { '7203|JP': price } }));
    openRow();
    menuItem(menuProps().items, 'refresh').onSelect?.();

    await vi.waitFor(() => expect(options.onRefreshed).toHaveBeenCalledOnce());
    expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith('/api/prices', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ symbols: [stock] }),
    }));
    expect(renderMenu().errorElement).toBeNull();
  });

  it.each([['対象銘柄の価格', { prices: {} }], ['prices フィールド', {}]])('%s がないときにエラーを表示する', async (_, response) => {
    mocks.fetch.mockResolvedValueOnce(Response.json(response));
    openRow();
    menuItem(menuProps().items, 'refresh').onSelect?.();

    await vi.waitFor(() => expect(renderMenu().errorElement?.props).toMatchObject({
      role: 'alert', children: '価格を取得できませんでした。時間をおいて再試行してください。',
    }));
    expect(options.onRefreshed).not.toHaveBeenCalled();
  });

  it('ピックから外す前に確認を表示し、確定後に対象ピックを渡す', async () => {
    openRow();
    menuItem(menuProps().items, 'remove').onSelect?.();

    const dialog = elementProps<ComponentProps<typeof ConfirmDialog>>(renderMenu().element, ConfirmDialog);
    expect(dialog).toMatchObject({ title: 'ピックから外す', confirmLabel: '外す' });
    const message = elementProps<ComponentProps<'p'>>(dialog.children, 'p');
    expect(Children.toArray(message.children).join('')).toBe('トヨタ自動車（#2）をトップピックから外します。成績は記録として残ります。');
    expect(options.onRemove).not.toHaveBeenCalled();

    dialog.onConfirm();
    await vi.waitFor(() => expect(options.onRemove).toHaveBeenCalledExactlyOnceWith(pick));
    expect(findElement(renderMenu().element, ConfirmDialog)).toBeUndefined();
  });
});

async function loadWorkspaceRow(flush: PickDetailHandle['flush']) {
  vi.stubGlobal('document', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  mocks.fetch.mockResolvedValueOnce(Response.json({ topPicks: picks }));
  mocks.fetch.mockResolvedValueOnce(Response.json({ topPicks: [] }));
  mocks.cursor = 0;
  TopPicksWorkspace();
  for (const effect of mocks.effects.splice(0)) effect();

  const workspace = await vi.waitFor(() => {
    mocks.cursor = 0;
    mocks.effects = [];
    const tree = TopPicksWorkspace();
    expect(findElement(tree, PickDetail)).toBeDefined();
    return tree;
  });
  const { ref } = elementProps<ComponentProps<typeof PickDetail>>(workspace, PickDetail);
  if (!ref || typeof ref === 'function') throw new Error('詳細ペインの ref がありません');
  ref.current = { flush };

  const { children } = elementProps<ComponentProps<'tbody'>>(workspace, 'tbody');
  const row = Children.toArray(children)[1];
  if (!isValidElement<ComponentProps<'tr'>>(row) || row.type !== 'tr') throw new Error('対象行がありません');
  return row.props;
}

describe('トップピックの行からの遷移', () => {
  it.each([true, false])('行の Enter はフラッシュ完了を待つ（成功: %s）', async (success) => {
    let finishFlush!: (ok: boolean) => void;
    const pending = new Promise<boolean>((resolve) => { finishFlush = resolve; });
    const flush = vi.fn(() => pending);
    const row = await loadWorkspaceRow(flush);
    const target = {};
    const event = { key: 'Enter', target, currentTarget: target, preventDefault: vi.fn() };
    row.onKeyDown?.(event as unknown as KeyboardEvent<HTMLTableRowElement>);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(flush).toHaveBeenCalledOnce();
    expect(mocks.push).not.toHaveBeenCalled();
    finishFlush(success);
    await pending;
    expect(mocks.push.mock.calls).toEqual(success ? [[detailUrl]] : []);
  });

  it('行内のボタンの Enter を行の遷移処理で横取りしない', async () => {
    const flush = vi.fn().mockResolvedValue(true);
    const row = await loadWorkspaceRow(flush);
    const event = { key: 'Enter', target: { tagName: 'BUTTON' }, currentTarget: {}, preventDefault: vi.fn() };
    row.onKeyDown?.(event as unknown as KeyboardEvent<HTMLTableRowElement>);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
