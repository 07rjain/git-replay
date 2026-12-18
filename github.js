import { load } from 'cheerio';

const origin = 'https://github.com';
const monthFormat = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });
const number = (text) => Number(text.replaceAll(',', ''));
const compact = (text) => text.replace(/\s+/g, ' ').trim();
const isoDate = (date) => date.toISOString().slice(0, 10);
const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const emptyCounts = () => ({ commits: 0, pulls: 0, reviews: 0, issues: 0 });
const countKeys = Object.keys(emptyCounts());
const categoryRows = [
  ['octicon-git-pull-request', 'pulls', /^Opened ([\d,]+) (?:other )?pull requests?\b/i],
  ['octicon-eye', 'reviews', /^Reviewed ([\d,]+) pull requests?\b/i],
  ['octicon-issue-opened', 'issues', /^Opened ([\d,]+) (?:other )?issues?\b/i],
];

export class RecapError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

let resumeAt = 0;
async function githubFetch(url, options) {
  if (Date.now() < resumeAt) throw new RecapError('GitHub is busy. Try again in a minute.',503);
  const response = await fetch(url,options);
  if (!response.ok) {
    const {status} = response;
    const api = new URL(url).hostname === 'api.github.com';
    console.warn(JSON.stringify({event:'github_response',api,status}));
    if (!api && [403,429,503].includes(status)) resumeAt = Date.now()+60000;
  }
  return response;
}

function apiHeaders() {
  const headers = { Accept:'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer '+process.env.GITHUB_TOKEN;
  return headers;
}

async function githubPage(path, fragment = false, signal = AbortSignal.timeout(12_000)) {
  let response;
  try {
    response = await githubFetch(new URL(path, origin), {
      headers: fragment ? { 'X-Requested-With': 'XMLHttpRequest', Accept: 'text/html' } : undefined,
      signal,
    });
  } catch (error) {
    if (error instanceof RecapError) throw error;
    throw new RecapError('GitHub took too long to respond. Try again in a moment.', 502);
  }
  if (response.status === 404) throw new RecapError('That GitHub profile couldn’t be found.', 404);
  if ([403, 429].includes(response.status)) {
    throw new RecapError('GitHub is limiting requests right now. Try again in a moment.', 503);
  }
  if (!response.ok) throw new RecapError('GitHub activity is temporarily unavailable.', 502);
  try {
    return load(await response.text());
  } catch {
    throw new RecapError('GitHub didn’t return a complete response. Try again in a moment.', 502);
  }
}

export function readCalendar($, from, through) {
  const labels = new Map($('tool-tip[for]').map((_, el) => [[$(el).attr('for'), compact($(el).text())]]).get());
  const days = [];
  $('td.ContributionCalendar-day[data-date]').each((_, el) => {
    const cell = $(el);
    const date = cell.attr('data-date');
    if (date < from || date > through) return;
    const label = labels.get(cell.attr('id')) ?? '';
    const count = label.match(/^([\d,]+) contributions?\b/i)?.[1];
    if (count || /^no contributions?\b/i.test(label)) {
      days.push({ date, count: count ? number(count) : 0, level: Number(cell.attr('data-level')) || 0 });
    }
  });
  days.sort((a, b) => a.date.localeCompare(b.date));
  const expected = (Date.parse(through) - Date.parse(from)) / 86_400_000 + 1;
  if (days.length !== expected || new Set(days.map(({ date }) => date)).size !== expected) {
    throw new RecapError('GitHub didn’t return a complete calendar for this profile.', 502);
  }
  return days;
}

export function summarizeCalendar(days) {
  let total = 0;
  let activeDays = 0;
  let longestStreak = 0;
  let streak = 0;
  let streakStart = null;
  let streakDates = null;
  let peakDate = null;
  const weekdays = weekdayNames.map((name) => ({ name, count: 0 }));
  const monthly = new Map();
  for (const { date, count } of days) {
    const month = date.slice(0, 7);
    monthly.set(month, (monthly.get(month) ?? 0) + count);
    total += count;
    weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()].count += count;
    if (count > (peakDate?.count ?? 0)) peakDate = { date, count };
    if (count > 0 && streak === 0) streakStart = date;
    streak = count > 0 ? streak + 1 : 0;
    activeDays += Number(count > 0);
    if (streak > longestStreak) {
      longestStreak = streak;
      streakDates = { start: streakStart, end: date };
    }
  }
  const [month, count] = [...monthly].sort((a, b) => b[1] - a[1])[0] ?? [];
  const peak = count ? { month, name: monthFormat.format(new Date(`${month}-01T00:00:00Z`)), count } : null;
  return { total, activeDays, longestStreak, streakDates, peak, peakDate, weekdays, monthly: [...monthly.values()] };
}

