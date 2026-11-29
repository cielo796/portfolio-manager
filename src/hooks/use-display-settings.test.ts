import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', () => ({ useSyncExternalStore: vi.fn() }));

let display: typeof import('./use-display-settings');

beforeEach(async () => {
  vi.resetModules();
  display = await import('./use-display-settings');
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('表示設定のデザイン', () => {
  it('テーマが無い保存値では、既存設定を保ってダークを選ぶ', () => {
    expect(display.parseDisplaySettings('{"updown":"us","density":"standard"}')).toEqual({
      updown: 'us', density: 'standard', theme: 'dark',
    });
  });

  it.each(['{"theme":"blue"}', '{"theme":false}', 'null', '{'])('不正な保存値 %s はダークになる', (raw) => {
    expect(display.parseDisplaySettings(raw).theme).toBe('dark');
  });

  it('テーマの変更を保存し、既存の騰落色と行の高さを保つ', () => {
    const localStorage = {
      getItem: vi.fn(() => '{"updown":"us","density":"standard"}'),
      setItem: vi.fn(),
    };
    const target = Object.assign(new EventTarget(), { localStorage });
    const changed = vi.fn();
    target.addEventListener('pm-display-change', changed);
    vi.stubGlobal('window', target);

    display.updateDisplaySettings({ theme: 'paper' });

    expect(localStorage.setItem).toHaveBeenCalledWith('pm.display', '{"updown":"us","density":"standard","theme":"paper"}');
    expect(changed).toHaveBeenCalledOnce();
  });

  it('システム設定ではOSの設定を使い、固定配色では選択した配色を使う', () => {
    expect(display.resolveTheme('system', true)).toBe('dark');
    expect(display.resolveTheme('system', false)).toBe('light');
    expect(display.resolveTheme('dark', false)).toBe('dark');
    expect(display.resolveTheme('paper', true)).toBe('paper');
    expect(display.resolveTheme('light', true)).toBe('light');
  });

  it('システム設定の変更をルート要素に反映し、固定配色では切り替えない', () => {
    const media = Object.assign(new EventTarget(), { matches: false });
    const matchMedia = vi.fn(() => media);
    const localStorage = { getItem: () => '{"theme":"system"}', setItem: vi.fn() };
    const dataset = { pmTheme: 'dark' };
    const changed = vi.fn();
    let unsubscribe: (() => void) | undefined;
    vi.stubGlobal('window', Object.assign(new EventTarget(), { matchMedia, localStorage }));
    vi.stubGlobal('document', { documentElement: { dataset } });
    vi.mocked(useSyncExternalStore).mockImplementation((subscribe, getSnapshot) => {
      unsubscribe = subscribe(changed);
      return getSnapshot();
    });

    try {
      expect(display.useDisplaySettings().appliedTheme).toBe('light');
      expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
      expect(dataset.pmTheme).toBe('light');
      media.matches = true;
      media.dispatchEvent(new Event('change'));
      expect(dataset.pmTheme).toBe('dark');
      expect(changed).toHaveBeenCalledOnce();

      display.updateDisplaySettings({ theme: 'paper' });
      expect(dataset.pmTheme).toBe('paper');
      media.matches = false;
      media.dispatchEvent(new Event('change'));
      expect(dataset.pmTheme).toBe('paper');
      expect(changed).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribe?.();
    }
    media.dispatchEvent(new Event('change'));
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
