import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runDesktop } from './desktop-runner.mjs';
import { startDiscovery } from './discovery.mjs';
import { startSyncRelay } from './sync-relay.mjs';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));
vi.mock('./sync-relay.mjs', () => ({ startSyncRelay: vi.fn() }));
vi.mock('./discovery.mjs', () => ({ discoveryAddresses: () => [], startDiscovery: vi.fn() }));

const closeServer = (server) => new Promise((resolve) => server.close(resolve));
const reservePort = async () => {
  const server = createServer();
  await once(server.listen(0, '127.0.0.1'), 'listening');
  return server;
};

const fakeChild = (pid) => Object.assign(new EventEmitter(), {
  pid, exitCode: null, signalCode: null, send: vi.fn((_message, callback) => callback?.()),
});
const finish = (child) => {
  child.exitCode = 0;
  child.emit('exit', 0);
};

let electron;
let web;
let exit;
let info;
let fetchRequest;
let relay;
let startup;
let instancePort;
const originalArgv = process.argv;

beforeEach(async () => {
  vi.resetAllMocks();
  startup = undefined;
  electron = fakeChild(101);
  web = fakeChild(102);
  exit = vi.fn();
  process.argv = ['node', 'desktop-runner.mjs', 'dev'];
  vi.stubEnv('PM_DESKTOP_SHORTCUT_START', new Date().toISOString());

  const reserved = await reservePort();
  instancePort = reserved.address().port;
  await closeServer(reserved);
  info = vi.spyOn(console, 'info').mockImplementation(() => {});
  relay = { port: 38400, close: vi.fn().mockResolvedValue(undefined) };
  startSyncRelay.mockResolvedValue(relay);
  startDiscovery.mockResolvedValue({ activeInterfaces: 1, close: vi.fn() });
  const fetchLoopback = globalThis.fetch;
  fetchRequest = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options) => {
    if (new URL(url).pathname === '/focus') return fetchLoopback(url, options);
    if (new URL(url).pathname === '/api/sync/discovery') {
      return Promise.resolve(Response.json({ deviceId: 'owner' }));
    }
    return Promise.resolve(new Response(null, { status: 200 }));
  });

  spawn.mockImplementation((command, args) => {
    if (command === 'powershell.exe') {
      const pipe = () => Object.assign(new EventEmitter(), { unref: vi.fn() });
      const guardian = Object.assign(new EventEmitter(), { stdout: pipe(), stderr: pipe(), unref: vi.fn() });
      queueMicrotask(() => guardian.stdout.emit('data', 'DESKTOP_JOB_READY'));
      return guardian;
    }
    if (command === 'taskkill.exe') {
      const killer = new EventEmitter();
      queueMicrotask(() => { finish(web); killer.emit('exit', 0); });
      return killer;
    }
    if (args.includes('dev')) return web;
    if (command !== process.execPath) return electron;
    throw new Error(`予期しない起動: ${command}`);
  });
  web.kill = () => finish(web);
});

afterEach(async () => {
  if (startup && electron.listenerCount('exit') > 0 && electron.exitCode === null) finish(electron);
  if (startup) await startup;
  if (electron.exitCode !== null) await vi.waitFor(() => expect(exit).toHaveBeenCalled());
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  process.argv = originalArgv;
});

const startOwner = async () => {
  startup = runDesktop({ instancePort, exit });
  await vi.waitFor(() => expect(electron.listenerCount('message')).toBe(1));
};

