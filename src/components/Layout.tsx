import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  ChevronDown,
  Menu,
  X,
  Search,
  LogOut,
  WifiOff,
  LayoutDashboard,
  Package,
  HandHeart,
  Shield,
  Truck,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { LanguageSelector } from '@/components/ui/LanguageSelector';
import { Button } from '@/components/ui/Button';
import { useApp } from '@/contexts/AppContext';
import { apiFetch } from '@/lib/api';
import type { UserRole } from '@shared/types';

const roleBadges = {
  donor: { icon: Package, colors: 'border-[#C9DEC0] bg-tint-green text-forest' },
  receiver: { icon: HandHeart, colors: 'border-blue-200 bg-blue-50 text-blue-800' },
  admin: { icon: Shield, colors: 'border-amber-300 bg-amber-100 text-amber-900' },
  volunteer: { icon: Truck, colors: 'border-violet-200 bg-violet-50 text-violet-800' },
} satisfies Record<UserRole, { icon: typeof Package; colors: string }>;

function NavbarRoleBadge({ role }: { role: UserRole }) {
  const { t } = useTranslation();
  const { icon: Icon, colors } = roleBadges[role];

  return (
    <span className={`inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${colors}`}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 [overflow-wrap:anywhere]">{t(`nav.roles.${role}`)}</span>
    </span>
  );
}

type NavbarPanel = 'more' | 'menu' | 'search';

const iconButtonClass =
  'relative inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-border-soft bg-white text-forest hover:bg-tint-green aria-expanded:bg-tint-green';

const primaryLinkClass =
  'inline-flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-semibold text-ink hover:bg-tint-green aria-[current=page]:bg-tint-green aria-[current=page]:text-forest';

const panelLinkClass =
  'flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-ink hover:bg-tint-green aria-[current=page]:bg-tint-green aria-[current=page]:text-forest [overflow-wrap:anywhere]';

const dashboardClass =
  'inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#194827] bg-forest px-3 py-1.5 text-center text-sm font-semibold text-white shadow-sm hover:bg-[#194827] [overflow-wrap:anywhere]';

