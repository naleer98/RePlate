import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useApp } from '@/contexts/AppContext';
import { getStoredToken } from '@/lib/api';
import type { UserRole } from '@shared/types';
import { ErrorState, SkeletonCard } from '@/components/ui/FeedbackStates';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, authLoading, initError, retryInit } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <SkeletonCard />
      </div>
    );
  }

  if (!user) {
    if (initError && getStoredToken()) {
      return (
        <div className="max-w-4xl mx-auto px-4 py-12">
          <ErrorState title="Could not restore your session" message={initError} onRetry={retryInit} />
        </div>
      );
    }
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-2xl bg-white border border-[#FECACA] p-8 space-y-2">
          <h1 className="text-xl font-bold text-[#DC2626]">Unauthorized Access</h1>
          <p className="text-sm text-[#66736A]">
            Your account role ({user.role}) does not have permission to open this page.
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
