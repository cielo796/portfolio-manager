'use client';

import React from 'react';
import { PortfolioSummary, ExchangeRate } from '@/types';
import { formatCurrency, formatPercent, getProfitLossColor, getProfitLossBgColor } from '@/lib/utils';
import { TrendingUp, TrendingDown, DollarSign, Landmark, Wallet, CircleDollarSign, ArrowLeftRight } from 'lucide-react';

interface PortfolioSummaryCardProps {
  summary: PortfolioSummary;
  exchangeRate: ExchangeRate;
}

export const PortfolioSummaryCard: React.FC<PortfolioSummaryCardProps> = ({
  summary,
  exchangeRate,
}) => {
  const DailyChangeIcon = summary.daily_change >= 0 ? TrendingUp : TrendingDown;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
      {/* 総資産 */}
      <div className="bg-gradient-to-br from-(--pm-summary-gradient-start) to-(--pm-summary-gradient-end) backdrop-blur-sm border border-(--pm-blue-border-soft) rounded-xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2 bg-(--pm-blue-tint) rounded-lg">
            <Wallet className="w-5 h-5 text-(color:--pm-ui-blue)" />
          </div>
          <span className="text-sm text-(color:--pm-text-subtle)">総資産</span>
        </div>
        <p className="text-2xl font-bold text-(color:--pm-text-strong) tracking-tight">
          {formatCurrency(summary.total_value_jpy)}
        </p>
        <div className={`flex items-center gap-1.5 mt-2 ${getProfitLossColor(summary.total_profit_loss)}`}>
          <span className="text-sm font-medium">
            {summary.total_profit_loss >= 0 ? '+' : ''}{formatCurrency(summary.total_profit_loss)}
          </span>
          <span className="text-sm">
            ({formatPercent(summary.total_profit_loss_percent)})
          </span>
        </div>
        {summary.missing_price_count > 0 && (
          <p className="text-xs text-(color:--pm-text-subtle) mt-2">
            価格未取得 {summary.missing_price_count}銘柄（評価額は取得額で計算）
          </p>
        )}
      </div>

      {/* 日次損益 */}
      <div className={`backdrop-blur-sm border rounded-xl p-5 ${getProfitLossBgColor(summary.daily_change)} ${summary.daily_change >= 0 ? 'border-[color-mix(in_srgb,var(--pm-up)_20%,transparent)]' : 'border-[color-mix(in_srgb,var(--pm-down)_20%,transparent)]'}`}>
        <div className="flex items-center gap-3 mb-3">
          <div className={`p-2 rounded-lg ${summary.daily_change >= 0 ? 'bg-[color-mix(in_srgb,var(--pm-up)_20%,transparent)]' : 'bg-[color-mix(in_srgb,var(--pm-down)_20%,transparent)]'}`}>
            <DailyChangeIcon className={`w-5 h-5 ${summary.daily_change >= 0 ? 'text-[var(--pm-up)]' : 'text-[var(--pm-down)]'}`} />
          </div>
          <span className="text-sm text-(color:--pm-text-subtle)">本日の損益</span>
        </div>
        <p className={`text-2xl font-bold tracking-tight ${getProfitLossColor(summary.daily_change)}`}>
          {summary.daily_change >= 0 ? '+' : ''}{formatCurrency(summary.daily_change)}
        </p>
        <p className={`text-sm mt-2 ${getProfitLossColor(summary.daily_change)}`}>
          {formatPercent(summary.daily_change_percent)}
        </p>
      </div>

      {/* 米国株 */}
      <div className="bg-(--pm-card-bg) backdrop-blur-sm border border-(--pm-card-border) rounded-xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2 bg-(--pm-neutral-tint) rounded-lg">
            <DollarSign className="w-5 h-5 text-(color:--pm-ui-blue)" />
          </div>
          <span className="text-sm text-(color:--pm-text-subtle)">米国株</span>
        </div>
        <p className="text-2xl font-bold text-(color:--pm-text-strong) tracking-tight">
          {formatCurrency(summary.us_stock_value_jpy)}
        </p>
        <p className="text-sm text-(color:--pm-text-tertiary) mt-2">
          {formatCurrency(summary.us_stock_value_usd, 'USD')}
        </p>
      </div>

      {/* 日本株 */}
      <div className="bg-(--pm-card-bg) backdrop-blur-sm border border-(--pm-card-border) rounded-xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2 bg-(--pm-neutral-tint) rounded-lg">
            <Landmark className="w-5 h-5 text-(color:--pm-ui-rose)" />
          </div>
          <span className="text-sm text-(color:--pm-text-subtle)">日本株</span>
        </div>
        <p className="text-2xl font-bold text-(color:--pm-text-strong) tracking-tight">
          {formatCurrency(summary.jp_stock_value_jpy)}
        </p>
        <p className="text-sm text-(color:--pm-text-tertiary) mt-2">
          USD/JPY: {exchangeRate.rate.toFixed(2)}
        </p>
      </div>

      {/* 現金 */}
      <div className="bg-(--pm-card-bg) backdrop-blur-sm border border-(--pm-card-border) rounded-xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2 bg-(--pm-neutral-tint) rounded-lg">
            <CircleDollarSign className="w-5 h-5 text-(color:--pm-status-success)" />
          </div>
          <span className="text-sm text-(color:--pm-text-subtle)">現金</span>
        </div>
        <p className="text-2xl font-bold text-(color:--pm-text-strong) tracking-tight">
          {formatCurrency(summary.cash_value_jpy)}
        </p>
        <p className="text-sm text-(color:--pm-text-tertiary) mt-2">
          {summary.cash_value_usd > 0 ? formatCurrency(summary.cash_value_usd, 'USD') : '-'}
        </p>
      </div>

      {/* FX */}
      <div className="bg-(--pm-card-bg) backdrop-blur-sm border border-(--pm-card-border) rounded-xl p-5">
        <div className="flex items-center gap-3 mb-3">
          <div className="p-2 bg-(--pm-neutral-tint) rounded-lg">
            <ArrowLeftRight className="w-5 h-5 text-(color:--pm-ui-cyan)" />
          </div>
          <span className="text-sm text-(color:--pm-text-subtle)">FX</span>
        </div>
        <p className="text-2xl font-bold text-(color:--pm-text-strong) tracking-tight">
          {formatCurrency(summary.fx_value_jpy)}
        </p>
        <p className="text-sm text-(color:--pm-text-tertiary) mt-2">
          {summary.fx_value_usd > 0 ? formatCurrency(summary.fx_value_usd, 'USD') : '-'}
        </p>
      </div>
    </div>
  );
};
