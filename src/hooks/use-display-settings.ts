'use client';

import { useSyncExternalStore } from 'react';
import type { DisplaySettings, ThemeMode } from '@/types';

const KEY = 'pm.display';
const EVENT = 'pm-display-change';
const COLOR_SCHEME = '(prefers-color-scheme: dark)';
const defaults: DisplaySettings = { updown: 'jp', density: 'compact', theme: 'dark' };
const serverSnapshot = { settings: defaults, appliedTheme: 'dark' as const };
let memory: string | null = null;
let lastRaw: string | null = null;
let snapshot: { settings: DisplaySettings; appliedTheme: Exclude<ThemeMode, 'system'> } = serverSnapshot;

function read() {
  if (memory !== null) return memory;
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function parseDisplaySettings(raw: string | null): DisplaySettings {
  try {
    const value = JSON.parse(raw ?? '{}') as Partial<DisplaySettings> | null;
    const theme = value?.theme;
    return {
      updown: value?.updown === 'us' ? 'us' : 'jp',
      density: value?.density === 'standard' ? 'standard' : 'compact',
      theme: theme === 'paper' || theme === 'light' || theme === 'system' ? theme : 'dark',
    };
  } catch {
    return defaults;
  }
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): Exclude<ThemeMode, 'system'> {
  if (mode !== 'system') return mode;
  return prefersDark ? 'dark' : 'light';
}

function getSnapshot() {
  const raw = read();
  const settings = raw === lastRaw ? snapshot.settings : parseDisplaySettings(raw);
  const appliedTheme = resolveTheme(settings.theme, settings.theme === 'system' && (window.matchMedia?.(COLOR_SCHEME).matches ?? false));
  if (settings !== snapshot.settings || appliedTheme !== snapshot.appliedTheme) {
    snapshot = { settings, appliedTheme };
    lastRaw = raw;
  }
  return snapshot;
}

function applyTheme() {
  const { appliedTheme } = getSnapshot();
  document.documentElement.dataset.pmTheme = appliedTheme;
}

function subscribe(callback: () => void) {
  const media = window.matchMedia?.(COLOR_SCHEME);
  const onChange = () => {
    applyTheme();
    callback();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) {
      memory = null;
      onChange();
    }
  };
  const onSystemThemeChange = () => {
    if (getSnapshot().settings.theme === 'system') onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(EVENT, onChange);
  media?.addEventListener('change', onSystemThemeChange);
  applyTheme();
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(EVENT, onChange);
    media?.removeEventListener('change', onSystemThemeChange);
  };
}

export function updateDisplaySettings(patch: Partial<DisplaySettings>) {
  memory = JSON.stringify({ ...parseDisplaySettings(read()), ...patch });
  try {
    window.localStorage.setItem(KEY, memory);
  } catch {
    // 保存できない環境でも現在のタブには反映する。
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useDisplaySettings() {
  const current = useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot);
  return { ...current, updateSettings: updateDisplaySettings };
}
