import { test } from 'node:test';
import assert from 'node:assert/strict';
import { card, socialHead } from './social.js';
import { lookup, recapHandler } from './cache.js';
import { load } from 'cheerio';

const now = new Date('2026-01-01T12:00:00Z');
const req = { socket: { remoteAddress: '127.0.0.1' }, headers: {} };
const calendar =
  '<table><tr><td class="ContributionCalendar-day" data-date="2026-01-01" id="cell" data-level="4"></td></tr></table><tool-tip for="cell">3 contributions</tool-tip>';
test('cold social tags point to clean .png paths for landing page and profile, and both PNG cards render without crashing', () => {
  for (const user of ['', '07rjain', 'Rich-Harris']) {
    const $ = load(
      socialHead(
        '<meta name="description" content="default"><title>Git Replay</title>',
        user,
        'https://git-replay.subdomain.wtf',
        2026,
      ),
    );
    const image = 'https://git-replay.subdomain.wtf/og/' + (user ? `${user.toLowerCase()}.png` : 'default.png');
    assert.equal($('[property="og:image"]').attr('content'), image);
    assert.equal($('[property="og:image:secure_url"]').attr('content'), image);
    assert.equal($('[name="twitter:image"]').attr('content'), image);
    assert.equal($('[name="twitter:card"]').attr('content'), 'summary_large_image');
    assert.equal($('link[rel="canonical"]').attr('href'), 'https://git-replay.subdomain.wtf' + (user ? `/u/${user}` : '/'));
  }
  const defaultPng = card(
    '',
    Array.from({ length: 365 }, (_, i) => ({ level: (i * i + 7 * i + Math.floor(i / 8)) % 5 })),
    2026,
  );
  assert.equal(defaultPng.toString('ascii', 1, 4), 'PNG');
  assert.equal(defaultPng.readUInt32BE(16), 1200);
  assert.equal(defaultPng.readUInt32BE(20), 630);

  const png = card('07rjain', [{ date: '2026-01-01', count: 3, level: 4 }], 2026);
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test('50 simultaneous replays and the graph share one calendar, profile and peak month', async (t) => {
  const calls = t.mock.method(globalThis, 'fetch', async (url) => {
    const path = new URL(url);
    if (path.pathname.includes('contributions')) return new Response(calendar);
    if (path.search)
      return new Response(
        '<div class="contribution-activity-listing"><span data-sr-feedback>January 2026</span></div>',
      );
    return new Response('<span class="vcard-username">Example</span>');
  });
  const requests = Array.from({ length: 50 }, () => lookup(req, 'example', 'quick', now));
  const days = await lookup(req, 'EXAMPLE', 'days', now);
  const results = await Promise.all(requests);
  assert.ok(results.every((r) => r.total === 3 && r.days === days));
  assert.equal(calls.mock.callCount(), 3);
});

test('invalid names and rate limits are never CDN cached', async (t) => {
  const res = {
    headers: {},
    setHeader(key, value) {
      this.headers[key] = value;
    },
    end() {},
  };
  await recapHandler({ ...req, method: 'GET', url: '/api/recap?user=--' }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  t.mock.method(globalThis, 'fetch', async () => new Response(calendar));
  const client = { ...req, socket: { remoteAddress: '127.0.0.2' } };
  for (let i = 0; i < 30; i++) await lookup(client, 'user' + i, 'days', now);
  await recapHandler({ ...client, method: 'GET', url: '/api/recap?user=extra&view=quick' }, res);
  assert.equal(res.statusCode, 429);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.headers['Retry-After'], '60');
});
