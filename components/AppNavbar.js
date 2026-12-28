'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { LuArrowRight, LuChevronDown, LuGlobe, LuLayers3, LuMenu, LuSparkles } from 'react-icons/lu';
import { getCommonCopy, getLocaleConfig, localizeStudioPath } from '@/lib/locales';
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
  const languageMenuRef = useRef(null);
  const copy = getCommonCopy(locale);
  const home = copy.home;
  const localeBase = getLocaleConfig(locale).rootPath || '/';
  const navItems = [
    { id: 'explore', label: home.navExplore, href: localeBase },
    { id: 'image', label: home.navImage, href: localizeStudioPath(locale, 'image') },
    { id: 'video', label: home.navVideo, href: localizeStudioPath(locale, 'video') },
    { id: 'audio', label: home.navAudio, href: localizeStudioPath(locale, 'audio') },
    { id: 'apps', label: home.navApps, href: localizeStudioPath(locale, 'apps') },
    { id: 'workflows', label: copy.tabs.workflows, href: localizeStudioPath(locale, 'workflows') },
  ];
  const isStudioRoute = pathname.includes('/studio/') || pathname.includes('/workflow/') || pathname.startsWith('/workflow/');

  const isActive = (id) => {
    if (id === 'explore') return pathname === localeBase || pathname === `${localeBase}/`;
    if (id === 'workflows') return pathname.includes('/workflow');
    return pathname === navItems.find((item) => item.id === id)?.href || pathname.startsWith(`${navItems.find((item) => item.id === id)?.href}/`);
  };

  return (
    <header className={`ff-home-topbar${isStudioRoute ? ' ff-home-topbar-studio' : ''}`}>
      <details className="ff-home-mobile-menu">
        <summary aria-label={home.navMain}><LuMenu size={19} strokeWidth={1.8} aria-hidden="true" focusable="false" /></summary>
        <div className="ff-home-mobile-links">
          {navItems.map((item) => <Link href={item.href} aria-current={isActive(item.id) ? 'page' : undefined} key={item.id}>{item.label}</Link>)}
          <Link className="ff-home-mobile-create" href={localizeStudioPath(locale, 'image')}><LuSparkles size={15} aria-hidden="true" />{home.headerCreate}</Link>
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
        {!isStudioRoute && <NavbarHomeActions locale={locale} />}
        <details ref={languageMenuRef} className="ff-home-language-menu">
          <summary aria-label="Language">
            <LuGlobe size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>{LOCALES.find(({ code }) => code === locale)?.label || 'EN'}</span>
            <LuChevronDown size={13} strokeWidth={1.8} aria-hidden="true" />
          </summary>
          <nav className="ff-home-language-options" aria-label="Language">
            {LOCALES.map(({ code, label }) => (
              <Link href={getLocaleConfig(code).rootPath || '/'} aria-current={locale === code ? 'page' : undefined} onClick={() => { if (languageMenuRef.current) languageMenuRef.current.open = false; }} key={code}>
                {label}
              </Link>
            ))}
          </nav>
        </details>
        <Link className="ff-home-btn ff-home-btn-lime ff-home-btn-small ff-home-cta" href={localizeStudioPath(locale, 'image')}>
          <LuSparkles size={15} strokeWidth={1.8} aria-hidden="true" focusable="false" />{home.headerCreate}<LuArrowRight size={14} aria-hidden="true" focusable="false" />
        </Link>
      </div>
    </header>
  );
}