describe('ランチャーの排他と起動順序', () => {
  it('Next.jsの準備をElectronと並行し、表示を計測してからmDNSを開始する', async () => {
    await startOwner();
    electron.emit('message', { type: 'desktop-instance-owned' });
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith(expect.stringContaining('timing next-ready')));
    expect(electron.send).not.toHaveBeenCalled();
    expect(startDiscovery).not.toHaveBeenCalled();

    electron.emit('message', { type: 'desktop-ready' });
    await startup;
    expect(electron.send).toHaveBeenCalledWith({ type: 'desktop-start', url: expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+$/) },
      expect.any(Function));
    expect(fetchRequest.mock.calls.some(([url]) => url.endsWith('/api/sync/discovery'))).toBe(false);

    electron.emit('message', { type: 'desktop-window-shown' });
    await vi.waitFor(() => expect(startDiscovery).toHaveBeenCalledOnce());
    for (const stage of ['runner-start', 'runner-lock', 'windows-job-ready', 'electron-spawn', 'electron-ready',
      'port-selected', 'relay-ready', 'next-spawn', 'next-ready', 'desktop-start', 'window-shown']) {
      expect(info).toHaveBeenCalledWith(expect.stringMatching(new RegExp(
        `^\\[desktop\\] timing ${stage} elapsed=\\d+ms duration=\\d+ms`)));
    }
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/timing window-shown .* shortcutElapsed=\d+ms$/));
  });

  it('排他が使用中なら追加プロセスを起動せず、表示前と表示後の前面化要求を受け付ける', async () => {
    await startOwner();
    const initialSpawns = spawn.mock.calls.length;
    const duplicateExit = vi.fn();
    expect(await runDesktop({ instancePort, exit: duplicateExit })).toBe(0);
    expect(duplicateExit).not.toHaveBeenCalled();
    expect(spawn).toHaveBeenCalledTimes(initialSpawns);
    expect(startSyncRelay).not.toHaveBeenCalled();
    expect(electron.send).not.toHaveBeenCalled();
    expect(info).toHaveBeenCalledWith('[desktop] 既に起動しています。既存のウィンドウを前面に表示しました。');

    electron.emit('message', { type: 'desktop-instance-owned' });
    electron.emit('message', { type: 'desktop-ready' });
    await startup;
    electron.emit('message', { type: 'desktop-window-shown' });
    expect(electron.send).toHaveBeenLastCalledWith({ type: 'desktop-focus' }, expect.any(Function));
    const activeSpawns = spawn.mock.calls.length;
    expect(await runDesktop({ instancePort, exit: duplicateExit })).toBe(0);
    expect(spawn).toHaveBeenCalledTimes(activeSpawns);
    expect(electron.send).toHaveBeenCalledTimes(3);
    expect(electron.send).toHaveBeenLastCalledWith({ type: 'desktop-focus' }, expect.any(Function));
  });

  it('既存ランチャーが応答前に終了しても、解放されたポートを取得して起動する', async () => {
    const previous = createServer();
    await once(previous.listen(instancePort, '127.0.0.1'), 'listening');
    fetchRequest.mockImplementationOnce(async () => {
      await closeServer(previous);
      throw new Error('既存のランチャーが終了しました');
    });
    try {
      await startOwner();
      expect(fetchRequest).toHaveBeenCalledWith(`http://127.0.0.1:${instancePort}/focus`, expect.any(Object));
    } finally {
      if (previous.listening) await closeServer(previous);
    }
  });

  it('正常終了でリレーを停止してから排他ポートを解放する', async () => {
    await startOwner();
    electron.emit('message', { type: 'desktop-instance-owned' });
    electron.emit('message', { type: 'desktop-ready' });
    await startup;
    finish(electron);
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(relay.close).toHaveBeenCalledOnce();
    const nextOwner = createServer();
    await once(nextOwner.listen(instancePort, '127.0.0.1'), 'listening');
    await closeServer(nextOwner);
  });

  it('ポートを別のサービスが使用している場合は、前面表示の成功を記録せず起動を止める', async () => {
    const other = createServer();
    await once(other.listen(instancePort, '127.0.0.1'), 'listening');
    fetchRequest.mockImplementation(async () => new Response(null, { status: 204 }));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await runDesktop({ instancePort, exit });
      expect(exit).toHaveBeenCalledWith(1);
      expect(spawn).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledWith('[desktop] Failed to start desktop mode:', expect.objectContaining({
        message: `排他ポート ${instancePort} を使用できません。`,
      }));
      expect(info).not.toHaveBeenCalledWith(expect.stringContaining('前面に表示しました'));
    } finally {
      await closeServer(other);
    }
  });

  it('Electronが別インスタンスに排他を譲った場合もNext.jsを起動しない', async () => {
    await startOwner();
    finish(electron);
    await startup;
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(startSyncRelay).not.toHaveBeenCalled();
    expect(electron.send).not.toHaveBeenCalled();
  });
});
