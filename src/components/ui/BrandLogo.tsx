import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-10 w-10',
  md: 'h-12 w-12',
  lg: 'h-24 w-24',
  xl: 'h-44 w-44 sm:h-52 sm:w-52',
};

/**
 * Displays the original uploaded RePlate logo untouched (preserving original design,
 * icon, typography, colours, proportions, and tagline).
 */
export function BrandLogo({ size = 'md', className = '' }: BrandLogoProps) {
  return (
    <img
      src="/replate-logo.jpg"
      alt="RePlate — Less Waste. Less Hunger."
      className={`object-contain rounded-xl select-none ${sizeClasses[size]} ${className}`}
      draggable={false}
    />
  );
}
