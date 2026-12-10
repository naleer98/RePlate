import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Bell,
  Menu,
  X,
  Home,
  Search,
  PlusCircle,
  User,
  LogOut,
  WifiOff,
  LayoutDashboard,
  Package,
  HandHeart,
  Shield,
  ShieldCheck,
  Truck,
  HeartHandshake,
  Settings,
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

export function Layout({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, logout, isOnline, unreadNotifications, systemStatus } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [navOverflowing, setNavOverflowing] = useState(false);

  const headerInnerRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onResize = () => {
      setViewportWidth(window.innerWidth);
      setNavOverflowing(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Re-evaluate nav fit whenever language, auth state, or viewport changes
  useLayoutEffect(() => {
    setNavOverflowing(false);
    const id = window.requestAnimationFrame(() => {
      const nav = navRef.current;
      if (nav && nav.scrollWidth > nav.clientWidth + 2) {
        setNavOverflowing(true);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [i18n.language, user, viewportWidth]);

  useEffect(() => {
    if (!headerInnerRef.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const nav = navRef.current;
      if (nav && nav.scrollWidth > nav.clientWidth + 2) {
        setNavOverflowing(true);
      }
    });
    ro.observe(headerInnerRef.current);
    return () => ro.disconnect();
  }, []);

  const showInlineSearch = viewportWidth >= 1440;
  const showDesktopNav = viewportWidth >= 1220 && !navOverflowing;
  const showAuthButtonsInHeader = viewportWidth >= 640;
  const showDashboardInHeader = viewportWidth >= 768;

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
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
  };

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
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

  const isNonLatin = i18n.language === 'ta' || i18n.language === 'si';

  const navLinkCls = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 leading-[1.6] ${
      isNonLatin ? 'text-[13px]' : 'text-[13px] min-[1440px]:text-sm'
    } ${
      isActive
        ? 'bg-tint-green text-forest'
        : 'text-[#172B22] hover:bg-[#EAF4E5]/70'
    }`;

  const navItems = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/find-food', label: t('nav.findFood') },
    { to: user?.role === 'donor' ? '/donor/create' : '/register?role=donor', label: t('nav.donateFood') },
    { to: '/how-it-works', label: t('nav.howItWorks') },
    { to: '/impact', label: t('nav.ourImpact') },
    { to: '/about', label: t('nav.aboutUs') },
    { to: '/volunteer', label: t('nav.becomeVolunteer') },
  ];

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

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-border-soft bg-white/95 shadow-card backdrop-blur-sm">
        <div
          ref={headerInnerRef}
          className="max-w-[1640px] mx-auto px-3 sm:px-6 h-[68px] flex items-center justify-between gap-2 sm:gap-4"
        >
          {/* LEFT: Original Logo (contains RePlate wordmark + tagline; no duplicate text) */}
          <div className="flex items-center shrink-0">
            <Link
              to="/"
              className="inline-flex items-center shrink-0 rounded-xl focus-visible:outline-offset-2"
              aria-label="RePlate — Less Waste. Less Hunger."
            >
              <img
                src="/replate-logo.jpg"
                alt="RePlate — Less Waste. Less Hunger."
                className="h-11 sm:h-12 w-auto object-contain rounded-lg select-none"
                draggable={false}
              />
            </Link>
          </div>

          {/* CENTRE: Desktop Navigation (all 7 links, auto-collapses to hamburger if space is insufficient) */}
          {showDesktopNav && (
            <nav
              ref={navRef}
              className="flex items-center justify-center gap-1 min-w-0 flex-1 overflow-hidden px-1"
              aria-label="Primary navigation"
            >
              {navItems.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={navLinkCls}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}

          {/* RIGHT: Search + Language Selector + Auth/Actions + Hamburger */}
          <div className="flex items-center gap-2 shrink-0">
            {showInlineSearch ? (
              <form onSubmit={handleGlobalSearch} className="flex items-center relative">
                <Search className="w-4 h-4 text-[#66736A] absolute left-3 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t('nav.searchPlaceholder')}
                  aria-label={t('nav.searchPlaceholder')}
                  className="w-44 xl:w-52 min-h-10 rounded-xl border border-border-soft bg-[#F5F8F2] pl-9 pr-3 text-sm text-ink focus:border-forest focus:bg-white"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                aria-label={t('common.search')}
                aria-expanded={mobileSearchOpen}
                className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-[#E3E9E2] bg-white hover:bg-[#EAF4E5] text-[#205B32] cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            <LanguageSelector onLanguageChanged={handleLanguageSync} />

            {user ? (
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to="/notifications"
                  aria-label={t('nav.notifications')}
                  className="relative p-2 rounded-xl border border-[#E3E9E2] bg-white hover:bg-[#EAF4E5] transition-colors shrink-0"
                >
                  <Bell className="w-4 h-4 text-[#205B32]" aria-hidden="true" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-[#F5A623] text-[#172B22] text-[10px] font-bold flex items-center justify-center px-1">
                      {unreadNotifications}
                    </span>
                  )}
                </Link>
                {showDashboardInHeader && (
                  <>
                    <NavbarRoleBadge role={user.role} />
                    <Link to={dashboardPath} className="shrink-0">
                      <Button variant="primary" size="sm" leftIcon={<LayoutDashboard className="w-4 h-4" />}>
                        {t('nav.dashboard')}
                      </Button>
                    </Link>
                    <Link
                      to="/profile"
                      aria-label={t('nav.profile')}
                      className="hidden md:inline-flex p-2 rounded-xl border border-[#E3E9E2] bg-white hover:bg-[#EAF4E5] shrink-0"
                    >
                      <User className="w-4 h-4 text-[#205B32]" aria-hidden="true" />
                    </Link>
                    {showDesktopNav && (
                      <Button variant="outline" size="sm" aria-label={t('nav.logout')} title={t('nav.logout')} onClick={handleLogout}>
                        <LogOut className="w-4 h-4" aria-hidden="true" />
                      </Button>
                    )}
                  </>
                )}
              </div>
            ) : (
              showAuthButtonsInHeader && (
                <div className="flex items-center gap-2 shrink-0">
                  <Link to="/login" className="shrink-0">
                    <Button variant="outline" size="sm">
                      {t('nav.login')}
                    </Button>
                  </Link>
                  <Link to="/register" className="shrink-0">
                    <Button variant="primary" size="sm">
                      {t('nav.getStarted')}
                    </Button>
                  </Link>
                </div>
              )
            )}

            {!showDesktopNav && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileMenuOpen}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#E3E9E2] bg-white text-[#172B22] hover:bg-[#EAF4E5] cursor-pointer shrink-0"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
          </div>
        </div>

        {user && !showDashboardInHeader && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-soft px-3 py-2 sm:px-6">
            <NavbarRoleBadge role={user.role} />
            <Link to={dashboardPath} onClick={() => setMobileMenuOpen(false)}>
              <Button variant="primary" size="sm">{t('nav.dashboard')}</Button>
            </Link>
          </div>
        )}

        {/* Expandable Search Bar for < 1440px viewports */}
        {!showInlineSearch && mobileSearchOpen && (
          <div className="border-t border-[#E3E9E2] bg-[#FFF8EC]/50 px-3 sm:px-6 py-3">
            <form onSubmit={handleGlobalSearch} className="max-w-2xl mx-auto flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#66736A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t('nav.searchPlaceholder')}
                  aria-label={t('nav.searchPlaceholder')}
                  autoFocus
                  className="w-full min-h-[42px] rounded-xl border border-[#E3E9E2] bg-white pl-9 pr-3 text-sm text-[#172B22] focus:border-[#205B32] focus:outline-none"
                />
              </div>
              <Button type="submit" size="sm" variant="primary">
                {t('common.search')}
              </Button>
            </form>
          </div>
        )}

        {/* Responsive Drawer for Tablet / Mobile / Compact Laptop */}
        {!showDesktopNav && mobileMenuOpen && (
          <div className="border-t border-[#E3E9E2] bg-white px-4 py-4 space-y-4 shadow-lg">
            <form onSubmit={handleGlobalSearch} className="flex items-center gap-2">
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('nav.searchPlaceholder')}
                className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#E3E9E2] px-3.5 text-sm"
              />
              <Button type="submit" size="sm" variant="primary">
                {t('common.search')}
              </Button>
            </form>

            <nav aria-label="Mobile navigation" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive ? 'bg-[#EAF4E5] text-[#205B32] font-semibold' : 'bg-[#FFF8EC] text-[#172B22] hover:bg-[#EAF4E5]/60'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to="/safety-guidelines"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl bg-[#FFF8EC] text-sm font-medium hover:bg-[#EAF4E5]/60"
              >
                {t('footer.safetyGuidelines')}
              </Link>
              <Link
                to="/help"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl bg-[#FFF8EC] text-sm font-medium hover:bg-[#EAF4E5]/60"
              >
                {t('nav.helpCentre')}
              </Link>
            </nav>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E3E9E2]">
              <LanguageSelector compact onLanguageChanged={handleLanguageSync} />
              {user ? (
                <div className="flex flex-wrap items-center gap-2">
                  {showDashboardInHeader && (
                    <>
                      <NavbarRoleBadge role={user.role} />
                      <Link to={dashboardPath} onClick={() => setMobileMenuOpen(false)}>
                        <Button variant="primary" size="sm">{t('nav.dashboard')}</Button>
                      </Link>
                    </>
                  )}
                  <Link to="/settings" onClick={() => setMobileMenuOpen(false)}>
                    <Button variant="outline" size="sm" leftIcon={<Settings className="w-4 h-4" />}>
                      {t('nav.settings')}
                    </Button>
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleLogout}
                    leftIcon={<LogOut className="w-4 h-4" />}
                  >
                    {t('nav.logout')}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="flex-1 sm:flex-initial">
                    <Button variant="outline" size="md" className="w-full">
                      {t('nav.login')}
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileMenuOpen(false)} className="flex-1 sm:flex-initial">
                    <Button variant="primary" size="md" className="w-full">
                      {t('nav.getStarted')}
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className={`flex-1 ${user ? 'pb-20 md:pb-0' : ''}`}>{children}</main>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E3E9E2] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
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

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#172B22]">Language / மொழி / භාෂාව</h3>
            <LanguageSelector compact onLanguageChanged={handleLanguageSync} />
            {import.meta.env.VITE_CONTACT_EMAIL && (
              <p className="text-xs text-[#66736A]">
                {t('footer.contact')}:{' '}
                <a href={`mailto:${import.meta.env.VITE_CONTACT_EMAIL}`} className="text-[#205B32] underline">
                  {import.meta.env.VITE_CONTACT_EMAIL}
                </a>
              </p>
            )}
          </div>
        </div>
        <div className="border-t border-[#E3E9E2] px-4 py-4 text-center text-xs text-[#66736A]">
          © {new Date().getFullYear()} RePlate — {t('brand.tagline')} · AI Kasthiram Competition Prototype
        </div>
      </footer>

      {/* Mobile Bottom Navigation for Authenticated Users */}
      {user && (
        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E3E9E2] pb-safe flex items-center justify-around h-16"
        >
          <NavLink to="/" end className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
            <Home className="w-5 h-5" />
            <span>{t('nav.home')}</span>
          </NavLink>

          <NavLink to="/find-food" className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
            <Search className="w-5 h-5" />
            <span>{t('nav.findFood')}</span>
          </NavLink>

          {user.role === 'donor' ? (
            <NavLink to="/donor/create" className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
              <PlusCircle className="w-5 h-5" />
              <span>{t('nav.donateFood')}</span>
            </NavLink>
          ) : user.role === 'volunteer' ? (
            <NavLink to="/volunteer/dashboard" className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
              <Truck className="w-5 h-5" />
              <span>Deliveries</span>
            </NavLink>
          ) : user.role === 'admin' ? (
            <NavLink to="/admin" className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
              <ShieldCheck className="w-5 h-5" />
              <span>Admin</span>
            </NavLink>
          ) : (
            <NavLink to="/receiver" className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
              <HeartHandshake className="w-5 h-5" />
              <span>Requests</span>
            </NavLink>
          )}

          <NavLink to="/notifications" className={({ isActive }) => `relative flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
            <Bell className="w-5 h-5" />
            <span>{t('nav.notifications')}</span>
            {unreadNotifications > 0 && (
              <span className="absolute top-0 right-2 w-2 h-2 rounded-full bg-[#F5A623]" />
            )}
          </NavLink>

          <NavLink to="/profile" className={({ isActive }) => `flex flex-col items-center gap-0.5 text-[11px] font-medium px-2 py-1 ${isActive ? 'text-[#205B32]' : 'text-[#66736A]'}`}>
            <User className="w-5 h-5" />
            <span>{t('nav.profile')}</span>
          </NavLink>
        </nav>
      )}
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
