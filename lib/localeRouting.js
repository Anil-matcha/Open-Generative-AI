export const DEFAULT_LOCALE = 'en';

export const LOCALE_ROOTS = {
  en: '',
  zh: '/zh',
  ar: '/ar',
};

const LOCALE_PREFIXES = Object.entries(LOCALE_ROOTS)
  .filter(([, rootPath]) => Boolean(rootPath))
  .sort((a, b) => b[1].length - a[1].length);

export function getLocaleFromPathname(pathname) {
  if (!pathname) return DEFAULT_LOCALE;
  for (const [code, prefix] of LOCALE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return code;
    }
  }
  return DEFAULT_LOCALE;
}

export function stripLocalePrefix(pathname = '/') {
  if (!pathname) return '/';
  for (const [, prefix] of LOCALE_PREFIXES) {
    if (pathname === prefix) return '/';
    if (pathname.startsWith(`${prefix}/`)) return pathname.slice(prefix.length) || '/';
  }
  return pathname;
}

function isLocalizedRoutePath(pathname) {
  return (
    pathname === '/' ||
    pathname === '/studio' ||
    pathname.startsWith('/studio/') ||
    pathname === '/assistant' ||
    pathname.startsWith('/assistant/')
  );
}

export function localizePathname(pathname, targetLocale) {
  const rootPath = Object.prototype.hasOwnProperty.call(LOCALE_ROOTS, targetLocale)
    ? LOCALE_ROOTS[targetLocale]
    : LOCALE_ROOTS[DEFAULT_LOCALE];
  const basePath = stripLocalePrefix(pathname || '/');
  if (!isLocalizedRoutePath(basePath) || basePath === '/') {
    return rootPath || '/';
  }
  return `${rootPath}${basePath}`;
}
