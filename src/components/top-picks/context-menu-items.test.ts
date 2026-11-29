import { describe, expect, it, vi } from 'vitest';
import type { ContextMenuItem } from '@/components/shell/context-menu';
import type { TopPickView } from '@/types';
import { buildTopPickMenuItems, type TopPickMenuActions } from './context-menu-items';

const makeActions = (): TopPickMenuActions => ({
  detail: vi.fn(), memo: vi.fn(), select: vi.fn(), moveUp: vi.fn(), moveDown: vi.fn(), refresh: vi.fn(),
  copyCode: vi.fn(), copyName: vi.fn(), yahoo: vi.fn(), remove: vi.fn(), add: vi.fn(),
});
const pick = { id: 'pick-1', symbol: 'AAPL', market: 'US', rank: 1, name: 'Apple' } as TopPickView;
const defaults = () => ({ tab: 'current' as const, pickCount: 3, actions: makeActions() });
const ids = (items: ContextMenuItem[]) => items.map((item) => item === 'separator' ? item : item.id);
const entry = (items: ContextMenuItem[], id: string) => {
  const result = items.find((item) => item !== 'separator' && item.id === id);
  if (!result || result === 'separator') throw new Error(`項目がありません: ${id}`);
  return result;
};

describe('トップピックの右クリックメニュー', () => {
  it('行以外ではピック追加の1件だけを表示する', () => {
    const options = defaults();
    const items = buildTopPickMenuItems({ ...options, index: 0, total: 0 });
    expect(ids(items)).toEqual(['add']);
    expect(entry(items, 'add').label).toBe('＋ ピックを追加…');
    expect(entry(items, 'add').disabled).toBe(false);
    entry(items, 'add').onSelect?.();
    expect(options.actions.add).toHaveBeenCalledOnce();
  });

  it('ピックが10件のときは追加を理由付きで無効にする', () => {
    const items = buildTopPickMenuItems({ ...defaults(), pickCount: 10, index: 0, total: 10 });
    expect(entry(items, 'add')).toMatchObject({ disabled: true, disabledReason: 'トップピックは最大10件です。' });
  });

  it('外したピックには外す・順位変更を表示しない', () => {
    const items = buildTopPickMenuItems({ ...defaults(), tab: 'removed', pick, index: 0, total: 2 });
    expect(ids(items)).toEqual(['detail', 'memo', 'separator', 'copy-code', 'copy-name', 'yahoo']);
    expect(ids(items)).not.toContain('remove');
    expect(ids(items)).not.toContain('move-up');
  });

  it('先頭では順位上げ、末尾では順位下げを無効にする', () => {
    const top = buildTopPickMenuItems({ ...defaults(), pick, index: 0, total: 3 });
    expect(entry(top, 'move-up')).toMatchObject({ disabled: true, disabledReason: '既に最上位です。' });
    expect(entry(top, 'move-down').disabled).toBe(false);

    const bottom = buildTopPickMenuItems({ ...defaults(), pick, index: 2, total: 3 });
    expect(entry(bottom, 'move-down')).toMatchObject({ disabled: true, disabledReason: '既に最下位です。' });
    expect(entry(bottom, 'move-up').disabled).toBe(false);
  });

  it('現在のピックには危険表示の「ピックから外す…」を含める', () => {
    const items = buildTopPickMenuItems({ ...defaults(), pick, index: 1, total: 3 });
    expect(entry(items, 'remove')).toMatchObject({ label: 'ピックから外す…', danger: true });
    expect(entry(items, 'detail').shortcut).toBe('Enter');
    expect(entry(items, 'move-up').shortcut).toBe('Alt+↑');
    expect(entry(items, 'move-down').shortcut).toBe('Alt+↓');
  });
});
