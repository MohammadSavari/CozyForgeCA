import 'server-only';
import { setting } from '../../db/connect.mts';

// The variables of the server, such as those set on Railway.
export { setting };

export const authSecret = () => {
  const secret = setting('AUTH_SECRET');
  if (secret.length < 32) throw new Error('AUTH_SECRET must have at least 32 characters');
  return secret;
};

// The address customers use, without a slash at the end.
export const siteAddress = () => (process.env.SITE_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
