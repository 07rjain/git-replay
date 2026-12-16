import { buildPreview, expandRecap, RecapError } from '../github.js';

const cache = new Map();

function sendJson(res, status, data, cacheControl = 'no-store') {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cacheControl);
  res.statusCode = status;
  res.end(JSON.stringify(data));
}

function getRecap(username, quick) {
  const now = new Date();
  const key = `${now.toISOString().slice(0, 10)}/${username.toLowerCase()}`;
  let entry = cache.get(key);
  if (!entry || entry.expires <= Date.now()) {
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    entry = { expires: Date.now() + 600_000 };
    entry.preview = buildPreview(username, now).catch((error) => {
      if (cache.get(key) === entry) cache.delete(key);
      throw error;
    });
    cache.set(key, entry);
  }
  if (quick) return entry.preview;
  entry.full ??= entry.preview.then((preview) => expandRecap(preview, now)).then((data) => {
    if (data.annual.monthsRead < data.annual.monthsExpected || data.activity?.unavailable) entry.expires = Date.now() + 60_000;
    return data;
  }).catch((error) => {
    entry.full = null;
    throw error;
  });
  return entry.full;
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });
    const url = new URL(req.url, 'http://localhost');
    const username = url.searchParams.get('user')?.trim() ?? '';
    if (!/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i.test(username)) {
      return sendJson(res, 400, { error: 'Enter a valid GitHub username.' });
    }
    const quick = url.searchParams.get('view') === 'quick';
    const data = await getRecap(username, quick);
    const incomplete = !quick && (data.annual?.monthsRead < data.annual?.monthsExpected || data.activity?.unavailable);
    const cacheHeader = incomplete ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=600';
    return sendJson(res, 200, data, cacheHeader);
  } catch (error) {
    if (error instanceof RecapError) return sendJson(res, error.status, { error: error.message });
    console.error(error);
    return sendJson(res, 500, { error: 'Something went wrong while building the recap.' });
  }
}
