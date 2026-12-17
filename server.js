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
  ['/legends.js', ['legends.js', 'text/javascript; charset=utf-8']],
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
    entry.preview = buildPreview(username, now).then((preview) => {
      entry.resolvedPreview = preview;
      return preview;
    }).catch((error) => {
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
    let body = await readFile(new URL(`./public/${file}`, import.meta.url));
    if (url.pathname === '/') {
      const shareUser = url.searchParams.get('user')?.trim() ?? '';
      if (/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i.test(shareUser)) {
        const year = new Date().getUTCFullYear();
        const key = `${new Date().toISOString().slice(0, 10)}/${shareUser.toLowerCase()}`;
        const cached = cache.get(key);
        const escapeAttr = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        let title = `@${shareUser}’s ${year} Git Replay — 15s Video`;
        let description = `Watch @${shareUser}’s 15-second interactive GitHub year-in-review with soundtrack and real highlights.`;
        let image = '';
        if (cached?.resolvedPreview) {
          const p = cached.resolvedPreview;
          const total = new Intl.NumberFormat('en').format(p.total ?? 0);
          title = `${p.profile.name}’s ${p.year} Git Replay (${total} contributions)`;
          description = `Watch @${p.profile.login}’s full 15-second GitHub Replay — ${total} contributions, ${p.activeDays} active days, and ${p.longestStreak}d streak.`;
          if (p.profile.avatar) image = p.profile.avatar;
        }
        const proto = request.headers['x-forwarded-proto'] || 'http';
        const reqHost = request.headers['x-forwarded-host'] || request.headers.host || `${host}:${port}`;
        const shareUrl = `${proto}://${reqHost}/?user=${encodeURIComponent(shareUser)}`;
        const metaTags = [
          `<meta property="og:type" content="website">`,
          `<meta property="og:site_name" content="Git Replay">`,
          `<meta property="og:title" content="${escapeAttr(title)}">`,
          `<meta property="og:description" content="${escapeAttr(description)}">`,
          `<meta property="og:url" content="${escapeAttr(shareUrl)}">`,
          image ? `<meta property="og:image" content="${escapeAttr(image)}">` : '',
          `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
          `<meta name="twitter:title" content="${escapeAttr(title)}">`,
          `<meta name="twitter:description" content="${escapeAttr(description)}">`,
        ].filter(Boolean).join('\n  ');
        const html = body.toString('utf8')
          .replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(title)}</title>\n  ${metaTags}`);
        body = Buffer.from(html, 'utf8');
      }
    }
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
