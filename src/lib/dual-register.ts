export type DualRegisterResult = {
  ticker: 'added' | 'exists' | 'skipped' | 'failed';
  watchlist: 'added' | 'exists' | 'skipped' | 'failed';
};

export type DualRegisterMessage = {
  tone: 'ok' | 'warn' | 'error';
  text: string;
};

const ok = (text: string): DualRegisterMessage => ({ tone: 'ok', text });
const warn = (text: string): DualRegisterMessage => ({ tone: 'warn', text });
const error = (text: string): DualRegisterMessage => ({ tone: 'error', text });

const failedMessage = (
  ticker: DualRegisterResult['ticker'],
  watchlist: DualRegisterResult['watchlist'],
  listLabel: string
): string => {
  const tickerFailed = 'ティッカー候補への登録に失敗しました。';
  const watchlistFailed = `${listLabel}への追加に失敗しました。`;

  if (ticker === 'failed' && watchlist === 'failed') {
    return `ティッカー候補と${listLabel}のどちらにも追加できませんでした。`;
  }
  if (ticker === 'failed') {
    if (watchlist === 'added') return `${listLabel}には追加しましたが、${tickerFailed}`;
    if (watchlist === 'exists') return `${listLabel}には既に登録済みです。${tickerFailed}`;
    return tickerFailed;
  }
  if (ticker === 'added') return `ティッカー候補には追加しましたが、${watchlistFailed}`;
  if (ticker === 'exists') return `ティッカー候補には既に登録済みです。${watchlistFailed}`;
  return watchlistFailed;
};

/** 画面に出す結果メッセージを組み立てる */
export function dualRegisterMessage(
  result: DualRegisterResult,
  listLabel: string
): DualRegisterMessage {
  const { ticker, watchlist } = result;

  if (ticker === 'failed' || watchlist === 'failed') {
    return error(failedMessage(ticker, watchlist, listLabel));
  }

  if (ticker === 'added') {
    if (watchlist === 'added') return ok(`ティッカー候補と${listLabel}に追加しました。`);
    if (watchlist === 'exists') return ok(`ティッカー候補に追加しました。${listLabel}には既に登録済みです。`);
    return ok('ティッカー候補に追加しました。');
  }

  if (ticker === 'exists') {
    if (watchlist === 'added') return ok(`${listLabel}に追加しました。ティッカー候補には既に登録済みです。`);
    if (watchlist === 'exists') return warn(`ティッカー候補と${listLabel}のどちらにも既に登録済みです。`);
    return warn('ティッカー候補には既に登録済みです。');
  }

  if (watchlist === 'added') return ok(`${listLabel}に追加しました。`);
  if (watchlist === 'exists') return warn(`${listLabel}には既に登録済みです。`);
  return warn('追加する対象が選ばれていません。');
}