export function readMonthActivity($, url, month) {
  const activity = $('.contribution-activity-listing').first();
  const heading = compact(activity.find('[data-sr-feedback]').first().text());
  const date = new Date(`${month}-01T00:00:00Z`);
  if (!heading.startsWith(`${monthFormat.format(date)} `) || !heading.endsWith(month.slice(0, 4))) return null;

  const counts = emptyCounts();
  let repoCount = 0;
  let hasUnparsedCount = false;
  const repos = [];
  const seen = new Set();
  const pullRequests = [];
  activity.find('.TimelineItem').each((_, el) => {
    const item = $(el);
    const badge = item.find('.TimelineItem-badge svg').first();
    const label = compact(item.find('summary, h3, h4').first().text());
    if (badge.hasClass('octicon-repo-push')) {
      const match = label.match(/^Created ([\d,]+) commits? in ([\d,]+) repositor(?:y|ies)\b/i);
      if (!match) { hasUnparsedCount = true; return; }
      counts.commits += number(match[1]);
      repoCount += number(match[2]);
      item.find('a[href]').each((_, el) => {
        const link = $(el);
        const href = link.attr('href');
        const name = href.match(/^\/([\w.-]+\/[\w.-]+)\/commits\?/i)?.[1];
        const count = compact(link.text()).match(/^([\d,]+) commits?$/i)?.[1];
        if (!name || !count || seen.has(name)) return;
        seen.add(name);
        repos.push({ name, commits: number(count), url: `${origin}${href}` });
      });
      return;
    }
    if (badge.hasClass('octicon-flame')) {
      if (/^Created an issue in\b/i.test(label)) counts.issues++;
      if (!/^Created a pull request in\b/i.test(label)) return;
      counts.pulls++;
      const link = item.find('h3 a[data-hovercard-type="pull_request"][href]').first();
      const href = link.attr('href') ?? '';
      if (/^\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(href)) {
        pullRequests.push({ title: compact(link.text()), url: `${origin}${href}`, merged: !!item.find('svg[title="Merged"]').length });
      }
      return;
    }
    const rule = categoryRows.find(([icon]) => badge.hasClass(icon));
    if (!rule) return;
    const match = label.match(rule[2]);
    if (match) counts[rule[1]] += number(match[1]);
    else hasUnparsedCount = true;
  });
  if (hasUnparsedCount) return null;
  repos.sort((a, b) => b.commits - a.commits);
  const pullRequest = pullRequests.find((pr) => pr.merged) ?? pullRequests[0] ?? null;
  return { ...counts, repoCount, repos: repos.slice(0, 3), pullRequest, url };
}

async function getMonthActivity(login, month, through, signal) {
  const [year, monthNumber] = month.split('-').map(Number);
  const monthEnd = isoDate(new Date(Date.UTC(year, monthNumber, 0)));
  const range = `from=${month}-01&to=${through < monthEnd ? through : monthEnd}`;
  const url = `${origin}/${login}?tab=overview&${range}`;
  try {
    const $ = await githubPage(`/${login}?tab=overview&${range}&include_header=no`, true, signal);
    const activity = readMonthActivity($, url, month);
    if (activity) return activity;
  } catch (error) {
    if (!(error instanceof RecapError)) throw error;
  }
  return { url, repos: [], unavailable: true };
}

