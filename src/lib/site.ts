import 'server-only';

// The address customers use, without a slash at the end.
export const siteAddress = () => (process.env.SITE_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
export const etsyRedirect = () => `${siteAddress()}/api/etsy/callback`;
export const ETSY_COOKIE = '__Host-etsy';
