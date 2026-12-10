import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, CheckCircle2, HeartHandshake, Shield, Truck, Utensils, Volume2 } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { ApiError, apiFetch } from '@/lib/api';
import { firebaseWebConfigError, googlePopupErrorMessage, signInWithGoogleFirebase, type GoogleRegistration } from '@/lib/firebase';
import { SRI_LANKA_CITIES } from '@shared/constants';
import { setAppLanguage } from '@/i18n';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input, Select } from '@/components/ui/FormControls';
import { LanguageSelector } from '@/components/ui/LanguageSelector';
import { Modal } from '@/components/ui/Modal';
import { BrandLogo } from '@/components/ui/BrandLogo';
import type { LanguageCode, UserRole } from '@shared/types';

function roleHome(role: UserRole): string {
  if (role === 'donor') return '/donor';
  if (role === 'receiver') return '/receiver';
  if (role === 'volunteer') return '/volunteer/dashboard';
  return '/admin';
}

function useGoogleSignIn() {
  const { loginWithGoogle, setGoogleRegistration, systemStatus, initError, authLoading } = useApp();
  const navigate = useNavigate();
  const [googleLoading, setGoogleLoading] = useState(false);

  const continueWithGoogle = async (options: {
    setError: (message: string | null) => void;
    email?: string;
    password?: string;
    onLinkRequired?: (email: string) => void;
    onRegistration?: (identity: GoogleRegistration) => void;
  }) => {
    if (firebaseWebConfigError || !systemStatus.firebaseConfigured) {
      options.setError(firebaseWebConfigError || systemStatus.firebaseAuthError ||
        (initError ? 'RePlate could not check Google Sign-In availability. Reload and try again.' :
          'Google Sign-In requires Firebase Admin credentials on the RePlate server.'));
      return;
    }
    setGoogleLoading(true);
    options.setError(null);
    try {
      const identity = await signInWithGoogleFirebase();
      const password = identity.email.toLowerCase() === options.email?.trim().toLowerCase() ? options.password || undefined : undefined;
      try {
        const user = await loginWithGoogle(identity.idToken, password);
        navigate(roleHome(user.role));
      } catch (error) {
        if (error instanceof ApiError && error.code === 'REGISTRATION_REQUIRED') {
          setGoogleRegistration(identity);
          if (options.onRegistration) options.onRegistration(identity);
          else navigate('/register');
          return;
        }
        if (error instanceof ApiError && error.code === 'LINK_PASSWORD_REQUIRED') {
          options.onLinkRequired?.(identity.email);
          if (!options.onLinkRequired) {
            options.setError('This Google email matches a RePlate account. Go to Login, enter your RePlate email and password, then choose Continue with Google.');
            return;
          }
        }
        throw error;
      }
    } catch (error) {
      options.setError(error instanceof ApiError ? error.message : googlePopupErrorMessage(error));
    } finally {
      setGoogleLoading(false);
    }
  };

  return { continueWithGoogle, googleLoading, authLoading };
}

interface DemoAccountSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  organizationName?: string;
  city: string;
}

