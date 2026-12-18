import { RecapError, buildPreview, expandRecap, calendarDays } from './github.js';

export const validUser = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i;
export const shared = 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400';
const cache = new Map();
const clients = new Map();
let running = 0;
let expansions = 0;

function limit(req, full) {
  const ip = (process.env.VERCEL && req.headers['x-real-ip']) || req.socket.remoteAddress;
  const now = Date.now();
  let client = clients.get(ip);
  if (!client || client.until <= now) {
    if (clients.size >= 4096) clients.delete(clients.keys().next().value);
    clients.set(ip, (client = { until: now + 60000, requests: 0, full: 0 }));
  }
  if (++client.requests > 30 || (full && ++client.full > 5)) {
    throw new RecapError('Too many lookups. Please wait a minute.', 429);
  }
}

export function lookup(req, user, kind, now = new Date()) {
  const key = now.toISOString().slice(0, 10) + '/' + user.toLowerCase();
  let entry = cache.get(key);
  if (entry?.expires > Date.now() && entry[kind]) return entry[kind];
  const full = kind === 'full';
  limit(req, full);
  if (running >= 12 || (full && expansions >= 2))
    throw new RecapError('Busy right now. Try again shortly.', 503);
  if (!entry || entry.expires <= Date.now()) {
    if (cache.size >= 400) cache.delete(cache.keys().next().value);
    cache.set(key, (entry = { expires: Date.now() + 3600000 }));
  }
  running++;
  if (full) expansions++;
  entry.days ??= calendarDays(user, now);
  if (kind !== 'days') entry.quick ??= buildPreview(user, now, entry.days);
  if (full) entry.full = entry.quick.then((preview) => expandRecap(preview, now));
  entry[kind] = entry[kind]
    .then((data) => {
      if (incomplete(data)) entry.expires = Date.now() + 60000;
      return data;
    })
    .catch((error) => {
      if (cache.get(key) === entry) cache.delete(key);
      throw error;
    })
    .finally(() => {
      running--;
      if (full) expansions--;
    });
  return entry[kind];
}

function incomplete(data) {
  return (
    data.annual === null ||
    data.activity?.unavailable ||
    (data.annual && (!data.previous || data.annual.monthsRead < data.annual.monthsExpected))
  );
}

export async function recapHandler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!['GET', 'HEAD'].includes(req.method)) throw new RecapError('Method not allowed.', 405);
    const params = new URL(req.url, 'http://localhost').searchParams;
    const user = params.get('user')?.trim() || '';
    if (!validUser.test(user)) throw new RecapError('Enter a valid GitHub username.', 400);
    const data = await lookup(req, user, params.get('view') === 'quick' ? 'quick' : 'full');
    if (!incomplete(data)) res.setHeader('Cache-Control', shared);
    res.end(JSON.stringify(data));
  } catch (error) {
    res.statusCode = error instanceof RecapError ? error.status : 500;
    if (res.statusCode >= 500)
      console.error(JSON.stringify({ event: 'recap_error', status: res.statusCode }));
    if ([429, 503].includes(res.statusCode)) res.setHeader('Retry-After', '60');
    res.end(
      JSON.stringify({ error: error instanceof RecapError ? error.message : 'Could not build the recap.' }),
    );
  }
}
