import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { RecapError } from './github.js';
import { lookup, recapHandler, shared, validUser } from './cache.js';
import { card, socialHead } from './social.js';

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';
const images = new WeakMap();
const imageCache = 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400';
const socialBotRe = /Twitterbot|redditbot|WhatsApp|Discordbot|Slackbot|LinkedInBot|facebookexternalhit|Embedly|TelegramBot/i;
let defaultCardYear = 0;
let defaultCard = null;
const assets = new Map([
  ['/robots.txt', ['robots.txt', 'text/plain; charset=utf-8']],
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

function getDefaultCard(year) {
  if (!defaultCard || defaultCardYear !== year) {
    defaultCardYear = year;
    // Decorative sample for the generic landing page only.
    defaultCard = card(
      '',
      Array.from({ length: 365 }, (_, i) => ({ level: (i * i + 7 * i + Math.floor(i / 8)) % 5 })),
      year,
    );
  }
  return defaultCard;
}

function sendBody(request, response, status, headers, body) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
  response.writeHead(status, { ...headers, 'Content-Length': String(buf.length) });
  response.end(request.method === 'HEAD' ? undefined : buf);
}

function json(request, response, status, data) {
  sendBody(
    request,
    response,
    status,
    { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    JSON.stringify(data),
  );
}

async function sendSocialImage(request, response, user, year) {
  if (user && !validUser.test(user)) return json(request, response, 400, { error: 'Invalid username.' });
  let image;
  let cacheHeader = imageCache;
  if (user) {
    try {
      const days = await lookup(request, user, 'days');
      image = images.get(days);
      if (!image) {
        image = card(user, days, year);
        images.set(days, image);
      }
    } catch (error) {
      if (error instanceof RecapError && error.status === 404) {
        return json(request, response, 404, { error: error.message });
      }
      // Fall back to a valid branded PNG on transient GitHub issues so social bots never see a broken image.
      console.error(JSON.stringify({ event: 'og_image_fallback', user, status: error instanceof RecapError ? error.status : 500 }));
      image = getDefaultCard(year);
      cacheHeader = 'no-store';
    }
  } else {
    image = getDefaultCard(year);
  }
  return sendBody(
    request,
    response,
    200,
    { 'Content-Type': 'image/png', 'Cache-Control': cacheHeader },
    image,
  );
}

createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const url = new URL(request.url, 'http://localhost');
    if (!['GET', 'HEAD'].includes(request.method))
      return json(request, response, 405, { error: 'Method not allowed.' });
    if (url.pathname === '/api/recap') return recapHandler(request, response);
    const queryUser = url.searchParams.get('user')?.trim() || '';
    const year = new Date().getUTCFullYear();

    // Clean path-based OG PNG endpoints (/og/default.png, /og/<user>.png) plus legacy /graph.png
    const ogMatch = url.pathname.match(/^\/og\/([^/]+)\.png$/);
    if (ogMatch) {
      const slug = decodeURIComponent(ogMatch[1]).trim();
      return sendSocialImage(request, response, slug === 'default' ? '' : slug, year);
    }
    if (url.pathname === '/graph.png') {
      return sendSocialImage(request, response, queryUser, year);
    }

    // Clean profile route /u/<user> alongside /?user=<user>
    const profilePathMatch = url.pathname.match(/^\/u\/([^/]+)\/?$/);
    const routeUser = profilePathMatch ? decodeURIComponent(profilePathMatch[1]).trim() : queryUser;
    const isHtmlPage = url.pathname === '/' || Boolean(profilePathMatch);

    const asset = isHtmlPage ? assets.get('/') : assets.get(url.pathname);
    if (!asset) return json(request, response, 404, { error: 'Page not found.' });
    const [file, type] = asset;
    let body = await readFile(new URL(`./public/${file}`, import.meta.url));
    if (isHtmlPage) {
      const domain = request.headers.host;
      const origin = /^(localhost|127\.0\.0\.1)(:[0-9]+)?$/.test(domain)
        ? 'http://' + domain
        : 'https://git-replay.subdomain.wtf';
      const safeUser = validUser.test(routeUser) ? routeUser : '';
      if (safeUser && request.method === 'GET' && origin.startsWith('https://') && socialBotRe.test(request.headers['user-agent'] || '')) {
        // Warm the Edge CDN cache for /og/<user>.png before returning HTML so Twitterbot's tight image fetch hits cache instantly.
        try {
          const warm = await fetch(`${origin}/og/${encodeURIComponent(safeUser.toLowerCase())}.png`, {
            headers: { 'User-Agent': 'GitReplay-Warm/1.0' },
            signal: AbortSignal.timeout(4200),
          });
          await warm.body?.cancel();
        } catch {}
      }
      const pagePath = profilePathMatch && safeUser
        ? `/u/${encodeURIComponent(safeUser)}`
        : safeUser
          ? `/?user=${encodeURIComponent(safeUser)}`
          : '/';
      body = Buffer.from(socialHead(body.toString('utf8'), safeUser, origin, year, pagePath), 'utf8');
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
            return sendBody(request, response, 206, headers, body.subarray(start, end + 1));
          }
        }
      }
    }
    return sendBody(request, response, 200, headers, body);
  } catch (error) {
    if (error instanceof RecapError) return json(request, response, error.status, { error: error.message });
    console.error(error);
    return json(request, response, 500, { error: 'Something went wrong while building the recap.' });
  }
}).listen(port, host, () => console.log(`Git Replay is running at http://${host}:${port}`));
