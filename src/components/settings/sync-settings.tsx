'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { Network, RefreshCw, Unlink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDate } from '@/lib/utils';
import type { SyncResult } from '@/types';
import { SyncAutoSettings } from './sync-auto-settings';
import { SyncHistory } from './sync-history';

type SelfInfo = {
  deviceId: string;
  deviceName: string;
  schemaVersion?: number;
};

type PeerView = {
  id: string;
  device_id: string;
  name: string;
  base_url: string;
  last_synced_at: string | null;
  reachable: boolean;
};

type PeersResponse = {
  peers?: PeerView[];
  self?: SelfInfo;
};

type PairingInfo = {
  code: string;
  expiresAt: string;
  expiresAtMs: number;
  addresses: string[];
};

type PairingResponse = {
  code?: string;
  expiresAt?: string;
  addresses?: string[];
};

type RunState = {
  running: boolean;
  result?: SyncResult;
  error?: string;
};

const readError = async (response: Response, fallback: string): Promise<string> => {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
};

const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const formatPairingCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

const formatRemaining = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

const formatDuration = (durationMs: number) => `${(durationMs / 1000).toFixed(1)}秒`;

const resultText = (result: SyncResult) =>
  `受信 ${result.received}件・送信 ${result.sent}件・競合 ${result.conflicts}件（${formatDuration(result.durationMs)}）`;

