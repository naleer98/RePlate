import React from 'react';
import { AlertCircle, CheckCircle2, Inbox, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-[#E3E9E2] bg-white p-4 animate-pulse">
      <div className="h-44 rounded-xl bg-[#EAF4E5]/70 mb-4" />
      <div className="h-5 w-2/3 rounded bg-[#E3E9E2] mb-2" />
      <div className="h-4 w-1/2 rounded bg-[#E3E9E2] mb-4" />
      <div className="h-10 w-full rounded-xl bg-[#EAF4E5]" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ElementType;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#E3E9E2] bg-white p-8 text-center flex flex-col items-center">
      <div className="w-12 h-12 rounded-2xl bg-[#EAF4E5] text-[#205B32] flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[#172B22]">{title}</h3>
      {description && <p className="text-sm text-[#66736A] max-w-md mt-1">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold text-[#991B1B]">{title}</h3>
          <p className="text-sm text-[#B91C1C] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function SuccessBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div
      role="status"
      className="rounded-xl border border-[#C9DEC0] bg-[#EAF4E5] px-4 py-3 flex items-center justify-between gap-3 text-sm text-[#16803D]"
    >
      <div className="flex items-center gap-2.5">
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="font-medium">{message}</span>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="text-xs underline font-semibold">
          Dismiss
        </button>
      )}
    </div>
  );
}
