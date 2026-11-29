import React, { useEffect, useId, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  House,
  Map,
  Menu,
  MessagesSquare,
  Settings2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { WASLA_BRAND } from '../../constants/brand';
import './OwnerWorkspaceShell.css';

export type OwnerWorkspacePage =
  | 'today'
  | 'bookings'
  | 'trips'
  | 'messages'
  | 'suppliers'
  | 'settings';

interface OwnerWorkspaceShellProps {
  activePage: OwnerWorkspacePage;
  onNavigate: (page: OwnerWorkspacePage) => void;
  isAr: boolean;
  onLanguageChange: (lang: 'ar' | 'en') => void;
  showHeader?: boolean;
  children: React.ReactNode;
}

const MOBILE_QUERY = '(max-width: 767px)';

function isNarrowScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches;
}

export const OwnerWorkspaceShell: React.FC<OwnerWorkspaceShellProps> = ({
  activePage,
  onNavigate,
  isAr,
  onLanguageChange,
  showHeader = true,
  children,
}) => {
  const [isMobile, setIsMobile] = useState(isNarrowScreen);
  const [collapsed, setCollapsed] = useState(isNarrowScreen);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navigationId = useId();

  useEffect(() => {
    const screen = window.matchMedia(MOBILE_QUERY);
    const syncScreen = () => {
      setIsMobile(screen.matches);
      setCollapsed(screen.matches);
    };
    syncScreen();
    screen.addEventListener('change', syncScreen);
    return () => screen.removeEventListener('change', syncScreen);
  }, []);

  const labels: Record<OwnerWorkspacePage, string> = isAr
    ? {
        today: 'اليوم',
        bookings: 'الحجوزات',
        trips: 'الرحلات',
        messages: 'الرسائل',
        suppliers: 'الموردون',
        settings: 'الإعدادات',
      }
    : {
        today: 'Today',
        bookings: 'Bookings',
        trips: 'Trips',
        messages: 'Messages',
        suppliers: 'Suppliers',
        settings: 'Settings',
      };

  const pages = [
    { page: 'today', icon: House },
    { page: 'bookings', icon: CalendarDays },
    { page: 'trips', icon: Map },
    { page: 'messages', icon: MessagesSquare },
    { page: 'suppliers', icon: Users },
  ] as const;

  const navigate = (page: OwnerWorkspacePage) => {
    onNavigate(page);
    if (isMobile) {
      setCollapsed(true);
      toggleRef.current?.focus();
    }
  };

  const ToggleIcon = isMobile
    ? collapsed
      ? Menu
      : X
    : isAr !== collapsed
      ? ChevronRight
      : ChevronLeft;

  const shellStyle: React.CSSProperties & {
    '--owner-shell-navy': string;
    '--owner-shell-navy-light': string;
    '--owner-shell-orange': string;
    '--owner-shell-cream': string;
  } = {
    '--owner-shell-navy': WASLA_BRAND.colors.navy,
    '--owner-shell-navy-light': WASLA_BRAND.colors.navyLight,
    '--owner-shell-orange': WASLA_BRAND.colors.orange,
    '--owner-shell-cream': WASLA_BRAND.colors.cream,
    fontFamily: isAr ? WASLA_BRAND.fonts.ar : WASLA_BRAND.fonts.en,
  };

  return (
    <div
      className="owner-workspace-shell"
      style={shellStyle}
      dir={isAr ? 'rtl' : 'ltr'}
      data-collapsed={collapsed}
      data-mobile={isMobile}
    >
      <aside
        className="owner-workspace-sidebar-wrap"
        aria-label={isAr ? 'تنقل لوحة المالك' : 'Owner workspace navigation'}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && isMobile && !collapsed) {
            event.stopPropagation();
            setCollapsed(true);
            toggleRef.current?.focus();
          }
        }}
      >
        <div className="owner-workspace-sidebar">
          <button
            ref={toggleRef}
            type="button"
            className="owner-workspace-collapse"
            aria-label={
              isAr
                ? collapsed
                  ? 'فتح القائمة'
                  : 'طي القائمة'
                : collapsed
                  ? 'Expand navigation'
                  : 'Collapse navigation'
            }
            aria-expanded={!collapsed}
            aria-controls={navigationId}
            onClick={() => setCollapsed((value) => !value)}
          >
            <span className="owner-workspace-collapse-disc">
              <ToggleIcon size={16} aria-hidden="true" />
            </span>
          </button>

          <div className="owner-workspace-brand">
            <img src="/icon.svg" alt={isAr ? 'شعار وصلة' : 'Wasla logo'} width={36} height={36} />
            <div className="owner-workspace-brand-copy">
              <span className="owner-workspace-brand-name" dir="ltr">
                {WASLA_BRAND.nameEn}
              </span>
              <span className="owner-workspace-brand-caption">
                {isAr ? 'لوحة المالك' : 'Owner workspace'}
              </span>
            </div>
          </div>

          <nav
            id={navigationId}
            className="owner-workspace-navigation"
            aria-label={isAr ? 'الأقسام الرئيسية' : 'Main sections'}
            hidden={isMobile && collapsed}
          >
            <div className="owner-workspace-navigation-group">
              <p className="owner-workspace-navigation-label">
                {isAr ? 'مساحة العمل' : 'Workspace'}
              </p>
              <div className="owner-workspace-navigation-links">
                {pages.map(({ page, icon: Icon }) => (
                  <button
                    key={page}
                    type="button"
                    className="owner-workspace-navigation-button"
                    aria-label={labels[page]}
                    aria-current={activePage === page ? 'page' : undefined}
                    title={collapsed && !isMobile ? labels[page] : undefined}
                    onClick={() => navigate(page)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span className="owner-workspace-navigation-text">{labels[page]}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="owner-workspace-navigation-button owner-workspace-settings"
              aria-label={labels.settings}
              aria-current={activePage === 'settings' ? 'page' : undefined}
              title={collapsed && !isMobile ? labels.settings : undefined}
              onClick={() => navigate('settings')}
            >
              <Settings2 size={18} aria-hidden="true" />
              <span className="owner-workspace-navigation-text">{labels.settings}</span>
            </button>
          </nav>

          <div className="owner-workspace-account" aria-hidden="true">
            <span className="owner-workspace-account-icon"><UserRound size={17} /></span>
            <div className="owner-workspace-account-copy">
              <span>{isAr ? 'حساب المالك' : 'Owner account'}</span>
              <small>{isAr ? WASLA_BRAND.nameAr : WASLA_BRAND.nameEn}</small>
            </div>
          </div>
        </div>
      </aside>

      <section
        className="owner-workspace-panel"
        aria-label={isAr ? 'محتوى لوحة المالك' : 'Owner workspace content'}
      >
        {showHeader && (
          <header className="owner-workspace-header">
            <p className="owner-workspace-breadcrumb">
              <span>{isAr ? 'لوحة المالك' : 'Owner workspace'}</span>
              <span aria-hidden="true">/</span>
              <span>{labels[activePage]}</span>
            </p>
            <div
              className="owner-workspace-language"
              role="group"
              aria-label={isAr ? 'لغة لوحة المالك' : 'Workspace language'}
            >
              <button
                type="button"
                lang="ar"
                aria-pressed={isAr}
                onClick={() => onLanguageChange('ar')}
              >
                العربية
              </button>
              <button
                type="button"
                lang="en"
                aria-pressed={!isAr}
                onClick={() => onLanguageChange('en')}
              >
                English
              </button>
            </div>
          </header>
        )}
        <div className="owner-workspace-content">{children}</div>
      </section>
    </div>
  );
};
