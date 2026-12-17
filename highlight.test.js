import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReplayBeats, cardStyles, deriveProfileStory, formats, headline, palettes, posterFrames } from './public/poster.js';
import { LEGEND_CATEGORIES, OPEN_SOURCE_LEGENDS, legendAvatarUrl } from './public/legends.js';

const month = { name: 'August', count: 596, month: '2026-08' };

test('a shareable highlight uses the project that stands out in the peak month', () => {
  const recap = {
    peak: month, total: 3731, activeDays: 331, longestStreak: 104,
    activity: { commits: 596, repoCount: 3, repos: [{ name: 'torvalds/linux', commits: 328 }, { name: 'torvalds/GuitarPedal', commits: 195 }] },
  };
  const featured = posterFrames(recap).find(({ id }) => id === 'highlight');
  assert.equal(featured.main, 'GuitarPedal');
  assert.equal(featured.unit, '195 commits in August');
  assert.equal(headline(recap).repo, 'torvalds/GuitarPedal');
  assert.equal(posterFrames(recap).some(({ id }) => id === 'mix'), false);
});

test('the first result supports busy, quiet, and calendar-only profiles', () => {
  assert.equal(headline({ peak: month, activity: { repoCount: 428 } }).big, '428 repositories');
  assert.equal(headline({ peak: month, activity: { commits: 1, pullRequest: { merged: true, url: 'https://github.com/org/docs/pull/42', title: 'Update the guide' } } }).big, 'PR merged in docs');
  assert.equal(headline({ peak: month, longestStreak: 10, streakDates: { start: '2026-08-03', end: '2026-08-12' } }).big, '10 days straight');
  assert.equal(headline({ peak: null }).big, 'A quiet year');
});

test('the 15-second widescreen replay builds 5 beats summing to 15 seconds with climax copy', () => {
  const recap = {
    year: 2026, total: 3731, activeDays: 331, longestStreak: 104, peak: month,
    activity: { commits: 596, repoCount: 3, repos: [{ name: 'torvalds/linux', commits: 328 }, { name: 'torvalds/GuitarPedal', commits: 195 }] },
  };
  const beats = buildReplayBeats(recap);
  assert.equal(beats.length, 5);
  assert.equal(beats.reduce((sum, b) => sum + b.duration, 0), 15000);
  const climax = beats.find((b) => b.id === 'climax');
  assert.equal(climax.feature.big, 'GuitarPedal');
  assert.match(climax.setupLine, /August/);
});

test('the share studio exposes three card styles, five palettes, and 16:9 widescreen format', () => {
  assert.deepEqual(cardStyles.map((s) => s.id), ['editorial', 'bento', 'poster']);
  assert.equal(palettes.length, 5);
  assert.ok(palettes.some((p) => p.light));
  const wide = formats.find((f) => f.id === 'wide');
  assert.deepEqual({ width: wide.width, height: wide.height }, { width: 1600, height: 900 });
});

test('deriveProfileStory personalizes archetypes, defaults, comeback arcs, and signature stamps from real calendar signals', () => {
  const breakout = deriveProfileStory({
    year: 2026, total: 3731, activeDays: 331, longestStreak: 104, peak: month,
    peakDate: { date: '2026-08-14', count: 48 },
    days: Array.from({ length: 365 }, (_, i) => ({ date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, count: i < 331 ? 11 : 0 })),
    weekdays: [{ name: 'Friday', count: 720 }, { name: 'Saturday', count: 300 }, { name: 'Sunday', count: 290 }],
    activity: { commits: 596, repoCount: 3, repos: [{ name: 'torvalds/linux', commits: 328, language: 'C' }, { name: 'torvalds/GuitarPedal', commits: 195 }] },
  });
  assert.equal(breakout.archetype.id, 'breakout');
  assert.equal(breakout.archetype.chimeVariant, 'pluck');
  assert.equal(breakout.archetype.defaultPalette, 'paper');
  assert.match(breakout.signatureLine, /SIDE-PROJECT BREAKOUT/);
  assert.match(breakout.beatsCopy.climaxSetup, /33%/);

  const maintainer = deriveProfileStory({
    year: 2026, total: 2200, activeDays: 300, longestStreak: 40, peak: month,
    profile: { pinned: [{ name: 'awesome', language: 'TypeScript' }] },
    activity: { commits: 450, repoCount: 428, repos: [] },
  });
  assert.equal(maintainer.archetype.id, 'maintainer');
  assert.equal(maintainer.archetype.defaultTrack, 'pulse');
  assert.equal(maintainer.archetype.defaultPalette, 'cobalt');
  assert.equal(maintainer.archetype.chimeVariant, 'arpeggio');
  assert.match(maintainer.signatureLine, /TYPESCRIPT/);

  // Weekend builder + comeback arc
  const days = [
    ...Array.from({ length: 5 }, (_, i) => ({ date: `2026-02-${String(i + 1).padStart(2, '0')}`, count: 2 })),
    ...Array.from({ length: 12 }, (_, i) => ({ date: `2026-03-${String(i + 1).padStart(2, '0')}`, count: 0 })),
    ...Array.from({ length: 10 }, (_, i) => ({ date: `2026-03-${String(i + 13).padStart(2, '0')}`, count: 4 })),
  ];
  const weekend = deriveProfileStory({
    year: 2026, total: 50, activeDays: 15, longestStreak: 10, peak: month, days,
    weekdays: [{ name: 'Saturday', count: 12 }, { name: 'Sunday', count: 10 }, { name: 'Wednesday', count: 8 }],
  });
  assert.equal(weekend.archetype.id, 'weekend');
  assert.equal(weekend.archetype.defaultPalette, 'sunset');
  assert.equal(weekend.comeback.gapDays, 12);
  assert.equal(weekend.comeback.streakDays, 10);
  assert.equal(weekend.comeback.gapMonth, 'March');

  const quiet = deriveProfileStory({ year: 2026, total: 0, activeDays: 0, longestStreak: 0, peak: null });
  assert.equal(quiet.archetype.id, 'quiet');
  assert.match(quiet.signatureLine, /CLEAN SLATE/);
  assert.equal(quiet.score, 12);
  assert.equal(quiet.persona.title, 'CERTIFIED GRASS TOUCHER');
  assert.ok(breakout.score >= 90 && breakout.tier.grade === 'S+');
  assert.equal(breakout.persona.title, 'SIDE-QUEST LEGEND');
  assert.ok(maintainer.score >= 92 && maintainer.persona.title === 'TERMINALLY SHIPPED');
});

test('featured open-source legends roster contains 30 unique valid GitHub handles across defined categories', () => {
  assert.equal(OPEN_SOURCE_LEGENDS.length, 30);
  const validCategories = new Set(LEGEND_CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.id));
  const seen = new Set();
  for (const legend of OPEN_SOURCE_LEGENDS) {
    assert.match(legend.user, /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i);
    assert.ok(!seen.has(legend.user.toLowerCase()), `duplicate handle ${legend.user}`);
    seen.add(legend.user.toLowerCase());
    assert.ok(validCategories.has(legend.category), `unknown category ${legend.category}`);
    assert.ok(legend.name.length > 0 && legend.work.length > 0);
    assert.equal(legendAvatarUrl(legend.user), `https://github.com/${encodeURIComponent(legend.user)}.png?size=96`);
  }
});