export function LoginPage() {
  const { t } = useTranslation();
  const { login, demoLogin, setGoogleRegistration, setVoiceOpen } = useApp();
  const { continueWithGoogle, googleLoading, authLoading } = useGoogleSignIn();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountSummary[]>([]);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  useEffect(() => {
    apiFetch<{ demoModeEnabled: boolean; accounts: DemoAccountSummary[] }>('/api/auth/demo-accounts', {
      skipAuth: true,
    })
      .then((res) => {
        if (res.demoModeEnabled) setDemoAccounts(res.accounts);
      })
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await login(email, password);
      navigate(roleHome(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSignIn = async (userId: string) => {
    setLoading(true);
    setError(null);
    try {
      const user = await demoLogin(userId);
      navigate(roleHome(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    setForgotMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
        skipAuth: true,
      });
      setForgotMsg(res.message);
    } catch (err) {
      setForgotMsg(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className={`lg:col-span-6 ${demoAccounts.length ? '' : 'lg:col-start-4'} rounded-3xl bg-white border border-[#E3E9E2] p-6 sm:p-8 space-y-6`}>
        <div className="flex items-center gap-3">
          <BrandLogo size="sm" />
          <div>
            <h1 className="page-title text-[#172B22]">{t('auth.loginTitle')}</h1>
            <p className="text-xs text-[#66736A]">{t('brand.tagline')}</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label={t('auth.email')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
          <Input
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => { setForgotEmail(email); setForgotMsg(null); setForgotOpen(true); }}
              className="text-[#205B32] font-medium hover:underline cursor-pointer"
            >
              {t('auth.forgotPassword')}
            </button>
            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              className="inline-flex items-center gap-1 text-[#B45309] font-medium hover:underline cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" /> Voice Help
            </button>
          </div>

          <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} disabled={googleLoading}>
            {t('nav.login')}
          </Button>
        </form>

        <Button variant="outline" size="md" className="w-full" loading={googleLoading} disabled={loading || authLoading}
          onClick={() => continueWithGoogle({ email, password, setError, onLinkRequired: setEmail })}>
          {t('auth.googleSignIn')}
        </Button>

        <p className="text-center text-sm text-[#66736A]">
          {t('auth.noAccount')}{' '}
          <Link to="/register" onClick={() => setGoogleRegistration(null)} className="font-semibold text-[#205B32] hover:underline">
            {t('nav.getStarted')}
          </Link>
        </p>
      </div>

      {/* Competition Demo Accounts */}
      {demoAccounts.length > 0 && <div className="lg:col-span-6 rounded-3xl bg-white border border-[#E3E9E2] p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#205B32]">{t('auth.demoAccountsTitle')}</h2>
          <span className="text-xs font-semibold bg-[#FFF8EC] border border-[#F5A623]/40 text-[#B45309] px-2.5 py-0.5 rounded-full">
            Demo
          </span>
        </div>
        <p className="text-xs text-[#66736A]">
          Select any verified demonstration role to explore live donor, receiver, volunteer, and administrator workflows.
        </p>

        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {demoAccounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => handleDemoSignIn(acc.id)}
              disabled={loading || googleLoading}
              className="w-full text-left rounded-2xl border border-[#E3E9E2] bg-[#FFF8EC]/60 hover:bg-[#EAF4E5] px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#172B22] truncate">
                  {acc.organizationName || acc.fullName}
                </p>
                <p className="text-xs text-[#66736A] truncate">
                  {acc.email} · {acc.city}
                </p>
              </div>
              <span className="shrink-0 text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-white border border-[#E3E9E2] text-[#205B32]">
                {acc.role}
              </span>
            </button>
          ))}
        </div>
      </div>}

      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Reset Password">
        <form onSubmit={handleForgot} className="space-y-4">
          <Input
            label={t('auth.email')}
            type="email"
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            required
          />
          {forgotMsg && <p role="status" className="text-xs text-[#205B32] bg-[#EAF4E5] p-3 rounded-xl">{forgotMsg}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setForgotOpen(false)}>Close</Button>
            <Button type="submit" variant="primary" loading={forgotLoading}>Send Reset Link</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmation) {
      setMessage('The passwords must match.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const result = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
        skipAuth: true,
      });
      setComplete(true);
      setPassword('');
      setConfirmation('');
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update your password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-10">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-6 sm:p-8 space-y-5">
        <BrandLogo size="sm" />
        <h1 className="page-title text-[#172B22]">Reset Password</h1>
        {token && !complete && (
          <form onSubmit={submit} className="space-y-4">
            <Input label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} />
            <Input label="Confirm new password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
            <Button type="submit" variant="primary" className="w-full" loading={loading}>Update Password</Button>
          </form>
        )}
        {(message || !token) && <p role="status" className="text-sm">{message || 'Open the reset link from your email or request a new one from the login page.'}</p>}
        <Link to="/login" className="inline-block text-sm font-semibold text-[#205B32] hover:underline">{t('nav.login')}</Link>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const { register, googleRegistration, setGoogleRegistration, setVoiceOpen } = useApp();
  const { continueWithGoogle, googleLoading, authLoading } = useGoogleSignIn();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialRole = (searchParams.get('role') as 'donor' | 'receiver' | 'volunteer') || 'donor';
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const [role, setRole] = useState<'donor' | 'receiver' | 'volunteer'>(
    ['donor', 'receiver', 'volunteer'].includes(initialRole) ? initialRole : 'donor'
  );
  const [fullName, setFullName] = useState(googleRegistration?.displayName?.slice(0, 120) || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgCategory, setOrgCategory] = useState(initialRole === 'receiver' ? 'Charitable Organization' : 'Restaurant');
  const [city, setCity] = useState('Colombo');
  const [generalArea, setGeneralArea] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [consent, setConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (googleLoading) return;
    if (!consent) {
      setError('Please accept the privacy policy and food safety guidelines.');
      return;
    }
    const cityObj = SRI_LANKA_CITIES.find((c) => c.city === city) || SRI_LANKA_CITIES[0];
    setLoading(true);
    setError(null);
    try {
      const user = await register({
        fullName,
        ...(googleRegistration ? { idToken: googleRegistration.idToken } : { email, password }),
        phone: phone.trim() || undefined,
        role,
        preferredLanguage: (i18n.language as LanguageCode) || 'en',
        organizationName: orgName || undefined,
        organizationCategory: orgName ? orgCategory : undefined,
        location: {
          city: cityObj.city,
          district: cityObj.district,
          generalArea: generalArea || cityObj.city,
          exactAddress: exactAddress || undefined,
          lat: cityObj.lat,
          lng: cityObj.lng,
        },
        consentAccepted: true,
      });
      navigate(roleHome(user.role));
    } catch (err) {
      if (googleRegistration && err instanceof ApiError && err.status === 401) {
        setGoogleRegistration(null);
        setStep(3);
      }
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="page-title text-[#172B22]">{t('auth.registerTitle')}</h1>
            <p className="text-xs text-[#66736A] mt-1">Onboarding Step {step} of 4</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setVoiceOpen(true)} leftIcon={<Volume2 className="w-4 h-4" />}>
            Voice Guide
          </Button>
        </div>

        {/* Step Progress */}
        <div className="grid grid-cols-4 gap-2" aria-hidden="true">
          {[1, 2, 3, 4].map((s) => (
            <div key={s} className={`h-2 rounded-full ${s <= step ? 'bg-[#205B32]' : 'bg-[#E3E9E2]'}`} />
          ))}
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        {googleRegistration ? (
          <div className="rounded-xl border border-[#E3E9E2] p-3 text-sm text-[#205B32] space-y-2">
            <p className="break-words">Continue registration as {googleRegistration.email}.</p>
            <Button variant="outline" size="sm" disabled={loading} onClick={() => {
              setGoogleRegistration(null);
              setError(null);
              if (step === 4) setStep(3);
            }}>
              Use email and password
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="md" className="w-full" loading={googleLoading} disabled={loading || authLoading}
            onClick={() => continueWithGoogle({
              setError,
              onRegistration: (identity) => setFullName((current) => current || identity.displayName?.slice(0, 120) || ''),
            })}>
            {t('auth.googleSignIn')}
          </Button>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-[#205B32]">Step 1: Choose Your Preferred Language</h2>
            <p className="text-sm text-[#66736A]">RePlate works seamlessly in English, Tamil, and Sinhala.</p>
            <LanguageSelector compact onLanguageChanged={(l) => setAppLanguage(l)} />
            <div className="flex justify-end pt-3">
              <Button variant="primary" onClick={() => setStep(2)} rightIcon={<ArrowRight className="w-4 h-4" />}>
                {t('common.next')}
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[#205B32]">Step 2: Select Your Role</h2>
            <div className="grid grid-cols-1 gap-3">
              {[
                { id: 'donor' as const, title: t('roles.donor'), desc: t('roles.donorDesc'), Icon: Utensils },
                { id: 'receiver' as const, title: t('roles.receiver'), desc: t('roles.receiverDesc'), Icon: HeartHandshake },
                { id: 'volunteer' as const, title: t('roles.volunteer'), desc: t('roles.volunteerDesc'), Icon: Truck },
              ].map((item) => {
                const active = role === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (role !== item.id) {
                        setRole(item.id);
                        setOrgCategory(item.id === 'receiver' ? 'Charitable Organization' : 'Restaurant');
                      }
                    }}
                    className={`text-left rounded-2xl border p-4 flex items-start gap-3.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#205B32] bg-[#EAF4E5]'
                        : 'border-[#E3E9E2] bg-white hover:bg-[#FFF8EC]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-white border border-[#E3E9E2] flex items-center justify-center text-[#205B32] shrink-0">
                      <item.Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-sm text-[#172B22]">{item.title}</p>
                      <p className="text-xs text-[#66736A] mt-0.5">{item.desc}</p>
                    </div>
                    {active && <CheckCircle2 className="w-5 h-5 text-[#205B32] shrink-0" />}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#66736A] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> Administrator accounts cannot be self-registered.
            </p>
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)} leftIcon={<ArrowLeft className="w-4 h-4" />}>
                {t('common.back')}
              </Button>
              <Button variant="primary" onClick={() => setStep(3)} rightIcon={<ArrowRight className="w-4 h-4" />}>
                {t('common.next')}
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            if (fullName.trim().length < 2 || (phone.trim() && phone.trim().length < 7)) {
              setError('Enter your full name and check the phone number.');
              return;
            }
            setError(null);
            setStep(4);
          }}>
            <h2 className="text-lg font-bold text-[#205B32]">Step 3: Create Your Account</h2>
            <Input label={t('auth.fullName')} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" minLength={2} maxLength={120} required />
            <Input label={t('auth.email')} type="email" value={googleRegistration?.email || email} readOnly={Boolean(googleRegistration)} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} required />
            {!googleRegistration && <Input
              label={t('auth.password')}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint="Minimum 8 characters"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
            />}
            <Input label={t('auth.phone')} type="tel" autoComplete="tel" maxLength={25} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+94 77 ..." />
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(2)} leftIcon={<ArrowLeft className="w-4 h-4" />}>
                {t('common.back')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                {t('common.next')}
              </Button>
            </div>
          </form>
        )}

        {step === 4 && (
          <form onSubmit={handleComplete} className="space-y-4">
            <h2 className="text-lg font-bold text-[#205B32]">Step 4: Location & Profile Details</h2>
            {role !== 'volunteer' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label={t('auth.orgName')}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder={role === 'donor' ? 'Restaurant / Bakery / Household' : 'Charity / Care Home'}
                />
                <Select
                  label={t('auth.orgCategory')}
                  value={orgCategory}
                  onChange={(e) => setOrgCategory(e.target.value)}
                  options={
                    role === 'donor'
                      ? [
                          { value: 'Restaurant', label: 'Restaurant' },
                          { value: 'Hotel', label: 'Hotel' },
                          { value: 'Bakery', label: 'Bakery' },
                          { value: 'Supermarket', label: 'Supermarket' },
                          { value: 'Household', label: 'Household' },
                        ]
                      : [
                          { value: 'Charitable Organization', label: 'Charitable Organization' },
                          { value: 'Community Centre', label: 'Community Centre' },
                          { value: 'Elderly Home', label: 'Elderly Home' },
                          { value: "Children's Home", label: "Children's Home" },
                          { value: 'Individual', label: 'Eligible Individual' },
                        ]
                  }
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label={t('auth.city')}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                options={SRI_LANKA_CITIES.map((c) => ({ value: c.city, label: c.city }))}
              />
              <Input
                label={t('auth.generalArea')}
                value={generalArea}
                onChange={(e) => setGeneralArea(e.target.value)}
                placeholder="e.g. Kollupitiya, Nallur, Peradeniya"
                required
              />
            </div>

            <Input
              label={t('auth.exactAddress')}
              value={exactAddress}
              onChange={(e) => setExactAddress(e.target.value)}
              placeholder="Kept private to verified collection participants"
            />

            <Checkbox label={t('auth.consent')} checked={consent} onChange={(e) => setConsent(e.target.checked)} />

            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(3)} leftIcon={<ArrowLeft className="w-4 h-4" />}>
                {t('common.back')}
              </Button>
              <Button type="submit" variant="primary" loading={loading} disabled={googleLoading}>
                Complete Registration
              </Button>
            </div>
          </form>
        )}

        <p className="text-center text-sm text-[#66736A] pt-2 border-t border-[#E3E9E2]">
          {t('auth.hasAccount')}{' '}
          <Link to="/login" onClick={() => setGoogleRegistration(null)} className="font-semibold text-[#205B32] hover:underline">
            {t('nav.login')}
          </Link>
        </p>
      </div>
    </div>
  );
}
