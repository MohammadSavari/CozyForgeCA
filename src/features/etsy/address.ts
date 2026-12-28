import 'server-only';
import { siteAddress } from '../../core/env.ts';

// Where Etsy sends the owner back to, and the cookie that remembers what was asked.
export const etsyRedirect = () => `${siteAddress()}/api/etsy/callback`;
export const ETSY_COOKIE = '__Host-etsy';
