import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from 'cheerio';
import { priorCutoff, readCalendar, readMonthActivity, readProfileExtras, summarizeCalendar, summarizeEventTimes } from './github.js';

const cells = [
  ['2026-02-01', '1 contribution', 1],
  ['2026-01-30', 'No contributions', 0],
  ['2026-02-02', '2 contributions', 2],
  ['2026-01-31', '1,001 contributions', 4],
  ['2026-02-03', 'No contributions', 0],
  ['2026-02-04', '32 contributions', 3],
];
const html = `<table><tbody><tr>${cells.map(([date, label, level], index) =>
  `<td id="day-${index}" class="ContributionCalendar-day" data-date="${date}" data-level="${level}"></td>`).join('')}</tr></tbody></table>${cells.map(([date, label], index) =>
  `<tool-tip for="day-${index}">${label} on ${date}.</tool-tip>`).join('')}`;

test('reads daily contribution counts and applies the cutoff before calculating streaks', () => {
  const days = readCalendar(load(html), '2026-01-30', '2026-02-03');
  assert.deepEqual(days.map(({ count }) => count), [0, 1001, 1, 2, 0]);
  const { weekdays, ...summary } = summarizeCalendar(days);
  assert.deepEqual(summary, {
    total: 1004,
    activeDays: 3,
    longestStreak: 3,
    streakDates: { start: '2026-01-31', end: '2026-02-02' },
    peak: { month: '2026-01', name: 'January', count: 1001 },
    peakDate: { date: '2026-01-31', count: 1001 },
    monthly: [1001, 3],
  });
  assert.deepEqual(weekdays.find(({ name }) => name === 'Saturday'), { name: 'Saturday', count: 1001 });
});

test('does not silently turn a missing day into zero activity', () => {
  assert.throws(() => readCalendar(load(html), '2026-01-29', '2026-02-03'), { status: 502 });
});

test('zero activity has no busiest month', () => {
  const { weekdays, ...summary } = summarizeCalendar([{ date: '2026-01-01', count: 0 }]);
  assert.deepEqual(summary, {
    total: 0, activeDays: 0, longestStreak: 0, streakDates: null, peak: null, peakDate: null, monthly: [0],
  });
  assert.ok(weekdays.every(({ count }) => count === 0));
});

test('year comparisons keep the UTC cutoff and clamp an unmatched leap day', () => {
  assert.equal(priorCutoff(new Date('2026-12-03T02:00:00Z')), '2025-12-03');
  assert.equal(priorCutoff(new Date('2024-02-29T23:59:59Z')), '2023-02-28');
  assert.equal(priorCutoff(new Date('2025-03-01T00:01:00Z')), '2024-03-01');
});

test('counts direct timeline highlights and rollups once and keeps private activity unclassified', () => {
  const row = (type, label, content = '') => `<div class="TimelineItem"><div class="TimelineItem-badge"><svg class="octicon-${type}"></svg></div><h4>${label}</h4>${content}</div>`;
  const timeline = load(`<div class="contribution-activity-listing"><h3 data-sr-feedback>January 2026</h3>
    ${row('repo-push', 'Created 1,000 commits in 1 repository', '<a href="/octocat/repo/commits?author=octocat">1,000 commits</a>')}
    ${row('flame', 'Created a pull request in octocat/repo', '<h3><a href="/octocat/repo/pull/42" data-hovercard-type="pull_request">Fix the build</a></h3>')}
    ${row('git-pull-request', 'Opened 1 other pull request in 1 repository')}
    ${row('eye', 'Reviewed 4 pull requests in 1 repository')}
    ${row('flame', 'Created an issue in octocat/repo')}
    ${row('issue-opened', 'Opened 2 other issues in 1 repository')}
    ${row('lock', '6 contributions in private repositories')}
  </div>`);
  const { commits, pulls, reviews, issues, repos, pullRequest } = readMonthActivity(timeline, 'source', '2026-01');
  assert.deepEqual({ commits, pulls, reviews, issues }, { commits: 1000, pulls: 2, reviews: 4, issues: 3 });
  assert.equal(repos[0].commits, 1000);
  assert.equal(pullRequest.title, 'Fix the build');
  assert.equal(readMonthActivity(timeline, 'source', '2026-02'), null);
  const unexpected = load(`<div class="contribution-activity-listing"><h3 data-sr-feedback>January 2026</h3>${row('eye', 'Several reviews')}</div>`);
  assert.equal(readMonthActivity(unexpected, 'source', '2026-01'), null);
});

test('recent activity windows use UTC boundaries and the dates of the actual sample', () => {
  const events = ['2025-12-31T23:59:59Z', '2026-01-02T03:59:59Z', '2026-01-02T04:00:00Z', '2026-01-05T19:00:00-03:00', '2026-01-06T00:00:00Z', 'invalid'];
  assert.deepEqual(summarizeEventTimes(events.map(created_at => ({ created_at })), '2026-01-01', '2026-01-05'), {
    hours: [1, 1, 0, 0, 0, 1], total: 3, first: '2026-01-02', last: '2026-01-05',
  });
});

test('reads bio, org, location, and pinned repository languages from profile HTML', () => {
  const profileHtml = load(`
    <div class="user-profile-bio"><div data-bio-text="Full-time open-sourcerer.">Full-time open-sourcerer.</div></div>
    <span itemprop="worksFor">Open Source</span>
    <span itemprop="homeLocation">Oslo, Norway</span>
    <ol>
      <li class="pinned-item-list-item"><a href="/dev/awesome"><span class="repo">awesome</span></a><span itemprop="programmingLanguage">TypeScript</span></li>
      <li class="pinned-item-list-item"><a href="/dev/cli"><span class="repo">cli</span></a><span itemprop="programmingLanguage">Swift</span></li>
    </ol>
  `);
  assert.deepEqual(readProfileExtras(profileHtml), {
    bio: 'Full-time open-sourcerer.',
    company: 'Open Source',
    location: 'Oslo, Norway',
    pinned: [
      { name: 'awesome', language: 'TypeScript' },
      { name: 'cli', language: 'Swift' },
    ],
  });
});
