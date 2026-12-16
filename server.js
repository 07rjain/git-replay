import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { buildPreview, expandRecap, RecapError } from './github.js';

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';
const cache = new Map();
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/script.js', ['script.js', 'text/javascript; charset=utf-8']],
  ['/poster.js', ['poster.js', 'text/javascript; charset=utf-8']],
  ['/audio.js', ['audio.js', 'text/javascript; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
  ['/audio/lofi-drift.mp3', ['audio/lofi-drift.mp3', 'audio/mpeg']],
  ['/audio/night-pulse.mp3', ['audio/night-pulse.mp3', 'audio/mpeg']],
]);

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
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

createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const url = new URL(request.url, 'http://localhost');
    if (request.method !== 'GET') return json(response, 405, { error: 'Method not allowed.' });
    if (url.pathname === '/api/recap') {
      const username = url.searchParams.get('user')?.trim() ?? '';
      if (!/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i.test(username)) {
        return json(response, 400, { error: 'Enter a valid GitHub username.' });
      }
      return json(response, 200, await getRecap(username, url.searchParams.get('view') === 'quick'));
    }
    const asset = assets.get(url.pathname);
    if (!asset) return json(response, 404, { error: 'Page not found.' });
    const [file, type] = asset;
    const body = await readFile(new URL(`./public/${file}`, import.meta.url));
    const headers = { 'Content-Type': type };
    if (type === 'audio/mpeg') {
      headers['Accept-Ranges'] = 'bytes';
      headers['Cache-Control'] = 'public, max-age=86400';
      const range = request.headers.range;
      if (range) {
        const match = range.match(/^bytes=(\d*)-(\d*)$/);
        if (match) {
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(Number(match[2]), body.length - 1) : body.length - 1;
          if (start <= end && start < body.length) {
            headers['Content-Range'] = `bytes ${start}-${end}/${body.length}`;
            headers['Content-Length'] = String(end - start + 1);
            response.writeHead(206, headers);
            return response.end(body.subarray(start, end + 1));
          }
        }
      }
      headers['Content-Length'] = String(body.length);
    }
    response.writeHead(200, headers);
    response.end(body);
  } catch (error) {
    if (error instanceof RecapError) return json(response, error.status, { error: error.message });
    console.error(error);
    return json(response, 500, { error: 'Something went wrong while building the recap.' });
  }
}).listen(port, host, () => console.log(`Git Replay is running at http://${host}:${port}`));
