import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-forest text-white hover:bg-[#194827] active:bg-[#143B20] border border-[#194827] shadow-sm',
  secondary:
    'bg-[#EAF4E5] text-[#205B32] hover:bg-[#DCECD4] active:bg-[#CEE3C3] border border-[#C9DEC0]',
  accent:
    'bg-[#F5A623] text-[#172B22] font-semibold hover:bg-[#E59714] active:bg-[#D1880E] border border-transparent shadow-sm',
  outline:
    'bg-surface text-ink hover:bg-[#F5F8F2] active:bg-tint-green border border-[#CDD8CC]',
  ghost:
    'bg-transparent text-[#172B22] hover:bg-[#EAF4E5]/70 active:bg-[#EAF4E5] border border-transparent',
  danger:
    'bg-[#DC2626] text-white hover:bg-[#B91C1C] active:bg-[#991B1B] border border-transparent',
};

const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-[38px] px-3 py-1.5 text-sm rounded-lg gap-1.5',
  md: 'min-h-[44px] px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'min-h-[48px] px-6 py-3 text-base rounded-xl gap-2.5',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      className = '',
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`inline-flex max-w-full items-center justify-center text-center font-semibold leading-[1.55] transition-colors duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed [&>svg]:shrink-0 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
        {...props}
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" /> : leftIcon}
        <span className="min-w-0 break-words">{children}</span>
        {!loading && rightIcon}
      </button>
    );
  }
);
Button.displayName = 'Button';

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: 'outline' | 'ghost' | 'primary' | 'secondary';
  size?: 'sm' | 'md';
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, variant = 'outline', size = 'md', className = '', children, ...props }, ref) => {
    const sizeCls = size === 'sm' ? 'size-10 rounded-lg' : 'size-11 rounded-xl';
    const varCls =
      variant === 'primary'
        ? 'bg-[#205B32] text-white hover:bg-[#194827]'
        : variant === 'secondary'
          ? 'bg-[#EAF4E5] text-[#205B32] hover:bg-[#DCECD4]'
          : variant === 'ghost'
            ? 'bg-transparent text-[#172B22] hover:bg-[#EAF4E5]'
            : 'bg-white text-[#172B22] border border-[#E3E9E2] hover:bg-[#FFF8EC]';

    return (
      <button
        ref={ref}
        type="button"
        aria-label={label}
        title={label}
        className={`inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeCls} ${varCls} ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  }
);
IconButton.displayName = 'IconButton';
