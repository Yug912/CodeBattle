import { randomBytes } from 'node:crypto';

/** "Two Sum!" → "two-sum-k3f9" (random suffix so titles can repeat and slugs aren't guessable) */
export function makeSlug(title) {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'untitled';
  return `${base}-${randomBytes(3).toString('hex').slice(0, 4)}`;
}
