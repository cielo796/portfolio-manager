'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/shell/confirm-dialog';

export function DeleteWatchlistDialog({ name, listName, picked, checkingPick, pickError, onClose, onDelete }: {
  name: string;
  listName: string;
  picked: boolean;
  checkingPick: boolean;
  pickError: boolean;
  onClose: () => void;
  onDelete: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await onDelete();
      onClose();
    } catch {
      setError('登録を解除できませんでした。時間をおいて再試行してください。');
    } finally {
      setBusy(false);
    }
  };

  return <ConfirmDialog title="登録を解除" confirmLabel="登録を解除" busy={busy} disabled={checkingPick} onClose={onClose} onConfirm={() => void remove()}>
    <p>{name}（{listName}）の登録を解除します。</p>
    {picked && <p>この銘柄はトップピックに登録されています。登録を解除してもピックは残ります。</p>}
    {checkingPick && <p role="status" className="pm-muted">トップピックの登録状況を確認中…</p>}
    {pickError && <p role="status" className="pm-muted">トップピックの登録状況を確認できませんでした。</p>}
    {error && <p role="alert" className="text-[var(--pm-danger)]">{error}</p>}
  </ConfirmDialog>;
}
