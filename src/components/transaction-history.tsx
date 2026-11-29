'use client';

import React from 'react';
import { Transaction } from '@/types';
import { formatCurrency, formatDate, getMarketCurrency, getProfitLossColor } from '@/lib/utils';

interface TransactionHistoryProps {
  transactions: Transaction[];
  maxItems?: number;
}

const TYPE_LABEL: Record<Transaction['type'], string> = {
  buy: '買付',
  sell: '売却',
  dividend: '配当',
};

export const TransactionHistory: React.FC<TransactionHistoryProps> = ({ transactions, maxItems }) => {
  const displayItems = maxItems ? transactions.slice(0, maxItems) : transactions;

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="text-left text-sm text-(color:--pm-text-subtle) border-b border-(--pm-card-border)">
            <th className="pb-3 pl-2 font-medium">取引日</th>
            <th className="pb-3 font-medium">銘柄</th>
            <th className="pb-3 font-medium">種別</th>
            <th className="pb-3 font-medium text-right">数量</th>
            <th className="pb-3 font-medium text-right">単価</th>
            <th className="pb-3 pr-2 font-medium text-right">受払金額</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-(--pm-legacy-divider)">
          {displayItems.map((item) => {
            const currency = getMarketCurrency(item.market, item.symbol);
            const gross = item.total_amount;
            const net = item.type === 'buy' ? -(gross + item.fees) : gross - item.fees;

            return (
              <tr key={item.id} className="hover:bg-(--pm-legacy-hover-soft) transition-colors">
                <td className="py-3 pl-2 text-sm text-(color:--pm-text-secondary)">{formatDate(item.transaction_date, 'short')}</td>
                <td className="py-3 text-(color:--pm-text-emphasis)">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{item.symbol}</span>
                    <span className="text-xs text-(color:--pm-text-tertiary)">{item.market}</span>
                  </div>
                </td>
                <td className="py-3 text-sm text-(color:--pm-text-secondary)">{TYPE_LABEL[item.type]}</td>
                <td className="py-3 text-right text-(color:--pm-text-secondary)">{item.shares.toLocaleString()}</td>
                <td className="py-3 text-right text-(color:--pm-text-secondary)">{formatCurrency(item.price, currency)}</td>
                <td className="py-3 pr-2 text-right">
                  <div className={`font-medium ${getProfitLossColor(net)}`}>
                    {net >= 0 ? '+' : ''}
                    {formatCurrency(net, currency)}
                  </div>
                  {item.fees > 0 && <div className="text-xs text-(color:--pm-text-tertiary)">手数料 {formatCurrency(item.fees, currency)}</div>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {displayItems.length === 0 && (
        <div className="py-10 text-center text-(color:--pm-text-tertiary)">売買履歴がありません</div>
      )}
    </div>
  );
};
