import { describe, expect, it } from 'vitest';
import { dualRegisterMessage } from '@/lib/dual-register';

describe('dualRegisterMessage', () => {
  it('両方に追加できたときは成功を伝える', () => {
    expect(dualRegisterMessage({ ticker: 'added', watchlist: 'added' }, 'メイン')).toEqual({
      tone: 'ok',
      text: 'ティッカー候補とメインに追加しました。',
    });
  });

  it('ティッカーだけ追加し、登録銘柄は既にあったとき', () => {
    expect(dualRegisterMessage({ ticker: 'added', watchlist: 'exists' }, 'メイン')).toEqual({
      tone: 'ok',
      text: 'ティッカー候補に追加しました。メインには既に登録済みです。',
    });
  });

  it('ティッカーだけ追加したとき', () => {
    expect(dualRegisterMessage({ ticker: 'added', watchlist: 'skipped' }, 'メイン')).toEqual({
      tone: 'ok',
      text: 'ティッカー候補に追加しました。',
    });
  });

  it('登録銘柄だけ追加し、ティッカーは既にあったとき', () => {
    expect(dualRegisterMessage({ ticker: 'exists', watchlist: 'added' }, 'サブ1')).toEqual({
      tone: 'ok',
      text: 'サブ1に追加しました。ティッカー候補には既に登録済みです。',
    });
  });

  it('両方に既に登録済みのときは注意を伝える', () => {
    expect(dualRegisterMessage({ ticker: 'exists', watchlist: 'exists' }, 'サブ2')).toEqual({
      tone: 'warn',
      text: 'ティッカー候補とサブ2のどちらにも既に登録済みです。',
    });
  });

  it('ティッカーだけ既に登録済みのとき', () => {
    expect(dualRegisterMessage({ ticker: 'exists', watchlist: 'skipped' }, 'メイン')).toEqual({
      tone: 'warn',
      text: 'ティッカー候補には既に登録済みです。',
    });
  });

  it('登録銘柄だけ追加したとき', () => {
    expect(dualRegisterMessage({ ticker: 'skipped', watchlist: 'added' }, 'サブ3')).toEqual({
      tone: 'ok',
      text: 'サブ3に追加しました。',
    });
  });

  it('登録銘柄だけ既に登録済みのとき', () => {
    expect(dualRegisterMessage({ ticker: 'skipped', watchlist: 'exists' }, 'サブ4')).toEqual({
      tone: 'warn',
      text: 'サブ4には既に登録済みです。',
    });
  });

  it('どちらも対象外のときは注意を伝える', () => {
    expect(dualRegisterMessage({ ticker: 'skipped', watchlist: 'skipped' }, 'メイン')).toEqual({
      tone: 'warn',
      text: '追加する対象が選ばれていません。',
    });
  });

  it('登録銘柄だけ成功し、ティッカーが失敗したとき', () => {
    expect(dualRegisterMessage({ ticker: 'failed', watchlist: 'added' }, 'メイン')).toEqual({
      tone: 'error',
      text: 'メインには追加しましたが、ティッカー候補への登録に失敗しました。',
    });
  });

  it('ティッカーだけ成功し、登録銘柄が失敗したとき', () => {
    expect(dualRegisterMessage({ ticker: 'added', watchlist: 'failed' }, 'メイン')).toEqual({
      tone: 'error',
      text: 'ティッカー候補には追加しましたが、メインへの追加に失敗しました。',
    });
  });

  it('両方失敗したとき', () => {
    expect(dualRegisterMessage({ ticker: 'failed', watchlist: 'failed' }, 'メイン')).toEqual({
      tone: 'error',
      text: 'ティッカー候補とメインのどちらにも追加できませんでした。',
    });
  });

  it('登録銘柄が既にあり、ティッカーが失敗したとき', () => {
    expect(dualRegisterMessage({ ticker: 'failed', watchlist: 'exists' }, 'サブ1')).toEqual({
      tone: 'error',
      text: 'サブ1には既に登録済みです。ティッカー候補への登録に失敗しました。',
    });
  });

  it('登録銘柄が対象外で、ティッカーが失敗したとき', () => {
    expect(dualRegisterMessage({ ticker: 'failed', watchlist: 'skipped' }, 'メイン')).toEqual({
      tone: 'error',
      text: 'ティッカー候補への登録に失敗しました。',
    });
  });

  it('ティッカーが既にあり、登録銘柄が失敗したとき', () => {
    expect(dualRegisterMessage({ ticker: 'exists', watchlist: 'failed' }, 'サブ2')).toEqual({
      tone: 'error',
      text: 'ティッカー候補には既に登録済みです。サブ2への追加に失敗しました。',
    });
  });

  it('ティッカーが対象外で、登録銘柄が失敗したとき', () => {
    expect(dualRegisterMessage({ ticker: 'skipped', watchlist: 'failed' }, 'メイン')).toEqual({
      tone: 'error',
      text: 'メインへの追加に失敗しました。',
    });
  });
});
