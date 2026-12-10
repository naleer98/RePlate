import React, { Component, Suspense, lazy, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '@/contexts/AppContext';
import { Layout } from '@/components/Layout';
import { SplashScreen, SPLASH_SESSION_KEY } from '@/components/SplashScreen';
import { VoiceAssistant } from '@/components/VoiceAssistant';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { ErrorState, SkeletonCard } from '@/components/ui/FeedbackStates';

const HomePage = lazy(() => import('@/pages/public/HomePage').then((m) => ({ default: m.HomePage })));
const FindFoodPage = lazy(() => import('@/pages/public/FindFoodPage').then((m) => ({ default: m.FindFoodPage })));
const FoodDetailsPage = lazy(() => import('@/pages/public/FoodDetailsPage').then((m) => ({ default: m.FoodDetailsPage })));
const ImpactPage = lazy(() => import('@/pages/public/ImpactPage').then((m) => ({ default: m.ImpactPage })));
const AboutPage = lazy(() => import('@/pages/public/PublicInfoPages').then((m) => ({ default: m.AboutPage })));
const HowItWorksPage = lazy(() => import('@/pages/public/PublicInfoPages').then((m) => ({ default: m.HowItWorksPage })));
const BecomeVolunteerPage = lazy(() => import('@/pages/public/PublicInfoPages').then((m) => ({ default: m.BecomeVolunteerPage })));
const SafetyGuidelinesPage = lazy(() => import('@/pages/public/PublicInfoPages').then((m) => ({ default: m.SafetyGuidelinesPage })));
const LegalAndContactPage = lazy(() => import('@/pages/public/PublicInfoPages').then((m) => ({ default: m.LegalAndContactPage })));
const GlobalSearchPage = lazy(() => import('@/pages/public/PublicInfoPages').then((m) => ({ default: m.GlobalSearchPage })));

const LoginPage = lazy(() => import('@/pages/auth/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('@/pages/auth/AuthPages').then((m) => ({ default: m.RegisterPage })));
const ResetPasswordPage = lazy(() => import('@/pages/auth/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));

const DonorDashboard = lazy(() => import('@/pages/donor/DonorDashboard').then((m) => ({ default: m.DonorDashboard })));
const CreateDonationPage = lazy(() => import('@/pages/donor/CreateDonationPage').then((m) => ({ default: m.CreateDonationPage })));
const ReceiverDashboard = lazy(() => import('@/pages/receiver/ReceiverDashboard').then((m) => ({ default: m.ReceiverDashboard })));
const VolunteerDashboard = lazy(() => import('@/pages/volunteer/VolunteerDashboard').then((m) => ({ default: m.VolunteerDashboard })));
const AdminDashboard = lazy(() => import('@/pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));

const NotificationsPage = lazy(() => import('@/pages/shared/SharedPages').then((m) => ({ default: m.NotificationsPage })));
const ProfilePage = lazy(() => import('@/pages/shared/SharedPages').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('@/pages/shared/SharedPages').then((m) => ({ default: m.SettingsPage })));

class ErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-xl mx-auto p-8">
          <ErrorState
            title="Something went wrong"
            message="An unexpected UI error occurred. Please reload the page."
            onRetry={() => window.location.reload()}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

function PageFallback() {
  return (
    <div className="max-w-5xl mx-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}

export function App() {
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });

  return (
    <AppProvider>
      <BrowserRouter>
        {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
        <ErrorBoundary>
          <Layout>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/find-food" element={<FindFoodPage />} />
                <Route path="/available-food" element={<FindFoodPage />} />
                <Route path="/food/:id" element={<FoodDetailsPage />} />
                <Route path="/impact" element={<ImpactPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/volunteer" element={<BecomeVolunteerPage />} />
                <Route path="/safety-guidelines" element={<SafetyGuidelinesPage />} />
                <Route path="/faq" element={<LegalAndContactPage mode="faq" />} />
                <Route path="/help" element={<LegalAndContactPage mode="help" />} />
                <Route path="/contact" element={<LegalAndContactPage mode="contact" />} />
                <Route path="/privacy" element={<LegalAndContactPage mode="privacy" />} />
                <Route path="/terms" element={<LegalAndContactPage mode="terms" />} />
                <Route path="/search" element={<GlobalSearchPage />} />

                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                <Route
                  path="/donor"
                  element={
                    <ProtectedRoute allowedRoles={['donor', 'admin']}>
                      <DonorDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/donor/create"
                  element={
                    <ProtectedRoute allowedRoles={['donor', 'admin']}>
                      <CreateDonationPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/receiver"
                  element={
                    <ProtectedRoute allowedRoles={['receiver', 'admin']}>
                      <ReceiverDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/volunteer/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['volunteer', 'admin']}>
                      <VolunteerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/settings" element={<SettingsPage />} />

                <Route path="*" element={<HomePage />} />
              </Routes>
            </Suspense>
          </Layout>
          <VoiceAssistant />
        </ErrorBoundary>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
