import type { ContextMenuItem } from '@/components/shell/context-menu';
import type { TopPickView } from '@/types';

export type TopPickMenuActions = {
  detail: () => void;
  memo: () => void;
  select: () => void;
  moveUp: () => void;
  moveDown: () => void;
  refresh: () => void;
  copyCode: () => void;
  copyName: () => void;
  yahoo: () => void;
  remove: () => void;
  add: () => void;
};

export function buildTopPickMenuItems({ pick, index, total, tab, pickCount, actions }: {
  pick?: TopPickView;
  index: number;
  total: number;
  tab: 'current' | 'removed';
  pickCount: number;
  actions: TopPickMenuActions;
}): ContextMenuItem[] {
  if (!pick) {
    const addReason = pickCount >= 10 ? 'トップピックは最大10件です。' : undefined;
    return [{ id: 'add', label: '＋ ピックを追加…', disabled: !!addReason, disabledReason: addReason, onSelect: actions.add }];
  }

  const copyItems: ContextMenuItem[] = [
    { id: 'copy-code', label: 'コードをコピー', onSelect: actions.copyCode },
    { id: 'copy-name', label: '銘柄名をコピー', onSelect: actions.copyName },
    { id: 'yahoo', label: 'Yahoo Finance で開く', onSelect: actions.yahoo },
  ];

  if (tab === 'removed') {
    return [
      { id: 'detail', label: '銘柄詳細を開く', onSelect: actions.detail },
      { id: 'memo', label: '銘柄メモを書く', onSelect: actions.memo },
      'separator',
      ...copyItems,
    ];
  }

  const upReason = index === 0 ? '既に最上位です。' : undefined;
  const downReason = index === total - 1 ? '既に最下位です。' : undefined;
  return [
    { id: 'detail', label: '銘柄詳細を開く', shortcut: 'Enter', onSelect: actions.detail },
    { id: 'pick-detail', label: 'ピックの詳細を開く', onSelect: actions.select },
    { id: 'memo', label: '銘柄メモを書く', onSelect: actions.memo },
    'separator',
    { id: 'move-up', label: '順位を上げる', shortcut: 'Alt+↑', disabled: !!upReason, disabledReason: upReason, onSelect: actions.moveUp },
    { id: 'move-down', label: '順位を下げる', shortcut: 'Alt+↓', disabled: !!downReason, disabledReason: downReason, onSelect: actions.moveDown },
    'separator',
    { id: 'refresh', label: '価格を更新', onSelect: actions.refresh },
    ...copyItems,
    'separator',
    { id: 'remove', label: 'ピックから外す…', danger: true, onSelect: actions.remove },
  ];
}
