import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Truck,
  PackageCheck,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

const statusStyles: Record<string, { bg: string; text: string; border: string; Icon: React.ElementType }> = {
  active: { bg: 'bg-[#EAF4E5]', text: 'text-[#16803D]', border: 'border-[#C9DEC0]', Icon: CheckCircle2 },
  verified: { bg: 'bg-[#EAF4E5]', text: 'text-[#16803D]', border: 'border-[#C9DEC0]', Icon: CheckCircle2 },
  approved: { bg: 'bg-[#EAF4E5]', text: 'text-[#16803D]', border: 'border-[#C9DEC0]', Icon: CheckCircle2 },
  completed: { bg: 'bg-[#205B32]/10', text: 'text-[#205B32]', border: 'border-[#205B32]/25', Icon: PackageCheck },
  fulfilled: { bg: 'bg-[#205B32]/10', text: 'text-[#205B32]', border: 'border-[#205B32]/25', Icon: PackageCheck },
  receipt_confirmed: { bg: 'bg-[#205B32]/10', text: 'text-[#205B32]', border: 'border-[#205B32]/25', Icon: PackageCheck },
  delivered: { bg: 'bg-[#EAF4E5]', text: 'text-[#16803D]', border: 'border-[#C9DEC0]', Icon: PackageCheck },
  partially_allocated: { bg: 'bg-[#FFF8EC]', text: 'text-[#B45309]', border: 'border-[#F5A623]/40', Icon: Clock },
  fully_allocated: { bg: 'bg-[#EAF4E5]', text: 'text-[#205B32]', border: 'border-[#C9DEC0]', Icon: Sparkles },
  pending: { bg: 'bg-[#FFF8EC]', text: 'text-[#B45309]', border: 'border-[#F5A623]/40', Icon: Clock },
  assigned: { bg: 'bg-[#FFF8EC]', text: 'text-[#B45309]', border: 'border-[#F5A623]/40', Icon: Truck },
  accepted: { bg: 'bg-[#EAF4E5]', text: 'text-[#205B32]', border: 'border-[#C9DEC0]', Icon: Truck },
  travelling_to_pickup: { bg: 'bg-[#EAF4E5]', text: 'text-[#205B32]', border: 'border-[#C9DEC0]', Icon: Truck },
  collected: { bg: 'bg-[#EAF4E5]', text: 'text-[#205B32]', border: 'border-[#C9DEC0]', Icon: Truck },
  in_transit: { bg: 'bg-[#EAF4E5]', text: 'text-[#205B32]', border: 'border-[#C9DEC0]', Icon: Truck },
  expired: { bg: 'bg-[#F3F4F6]', text: 'text-[#4B5563]', border: 'border-[#D1D5DB]', Icon: Clock },
  withdrawn: { bg: 'bg-[#F3F4F6]', text: 'text-[#4B5563]', border: 'border-[#D1D5DB]', Icon: XCircle },
  cancelled: { bg: 'bg-[#FEF2F2]', text: 'text-[#DC2626]', border: 'border-[#FECACA]', Icon: XCircle },
  rejected: { bg: 'bg-[#FEF2F2]', text: 'text-[#DC2626]', border: 'border-[#FECACA]', Icon: XCircle },
  suspended: { bg: 'bg-[#FEF2F2]', text: 'text-[#DC2626]', border: 'border-[#FECACA]', Icon: ShieldAlert },
  flagged: { bg: 'bg-[#FEF2F2]', text: 'text-[#DC2626]', border: 'border-[#FECACA]', Icon: AlertTriangle },
  issue_reported: { bg: 'bg-[#FEF2F2]', text: 'text-[#DC2626]', border: 'border-[#FECACA]', Icon: AlertTriangle },
};

export function StatusBadge({ status, className = '' }: StatusBadgeProps) {
  const { t } = useTranslation();
  const cfg = statusStyles[status] || {
    bg: 'bg-[#F3F4F6]',
    text: 'text-[#172B22]',
    border: 'border-[#E3E9E2]',
    Icon: Clock,
  };
  const Icon = cfg.Icon;
  const translated = t(`statuses.${status}`, { defaultValue: status.replace(/_/g, ' ') });

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cfg.bg} ${cfg.text} ${cfg.border} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{translated}</span>
    </span>
  );
}