export const SyncSettings = () => {
  const [self, setSelf] = useState<SelfInfo | null>(null);
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [tab, setTab] = useState<'settings' | 'history'>('settings');
  const [historyRevision, setHistoryRevision] = useState(0);
  const [isLoadingPeers, setIsLoadingPeers] = useState(true);
  const [peersError, setPeersError] = useState('');

  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isRegenerateArmed, setIsRegenerateArmed] = useState(false);
  const [deviceError, setDeviceError] = useState('');

  const [pairing, setPairing] = useState<PairingInfo | null>(null);
  const [isPairingBusy, setIsPairingBusy] = useState(false);
  const [pairingError, setPairingError] = useState('');
  const [nowMs, setNowMs] = useState(0);

  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [linkMessage, setLinkMessage] = useState('');

  const [runStates, setRunStates] = useState<Record<string, RunState>>({});
  const [unlinkArmedId, setUnlinkArmedId] = useState<string | null>(null);
  const [unlinkError, setUnlinkError] = useState('');

  const loadPeers = useCallback(async (quiet = false) => {
    if (!quiet) setIsLoadingPeers(true);
    setPeersError('');
    try {
      const response = await fetch('/api/sync/peers', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(await readError(response, 'Link済みのPCを取得できませんでした。'));
      }
      const data = (await response.json()) as PeersResponse;
      setPeers(Array.isArray(data.peers) ? data.peers : []);
      setSelf(
        data.self && typeof data.self.deviceId === 'string' && typeof data.self.deviceName === 'string'
          ? data.self
          : null
      );
    } catch (error) {
      setPeers([]);
      setSelf(null);
      setPeersError(messageOf(error, 'Link済みのPCを取得できませんでした。'));
    } finally {
      setIsLoadingPeers(false);
    }
  }, []);

  const loadLogs = useCallback(async () => { setHistoryRevision((value) => value + 1); }, []);

  useEffect(() => {
    void loadPeers();
    void loadLogs();
    const timer = window.setInterval(() => { void loadPeers(true); }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadPeers, loadLogs]);

  useEffect(() => {
    if (!pairing) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= pairing.expiresAtMs) setPairing(null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pairing]);

  const remainingSeconds = pairing
    ? Math.max(0, Math.ceil((pairing.expiresAtMs - nowMs) / 1000))
    : 0;

  const handleRegenerate = async () => {
    if (!isRegenerateArmed) {
      setIsRegenerateArmed(true);
      setDeviceError('');
      return;
    }

    setIsRegenerating(true);
    setDeviceError('');
    try {
      const response = await fetch('/api/sync/device/regenerate', { method: 'POST' });
      if (!response.ok) {
        throw new Error(await readError(response, 'デバイスIDを作り直せませんでした。'));
      }
      setPairing(null);
      await Promise.all([loadPeers(), loadLogs()]);
    } catch (error) {
      setDeviceError(messageOf(error, 'デバイスIDを作り直せませんでした。'));
    } finally {
      setIsRegenerating(false);
      setIsRegenerateArmed(false);
    }
  };

  const handleStartPairing = async () => {
    setIsPairingBusy(true);
    setPairingError('');
    try {
      const response = await fetch('/api/sync/pairing', { method: 'POST' });
      if (!response.ok) {
        throw new Error(await readError(response, 'Linkの受付を開始できませんでした。'));
      }
      const data = (await response.json()) as PairingResponse;
      const expiresAtMs = data.expiresAt ? new Date(data.expiresAt).getTime() : Number.NaN;
      if (!data.code || !Number.isFinite(expiresAtMs)) {
        throw new Error('受付情報の応答が不正です。');
      }
      setNowMs(Date.now());
      setPairing({
        code: data.code,
        expiresAt: data.expiresAt as string,
        expiresAtMs,
        addresses: Array.isArray(data.addresses) ? data.addresses : [],
      });
    } catch (error) {
      setPairingError(messageOf(error, 'Linkの受付を開始できませんでした。'));
    } finally {
      setIsPairingBusy(false);
    }
  };

  const handleStopPairing = async () => {
    setIsPairingBusy(true);
    setPairingError('');
    try {
      const response = await fetch('/api/sync/pairing', { method: 'DELETE' });
      if (!response.ok) {
        throw new Error(await readError(response, 'Linkの受付を止められませんでした。'));
      }
      setPairing(null);
    } catch (error) {
      setPairingError(messageOf(error, 'Linkの受付を止められませんでした。'));
    } finally {
      setIsPairingBusy(false);
    }
  };

  const handleLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setLinkError('');
    setLinkMessage('');

    const normalizedCode = code.replace(/\s+/g, '');
    if (!address.trim()) {
      setLinkError('相手のアドレスを入力してください。');
      return;
    }
    if (!/^\d{6}$/.test(normalizedCode)) {
      setLinkError('ペアリングコードは6桁の数字で入力してください。');
      return;
    }

    setIsLinking(true);
    try {
      const response = await fetch('/api/sync/peers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: address.trim(), code: normalizedCode }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, 'Linkに失敗しました。'));
      }
      setAddress('');
      setCode('');
      setLinkMessage('Linkしました。');
      await Promise.all([loadPeers(), loadLogs()]);
    } catch (error) {
      setLinkError(messageOf(error, 'Linkに失敗しました。'));
    } finally {
      setIsLinking(false);
    }
  };

  const handleRun = async (peerId: string) => {
    setRunStates((prev) => ({ ...prev, [peerId]: { running: true } }));
    try {
      const response = await fetch('/api/sync/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ peerId }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, '同期に失敗しました。'));
      }
      const result = (await response.json()) as SyncResult;
      setRunStates((prev) => ({ ...prev, [peerId]: { running: false, result } }));
      await Promise.all([loadPeers(), loadLogs()]);
    } catch (error) {
      await loadLogs();
      setRunStates((prev) => ({
        ...prev,
        [peerId]: { running: false, error: messageOf(error, '同期に失敗しました。') },
      }));
    }
  };

  const handleUnlink = async (peerId: string) => {
    if (unlinkArmedId !== peerId) {
      setUnlinkArmedId(peerId);
      setUnlinkError('');
      return;
    }

    setUnlinkError('');
    try {
      const response = await fetch(`/api/sync/peers/${peerId}`, { method: 'DELETE' });
      if (!response.ok) {
        throw new Error(await readError(response, 'Linkを解除できませんでした。'));
      }
      setUnlinkArmedId(null);
      await Promise.all([loadPeers(), loadLogs()]);
    } catch (error) {
      setUnlinkError(messageOf(error, 'Linkを解除できませんでした。'));
    }
  };

  return (
    <Card className="mb-6">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Network className="w-5 h-5 text-(color:--pm-ui-blue)" />
          <CardTitle>LAN同期・Link</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div role="tablist" aria-label="LAN同期" className="flex gap-2">
          <Button role="tab" id="sync-settings-tab" aria-controls="sync-settings-panel" aria-selected={tab === 'settings'} variant={tab === 'settings' ? 'primary' : 'secondary'} onClick={() => setTab('settings')}>同期設定</Button>
          <Button role="tab" id="sync-history-tab" aria-controls="sync-history-panel" aria-selected={tab === 'history'} variant={tab === 'history' ? 'primary' : 'secondary'} onClick={() => setTab('history')}>同期履歴</Button>
        </div>
        <div hidden={tab !== 'settings'} id="sync-settings-panel" role="tabpanel" aria-labelledby="sync-settings-tab" className="space-y-6">
          <SyncAutoSettings onAddress={setAddress} pairedIds={peers.map((peer) => peer.device_id)} />
          {self && (
            <section className="space-y-3">
              <h4 className="text-sm font-semibold text-(color:--pm-text-emphasis)">このPC</h4>
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                <div className="text-sm text-(color:--pm-text-subtle) space-y-1">
                  <p>
                    デバイス名: <span className="text-(color:--pm-text-emphasis)">{self.deviceName}</span>
                  </p>
                  <p className="break-all">
                    デバイスID: <code className="text-xs text-(color:--pm-text-secondary)">{self.deviceId}</code>
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={isRegenerateArmed ? 'danger' : 'secondary'}
                  onClick={handleRegenerate}
                  disabled={isRegenerating}
                >
                  <RefreshCw className="w-4 h-4" />
                  {isRegenerateArmed ? 'もう一度押すとLinkがすべて解除されます' : 'デバイスIDを作り直す'}
                </Button>
              </div>
              {deviceError && <p className="text-sm text-(color:--pm-status-error)">{deviceError}</p>}
            </section>
          )}

          <hr className="border-(--pm-legacy-border)" />

          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-(color:--pm-text-emphasis)">このPCで Link を受け付ける</h4>
            {pairing ? (
              <div className="space-y-3 rounded-lg border border-(--pm-card-border) bg-(--pm-inset-bg) p-4">
                <div>
                  <p className="text-xs text-(color:--pm-text-tertiary)">ペアリングコード</p>
                  <p className="font-mono text-2xl tracking-widest text-(color:--pm-text-strong)">
                    {formatPairingCode(pairing.code)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-(color:--pm-text-tertiary)">相手に入力してもらうアドレス</p>
                  {pairing.addresses.length > 0 ? (
                    <ul className="space-y-1">
                      {pairing.addresses.map((item) => (
                        <li key={item} className="font-mono text-sm text-(color:--pm-text-emphasis)">
                          {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-(color:--pm-text-subtle)">アドレスを取得できませんでした。</p>
                  )}
                </div>
                <p className="text-sm text-(color:--pm-text-subtle)">
                  残り時間: <span className="font-mono text-(color:--pm-text-emphasis)">{formatRemaining(remainingSeconds)}</span>
                </p>
                <Button type="button" size="sm" variant="secondary" onClick={handleStopPairing} disabled={isPairingBusy}>
                  <Unlink className="w-4 h-4" />
                  受付を止める
                </Button>
              </div>
            ) : (
              <Button type="button" onClick={handleStartPairing} disabled={isPairingBusy}>
                {isPairingBusy ? '開始中…' : 'Linkを受け付ける'}
              </Button>
            )}
            {pairingError && <p className="text-sm text-(color:--pm-status-error)">{pairingError}</p>}
          </section>

          <hr className="border-(--pm-legacy-border)" />

          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-(color:--pm-text-emphasis)">相手のPCに接続する</h4>
            <form onSubmit={handleLink} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  id="sync-peer-address"
                  label="相手のアドレス"
                  placeholder="192.168.1.41:38400"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  disabled={isLinking}
                />
                <Input
                  id="sync-pairing-code"
                  label="ペアリングコード"
                  placeholder="123456"
                  inputMode="numeric"
                  autoComplete="off"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  disabled={isLinking}
                />
              </div>
              <div className="flex items-center gap-3">
                <Button type="submit" disabled={isLinking}>
                  {isLinking ? 'Link中…' : 'Linkする'}
                </Button>
                {linkMessage && <p className="text-sm text-(color:--pm-status-success)">{linkMessage}</p>}
              </div>
              {linkError && <p className="text-sm text-(color:--pm-status-error)">{linkError}</p>}
            </form>
          </section>

          <hr className="border-(--pm-legacy-border)" />

          <section className="space-y-3">
            <h4 className="text-sm font-semibold text-(color:--pm-text-emphasis)">Link済みのPC</h4>
            {peersError && <p className="text-sm text-(color:--pm-status-error)">{peersError}</p>}
            {isLoadingPeers && <p className="text-sm text-(color:--pm-text-tertiary)">読み込み中…</p>}
            {!isLoadingPeers && !peersError && peers.length === 0 && (
              <p className="text-sm text-(color:--pm-text-tertiary)">Link済みのPCはありません。</p>
            )}
            {peers.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-sm text-(color:--pm-text-subtle) border-b border-(--pm-card-border)">
                      <th className="py-2 font-medium">名前</th>
                      <th className="py-2 font-medium">アドレス</th>
                      <th className="py-2 font-medium">最終同期日時</th>
                      <th className="py-2 font-medium">状態</th>
                      <th className="py-2 text-right font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--pm-legacy-divider)">
                    {peers.map((peer) => {
                      const runState = runStates[peer.id];
                      return (
                        <Fragment key={peer.id}>
                          <tr>
                            <td className="py-2 text-(color:--pm-text-emphasis)">{peer.name}</td>
                            <td className="py-2 font-mono text-sm text-(color:--pm-text-secondary)">{peer.base_url}</td>
                            <td className="py-2 text-sm text-(color:--pm-text-secondary)">
                              {peer.last_synced_at ? formatDate(peer.last_synced_at, 'full') : '未同期'}
                            </td>
                            <td className={`py-2 text-sm ${peer.reachable ? 'text-(color:--pm-status-success)' : 'text-(color:--pm-text-tertiary)'}`}>
                              {peer.reachable ? '接続可' : '応答なし'}
                            </td>
                            <td className="py-2">
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleRun(peer.id)}
                                  disabled={runState?.running}
                                >
                                  {runState?.running ? '同期中…' : '今すぐ同期'}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={unlinkArmedId === peer.id ? 'danger' : 'ghost'}
                                  onClick={() => handleUnlink(peer.id)}
                                >
                                  {unlinkArmedId === peer.id ? 'もう一度押すと解除' : 'Link解除'}
                                </Button>
                              </div>
                            </td>
                          </tr>
                          {(runState?.result || runState?.error) && (
                            <tr>
                              <td colSpan={5} className="pb-2 text-sm">
                                {runState.result && (
                                  <p className="text-(color:--pm-text-secondary)">{resultText(runState.result)}</p>
                                )}
                                {runState.result && runState.result.warnings.length > 0 && (
                                  <p className="mt-1 text-(color:--pm-status-warning)">{runState.result.warnings.join(' / ')}</p>
                                )}
                                {runState.error && <p className="text-(color:--pm-status-error)">{runState.error}</p>}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {unlinkError && <p className="text-sm text-(color:--pm-status-error)">{unlinkError}</p>}
          </section>

          <hr className="border-(--pm-legacy-border)" />

        </div>
        {tab === 'history' && <SyncHistory revision={historyRevision} />}
      </CardContent>
    </Card>
  );
};