async function readTimeline({ profile, through, days, peak, activity }) {
  const months = [...new Set(days.filter(({ count }) => count > 0).map(({ date }) => date.slice(0, 7)))];
  const monthsExpected = months.length;
  const signal = AbortSignal.timeout(8_000);
  const result = new Map();
  if (peak && activity && !activity.unavailable) {
    result.set(peak.month, activity);
    months.splice(months.indexOf(peak.month), 1);
  }
  // Use exact monthly windows. The full-year profile fragment only returns the first month of activity.
  for (let index = 0; index < months.length && !signal.aborted; index += 2) {
    await Promise.all(months.slice(index, index + 2).map(async (month) => {
      result.set(month, await getMonthActivity(profile.login, month, through, signal));
    }));
  }
  const annual = { ...emptyCounts(), monthsRead: 0, monthsExpected };
  for (const month of result.values()) {
    if (month.unavailable) continue;
    for (const key of countKeys) annual[key] += month[key];
    annual.monthsRead++;
  }
  return { annual, monthlyActivity: result };
}

export function summarizeEventTimes(events, from, through) {
  const hours = Array(6).fill(0);
  let total = 0;
  let first = through;
  let last = from;
  for (const { created_at: timestamp } of events) {
    if (typeof timestamp !== 'string') continue;
    const date = new Date(timestamp);
    if (!Number.isFinite(date.getTime())) continue;
    const day = isoDate(date);
    if (day < from || day > through) continue;
    hours[Math.floor(date.getUTCHours() / 4)]++;
    total++;
    if (day < first) first = day;
    if (day > last) last = day;
  }
  if (!total) return null;
  return { hours, total, first, last };
}

export function readProfileExtras($) {
  const rawBio = compact($('.user-profile-bio [data-bio-text], .user-profile-bio').first().text());
  const bio = rawBio ? (rawBio.length > 140 ? `${rawBio.slice(0, 137).trimEnd()}…` : rawBio) : null;
  const company = compact($('[itemprop="worksFor"]').first().text()) || null;
  const location = compact($('[itemprop="homeLocation"]').first().text()) || null;
  const seen = new Set();
  const pinned = [];
  $('.pinned-item-list-item').each((_, el) => {
    if (pinned.length >= 6) return;
    const item = $(el);
    const name = compact(item.find('a span.repo').first().text());
    if (!name || seen.has(name)) return;
    seen.add(name);
    const language = compact(item.find('[itemprop="programmingLanguage"]').first().text()) || null;
    pinned.push({ name, language });
  });
  return { bio, company, location, pinned };
}

