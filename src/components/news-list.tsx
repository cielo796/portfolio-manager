'use client';

import React from 'react';
import { NewsItem } from '@/types';
import { formatDate } from '@/lib/utils';
import { ExternalLink, TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface NewsListProps {
  news: NewsItem[];
  maxItems?: number;
}

export const NewsList: React.FC<NewsListProps> = ({ news, maxItems }) => {
  const displayNews = maxItems ? news.slice(0, maxItems) : news;

  const getSentimentIcon = (sentiment?: string) => {
    switch (sentiment) {
      case 'positive':
        return <TrendingUp className="w-4 h-4 text-(color:--pm-status-success)" />;
      case 'negative':
        return <TrendingDown className="w-4 h-4 text-(color:--pm-status-error)" />;
      default:
        return <Minus className="w-4 h-4 text-(color:--pm-text-subtle)" />;
    }
  };

  const getSentimentBadge = (sentiment?: string) => {
    const styles = {
      positive: 'bg-(--pm-green-tint) text-(color:--pm-status-success) border-(--pm-green-border)',
      negative: 'bg-(--pm-red-tint) text-(color:--pm-status-error) border-(--pm-red-border)',
      neutral: 'bg-(--pm-gray-tint) text-(color:--pm-text-subtle) border-(--pm-gray-border)',
    };
    
    return styles[sentiment as keyof typeof styles] || styles.neutral;
  };

  return (
    <div className="space-y-1">
      {displayNews.map((item) => (
        <a
          key={item.id}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block p-4 rounded-lg hover:bg-(--pm-legacy-hover) transition-all duration-200 group"
        >
          <div className="flex items-start gap-3">
            <div className="mt-1">
              {getSentimentIcon(item.sentiment)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className={`px-2 py-0.5 text-xs font-medium rounded border ${getSentimentBadge(item.sentiment)}`}>
                  {item.symbol}
                </span>
                <span className="text-xs text-(color:--pm-text-tertiary)">
                  {item.source}
                </span>
                <span className="text-xs text-(color:--pm-text-quiet)">•</span>
                <span className="text-xs text-(color:--pm-text-tertiary)">
                  {formatDate(item.published_at, 'relative')}
                </span>
              </div>
              <h4 className="text-sm font-medium text-(color:--pm-text-emphasis) group-hover:text-(color:--pm-ui-blue) transition-colors line-clamp-2">
                {item.title}
              </h4>
              {item.summary && (
                <p className="text-xs text-(color:--pm-text-tertiary) mt-1 line-clamp-2">
                  {item.summary}
                </p>
              )}
            </div>
            <ExternalLink className="w-4 h-4 text-(color:--pm-text-quiet) group-hover:text-(color:--pm-text-subtle) transition-colors flex-shrink-0 mt-1" />
          </div>
        </a>
      ))}
      
      {displayNews.length === 0 && (
        <div className="py-8 text-center text-(color:--pm-text-tertiary)">
          ニュースがありません
        </div>
      )}
    </div>
  );
};
