import React from 'react';
import { Star } from 'lucide-react';
import { useTranslation } from '../utils/i18n';

interface StarRatingDisplayProps {
  rating: number;
  count?: number;
  size?: number;
  showNumeric?: boolean;
  showCount?: boolean;
  emptyLabel?: string;
  className?: string;
}

export const StarRatingDisplay: React.FC<StarRatingDisplayProps> = ({
  rating,
  count,
  size = 12,
  showNumeric = true,
  showCount = true,
  emptyLabel,
  className = ''
}) => {
  const { lang } = useTranslation();
  const hasCount = count === undefined ? rating > 0 : count > 0;
  const clamped = Math.max(0, Math.min(5, rating || 0));

  if (count === 0) {
    return (
      <span className={`inline-flex items-center gap-1 text-[11px] font-medium text-[#8A767E] ${className}`}>
        <span className="inline-flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Star key={i} size={size} className="text-[#D9C7BE]" />
          ))}
        </span>
        <span>{emptyLabel || (lang === 'fr' ? 'Aucun avis' : 'No ratings')}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums ${className}`}
      aria-label={`${clamped.toFixed(1)} out of 5 stars${count !== undefined ? ` (${count})` : ''}`}
    >
      <span className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const fillRatio = Math.max(0, Math.min(1, clamped - (starIndex - 1)));
          if (fillRatio >= 0.75) {
            return (
              <Star
                key={starIndex}
                size={size}
                className="fill-amber-400 text-amber-500 shrink-0"
              />
            );
          }
          if (fillRatio >= 0.25) {
            return (
              <span key={starIndex} className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
                <Star size={size} className="text-[#D9C7BE]" />
                <span className="absolute inset-0 overflow-hidden" style={{ width: '50%' }}>
                  <Star size={size} className="fill-amber-400 text-amber-500" />
                </span>
              </span>
            );
          }
          return (
            <Star
              key={starIndex}
              size={size}
              className="text-[#D9C7BE] shrink-0"
            />
          );
        })}
      </span>
      {hasCount && showNumeric && (
        <span className="text-[11px] font-bold text-[#2D151E]">
          {clamped.toFixed(1)}
        </span>
      )}
      {count !== undefined && showCount && (
        <span className="text-[11px] font-semibold text-[#8A767E]">
          ({count})
        </span>
      )}
    </span>
  );
};
