import { LOCALE_ROOTS, getLocaleFromPathname } from '../../lib/localeRouting.js';

// Adds the language prefix of the current page, so that opening a desktop-only
// page keeps the interface language: on /zh/studio/image, /local/models becomes
// /zh/local/models.
export function keepLocale(path, currentPathname = window.location.pathname) {
    return `${LOCALE_ROOTS[getLocaleFromPathname(currentPathname)]}${path}`;
}
