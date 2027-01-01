/**
 * "Continue with Google": checks a Google ID token (the `credential` from Google's sign-in button)
 * on the server, with Google's public signing keys. No extra library: jsonwebtoken does the check.
 */
import jwt from 'jsonwebtoken';

/** Google only signs people in on https pages or localhost; a plain http://192.168… address can't use it */
const secureOrigin = (o) => {
  try {
    const u = new URL(o);
    return u.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
};

/**
 * Is Google sign-in usable here? It needs a client ID and a site address (CLIENT_ORIGIN) that Google accepts.
 * When it isn't usable, the Google button is hidden and the email sign-up form reopens on its own.
 */
export function googleEnabled() {
  return !!env.googleClientId && env.clientOrigin.some(secureOrigin);
}

/** Set but unusable: the reason, for a warning at startup */
export function googleProblem() {
  if (!env.googleClientId || googleEnabled()) return null;
  return `GOOGLE_CLIENT_ID is set, but the site address (${env.clientOrigin.join(', ')}) is not https or localhost, so Google sign-in is turned off and the email sign-up form is open. Use an https address (see docker-compose.prod.yml, the https profile).`;
}
import { env } from '../config/env.js';

const CERTS_URL = 'https://www.googleapis.com/oauth2/v1/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

let cache = { certs: null, until: 0 };

async function googleCerts() {
  if (cache.certs && Date.now() < cache.until) return cache.certs;
  const res = await fetch(CERTS_URL, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Google keys request failed (${res.status})`);
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600);
  cache = { certs: await res.json(), until: Date.now() + maxAge * 1000 };
  return cache.certs;
}

export const clearGoogleCertCache = () => {
  cache = { certs: null, until: 0 };
};

export class GoogleTokenError extends Error {}

/** Returns { sub, email, name } for a valid token from our Google client, or throws GoogleTokenError */
export async function verifyGoogleIdToken(idToken) {
  const decoded = jwt.decode(idToken, { complete: true });
  const kid = decoded?.header?.kid;
  if (!kid) throw new GoogleTokenError('Not a Google sign-in token');
  let certs = await googleCerts();
  if (!certs[kid]) {
    clearGoogleCertCache(); // Google rotated its keys
    certs = await googleCerts();
  }
  const pem = certs[kid];
  if (!pem) throw new GoogleTokenError('Unknown Google signing key');
  let claims;
  try {
    claims = jwt.verify(idToken, pem, { algorithms: ['RS256'], audience: env.googleClientId, issuer: ISSUERS });
  } catch (e) {
    throw new GoogleTokenError(`Google sign-in failed: ${e.message}`);
  }
  if (!claims.email || claims.email_verified !== true) throw new GoogleTokenError('Your Google email is not verified');
  return { sub: claims.sub, email: claims.email.toLowerCase(), name: claims.name ?? '' };
}
