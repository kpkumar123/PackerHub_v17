import { SITE } from '../config/site.js';

/** Always returns a path with a leading and trailing slash. */
export const norm = (p) => {
  if (!p || p === '/') return '/';
  const s = p.startsWith('/') ? p : `/${p}`;
  return /\.[a-z0-9]+$/i.test(s) || s.endsWith('/') ? s : `${s}/`;
};
export const abs = (p) => `${SITE.url}${norm(p)}`;
export const stateUrl = (s) => `/${s.slug}/`;
export const cityUrl = (c) => `/${c.state}/${c.slug}/`;