async function recentActivity(login, from, through, timeoutMs = 4_000) {
  try {
    const response = await githubFetch(`https://api.github.com/users/${login}/events/public?per_page=100`, {
      headers: apiHeaders(),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const events = await response.json();
    return Array.isArray(events) ? summarizeEventTimes(events, from, through) : null;
  } catch {
    return null;
  }
}

export function priorCutoff(now) {
  const year = now.getUTCFullYear() - 1;
  const month = now.getUTCMonth();
  const monthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return isoDate(new Date(Date.UTC(year, month, Math.min(now.getUTCDate(), monthEnd))));
}

async function priorYearActivity(login, now) {
  const through = priorCutoff(now);
  const year = Number(through.slice(0, 4));
  const from = `${year}-01-01`;
  const span = `from=${from}&to=${through}`;
  try {
    const calendar = await githubPage(`/users/${login}/contributions?${span}`, false, AbortSignal.timeout(4_000));
    const { total, activeDays, longestStreak, monthly } = summarizeCalendar(readCalendar(calendar, from, through));
    return { year, through, total, activeDays, longestStreak, monthly, source: `${origin}/${login}?tab=overview&${span}` };
  } catch (error) {
    if (!(error instanceof RecapError)) throw error;
    return null;
  }
}

async function repositoryContext(repos) {
  return Promise.all(repos.map(async (repo) => {
    try {
      const path = repo.name.split('/').map(encodeURIComponent).join('/');
      const response = await githubFetch(`https://api.github.com/repos/${path}`, {
        headers: apiHeaders(),
        signal: AbortSignal.timeout(3_000),
      });
      if (!response.ok) return repo;
      const detail = await response.json();
      const language = typeof detail.language === 'string' ? detail.language : null;
      const stars = Number.isSafeInteger(detail.stargazers_count) && detail.stargazers_count >= 0 ? detail.stargazers_count : null;
      return { ...repo, language, stars };
    } catch {
      return repo;
    }
  }));
}

export async function calendarDays(username, now) {
  const from = now.getUTCFullYear()+'-01-01';
  const through = isoDate(now);
  const calendar = await githubPage(`/users/${username}/contributions?from=${from}&to=${through}`);
  return readCalendar(calendar,from,through);
}

export async function buildPreview(username, now = new Date(), calendar = calendarDays(username,now)) {
  const year = now.getUTCFullYear();
  const from = `${year}-01-01`;
  const through = isoDate(now);
  const span = `from=${from}&to=${through}`;
  const [profile, days] = await Promise.all([githubPage('/'+username),calendar]);
  const login = profile('.vcard-username').first().text().trim();
  if (!/^[\da-z-]{1,39}$/i.test(login)) throw new RecapError('Enter an individual GitHub username.', 404);
  const name = profile('.vcard-fullname').first().text().trim() || login;
  const avatar = profile('meta[property="og:image"]').attr('content');
  const extras = readProfileExtras(profile);

  const summary = summarizeCalendar(days);
  const activity = summary.peak ? await getMonthActivity(login, summary.peak.month, through, AbortSignal.timeout(3500)) : null;
  return {
    profile: {
      login,
      name,
      avatar: avatar?.startsWith('https://avatars.githubusercontent.com/') ? avatar : null,
      ...extras,
    },
    year, from, through, days, ...summary, activity, recent:null,
    source: `${origin}/${login}?tab=overview&${span}`,
  };
}

// Use only a public-read token. Never expose private repository information.
async function annualTimeline(preview) {
  if (!process.env.GITHUB_TOKEN) return readTimeline(preview);
  const {profile,from,through,days} = preview;
  const monthsExpected = new Set(days.filter(day=>day.count).map(day=>day.date.slice(0,7))).size;
  const annual = {...emptyCounts(),monthsExpected,monthsRead:0};
  try {
    const response = await githubFetch('https://api.github.com/graphql',{
      method:'POST',headers:{...apiHeaders(),'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),
      body:JSON.stringify({
        query:`query($login:String!, $from:DateTime!, $to:DateTime!) {
          user(login:$login){ contributionsCollection(from:$from,to:$to) {
            commits:totalCommitContributions pulls:totalPullRequestContributions
            reviews:totalPullRequestReviewContributions issues:totalIssueContributions
          } }
        }`,
        variables:{login:profile.login,from:from+'T00:00:00Z',to:through+'T23:59:59Z'}
      })
    });
    const result = response.ok && await response.json();
    const counts = result?.data?.user?.contributionsCollection;
    if (result.errors || !countKeys.every(k=>Number.isSafeInteger(counts?.[k]))) throw new Error();
    Object.assign(annual,counts,{monthsRead:monthsExpected});
  } catch {
    console.warn(JSON.stringify({event:'annual_unavailable'}));
    return {annual:null,monthlyActivity:new Map()};
  }
  return {annual,monthlyActivity:new Map()};
}

export async function expandRecap(preview, now = new Date()) {
  const { profile: { login }, from, through, peak } = preview;
  const context = preview.activity?.repos.length ? repositoryContext(preview.activity.repos) : null;
  const [{ annual, monthlyActivity }, recent, previous, contextualRepos] = await Promise.all([
    annualTimeline(preview),
    preview.recent ? Promise.resolve(preview.recent) : recentActivity(login, from, through),
    priorYearActivity(login, now),
    context,
  ]);
  const month = monthlyActivity.get(peak?.month) ?? preview.activity;
  const repos = contextualRepos ?? (month?.repos.length ? await repositoryContext(month.repos) : []);
  const activity = month ? { ...month, repos } : null;
  return { ...preview, activity, annual, recent, previous };
}