export function Layout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user, logout, isOnline, unreadNotifications, systemStatus } = useApp();
  const [openPanel, setOpenPanel] = useState<NavbarPanel | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const panelId = useId();
  const activeTrigger = useRef<HTMLButtonElement | null>(null);
  const searchInput = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!openPanel) return;
    if (openPanel === 'search') searchInput.current?.focus();

    const trigger = activeTrigger.current;
    const panel = document.getElementById(`${panelId}-${openPanel}`);
    const dismissOutside = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && !trigger?.contains(target) && !panel?.contains(target)) {
        setOpenPanel(null);
      }
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setOpenPanel(null);
      trigger?.focus();
    };

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [openPanel, panelId]);

  const togglePanel = (panel: NavbarPanel, trigger: HTMLButtonElement) => {
    activeTrigger.current = trigger;
    setOpenPanel((current) => current === panel ? null : panel);
  };

  const closePanel = () => {
    if (!openPanel) return;
    setOpenPanel(null);
    activeTrigger.current?.focus();
  };

  const dashboardPath = user
    ? user.role === 'donor'
      ? '/donor'
      : user.role === 'receiver'
        ? '/receiver'
        : user.role === 'volunteer'
          ? '/volunteer/dashboard'
          : '/admin'
    : '/login';

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    navigate(`/search?q=${encodeURIComponent(searchTerm.trim())}`);
    closePanel();
  };

  const handleLogout = () => {
    logout();
    closePanel();
    navigate('/');
  };

  const handleLanguageSync = (lang: 'en' | 'ta' | 'si') => {
    if (user) {
      apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLanguage: lang }),
      }).catch(() => undefined);
    }
  };

  const primaryLinks = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/find-food', label: t('nav.findFood') },
    { to: user?.role === 'donor' ? '/donor/create' : '/register?role=donor', label: t('nav.donateFood') },
  ];

  const secondaryLinks = [
    { to: '/how-it-works', label: t('nav.howItWorks') },
    { to: '/impact', label: t('nav.ourImpact') },
    { to: '/about', label: t('nav.aboutUs') },
    { to: '/volunteer', label: t('nav.becomeVolunteer') },
    { to: '/safety-guidelines', label: t('footer.safetyGuidelines') },
    { to: '/help', label: t('nav.helpCentre') },
  ];

  const accountLinks = user ? (
    <>
      <NavLink to="/profile" onClick={closePanel} className={panelLinkClass}>{t('nav.profile')}</NavLink>
      <NavLink to="/settings" onClick={closePanel} className={panelLinkClass}>{t('nav.settings')}</NavLink>
      <button type="button" onClick={handleLogout} className={`${panelLinkClass} cursor-pointer`}>
        <LogOut className="size-4 shrink-0" aria-hidden="true" />
        {t('nav.logout')}
      </button>
    </>
  ) : (
    <>
      <Link to="/login" onClick={closePanel} className={panelLinkClass}>{t('nav.login')}</Link>
      <Link to="/register" onClick={closePanel} className={dashboardClass}>{t('nav.getStarted')}</Link>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8EC] text-[#172B22]">
      {/* Offline safety warning banner */}
      {!isOnline && (
        <div
          role="alert"
          className="bg-[#B45309] text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('common.offlineBanner')}</span>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-border-soft bg-white/95 shadow-card backdrop-blur-sm">
        <div className="mx-auto flex min-h-[68px] max-w-[1640px] flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 sm:gap-x-3 sm:px-6">
          <Link
            to="/"
            onClick={closePanel}
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl focus-visible:outline-offset-2"
            aria-label={`${t('brand.name')} ? ${t('nav.home')}`}
          >
            <img
              src="/replate-logo.jpg"
              alt=""
              className="h-11 w-auto select-none rounded-lg object-contain sm:h-12"
              draggable={false}
            />
          </Link>

          <nav aria-label={t('nav.navigation')} className="hidden flex-1 items-center justify-center gap-0.5 xl:flex">
            {primaryLinks.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end} onClick={closePanel} className={primaryLinkClass}>
                {label}
              </NavLink>
            ))}
            <div className="relative">
              <button
                type="button"
                aria-expanded={openPanel === 'more'}
                aria-controls={`${panelId}-more`}
                onClick={(event) => togglePanel('more', event.currentTarget)}
                className={`${primaryLinkClass} gap-1.5 aria-expanded:bg-tint-green`}
              >
                {t('nav.more')}
                <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
              </button>
              <div
                id={`${panelId}-more`}
                hidden={openPanel !== 'more'}
                className="absolute start-0 top-full mt-2 max-h-[65dvh] w-60 overflow-y-auto overscroll-contain rounded-xl border border-border-soft bg-white p-1.5 shadow-raised"
              >
                {secondaryLinks.map(({ to, label }) => (
                  <NavLink key={to} to={to} onClick={closePanel} className={panelLinkClass}>{label}</NavLink>
                ))}
                {user && <div className="mt-1 border-t border-border-soft pt-1">{accountLinks}</div>}
              </div>
            </div>
          </nav>

          <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label={t('common.search')}
              aria-expanded={openPanel === 'search'}
              aria-controls={`${panelId}-search`}
              onClick={(event) => togglePanel('search', event.currentTarget)}
              className={iconButtonClass}
            >
              {openPanel === 'search' ? <X className="size-5" aria-hidden="true" /> : <Search className="size-5" aria-hidden="true" />}
            </button>
            <div
              id={`${panelId}-search`}
              hidden={openPanel !== 'search'}
              className="absolute inset-x-0 top-full border-y border-border-soft bg-white px-3 py-3 shadow-raised sm:px-6"
            >
              <form role="search" aria-label={t('common.search')} onSubmit={handleGlobalSearch} className="mx-auto flex max-w-2xl items-center gap-2">
                <input
                  ref={searchInput}
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={t('nav.searchPlaceholder')}
                  aria-label={t('nav.searchPlaceholder')}
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-border-soft bg-[#F5F8F2] px-3 text-ink focus:border-forest sm:text-sm"
                />
                <Button type="submit">{t('common.search')}</Button>
              </form>
            </div>

            <LanguageSelector onLanguageChanged={handleLanguageSync} />

            {user && (
              <Link
                to="/notifications"
                onClick={closePanel}
                aria-label={unreadNotifications > 0 ? t('nav.notificationsUnread', { count: unreadNotifications }) : t('nav.notifications')}
                className={iconButtonClass}
              >
                <Bell className="size-5" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span aria-hidden="true" className="absolute end-0.5 top-0.5 min-w-[16px] rounded-full bg-orange px-1 text-center text-[10px] font-bold text-ink">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                )}
              </Link>
            )}

            <div className="xl:hidden">
              <button
                type="button"
                aria-label={t('nav.menu')}
                aria-expanded={openPanel === 'menu'}
                aria-controls={`${panelId}-menu`}
                onClick={(event) => togglePanel('menu', event.currentTarget)}
                className={iconButtonClass}
              >
                {openPanel === 'menu' ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
              </button>
              <nav
                id={`${panelId}-menu`}
                hidden={openPanel !== 'menu'}
                aria-label={t('nav.navigation')}
                className="absolute inset-x-0 top-full max-h-[65dvh] overflow-y-auto overscroll-contain border-y border-border-soft bg-white px-3 py-3 shadow-raised sm:px-6"
              >
                <div className="mx-auto grid max-w-4xl grid-cols-2 gap-1 sm:grid-cols-3">
                  {[...primaryLinks, ...secondaryLinks].map(({ to, label }) => (
                    <NavLink key={to} to={to} end={to === '/'} onClick={closePanel} className={panelLinkClass}>{label}</NavLink>
                  ))}
                </div>
                <div className="mx-auto mt-2 grid max-w-4xl grid-cols-2 items-center gap-1 border-t border-border-soft pt-2 sm:grid-cols-3">
                  {accountLinks}
                </div>
              </nav>
            </div>
          </div>

          {user ? (
            <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 max-sm:basis-full max-sm:border-t max-sm:border-border-soft max-sm:pt-1">
              <NavbarRoleBadge role={user.role} />
              <Link to={dashboardPath} onClick={closePanel} className={dashboardClass}>
                <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
                {t('nav.dashboard')}
              </Link>
            </div>
          ) : (
            <div className="hidden items-center gap-2 xl:flex">
              <Link to="/login" onClick={closePanel} className={primaryLinkClass}>{t('nav.login')}</Link>
              <Link to="/register" onClick={closePanel} className={dashboardClass}>{t('nav.getStarted')}</Link>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E3E9E2] mt-12">
        <div className={`max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-2 gap-8 ${import.meta.env.VITE_CONTACT_EMAIL ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          <div>
            <div className="flex items-center gap-3">
              <BrandLogo size="md" />
              <div>
                <h2 className="font-bold text-lg text-[#205B32]">RePlate</h2>
                <p className="text-xs text-[#66736A]">{t('brand.tagline')}</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-[#66736A] leading-relaxed">{t('footer.sdgNote')}</p>
            {systemStatus.geminiVerified && (
              <p className="mt-2 text-xs font-medium text-[#205B32]">{t('brand.poweredBy')}</p>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#172B22] mb-3">{t('footer.quickLinks')}</h3>
            <ul className="space-y-2 text-sm text-[#66736A]">
              <li><Link to="/" className="hover:text-[#205B32]">{t('nav.home')}</Link></li>
              <li><Link to="/find-food" className="hover:text-[#205B32]">{t('nav.findFood')}</Link></li>
              <li><Link to="/how-it-works" className="hover:text-[#205B32]">{t('nav.howItWorks')}</Link></li>
              <li><Link to="/impact" className="hover:text-[#205B32]">{t('nav.ourImpact')}</Link></li>
              <li><Link to="/about" className="hover:text-[#205B32]">{t('nav.aboutUs')}</Link></li>
              <li><Link to="/volunteer" className="hover:text-[#205B32]">{t('nav.becomeVolunteer')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#172B22] mb-3">{t('footer.supportLinks')}</h3>
            <ul className="space-y-2 text-sm text-[#66736A]">
              <li><Link to="/safety-guidelines" className="hover:text-[#205B32]">{t('footer.safetyGuidelines')}</Link></li>
              <li><Link to="/faq" className="hover:text-[#205B32]">{t('footer.faq')}</Link></li>
              <li><Link to="/help" className="hover:text-[#205B32]">{t('nav.helpCentre')}</Link></li>
              <li><Link to="/privacy" className="hover:text-[#205B32]">{t('footer.privacy')}</Link></li>
              <li><Link to="/terms" className="hover:text-[#205B32]">{t('footer.terms')}</Link></li>
              <li><Link to="/contact" className="hover:text-[#205B32]">{t('footer.contact')}</Link></li>
            </ul>
          </div>

          {import.meta.env.VITE_CONTACT_EMAIL && (
            <p className="text-xs text-[#66736A]">
              {t('footer.contact')}:{' '}
              <a href={`mailto:${import.meta.env.VITE_CONTACT_EMAIL}`} className="break-all text-[#205B32] underline">
                {import.meta.env.VITE_CONTACT_EMAIL}
              </a>
            </p>
          )}
        </div>
        <div className="border-t border-[#E3E9E2] px-4 py-4 text-center text-xs text-[#66736A]">
          © {new Date().getFullYear()} RePlate — {t('brand.tagline')} · AI Kasthiram Competition Prototype
        </div>
      </footer>

    </div>
  );
}

export function DashboardSidebarLink({
  to,
  icon: Icon,
  label,
}: {
  to: string;
  icon: React.ElementType;
  label: string;
}) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        `flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
          isActive
            ? 'bg-[#205B32] text-white'
            : 'text-[#172B22] hover:bg-[#EAF4E5]'
        }`
      }
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  );
}
