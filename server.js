import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { RecapError } from './github.js';
import { lookup, recapHandler, shared, validUser } from './cache.js';
import { card, socialHead } from './social.js';

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';
const images = new WeakMap();
let defaultCard;
const assets = new Map([
  ['/robots.txt', ['robots.txt', 'text/plain']],
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/script.js', ['script.js', 'text/javascript; charset=utf-8']],
  ['/poster.js', ['poster.js', 'text/javascript; charset=utf-8']],
  ['/audio.js', ['audio.js', 'text/javascript; charset=utf-8']],
  ['/legends.js', ['legends.js', 'text/javascript; charset=utf-8']],
  ['/favicon.svg', ['favicon.svg', 'image/svg+xml']],
  ['/audio/lofi-drift.mp3', ['audio/lofi-drift.mp3', 'audio/mpeg']],
  ['/audio/night-pulse.mp3', ['audio/night-pulse.mp3', 'audio/mpeg']],
]);

function json(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(data));
}

createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const url = new URL(request.url, 'http://localhost');
    if (!['GET', 'HEAD'].includes(request.method))
      return json(response, 405, { error: 'Method not allowed.' });
    if (url.pathname === '/api/recap') return recapHandler(request, response);
    const user = url.searchParams.get('user')?.trim() || '';
    const year = new Date().getUTCFullYear();
    if (url.pathname === '/graph.png') {
      if (user && !validUser.test(user)) return json(response, 400, { error: 'Invalid username.' });
      let image;
      if (user) {
        const days = await lookup(request, user, 'days');
        image = images.get(days);
        if (!image) {
          image = card(user, days, year);
          images.set(days, image);
        }
      } else {
        // Decorative sample for the generic landing page only.
        defaultCard ??= card(
          '',
          Array.from({ length: 365 }, (_, i) => ({ level: (i * i + 7 * i + Math.floor(i / 8)) % 5 })),
          year,
        );
        image = defaultCard;
      }
      response.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': image.length,
        'Cache-Control': shared,
      });
      return response.end(image);
    }
    const asset = assets.get(url.pathname);
    if (!asset) return json(response, 404, { error: 'Page not found.' });
    const [file, type] = asset;
    let body = await readFile(new URL(`./public/${file}`, import.meta.url));
    if (url.pathname === '/') {
      const domain = request.headers.host;
      const origin = /^(localhost|127\.0\.0\.1)(:[0-9]+)?$/.test(domain)
        ? 'http://' + domain
        : 'https://git-replay.subdomain.wtf';
      body = socialHead(body.toString(), validUser.test(user) ? user : '', origin, year);
    }
    const headers = { 'Content-Type': type, 'Cache-Control': 'public, max-age=0, s-maxage=3600' };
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
