/* eslint-disable @next/next/no-img-element */
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LuArrowRight, LuChevronDown, LuGlobe, LuLayers3, LuMenu, LuSparkles } from 'react-icons/lu';
import {
  getCommonCopy,
  getLocaleConfig,
  getLocaleFromPathname,
  localizeHomePath,
  localizePathname,
  localizeStudioPath,
} from '../lib/locales';
import {
  HEADER_MENU_KEYS,
  HEADER_MENU_TIMINGS,
  getHeaderMenuData,
  towardPanel,
} from '../lib/header-menus';
import NavbarHomeActions from './NavbarHomeActions';

const LOCALES = [
  { code: 'en', label: 'EN' },
  { code: 'zh', label: '中文' },
  { code: 'ar', label: 'عربي' },
];

const MENU_KEY_SET = new Set(HEADER_MENU_KEYS);

function BrandMark() {
  return (
    <span className="ff-home-mark" aria-hidden="true">
      <LuLayers3 size={17} strokeWidth={2} aria-hidden="true" focusable="false" />
    </span>
  );
}

export default function AppNavbar({ locale = 'en', basePath = '', localeOverride = null, onLocaleChange = null, desktopLink = null }) {
  const pathname = usePathname() || '/';
  const activeLocale = localeOverride || (basePath ? locale : (pathname ? getLocaleFromPathname(pathname) : locale));
  const headerRef = useRef(null);
  const panelRef = useRef(null);
  const triggerRefs = useRef({});
  const openTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const aimRef = useRef(null);
  const openMenuRef = useRef(null);
  const languageMenuRef = useRef(null);
  const mobileMenuRef = useRef(null);

  const [openMenu, setOpenMenu] = useState(null);
  const [canHover, setCanHover] = useState(false);

  const localeConfig = getLocaleConfig(activeLocale);
  const copy = getCommonCopy(activeLocale);
  const home = copy.home;
  const localeBase = localizeHomePath(activeLocale, basePath);
  const studioHref = useCallback(
    (tabId) => localizeStudioPath(activeLocale, tabId, basePath),
    [activeLocale, basePath],
  );

  const navItems = [
    { id: 'explore', label: home.navExplore, href: localeBase },
    { id: 'image', label: home.navImage, href: studioHref('image') },
    { id: 'video', label: home.navVideo, href: studioHref('video') },
    { id: 'audio', label: home.navAudio, href: studioHref('audio') },
    { id: 'cinema', label: copy.tabs.cinema, href: studioHref('cinema') },
    { id: 'vibe-motion', label: copy.tabs['vibe-motion'], href: studioHref('vibe-motion') },
    { id: 'motion-control', label: copy.tabs['motion-control'], href: studioHref('motion-control'), optional: true },
    { id: 'workflows', label: copy.tabs.workflows, href: studioHref('workflows'), optional: true },
  ];
  const isStudioRoute = basePath
    ? pathname.startsWith(`${basePath}/`) && pathname !== `${basePath}/`
    : (pathname.includes('/studio/') || pathname.includes('/workflow/') || pathname.startsWith('/workflow/'));

  const menuDataMap = useMemo(() => {
    const buildStudioHref = (tabId) => studioHref(tabId);
    return {
      image: getHeaderMenuData('image', { copy, buildStudioHref }),
      video: getHeaderMenuData('video', { copy, buildStudioHref }),
      audio: getHeaderMenuData('audio', { copy, buildStudioHref }),
    };
  }, [copy, studioHref]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => setCanHover(Boolean(mq.matches));
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = localeConfig.htmlLang;
    }
  }, [localeConfig.htmlLang]);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeMegaMenu = useCallback(() => {
    clearTimers();
    aimRef.current = null;
    openMenuRef.current = null;
    setOpenMenu(null);
  }, [clearTimers]);

  const openMegaMenu = useCallback((key) => {
    clearTimers();
    openMenuRef.current = key;
    setOpenMenu(key);
    if (panelRef.current) panelRef.current.scrollTop = 0;
  }, [clearTimers]);

  const scheduleClose = useCallback(() => {
    clearTimers();
    closeTimerRef.current = setTimeout(() => {
      closeMegaMenu();
    }, HEADER_MENU_TIMINGS.closeMs);
  }, [clearTimers, closeMegaMenu]);

  useEffect(() => {
    if (languageMenuRef.current) languageMenuRef.current.open = false;
    if (mobileMenuRef.current) mobileMenuRef.current.open = false;
    closeMegaMenu();
  }, [pathname, closeMegaMenu]);

  useEffect(() => {
    const closeOutside = (event) => {
      if (languageMenuRef.current?.open && !languageMenuRef.current.contains(event.target)) {
        languageMenuRef.current.open = false;
      }
      if (mobileMenuRef.current?.open && !mobileMenuRef.current.contains(event.target)) {
        mobileMenuRef.current.open = false;
      }
      if (openMenuRef.current && headerRef.current && !headerRef.current.contains(event.target)) {
        closeMegaMenu();
      }
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (languageMenuRef.current) languageMenuRef.current.open = false;
      if (mobileMenuRef.current) mobileMenuRef.current.open = false;
      if (openMenuRef.current) {
        const key = openMenuRef.current;
        closeMegaMenu();
        triggerRefs.current[key]?.focus?.();
      }
    };
    const handlePointerMove = (event) => {
      if (!aimRef.current || !openMenuRef.current || !panelRef.current) return;
      const rect = panelRef.current.getBoundingClientRect();
      if (towardPanel(aimRef.current, event.clientX, event.clientY, rect)) {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(closeMegaMenu, HEADER_MENU_TIMINGS.aimMs);
      }
    };
    const handleBlur = () => closeMegaMenu();

    window.addEventListener('pointerdown', closeOutside);
    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('blur', handleBlur);
      clearTimers();
    };
  }, [clearTimers, closeMegaMenu]);

  const isActive = (id) => {
    if (id === 'explore') return pathname === localeBase || pathname === `${localeBase}/`;
    if (id === 'workflows') return pathname.includes('/workflow');
    if (id === 'image') {
      return ['image', 'styles', 'image-effects', 'layers', 'ai-influencer', 'design-agent'].some((tab) => {
        const href = studioHref(tab);
        return pathname === href || pathname.startsWith(`${href}/`);
      });
    }
    if (id === 'video') {
      return ['video', 'effects', 'mixed-media', 'clipping', 'lipsync', 'body-swap', 'marketing'].some((tab) => {
        const href = studioHref(tab);
        return pathname === href || pathname.startsWith(`${href}/`);
      });
    }
    const targetHref = navItems.find((item) => item.id === id)?.href;
    return Boolean(targetHref) && (pathname === targetHref || pathname.startsWith(`${targetHref}/`));
  };

  const handleNavEnter = (key, event) => {
    if (!canHover || !MENU_KEY_SET.has(key)) {
      if (openMenuRef.current) scheduleClose();
      return;
    }
    clearTimers();
    const currentOpen = openMenuRef.current;
    const aim = aimRef.current;
    const panelEl = panelRef.current;
    if (
      currentOpen &&
      currentOpen !== key &&
      aim &&
      panelEl &&
      event.clientY > aim.y + 4 &&
      towardPanel(aim, event.clientX, event.clientY, panelEl.getBoundingClientRect())
    ) {
      openTimerRef.current = setTimeout(() => openMegaMenu(key), HEADER_MENU_TIMINGS.aimMs);
    } else if (currentOpen) {
      openMegaMenu(key);
    } else {
      openTimerRef.current = setTimeout(() => openMegaMenu(key), HEADER_MENU_TIMINGS.openMs);
    }
  };

  const handleNavLeave = (key, event) => {
    if (!canHover || !MENU_KEY_SET.has(key)) return;
    aimRef.current = openMenuRef.current ? { x: event.clientX, y: event.clientY } : null;
    scheduleClose();
  };

  const handleNavKeyDown = (key, event) => {
    if (!MENU_KEY_SET.has(key) || !canHover) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMegaMenu(key);
      requestAnimationFrame(() => {
        panelRef.current?.querySelector('.ff-home-mm-item')?.focus?.();
      });
    }
  };

  const handleMegaItemClick = () => {
    closeMegaMenu();
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        window.dispatchEvent(new CustomEvent('opengen:locationchange'));
      });
    }
  };

  const activeMenuData = openMenu ? menuDataMap[openMenu] : null;

  return (
    <header
      ref={headerRef}
      dir={localeConfig.dir || 'ltr'}
      className={`ff-home-topbar${isStudioRoute ? ' ff-home-topbar-studio' : ''}`}
    >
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
            href={studioHref('image')}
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
        {navItems.map((item) => {
          const hasMegaMenu = MENU_KEY_SET.has(item.id);
          return (
            <Link
              key={item.id}
              ref={(node) => { triggerRefs.current[item.id] = node; }}
              href={item.href}
              aria-current={isActive(item.id) ? 'page' : undefined}
              aria-haspopup={hasMegaMenu && canHover ? 'true' : undefined}
              aria-expanded={hasMegaMenu && canHover ? String(openMenu === item.id) : undefined}
              className={item.optional ? 'ff-home-nav-optional' : undefined}
              onPointerEnter={(event) => handleNavEnter(item.id, event)}
              onPointerLeave={(event) => handleNavLeave(item.id, event)}
              onKeyDown={(event) => handleNavKeyDown(item.id, event)}
              onClick={closeMegaMenu}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="ff-home-nav-right">
        <div className="ff-home-header-actions-slot" id="opengen-studio-header-actions" />
        {desktopLink && <Link className="desktop-local-link" href={desktopLink.href}>{desktopLink.label}</Link>}
        {!isStudioRoute && <NavbarHomeActions locale={activeLocale} />}
        <details ref={languageMenuRef} className="ff-home-language-menu">
          <summary aria-label="Language">
            <LuGlobe size={15} strokeWidth={1.8} aria-hidden="true" />
            <span>{LOCALES.find(({ code }) => code === activeLocale)?.label || 'EN'}</span>
            <LuChevronDown size={13} strokeWidth={1.8} aria-hidden="true" />
          </summary>
          <nav className="ff-home-language-options" aria-label="Language">
            {LOCALES.map(({ code, label }) => (
              onLocaleChange ? (
                <button
                  type="button"
                  aria-current={activeLocale === code ? 'page' : undefined}
                  onClick={() => {
                    onLocaleChange(code);
                    if (languageMenuRef.current) languageMenuRef.current.open = false;
                  }}
                  key={code}
                >
                  {label}
                </button>
              ) : (
                <Link
                  href={localizePathname(pathname, code)}
                  aria-current={activeLocale === code ? 'page' : undefined}
                  onClick={() => { if (languageMenuRef.current) languageMenuRef.current.open = false; }}
                  key={code}
                >
                  {label}
                </Link>
              )
            ))}
          </nav>
        </details>
        <Link className="ff-home-btn ff-home-btn-lime ff-home-btn-small ff-home-cta" href={studioHref('image')}>
          <LuSparkles size={15} strokeWidth={1.8} aria-hidden="true" focusable="false" />{home.headerCreate}<LuArrowRight size={14} aria-hidden="true" focusable="false" />
        </Link>
      </div>

      {canHover && activeMenuData && (
        <div
          ref={panelRef}
          className="ff-home-mm"
          data-studio={activeMenuData.studioKey}
          role="menu"
          onPointerEnter={() => {
            clearTimers();
            aimRef.current = null;
          }}
          onPointerLeave={() => {
            aimRef.current = null;
            scheduleClose();
          }}
          onBlur={(event) => {
            const nextFocus = event.relatedTarget;
            if (!nextFocus) return;
            const isInsideHeader = headerRef.current?.contains(nextFocus);
            if (!isInsideHeader) closeMegaMenu();
          }}
        >
          <div
            className={`ff-home-mm-inner${activeMenuData.studioKey === 'audio' ? ' ff-home-mm-audio' : ''}`}
          >
            <section>
              <h4>
                <span>{activeMenuData.featuresLabel}</span>
                <span className="n">{activeMenuData.countText}</span>
              </h4>
              <div
                className={`ff-home-mm-cols${activeMenuData.groups.length === 1 ? ' one' : ''}`}
              >
                {activeMenuData.groups.map((group) => (
                  <div
                    key={group.id}
                    className="ff-home-mm-group"
                    role="group"
                    aria-label={group.label || undefined}
                  >
                    {group.label && <h5>{group.label}</h5>}
                    {group.items.map((item) => {
                      const itemBase = item.href.split('?')[0];
                      const currentPage =
                        !item.href.includes('?') &&
                        (pathname === itemBase || pathname.startsWith(`${itemBase}/`));
                      return (
                        <Link
                          key={item.id}
                          href={item.href}
                          role="menuitem"
                          aria-current={currentPage ? 'page' : undefined}
                          onClick={handleMegaItemClick}
                          className="ff-home-mm-item"
                        >
                          <span className="ff-home-mm-thumb">
                            <img src={item.thumb} alt="" loading="lazy" decoding="async" />
                          </span>
                          <span className="ff-home-mm-txt">
                            <b>
                              <span className="nm">{item.title}</span>
                              {item.tag && (
                                <span
                                  className={`ff-home-tag${item.tag === 'new' ? ' violet' : ''}`}
                                >
                                  {activeMenuData.tagLabels?.[item.tag] || item.tag}
                                </span>
                              )}
                            </b>
                            {item.description && <small>{item.description}</small>}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </div>
            </section>

            <section className="ff-home-mm-models">
              <h4>{activeMenuData.modelsLabel}</h4>
              {activeMenuData.models.map((model) => (
                <Link
                  key={model.id}
                  href={model.href}
                  role="menuitem"
                  onClick={handleMegaItemClick}
                  className="ff-home-mm-item model"
                >
                  <span className="ff-home-mm-thumb logo">
                    <img
                      src={model.logo}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className={model.invertDark ? 'ff-home-mm-invert' : undefined}
                    />
                  </span>
                  <span className="ff-home-mm-txt">
                    <b>
                      <span className="nm">{model.name}</span>
                      <span className="n">{model.badge}</span>
                    </b>
                    {model.note && <small>{model.note}</small>}
                  </span>
                </Link>
              ))}
            </section>
          </div>
        </div>
      )}
    </header>
  );
}
