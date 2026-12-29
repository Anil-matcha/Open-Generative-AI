'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { LuArrowRight, LuChevronDown, LuGlobe, LuLayers3, LuMenu, LuSparkles } from 'react-icons/lu';
import {
  getCommonCopy,
  getLocaleConfig,
  getLocaleFromPathname,
  localizePathname,
  localizeStudioPath,
} from '@/lib/locales';
import NavbarHomeActions from './NavbarHomeActions';

const LOCALES = [
  { code: 'en', label: 'EN' },
  { code: 'zh', label: '中文' },
  { code: 'ar', label: 'عربي' },
];

function BrandMark() {
  return (
    <span className="ff-home-mark" aria-hidden="true">
      <LuLayers3 size={17} strokeWidth={2} aria-hidden="true" focusable="false" />
    </span>
  );
}

export default function AppNavbar({ locale = 'en' }) {
  const pathname = usePathname() || '/';
  const activeLocale = pathname ? getLocaleFromPathname(pathname) : locale;
  const languageMenuRef = useRef(null);
  const mobileMenuRef = useRef(null);

  const localeConfig = getLocaleConfig(activeLocale);
  const copy = getCommonCopy(activeLocale);
  const home = copy.home;
  const localeBase = localeConfig.rootPath || '/';

  const navItems = [
    { id: 'explore', label: home.navExplore, href: localeBase },
    { id: 'image', label: home.navImage, href: localizeStudioPath(activeLocale, 'image') },
    { id: 'video', label: home.navVideo, href: localizeStudioPath(activeLocale, 'video') },
    { id: 'audio', label: home.navAudio, href: localizeStudioPath(activeLocale, 'audio') },
    { id: 'apps', label: home.navApps, href: localizeStudioPath(activeLocale, 'apps') },
    { id: 'workflows', label: copy.tabs.workflows, href: localizeStudioPath(activeLocale, 'workflows') },
  ];
  const isStudioRoute = pathname.includes('/studio/') || pathname.includes('/workflow/') || pathname.startsWith('/workflow/');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = localeConfig.htmlLang;
    }
  }, [localeConfig.htmlLang]);

  useEffect(() => {
    if (languageMenuRef.current) languageMenuRef.current.open = false;
    if (mobileMenuRef.current) mobileMenuRef.current.open = false;
  }, [pathname]);

  useEffect(() => {
    const closeOutside = (event) => {
      if (languageMenuRef.current?.open && !languageMenuRef.current.contains(event.target)) {
        languageMenuRef.current.open = false;
      }
      if (mobileMenuRef.current?.open && !mobileMenuRef.current.contains(event.target)) {
        mobileMenuRef.current.open = false;
      }
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (languageMenuRef.current) languageMenuRef.current.open = false;
      if (mobileMenuRef.current) mobileMenuRef.current.open = false;
    };
    window.addEventListener('pointerdown', closeOutside);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const isActive = (id) => {
    if (id === 'explore') return pathname === localeBase || pathname === `${localeBase}/`;
    if (id === 'workflows') return pathname.includes('/workflow');
    if (id === 'image') {
      return ['image', 'image-effects', 'layers', 'cinema', 'ai-influencer'].some((tab) => {
        const href = localizeStudioPath(activeLocale, tab);
        return pathname === href || pathname.startsWith(`${href}/`);
      });
    }
    if (id === 'video') {
      return ['video', 'effects', 'clipping', 'motion-control', 'vibe-motion', 'lipsync', 'body-swap', 'marketing'].some((tab) => {
        const href = localizeStudioPath(activeLocale, tab);
        return pathname === href || pathname.startsWith(`${href}/`);
      });
    }
    const targetHref = navItems.find((item) => item.id === id)?.href;
    return Boolean(targetHref) && (pathname === targetHref || pathname.startsWith(`${targetHref}/`));
  };

  return (
    <header className={`ff-home-topbar${isStudioRoute ? ' ff-home-topbar-studio' : ''}`}>
      <details ref={mobileMenuRef} className="ff-home-mobile-menu">
        <summary aria-label={home.navMain}><LuMenu size={19} strokeWidth={1.8} aria-hidden="true" focusable="false" /></summary>
        <div className="ff-home-mobile-links">
          {navItems.map((item) => (
            <Link
              href={item.href}
              aria-current={isActive(item.id) ? 'page' : undefined}
              onClick={() => { if (mobileMenuRef.current) mobileMenuRef.current.open = false; }}
              key={item.id}
            >
              {item.label}
            </Link>
          ))}
          <Link
            className="ff-home-mobile-create"
            href={localizeStudioPath(activeLocale, 'image')}
            onClick={() => { if (mobileMenuRef.current) mobileMenuRef.current.open = false; }}
          >
            <LuSparkles size={15} aria-hidden="true" />{home.headerCreate}
          </Link>
        </div>
      </details>
      <Link className="ff-home-logo" href={localeBase} aria-label="Open Generative AI">
        <BrandMark /><span className="ff-home-logo-word">Open Generative AI</span>
      </Link>
      <nav className="ff-home-nav-main" aria-label={home.navMain}>
        {navItems.map((item) => (
          <Link href={item.href} aria-current={isActive(item.id) ? 'page' : undefined} className={item.id === 'workflows' ? 'ff-home-nav-optional' : undefined} key={item.id}>{item.label}</Link>
        ))}
      </nav>
      <div className="ff-home-nav-right">
        <div className="ff-home-header-actions-slot" id="opengen-studio-header-actions" />
        {!isStudioRoute && <NavbarHomeActions locale={activeLocale} />}
        <details ref={languageMenuRef} className="ff-home-language-menu">
          <summary aria-label="Language">
            <LuGlobe size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>{LOCALES.find(({ code }) => code === activeLocale)?.label || 'EN'}</span>
            <LuChevronDown size={13} strokeWidth={1.8} aria-hidden="true" />
          </summary>
          <nav className="ff-home-language-options" aria-label="Language">
            {LOCALES.map(({ code, label }) => (
              <Link
                href={localizePathname(pathname, code)}
                aria-current={activeLocale === code ? 'page' : undefined}
                onClick={() => { if (languageMenuRef.current) languageMenuRef.current.open = false; }}
                key={code}
              >
                {label}
              </Link>
            ))}
          </nav>
        </details>
        <Link className="ff-home-btn ff-home-btn-lime ff-home-btn-small ff-home-cta" href={localizeStudioPath(activeLocale, 'image')}>
          <LuSparkles size={15} strokeWidth={1.8} aria-hidden="true" focusable="false" />{home.headerCreate}<LuArrowRight size={14} aria-hidden="true" focusable="false" />
        </Link>
      </div>
    </header>
  );
}
