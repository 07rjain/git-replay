export const cardStyles = [
  { id: 'editorial', name: 'Editorial', summary: 'Magazine cover type & color block' },
  { id: 'bento', name: 'Bento', summary: 'Modular multi-tile stat grid' },
  { id: 'poster', name: 'Poster', summary: 'Archival print with full calendar' },
];

export const palettes = [
  {
    id: 'obsidian',
    name: 'Obsidian Mint',
    light: false,
    accent: '#3bf5a5',
    secondary: '#9d8cff',
    background: '#0d1017',
    surface: '#161b26',
    border: '#273145',
    text: '#f5f7fb',
    muted: '#9ba6be',
    inkOnAccent: '#091410',
    grid: ['#1c2331', '#184b3b', '#207d5c', '#2ab882', '#3bf5a5'],
  },
  {
    id: 'paper',
    name: 'Editorial Paper',
    light: true,
    accent: '#ff4d2d',
    secondary: '#1d39f6',
    background: '#f5f2eb',
    surface: '#ebe6da',
    border: '#d3ccb9',
    text: '#111216',
    muted: '#5c5850',
    inkOnAccent: '#fffaf5',
    grid: ['#dfd9ca', '#f6c2b4', '#f7957c', '#fb6e4c', '#ff4d2d'],
  },
  {
    id: 'cobalt',
    name: 'Cobalt Butter',
    light: false,
    accent: '#e8ff5a',
    secondary: '#93c5ff',
    background: '#1326c8',
    surface: '#1d33dc',
    border: '#3952f5',
    text: '#f8faff',
    muted: '#b9c6ff',
    inkOnAccent: '#101624',
    grid: ['#253de2', '#4c65e4', '#7e99c2', '#b7cc8d', '#e8ff5a'],
  },
  {
    id: 'sunset',
    name: 'Sunset Ink',
    light: false,
    accent: '#ff6a3d',
    secondary: '#ffd29d',
    background: '#181111',
    surface: '#241918',
    border: '#412b29',
    text: '#fff6f0',
    muted: '#c8aaa3',
    inkOnAccent: '#1c0c08',
    grid: ['#30201f', '#5d3228', '#964731', '#cf5a37', '#ff6a3d'],
  },
  {
    id: 'noir',
    name: 'Noir Gold',
    light: false,
    accent: '#f4c95d',
    secondary: '#c8b8eb',
    background: '#111015',
    surface: '#1b1922',
    border: '#322e3f',
    text: '#faf7f0',
    muted: '#aba4b8',
    inkOnAccent: '#171209',
    grid: ['#25222f', '#54462a', '#876e37', '#be9b48', '#f4c95d'],
  },
];

export const formats = [
  { id: 'wide', name: 'Landscape', dimensions: '16:9', width: 1600, height: 900 },
  { id: 'portrait', name: 'Portrait', dimensions: '4:5', width: 1080, height: 1350 },
  { id: 'square', name: 'Square', dimensions: '1:1', width: 1080, height: 1080 },
  { id: 'story', name: 'Story', dimensions: '9:16', width: 1080, height: 1920 },
];

export const formatNumber = new Intl.NumberFormat('en').format;
const dayFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const formatDate = (date) => dayFormat.format(new Date(`${date}T00:00:00Z`));

export function comparisonChange(current, previous) {
  if (!previous) return current ? 'New activity' : '0%';
  const percent = Math.round((current - previous) / previous * 100);
  return `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${formatNumber(Math.abs(percent))}%`;
}

export function headline(recap) {
  if (recap.feature) return recap.feature;
  const { activity, peak } = recap;
  if (!peak) return { big: 'A quiet year', small: 'No contributions on the visible calendar' };
  if (activity?.repoCount >= 10) return { big: `${formatNumber(activity.repoCount)} repositories`, small: `Touched in ${peak.name} alone` };
  if (activity?.pullRequest?.merged && activity.commits < 20) {
    const repository = new URL(activity.pullRequest.url).pathname.split('/')[2];
    return { big: `PR merged in ${repository}`, small: activity.pullRequest.title, url: activity.pullRequest.url };
  }
  const [lead, second] = activity?.repos ?? [];
  // Feature a second project when it accounts for a substantial part of the month.
  const spotlight = second && activity.commits && second.commits / activity.commits >= .25 ? second : lead;
  if (spotlight) return { big: spotlight.name.split('/')[1], small: `${formatNumber(spotlight.commits)} commits in ${peak.name}`, repo: spotlight.name };
  if (recap.longestStreak >= 7 && recap.streakDates) {
    const { start, end } = recap.streakDates;
    return { big: `${formatNumber(recap.longestStreak)} days straight`, small: `Your longest streak ran from ${formatDate(start)} to ${formatDate(end)}` };
  }
  return { big: peak.name, small: `${formatNumber(peak.count)} contributions in your busiest month` };
}

export function posterFrames(recap) {
  const { total, activeDays, longestStreak, streakDates, peak, activity, annual, previous, year, through } = recap;
  const complete = annual && annual.monthsRead === annual.monthsExpected;
  const work = complete ? [[annual.commits, 'Public commits'], [annual.pulls, 'PRs opened'], [annual.reviews, 'PRs reviewed'], [annual.issues, 'Issues opened']] : [];
  const workStats = work.map(([value, name]) => [formatNumber(value), name]);
  const highlight = headline(recap);
  const frames = [{
    id: 'highlight', name: 'Highlight', main: highlight.big, unit: highlight.small, calendar: true,
    featuredBar: highlight.repo ? (highlight.repo.split('/')[1] || highlight.repo) : null,
    big: peak?.name ?? `${year} overview`,
    small: peak ? `${formatNumber(peak.count)} contributions in ${peak.name}` : 'Public GitHub contribution calendar',
    bars: activity?.repos?.length ? activity.repos.map(({ name, commits }) => [name.split('/')[1] || name, commits]) : null,
    stats: [[formatNumber(total), 'Contributions'], [formatNumber(activeDays), 'Active days'], [`${longestStreak}d`, 'Longest streak']],
  }, {
    id: 'recap', name: 'Year recap', unit: 'Contributions', ...highlight,
    main: formatNumber(total), calendar: true,
    stats: [[formatNumber(activeDays), 'Active days'], [`${longestStreak}d`, 'Longest streak'], ...(complete ? workStats.slice(0, 2) : [])],
  }];
  if (peak) frames.push({
    id: 'peak', name: 'Busiest month', main: peak.name, unit: `${formatNumber(peak.count)} contributions`,
    big: activity?.repos[0]?.name ?? 'Your busiest month',
    small: activity?.repos[0] ? `${formatNumber(activity.repos[0].commits)} commits in the top repo` : `${Math.round(peak.count / Math.max(total, 1) * 100)}% of your contributions so far`,
    bars: activity?.repos.length ? activity.repos.map(({ name, commits }) => [name, commits]) : [[peak.name, peak.count]],
    stats: [[`${Math.round(peak.count / Math.max(total, 1) * 100)}%`, 'Share of year'], [formatNumber(activity?.repoCount ?? 0), 'Active repos'], [formatNumber(total), 'Year total']],
  });
  if (streakDates) frames.push({
    id: 'streak', name: 'Longest streak', main: `${formatNumber(longestStreak)}d`, unit: 'Consecutive active days',
    calendar: true, streakDates,
    big: `${formatDate(streakDates.start)} – ${formatDate(streakDates.end)}`,
    small: `Your longest GitHub streak in ${year}`,
    stats: [[formatNumber(activeDays), 'Active days'], [formatNumber(total), 'Contributions']],
  });
  if (complete) frames.push({
    id: 'mix', name: 'Activity mix', main: formatNumber(annual.commits), unit: 'Public commits',
    stats: workStats.slice(1), big: 'Your public activity', small: `From GitHub’s ${year} activity timeline`,
    bars: work.map(([value, name]) => [name, value]),
  });
  if (previous) {
    const currentEnd = formatDate(through);
    const priorEnd = formatDate(previous.through);
    frames.push({
      id: 'compare', name: 'Year over year', main: comparisonChange(total, previous.total), unit: 'Change in contributions',
      big: `${previous.year} → ${year}`,
      small: currentEnd === priorEnd ? `Through ${currentEnd} in both years` : `${previous.year} through ${priorEnd} · ${year} through ${currentEnd}`,
      bars: [[String(previous.year), previous.total], [String(year), total]],
      stats: [[formatNumber(activeDays), `${year} active days`], [`${longestStreak}d`, `${year} longest streak`]],
    });
  }
  return frames;
}

const monthLongFormat = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' });

function findComebackArc(days) {
  if (!Array.isArray(days) || days.length < 14) return null;
  let best = null;
  let i = 0;
  // Skip leading zeros at the very start of the year so a comeback means returning after prior activity.
  while (i < days.length && days[i].count === 0) i++;
  while (i < days.length) {
    while (i < days.length && days[i].count > 0) i++;
    const gapStart = i;
    while (i < days.length && days[i].count === 0) i++;
    const gapDays = i - gapStart;
    if (gapDays < 6 || i >= days.length) continue;
    const runStart = i;
    while (i < days.length && days[i].count > 0) i++;
    const streakDays = i - runStart;
    if (streakDays < 5) continue;
    const score = streakDays * 1.4 + Math.min(gapDays, 30);
    if (!best || score > best.score) {
      const gapDate = days[gapStart].date;
      best = {
        gapDays,
        gapMonth: monthLongFormat.format(new Date(`${gapDate.slice(0, 7)}-01T00:00:00Z`)),
        streakDays,
        start: days[runStart].date,
        score,
      };
    }
  }
  if (!best) return null;
  const { score: _s, ...arc } = best;
  return arc;
}

export function deriveProfileStory(recap) {
  const {
    year = new Date().getUTCFullYear(),
    total = 0,
    activeDays = 0,
    longestStreak = 0,
    streakDates = null,
    peak = null,
    peakDate = null,
    days = [],
    weekdays = [],
    monthly = [],
    activity = null,
    recent = null,
    profile = {},
  } = recap ?? {};

  const feature = headline(recap);
  const elapsedDays = days.length || Math.max(activeDays, 1);
  const activeRate = total > 0 ? Math.min(100, Math.round((activeDays / elapsedDays) * 100)) : 0;

  const sat = weekdays.find((w) => w.name === 'Saturday')?.count ?? 0;
  const sun = weekdays.find((w) => w.name === 'Sunday')?.count ?? 0;
  const weekendShare = total > 0 && weekdays.length ? Math.round(((sat + sun) / total) * 100) : 0;

  const maxWd = weekdays.reduce((m, w) => Math.max(m, w.count), 0);
  const topWds = maxWd > 0 ? weekdays.filter((w) => w.count === maxWd) : [];
  const topWeekday = topWds.length === 1 ? topWds[0].name : null;

  const avgActiveDay = activeDays > 0 ? total / activeDays : 0;
  const peakDayMultiple = peakDate?.count >= 2 && avgActiveDay > 0
    ? Math.round((peakDate.count / avgActiveDay) * 10) / 10
    : null;

  const activeMonths = monthly.filter((c) => c > 0);
  const avgMonth = activeMonths.length ? activeMonths.reduce((s, c) => s + c, 0) / activeMonths.length : 0;
  const peakMonthMultiple = peak?.count && avgMonth > 0 && activeMonths.length >= 2
    ? Math.round((peak.count / avgMonth) * 10) / 10
    : null;

  let momentum = null;
  if (monthly.length >= 6) {
    const mid = Math.floor(monthly.length / 2);
    const h1 = monthly.slice(0, mid).reduce((s, c) => s + c, 0);
    const h2 = monthly.slice(mid).reduce((s, c) => s + c, 0);
    if (h1 >= 15 && h2 >= 15) {
      const ratio = Math.round((h2 / h1) * 10) / 10;
      if (ratio >= 1.35) momentum = { direction: 'up', ratio, label: `H2 ran ${ratio}× louder than H1` };
      else if (ratio <= 0.72) momentum = { direction: 'down', ratio: Math.round((h1 / h2) * 10) / 10, label: `H1 drove ${Math.round((h1 / (h1 + h2)) * 100)}% of your year` };
    }
  }

  const comeback = findComebackArc(days);

  let clockWindow = null;
  if (recent && recent.total >= 8 && Array.isArray(recent.hours)) {
    const hours = ['00', '04', '08', '12', '16', '20'];
    const maxH = Math.max(...recent.hours);
    const wins = recent.hours.flatMap((c, i) => (c === maxH ? [i] : []));
    if (wins.length === 1 && maxH > 0) {
      const slot = wins[0];
      clockWindow = { slot, label: `${hours[slot]}:00–${hours[slot + 1] ?? '24'}:00 UTC` };
    }
  }

  const langCounts = new Map();
  for (const r of activity?.repos ?? []) {
    if (r.language) langCounts.set(r.language, (langCounts.get(r.language) ?? 0) + 2);
  }
  for (const p of profile?.pinned ?? []) {
    if (p.language) langCounts.set(p.language, (langCounts.get(p.language) ?? 0) + 1);
  }
  const languages = [...langCounts.entries()].sort((a, b) => b[1] - a[1]).map(([lang]) => lang).slice(0, 3);

  const [leadRepo, secondRepo] = activity?.repos ?? [];
  const isBreakout = Boolean(
    secondRepo && activity?.commits && secondRepo.commits / activity.commits >= 0.25 && feature.repo === secondRepo.name
  );
  const breakoutPct = isBreakout ? Math.round((secondRepo.commits / activity.commits) * 100) : 0;
  const leadShare = leadRepo && activity?.commits ? Math.round((leadRepo.commits / activity.commits) * 100) : 0;
  const isMaintainer = (activity?.repoCount ?? 0) >= 10;
  const isFocused = Boolean(!isBreakout && !isMaintainer && leadRepo && leadRepo.commits >= 10 && leadShare >= 65);
  const isWeekend = total >= 20 && weekendShare >= 30;
  const isRelentless = total >= 40 && (activeRate >= 70 || longestStreak >= 45);
  const isComeback = Boolean(comeback && comeback.streakDays >= 7);

  let archetype;
  if (!peak || total === 0) {
    archetype = { id: 'quiet', label: 'Clean slate', defaultPalette: 'noir', defaultTrack: 'lofi', chimeVariant: 'shimmer' };
  } else if (isBreakout) {
    archetype = { id: 'breakout', label: 'Side-project breakout', defaultPalette: 'paper', defaultTrack: 'lofi', chimeVariant: 'pluck' };
  } else if (isMaintainer) {
    archetype = { id: 'maintainer', label: 'Ecosystem maintainer', defaultPalette: 'cobalt', defaultTrack: 'pulse', chimeVariant: 'arpeggio' };
  } else if (isWeekend) {
    archetype = { id: 'weekend', label: 'Weekend builder', defaultPalette: 'sunset', defaultTrack: 'pulse', chimeVariant: 'chord' };
  } else if (isFocused) {
    archetype = { id: 'focused', label: 'Deep-focus builder', defaultPalette: 'obsidian', defaultTrack: 'lofi', chimeVariant: 'pluck' };
  } else if (isComeback) {
    archetype = { id: 'comeback', label: 'Comeback runner', defaultPalette: 'noir', defaultTrack: 'pulse', chimeVariant: 'shimmer' };
  } else if (isRelentless) {
    archetype = { id: 'relentless', label: 'Steady builder', defaultPalette: 'obsidian', defaultTrack: 'lofi', chimeVariant: 'chord' };
  } else {
    archetype = { id: 'builder', label: 'Active shipper', defaultPalette: 'obsidian', defaultTrack: 'lofi', chimeVariant: 'chord' };
  }

  // Personalized Signature Stamp (3 concise factual tags)
  const signatureParts = [];
  if (total === 0) {
    signatureParts.push('CLEAN SLATE', `GITHUB ${year}`);
  } else {
    if (isMaintainer && peak) signatureParts.push(`${formatNumber(activity.repoCount)} REPOS IN ${peak.name.slice(0, 3).toUpperCase()}`);
    else if (isWeekend) signatureParts.push(`${weekendShare}% WEEKEND CODE`);
    else if (activeRate >= 10) signatureParts.push(`${activeRate}% DAYS ACTIVE`);

    if (isBreakout) signatureParts.push('SIDE-PROJECT BREAKOUT');
    else if (isComeback && signatureParts.length < 2) signatureParts.push(`${comeback.streakDays}D COMEBACK`);
    else if (topWeekday) signatureParts.push(`${topWeekday.toUpperCase()} PEAK`);
    else if (longestStreak >= 5) signatureParts.push(`${longestStreak}D STREAK`);

    if (languages[0]) signatureParts.push(languages[0].toUpperCase());
    else if (clockWindow) signatureParts.push(clockWindow.label);
    else if (peakDayMultiple && peakDayMultiple >= 2 && peakDate) signatureParts.push(`${peakDayMultiple}× PEAK DAY`);
    else if (topWeekday && !signatureParts.includes(`${topWeekday.toUpperCase()} PEAK`)) signatureParts.push(`${topWeekday.toUpperCase()} PEAK`);
  }
  const signatureLine = signatureParts.slice(0, 3).join(' · ') || `PUBLIC GITHUB ${year}`;

  // Adaptive 5-beat narrative copy
  const coverSub = profile?.bio
    ? profile.bio
    : total > 0
      ? `Showed up ${formatNumber(activeDays)} days across ${year} (${activeRate}% of the calendar) on @${profile.login || 'github'}.`
      : `A fresh look at @${profile.login || 'github'}’s public ${year} GitHub calendar.`;

  let rhythmKicker = `THE RHYTHM OF ${year}`;
  let rhythmCallout = '';
  if (total === 0) {
    rhythmCallout = 'Every streak starts with day one.';
  } else if (isWeekend) {
    rhythmKicker = 'WEEKEND BUILDER CADENCE';
    const daySuffix = !topWeekday ? '' : ['Saturday', 'Sunday'].includes(topWeekday) ? ` — led by ${topWeekday}s` : ` · busiest day overall: ${topWeekday}`;
    rhythmCallout = `${weekendShare}% of your contributions landed on Saturdays & Sundays${daySuffix}.`;
  } else if (isRelentless) {
    rhythmKicker = `ACTIVE ${activeRate}% OF ${year}`;
    rhythmCallout = `Averaging ${avgActiveDay.toFixed(1)} contributions on every active day${topWeekday ? `, peaking on ${topWeekday}s` : ''}.`;
  } else if (isComeback) {
    rhythmKicker = 'THE COMEBACK ARC';
    rhythmCallout = `After a ${comeback.gapDays}-day pause in ${comeback.gapMonth}, you came back with a ${comeback.streakDays}-day run.`;
  } else if (topWeekday) {
    rhythmCallout = `${topWeekday}s carried your rhythm${clockWindow ? ` · peak window ${clockWindow.label}` : ''}.`;
  }

  let peakKicker = 'YOUR LOUDEST MONTH';
  let peakHeadline = peak ? `${peak.name} <em>hit different.</em>` : 'Waiting for <em>the spark.</em>';
  let peakCallout = '';
  if (peak) {
    if (peakMonthMultiple && peakMonthMultiple >= 1.5) {
      peakKicker = `${peakMonthMultiple}× YOUR TYPICAL MONTH`;
    } else if (momentum) {
      peakKicker = momentum.label.toUpperCase();
    }
    if (peakDate?.count && peakDayMultiple && peakDayMultiple >= 2) {
      peakCallout = `Peak single day: ${formatDate(peakDate.date)} (${formatNumber(peakDate.count)} — ${peakDayMultiple}× your daily average).`;
    } else if (comeback && !isComeback) {
      peakCallout = `Biggest rebound: ${comeback.streakDays} straight days after a ${comeback.gapDays}-day pause in ${comeback.gapMonth}.`;
    } else if (clockWindow) {
      peakCallout = `Most recent public pushes landed between ${clockWindow.label}.`;
    }
  }

  const leadShort = leadRepo?.name.split('/')[1] || leadRepo?.name;
  const climaxSetup = !peak
    ? 'Even quiet chapters belong in the archive.'
    : isBreakout
      ? `Most of ${peak.name} went to ${leadShort} — then one side project took ${breakoutPct}% of the month…`
      : isMaintainer
        ? `Inside ${peak.name}, your work spanned ${formatNumber(activity.repoCount)} different repositories…`
        : isFocused
          ? `${leadShare}% of your ${peak.name} commits went straight into one repository…`
          : feature.repo
            ? `Inside ${peak.name}, one project stole the spotlight…`
            : activity?.pullRequest?.merged
              ? `One milestone stood out in ${peak.name}…`
              : `One stretch defined your ${year}…`;

  const climaxKicker = `✦ ${archetype.label.toUpperCase()}`;

  // Persistent fingerprint tiles for Deep-Dive Bento Explorer
  const fingerprintFacts = [];
  if (total > 0) {
    fingerprintFacts.push({
      label: 'Cadence',
      value: `${activeRate}% active`,
      detail: `${formatNumber(activeDays)} of ${formatNumber(elapsedDays)} elapsed days · avg ${avgActiveDay.toFixed(1)}/active day`,
    });
    fingerprintFacts.push({
      label: 'Schedule split',
      value: isWeekend ? `${weekendShare}% weekend` : `${100 - weekendShare}% weekday`,
      detail: topWeekday ? `${topWeekday} is your strongest day of the week` : 'Balanced across the week',
    });
    if (peakDate?.count && peakDayMultiple) {
      fingerprintFacts.push({
        label: 'Peak day spike',
        value: `${formatNumber(peakDate.count)} on ${formatDate(peakDate.date)}`,
        detail: `${peakDayMultiple}× your active-day average`,
      });
    }
    if (comeback) {
      fingerprintFacts.push({
        label: 'Comeback arc',
        value: `${comeback.streakDays}-day return`,
        detail: `Rebounded after a ${comeback.gapDays}-day quiet stretch in ${comeback.gapMonth}`,
      });
    } else if (momentum) {
      fingerprintFacts.push({
        label: 'Year arc',
        value: momentum.direction === 'up' ? `${momentum.ratio}× H2 surge` : 'Front-loaded year',
        detail: momentum.label,
      });
    } else if (languages.length) {
      fingerprintFacts.push({
        label: 'Visible stack',
        value: languages.join(' · '),
        detail: 'Detected from pinned & peak-month repositories',
      });
    } else if (streakDates) {
      fingerprintFacts.push({
        label: 'Best run',
        value: `${formatNumber(longestStreak)} days straight`,
        detail: `${formatDate(streakDates.start)} – ${formatDate(streakDates.end)}`,
      });
    }
  }

  // Verifiable 0–100 Dev Aura Score (4 transparent components from real calendar data)
  const consistencyPts = total > 0 ? Math.min(30, Math.round((activeRate / 85) * 30)) : 0;
  const volumePts = total > 0 ? Math.min(30, Math.round((Math.log10(total + 1) / Math.log10(3500)) * 30)) : 0;
  const streakPts = longestStreak > 0 ? Math.min(20, Math.round((Math.log10(longestStreak + 1) / Math.log10(100)) * 20)) : 0;
  const repoBonus = Math.min(10, Math.round(Math.log10((activity?.repoCount || (total > 0 ? 1 : 0)) + 1) * 5));
  const peakBonus = peak?.count ? Math.min(10, Math.round(Math.log10(peak.count + 1) * 3.5)) : 0;
  const impactPts = total > 0 ? Math.min(20, repoBonus + peakBonus) : 0;
  const score = total === 0 ? 12 : Math.max(18, Math.min(99, consistencyPts + volumePts + streakPts + impactPts));

  const tier = score >= 92
    ? { grade: 'S+', label: 'MYTHIC', aura: '+9,900 AURA' }
    : score >= 84
      ? { grade: 'S', label: 'LOCKED IN', aura: '+5,400 AURA' }
      : score >= 72
        ? { grade: 'A+', label: 'COOKING', aura: '+2,800 AURA' }
        : score >= 58
          ? { grade: 'A', label: 'SOLID', aura: '+1,400 AURA' }
          : score >= 40
            ? { grade: 'B', label: 'CHILL', aura: '+600 AURA' }
            : score >= 20
              ? { grade: 'C', label: 'WARMING UP', aura: '+250 AURA' }
              : { grade: 'G', label: 'GRASS TOUCHER', aura: '+100 PEACE' };

  const personaMap = {
    breakout: {
      title: 'SIDE-QUEST LEGEND',
      verdict: `Shipped ${leadShort || 'core work'} all ${peak?.name || year}, then casually dropped ${feature.big} for ${breakoutPct}% of the month. Unreal.`,
    },
    maintainer: {
      title: 'TERMINALLY SHIPPED',
      verdict: `${formatNumber(activity?.repoCount ?? 0)} repos touched in ${peak?.name || year} alone. Does your keyboard even cool down?`,
    },
    weekend: {
      title: 'WEEKEND MENACE',
      verdict: `${weekendShare}% of your commits landed on Saturdays & Sundays. Rest days are apparently optional.`,
    },
    focused: {
      title: 'TUNNEL-VISION BUILDER',
      verdict: `${leadShare}% of your ${peak?.name || year} commits went straight into ${leadShort || feature.big}. Zero side quests, pure lock-in.`,
    },
    comeback: {
      title: 'MAIN CHARACTER ARC',
      verdict: `Disappeared for ${comeback?.gapDays ?? 7} days in ${comeback?.gapMonth ?? year}, then locked back in for a ${comeback?.streakDays ?? 7}-day heater.`,
    },
    relentless: {
      title: 'NO DAYS OFF',
      verdict: `Showed up ${activeRate}% of ${year} with a ${formatNumber(longestStreak)}-day streak. Actual NPCs could never.`,
    },
    quiet: {
      title: 'CERTIFIED GRASS TOUCHER',
      verdict: `Zero public commits on the ${year} calendar. Either you live in stealth repos or you actually go outside.`,
    },
    builder: {
      title: 'QUIET COOKER',
      verdict: `${formatNumber(total)} contributions logged across ${formatNumber(activeDays)} active days. Low noise, real commits.`,
    },
  };
  const persona = personaMap[archetype.id] ?? personaMap.builder;

  const badges = [];
  if (total === 0) {
    badges.push('TOUCHED GRASS', 'STEALTH MODE');
  } else {
    if (longestStreak >= 100) badges.push('100D+ STREAK');
    else if (longestStreak >= 30) badges.push('30D+ STREAK');
    if (isBreakout) badges.push('SIDE-QUEST ARC');
    if (isMaintainer) badges.push('MULTI-REPO DEMON');
    if (weekendShare >= 30) badges.push('WEEKEND MENACE');
    if (activeRate >= 85) badges.push('NO DAYS OFF');
    if (peakDayMultiple && peakDayMultiple >= 5) badges.push(`${peakDayMultiple}× SPIKE DAY`);
    if (comeback) badges.push('COMEBACK ARC');
    if (languages[0]) badges.push(languages[0].toUpperCase());
  }

  return {
    archetype,
    score,
    scoreBreakdown: { consistencyPts, volumePts, streakPts, impactPts },
    tier,
    persona,
    badges: [...new Set(badges)].slice(0, 3),
    activeRate,
    weekendShare,
    topWeekday,
    avgActiveDay: Math.round(avgActiveDay * 10) / 10,
    peakDayMultiple,
    peakMonthMultiple,
    momentum,
    comeback,
    clockWindow,
    languages,
    signatureParts,
    signatureLine,
    fingerprintFacts: fingerprintFacts.slice(0, 4),
    beatsCopy: {
      coverSub,
      rhythmKicker,
      rhythmCallout,
      peakKicker,
      peakHeadline,
      peakCallout,
      climaxSetup,
      climaxKicker,
    },
  };
}

export function buildReplayBeats(recap) {
  const { total, activeDays, longestStreak } = recap;
  const feature = headline(recap);
  const story = deriveProfileStory(recap);

  return [
    { id: 'cover', label: 'Opening', theme: 'paper', duration: 2500, story },
    { id: 'rhythm', label: 'Rhythm', theme: 'obsidian', duration: 3300, story },
    { id: 'peak', label: 'Peak', theme: 'tangerine', duration: 3200, story },
    {
      id: 'climax',
      label: 'Spotlight',
      theme: 'cobalt',
      duration: 3600,
      revealAt: 850,
      setupLine: story.beatsCopy.climaxSetup,
      chimeVariant: story.archetype.chimeVariant,
      feature,
      story,
    },
    { id: 'finale', label: 'Finale', theme: 'noir', duration: 2400, total, activeDays, longestStreak, feature, story },
  ];
}

// --- Canvas Drawing Utilities ---

function setFont(ctx, { size, weight = 700, family = 'Bricolage Grotesque', italic = false }) {
  const fallback = family.includes('Mono') ? 'monospace' : family.includes('Serif') ? 'Georgia, serif' : 'system-ui, sans-serif';
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${Math.round(size)}px "${family}", ${fallback}`;
}

function fitText(ctx, text, x, y, { size, minSize = 20, weight = 700, family = 'Bricolage Grotesque', italic = false, color, max, align = 'left' }) {
  let s = size;
  let value = String(text ?? '');
  setFont(ctx, { size: s, weight, family, italic });
  while (ctx.measureText(value).width > max && s > minSize) {
    s -= 2;
    setFont(ctx, { size: s, weight, family, italic });
  }
  if (ctx.measureText(value).width > max) {
    while (value.length > 1 && ctx.measureText(`${value}…`).width > max) value = value.slice(0, -1);
    value += '…';
  }
  ctx.save();
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.restore();
  return s;
}

function wrapText(ctx, text, x, y, { size, lineHeight, maxWidth, maxLines = 2, weight = 500, family = 'Plus Jakarta Sans', italic = false, color }) {
  setFont(ctx, { size, weight, family, italic });
  const words = String(text ?? '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last).width > maxWidth) last = `${last.slice(0, -2)}…`;
    lines[maxLines - 1] = last;
  }
  ctx.fillStyle = color;
  lines.forEach((l, idx) => ctx.fillText(l, x, y + idx * lineHeight));
  return lines.length;
}

function roundRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 1.5) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawAvatar(ctx, x, y, size, radius, avatar, profile, palette) {
  roundRect(ctx, x, y, size, size, radius, palette.surface, palette.border, 1.5);
  if (avatar) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, radius);
    ctx.clip();
    ctx.drawImage(avatar, x, y, size, size);
    ctx.restore();
  } else {
    fitText(ctx, profile.login.slice(0, 1).toUpperCase(), x + size / 2, y + size * 0.68, {
      size: size * 0.5, weight: 800, family: 'Bricolage Grotesque', color: palette.accent, max: size, align: 'center',
    });
  }
}

function drawCalendar(ctx, x, y, w, h, recap, palette, streakDates = null, peakMonth = null) {
  const { year, days } = recap;
  const first = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  const byDate = new Map(days.map((d) => [d.date, d.level]));
  const totalDays = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
  const weeks = Math.ceil((first + totalDays) / 7);
  const pitchX = w / weeks;
  const pitchY = h / 7;
  const pitch = Math.min(pitchX, pitchY);
  const gap = Math.max(2, pitch * 0.22);
  const cell = Math.max(3, pitch - gap);
  const offsetX = x + (w - weeks * pitch) / 2;
  const offsetY = y + (h - 7 * pitch) / 2;

  const date = new Date(Date.UTC(year, 0, 1));
  for (let i = first; date.getUTCFullYear() === year; i++, date.setUTCDate(date.getUTCDate() + 1)) {
    const iso = date.toISOString().slice(0, 10);
    const col = Math.floor(i / 7);
    const row = i % 7;
    const rawLevel = byDate.get(iso) ?? 0;
    let level = rawLevel;
    let alpha = 1;
    if (streakDates) {
      const inRange = iso >= streakDates.start && iso <= streakDates.end;
      if (!inRange) { level = 0; alpha = 0.55; }
    } else if (peakMonth && !iso.startsWith(peakMonth)) {
      alpha = rawLevel > 0 ? 0.38 : 0.7;
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRect(ctx, offsetX + col * pitch, offsetY + row * pitch, cell, cell, Math.max(1.5, cell * 0.22), palette.grid[level]);
    ctx.restore();
  }
}

function drawMonthlyMiniBars(ctx, x, y, w, h, monthly, peakIndex, palette) {
  const counts = monthly?.length ? monthly : Array(12).fill(0);
  const max = Math.max(...counts, 1);
  const barW = w / counts.length;
  const gap = Math.max(4, barW * 0.26);
  const innerW = Math.max(4, barW - gap);
  const letters = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  counts.forEach((value, idx) => {
    const ratio = value / max;
    const bh = Math.max(6, (h - 28) * ratio);
    const bx = x + idx * barW + gap / 2;
    const by = y + (h - 26) - bh;
    const isPeak = idx === peakIndex && value > 0;
    roundRect(ctx, bx, by, innerW, bh, Math.min(6, innerW / 2), isPeak ? palette.accent : palette.border);
    fitText(ctx, letters[idx] || '', bx + innerW / 2, y + h - 4, {
      size: 14, minSize: 11, weight: 600, family: 'JetBrains Mono',
      color: isPeak ? palette.accent : palette.muted, max: barW, align: 'center',
    });
  });
}

function drawProofBars(ctx, x, y, w, bars, palette, maxRows = 3, rowGap = 54, featuredName = null) {
  const items = bars.slice(0, maxRows);
  const max = Math.max(...items.map(([, v]) => v), 1);
  items.forEach(([name, value], idx) => {
    const isFeatured = featuredName ? name === featuredName : idx === 0;
    const ry = y + idx * rowGap;
    fitText(ctx, name, x, ry, { size: 20, minSize: 14, weight: isFeatured ? 700 : 600, family: 'Plus Jakarta Sans', color: palette.text, max: w * 0.72 });
    fitText(ctx, formatNumber(value), x + w, ry, { size: 18, minSize: 13, weight: 600, family: 'JetBrains Mono', color: isFeatured ? palette.accent : palette.muted, max: w * 0.26, align: 'right' });
    roundRect(ctx, x, ry + 12, w, 8, 4, palette.border);
    if (value > 0) roundRect(ctx, x, ry + 12, Math.max(10, w * (value / max)), 8, 4, isFeatured ? palette.accent : palette.secondary);
  });
}

function drawEditorialCard(ctx, width, height, recap, frame, palette, avatar, story) {
  const isWide = width > height;
  const pad = isWide ? 64 : 68;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  // Base background + subtle ambient editorial glow
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.85, height * 0.16, 20, width * 0.85, height * 0.16, Math.max(width, height) * 0.7);
  glow.addColorStop(0, `${palette.accent}${palette.light ? '28' : '30'}`);
  glow.addColorStop(0.55, `${palette.secondary}${palette.light ? '10' : '16'}`);
  glow.addColorStop(1, `${palette.background}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle editorial border frame
  roundRect(ctx, pad * 0.45, pad * 0.45, width - pad * 0.9, height - pad * 0.9, 22, null, palette.border, 1.5);

  // Top masthead
  const topY = pad + 18;
  roundRect(ctx, pad, topY - 14, 14, 14, 3, palette.accent);
  fitText(ctx, 'GIT REPLAY', pad + 24, topY, { size: 20, weight: 700, family: 'JetBrains Mono', color: palette.text, max: 300 });
  fitText(ctx, `SCORE ${story.score}/100 · ${story.tier.grade} TIER · ${story.persona.title}`, width - pad, topY, {
    size: 17, minSize: 12, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: innerW * 0.62, align: 'right',
  });

  // Top hairline
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, topY + 24);
  ctx.lineTo(width - pad, topY + 24);
  ctx.stroke();

  if (isWide) {
    // 16:9 Widescreen Editorial Magazine Spread
    const leftW = innerW * 0.57;
    const rightX = pad + leftW + 48;
    const rightW = innerW - leftW - 48;

    // Profile row
    drawAvatar(ctx, pad, topY + 52, 62, 16, avatar, recap.profile, palette);
    fitText(ctx, recap.profile.name, pad + 78, topY + 78, { size: 28, weight: 700, family: 'Plus Jakarta Sans', color: palette.text, max: leftW - 90 });
    fitText(ctx, `@${recap.profile.login}`, pad + 78, topY + 104, { size: 18, weight: 500, family: 'JetBrains Mono', color: palette.muted, max: leftW - 90 });

    // Monumental spotlight title
    fitText(ctx, `✦ ${frame.name.toUpperCase()}`, pad, topY + 186, { size: 19, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: leftW });
    fitText(ctx, frame.main, pad - 4, topY + 322, { size: 138, minSize: 52, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: leftW });
    wrapText(ctx, frame.unit, pad, topY + 382, {
      size: 36, lineHeight: 44, maxWidth: leftW, maxLines: 2, weight: 400, family: 'Instrument Serif', italic: true, color: palette.accent,
    });

    // Data-driven personal signature badge
    const sigText = story.signatureLine;
    const sigY = topY + 498;
    roundRect(ctx, pad, sigY, Math.min(leftW, innerW * 0.54), 42, 999, palette.surface, palette.border, 1.5);
    fitText(ctx, sigText, pad + 20, sigY + 26, {
      size: 14, minSize: 11, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: Math.min(leftW, innerW * 0.54) - 40,
    });

    // Bottom horizontal stat strip on left
    const stats = (frame.stats ?? []).slice(0, 3);
    const statY = height - pad - 88;
    ctx.strokeStyle = palette.border;
    ctx.beginPath();
    ctx.moveTo(pad, statY - 34);
    ctx.lineTo(pad + leftW, statY - 34);
    ctx.stroke();
    stats.forEach(([val, lbl], idx) => {
      const sx = pad + idx * (leftW / Math.max(stats.length, 1));
      fitText(ctx, val, sx, statY + 14, { size: 44, minSize: 24, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: leftW / 3 - 14 });
      fitText(ctx, lbl.toUpperCase(), sx, statY + 42, { size: 14, minSize: 11, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: leftW / 3 - 14 });
    });

    // Right column editorial panel
    const panelTop = topY + 52;
    const panelH = height - pad - panelTop - 44;
    roundRect(ctx, rightX, panelTop, rightW, panelH, 24, palette.surface, palette.border, 1.5);
    const px = rightX + 34;
    const pw = rightW - 68;

    fitText(ctx, frame.bars ? 'THE PROOF BEHIND THE MOMENT' : 'THE YEAR IN MOTION', px, panelTop + 44, {
      size: 15, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: pw,
    });

    if (frame.bars?.length) {
      drawProofBars(ctx, px, panelTop + 98, pw, frame.bars, palette, 3, 62, frame.featuredBar);
      const calTop = panelTop + 305;
      fitText(ctx, 'CONTRIBUTION RHYTHM', px, calTop - 16, { size: 13, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: pw });
      drawCalendar(ctx, px, calTop, pw, panelH - (calTop - panelTop) - 76, recap, palette, frame.streakDates, recap.peak?.month);
    } else {
      const peakIdx = recap.peak ? Number(recap.peak.month.slice(-2)) - 1 : -1;
      drawMonthlyMiniBars(ctx, px, panelTop + 86, pw, 210, recap.monthly, peakIdx, palette);
      drawCalendar(ctx, px, panelTop + 325, pw, panelH - 400, recap, palette, frame.streakDates, recap.peak?.month);
    }

    fitText(ctx, `THROUGH ${formatDate(recap.through).toUpperCase()} UTC`, px, panelTop + panelH - 28, {
      size: 14, weight: 500, family: 'JetBrains Mono', color: palette.muted, max: pw,
    });
  } else {
    // Portrait / Square / Story vertical magazine cover
    const scale = height / 1350;
    const avatarSize = Math.round(76 * Math.min(1, scale + 0.15));
    drawAvatar(ctx, pad, topY + 52 * scale, avatarSize, 18, avatar, recap.profile, palette);
    fitText(ctx, recap.profile.name, pad + avatarSize + 20, topY + 84 * scale, { size: 34, weight: 700, family: 'Plus Jakarta Sans', color: palette.text, max: innerW - avatarSize - 24 });
    fitText(ctx, `@${recap.profile.login}`, pad + avatarSize + 20, topY + 118 * scale, { size: 21, weight: 500, family: 'JetBrains Mono', color: palette.muted, max: innerW - avatarSize - 24 });

    const heroY = topY + 280 * scale;
    fitText(ctx, `✦ ${frame.name.toUpperCase()}`, pad, heroY - 96 * scale, { size: 21, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: innerW });
    fitText(ctx, frame.main, pad - 4, heroY + 24 * scale, { size: 136, minSize: 54, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: innerW });
    wrapText(ctx, frame.unit, pad, heroY + 88 * scale, {
      size: 40, lineHeight: 48, maxWidth: innerW, maxLines: 2, weight: 400, family: 'Instrument Serif', italic: true, color: palette.accent,
    });

    const boxTop = topY + 465 * scale;
    const boxH = Math.max(250, 385 * scale);
    roundRect(ctx, pad, boxTop, innerW, boxH, 24, palette.surface, palette.border, 1.5);
    if (frame.bars?.length) {
      drawProofBars(ctx, pad + 34, boxTop + 62, innerW - 68, frame.bars, palette, 3, Math.max(56, 72 * scale), frame.featuredBar);
      if (height >= 1200) {
        drawCalendar(ctx, pad + 34, boxTop + boxH - 132, innerW - 68, 104, recap, palette, frame.streakDates, recap.peak?.month);
      }
    } else {
      drawCalendar(ctx, pad + 32, boxTop + 42, innerW - 64, boxH - 84, recap, palette, frame.streakDates, recap.peak?.month);
    }

    const stats = (frame.stats ?? []).slice(0, 3);
    const statY = height - pad - 110;
    stats.forEach(([val, lbl], idx) => {
      const sx = pad + idx * (innerW / Math.max(stats.length, 1));
      fitText(ctx, val, sx, statY, { size: 52, minSize: 28, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: innerW / 3 - 16 });
      fitText(ctx, lbl.toUpperCase(), sx, statY + 34, { size: 17, minSize: 12, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: innerW / 3 - 16 });
    });

    fitText(ctx, story.signatureLine, pad, height - pad - 8, { size: 15, minSize: 11, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: innerW * 0.67 });
    fitText(ctx, `THROUGH ${formatDate(recap.through).toUpperCase()} UTC`, width - pad, height - pad - 8, {
      size: 15, minSize: 11, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: innerW * 0.31, align: 'right',
    });
  }
}

function drawBentoCard(ctx, width, height, recap, frame, palette, avatar, story) {
  const isWide = width > height;
  const pad = isWide ? 48 : 54;
  const gap = isWide ? 20 : 22;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);

  const drawTile = (x, y, w, h, accented = false) => {
    roundRect(ctx, x, y, w, h, 24, accented ? palette.accent : palette.surface, accented ? null : palette.border, 1.5);
  };

  const peakIdx = recap.peak ? Number(recap.peak.month.slice(-2)) - 1 : -1;

  if (isWide) {
    // 16:9 3-column Modular Bento Grid
    const topH = innerH * 0.56;
    const botH = innerH - topH - gap;
    const col1W = innerW * 0.44;
    const col2W = innerW * 0.28;
    const col3W = innerW - col1W - col2W - gap * 2;

    // Tile 1: Accent Hero Highlight
    drawTile(pad, pad, col1W, topH, true);
    drawAvatar(ctx, pad + 32, pad + 32, 56, 16, avatar, recap.profile, palette);
    fitText(ctx, `@${recap.profile.login}`, pad + 102, pad + 58, { size: 22, weight: 700, family: 'JetBrains Mono', color: palette.inkOnAccent, max: col1W - 140 });
    fitText(ctx, `${story.score}/100 · ${story.tier.grade} TIER · ${story.persona.title}`, pad + 102, pad + 82, { size: 14, minSize: 11, weight: 700, family: 'JetBrains Mono', color: palette.inkOnAccent, max: col1W - 140 });
    fitText(ctx, frame.name.toUpperCase(), pad + 32, pad + 158, { size: 17, weight: 700, family: 'JetBrains Mono', color: palette.inkOnAccent, max: col1W - 64 });
    fitText(ctx, frame.main, pad + 28, pad + 284, { size: 108, minSize: 44, weight: 800, family: 'Bricolage Grotesque', color: palette.inkOnAccent, max: col1W - 56 });
    wrapText(ctx, frame.unit, pad + 32, pad + 342, {
      size: 28, lineHeight: 35, maxWidth: col1W - 64, maxLines: 2, weight: 600, family: 'Plus Jakarta Sans', color: palette.inkOnAccent,
    });

    // Tile 2: Contributions + Active Days stacked
    const t2x = pad + col1W + gap;
    const halfTop = (topH - gap) / 2;
    drawTile(t2x, pad, col2W, halfTop);
    fitText(ctx, 'CONTRIBUTIONS', t2x + 28, pad + 42, { size: 15, weight: 700, family: 'JetBrains Mono', color: palette.muted, max: col2W - 56 });
    fitText(ctx, formatNumber(recap.total), t2x + 26, pad + 126, { size: 72, minSize: 38, weight: 800, family: 'Bricolage Grotesque', color: palette.accent, max: col2W - 52 });
    fitText(ctx, `${formatNumber(recap.activeDays)} active days`, t2x + 28, pad + halfTop - 24, { size: 18, weight: 600, family: 'Plus Jakarta Sans', color: palette.text, max: col2W - 56 });

    drawTile(t2x, pad + halfTop + gap, col2W, halfTop);
    fitText(ctx, 'LONGEST STREAK', t2x + 28, pad + halfTop + gap + 42, { size: 15, weight: 700, family: 'JetBrains Mono', color: palette.muted, max: col2W - 56 });
    fitText(ctx, `${formatNumber(recap.longestStreak)}d`, t2x + 26, pad + halfTop + gap + 126, { size: 72, minSize: 38, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: col2W - 52 });
    fitText(ctx, recap.streakDates ? `${formatDate(recap.streakDates.start)} – ${formatDate(recap.streakDates.end)}` : 'Consecutive active days', t2x + 28, pad + topH - 24, {
      size: 16, weight: 500, family: 'JetBrains Mono', color: palette.muted, max: col2W - 56,
    });

    // Tile 3: Peak Month / Top Repos
    const t3x = t2x + col2W + gap;
    drawTile(t3x, pad, col3W, topH);
    fitText(ctx, recap.peak ? `${recap.peak.name.toUpperCase()} BREAKDOWN` : 'ACTIVITY', t3x + 28, pad + 42, { size: 15, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: col3W - 56 });
    if (frame.bars?.length) {
      drawProofBars(ctx, t3x + 28, pad + 98, col3W - 56, frame.bars, palette, 4, 72, frame.featuredBar);
    } else {
      fitText(ctx, recap.peak?.name ?? 'Quiet year', t3x + 28, pad + 130, { size: 52, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: col3W - 56 });
      drawMonthlyMiniBars(ctx, t3x + 28, pad + 170, col3W - 56, topH - 200, recap.monthly, peakIdx, palette);
    }

    // Bottom Row: Calendar Tile (left 62%) + Monthly Equalizer Tile (right 38%)
    const botY = pad + topH + gap;
    const calW = innerW * 0.62;
    const eqW = innerW - calW - gap;
    drawTile(pad, botY, calW, botH);
    fitText(ctx, story.signatureLine, pad + 30, botY + 38, { size: 14, minSize: 11, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: calW * 0.66 });
    fitText(ctx, `THROUGH ${formatDate(recap.through).toUpperCase()} UTC`, pad + calW - 30, botY + 38, { size: 14, minSize: 11, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: calW * 0.30, align: 'right' });
    drawCalendar(ctx, pad + 30, botY + 60, calW - 60, botH - 86, recap, palette, frame.streakDates, recap.peak?.month);

    drawTile(pad + calW + gap, botY, eqW, botH);
    fitText(ctx, 'MONTHLY PULSE', pad + calW + gap + 28, botY + 38, { size: 15, weight: 700, family: 'JetBrains Mono', color: palette.muted, max: eqW - 56 });
    fitText(ctx, recap.peak ? `${recap.peak.name} peak` : '0 active', pad + calW + gap + eqW - 28, botY + 38, { size: 15, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: eqW * 0.45, align: 'right' });
    drawMonthlyMiniBars(ctx, pad + calW + gap + 28, botY + 64, eqW - 56, botH - 84, recap.monthly, peakIdx, palette);
  } else {
    // Portrait / Square / Story Modular Bento
    const headerH = 104;
    drawTile(pad, pad, innerW, headerH);
    drawAvatar(ctx, pad + 20, pad + 20, 64, 16, avatar, recap.profile, palette);
    fitText(ctx, recap.profile.name, pad + 100, pad + 52, { size: 30, weight: 700, family: 'Plus Jakarta Sans', color: palette.text, max: innerW - 300 });
    fitText(ctx, `@${recap.profile.login}`, pad + 100, pad + 82, { size: 18, weight: 500, family: 'JetBrains Mono', color: palette.muted, max: innerW - 300 });
    fitText(ctx, `GIT REPLAY ${recap.year}`, width - pad - 24, pad + 60, { size: 18, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: 210, align: 'right' });

    const remainH = innerH - headerH - gap;
    const heroH = remainH * 0.34;
    const midH = remainH * 0.25;
    const botH = remainH - heroH - midH - gap * 2;

    // Accent Hero Tile
    const heroY = pad + headerH + gap;
    drawTile(pad, heroY, innerW, heroH, true);
    fitText(ctx, `✦ ${frame.name.toUpperCase()}`, pad + 32, heroY + 46, { size: 19, weight: 700, family: 'JetBrains Mono', color: palette.inkOnAccent, max: innerW - 64 });
    fitText(ctx, frame.main, pad + 28, heroY + heroH * 0.58, { size: 112, minSize: 48, weight: 800, family: 'Bricolage Grotesque', color: palette.inkOnAccent, max: innerW - 56 });
    wrapText(ctx, frame.unit, pad + 32, heroY + heroH * 0.78, {
      size: 28, lineHeight: 34, maxWidth: innerW - 64, maxLines: 2, weight: 600, family: 'Plus Jakarta Sans', color: palette.inkOnAccent,
    });

    // Mid Row: 2 Stat Tiles
    const midY = heroY + heroH + gap;
    const halfW = (innerW - gap) / 2;
    drawTile(pad, midY, halfW, midH);
    fitText(ctx, 'CONTRIBUTIONS', pad + 28, midY + 44, { size: 16, weight: 700, family: 'JetBrains Mono', color: palette.muted, max: halfW - 56 });
    fitText(ctx, formatNumber(recap.total), pad + 26, midY + midH * 0.62, { size: 72, minSize: 40, weight: 800, family: 'Bricolage Grotesque', color: palette.accent, max: halfW - 52 });
    fitText(ctx, `${formatNumber(recap.activeDays)} active days`, pad + 28, midY + midH - 28, { size: 19, weight: 600, family: 'Plus Jakarta Sans', color: palette.text, max: halfW - 56 });

    drawTile(pad + halfW + gap, midY, halfW, midH);
    fitText(ctx, 'LONGEST STREAK', pad + halfW + gap + 28, midY + 44, { size: 16, weight: 700, family: 'JetBrains Mono', color: palette.muted, max: halfW - 56 });
    fitText(ctx, `${formatNumber(recap.longestStreak)}d`, pad + halfW + gap + 26, midY + midH * 0.62, { size: 72, minSize: 40, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: halfW - 52 });
    fitText(ctx, recap.peak ? `Peak: ${recap.peak.name}` : 'Quiet calendar', pad + halfW + gap + 28, midY + midH - 28, { size: 19, weight: 600, family: 'Plus Jakarta Sans', color: palette.muted, max: halfW - 56 });

    // Bottom Tile: Calendar + Proof Bars (when tall)
    const botY = midY + midH + gap;
    drawTile(pad, botY, innerW, botH);
    fitText(ctx, story.signatureLine, pad + 30, botY + 42, { size: 15, minSize: 11, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: innerW * 0.65 });
    fitText(ctx, `THROUGH ${formatDate(recap.through).toUpperCase()} UTC`, width - pad - 30, botY + 42, { size: 14, minSize: 11, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: innerW * 0.31, align: 'right' });
    if (height >= 1450 && frame.bars?.length) {
      drawProofBars(ctx, pad + 30, botY + 96, innerW - 60, frame.bars, palette, 3, 72, frame.featuredBar);
      drawCalendar(ctx, pad + 30, botY + 340, innerW - 60, botH - 375, recap, palette, frame.streakDates, recap.peak?.month);
    } else {
      drawCalendar(ctx, pad + 30, botY + 68, innerW - 60, botH - 96, recap, palette, frame.streakDates, recap.peak?.month);
    }
  }
}

function drawPosterCard(ctx, width, height, recap, frame, palette, avatar, story) {
  const isWide = width > height;
  const pad = isWide ? 60 : 68;
  const innerW = width - pad * 2;

  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);

  // Corner archival crop marks
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2.5;
  const m = 26;
  const c = 20;
  [[m, m, 1, 1], [width - m, m, -1, 1], [m, height - m, 1, -1], [width - m, height - m, -1, -1]].forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx + dx * c, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * c);
    ctx.stroke();
  });

  // Top masthead
  fitText(ctx, 'GIT REPLAY ARCHIVE', pad, pad + 14, { size: 19, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: 360 });
  fitText(ctx, `SCORE ${story.score}/100 (${story.tier.grade}) · @${recap.profile.login.toUpperCase()}`, width - pad, pad + 14, {
    size: 17, minSize: 12, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: innerW * 0.6, align: 'right',
  });

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, pad + 34);
  ctx.lineTo(width - pad, pad + 34);
  ctx.stroke();

  if (isWide) {
    // 16:9 Archival Print Poster
    drawAvatar(ctx, pad, pad + 60, 74, 18, avatar, recap.profile, palette);
    fitText(ctx, frame.main, pad + 96, pad + 124, { size: 82, minSize: 40, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: innerW * 0.65 });
    fitText(ctx, frame.unit, pad + 98, pad + 162, { size: 28, minSize: 18, weight: 400, family: 'Instrument Serif', italic: true, color: palette.accent, max: innerW * 0.65 });

    // Top-right big count callout
    fitText(ctx, formatNumber(recap.total), width - pad, pad + 116, { size: 76, minSize: 42, weight: 800, family: 'Bricolage Grotesque', color: palette.accent, max: innerW * 0.28, align: 'right' });
    fitText(ctx, 'CONTRIBUTIONS', width - pad, pad + 148, { size: 15, weight: 700, family: 'JetBrains Mono', color: palette.muted, max: innerW * 0.28, align: 'right' });

    // Full-width Calendar Centerpiece
    const calTop = pad + 200;
    const calH = height - calTop - pad - 165;
    roundRect(ctx, pad, calTop, innerW, calH, 20, palette.surface, palette.border, 1.5);
    drawCalendar(ctx, pad + 34, calTop + 32, innerW - 68, calH - 64, recap, palette, frame.streakDates, null);

    // Personal archival signature stamp between heatmap and ledger
    fitText(ctx, story.signatureLine, pad, calTop + calH + 34, {
      size: 15, minSize: 11, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: innerW * 0.72,
    });
    fitText(ctx, `THROUGH ${formatDate(recap.through).toUpperCase()} UTC`, width - pad, calTop + calH + 34, {
      size: 14, minSize: 11, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: innerW * 0.26, align: 'right',
    });

    // Ledger Footer
    const footY = height - pad - 80;
    const cols = [
      [recap.profile.name, 'DEVELOPER'],
      [recap.peak?.name ?? '—', 'PEAK MONTH'],
      [`${formatNumber(recap.activeDays)} days`, 'ACTIVE DAYS'],
      [`${formatNumber(recap.longestStreak)} days`, 'LONGEST STREAK'],
    ];
    cols.forEach(([val, lbl], idx) => {
      const cx = pad + idx * (innerW / cols.length);
      fitText(ctx, val, cx, footY + 12, { size: 32, minSize: 20, weight: 700, family: 'Plus Jakarta Sans', color: palette.text, max: innerW / cols.length - 20 });
      fitText(ctx, lbl, cx, footY + 42, { size: 14, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: innerW / cols.length - 20 });
    });
  } else {
    // Portrait / Square / Story Print Poster
    const scale = height / 1350;
    drawAvatar(ctx, pad, pad + 60 * scale, 78, 18, avatar, recap.profile, palette);
    fitText(ctx, recap.profile.name, pad + 98, pad + 92 * scale, { size: 34, weight: 700, family: 'Plus Jakarta Sans', color: palette.text, max: innerW - 104 });
    fitText(ctx, `THROUGH ${formatDate(recap.through).toUpperCase()} UTC`, pad + 98, pad + 126 * scale, { size: 18, weight: 500, family: 'JetBrains Mono', color: palette.muted, max: innerW - 104 });

    fitText(ctx, frame.main, pad - 4, pad + 310 * scale, { size: 126, minSize: 50, weight: 800, family: 'Bricolage Grotesque', color: palette.accent, max: innerW });
    wrapText(ctx, frame.unit, pad, pad + 370 * scale, {
      size: 36, lineHeight: 44, maxWidth: innerW, maxLines: 2, weight: 400, family: 'Instrument Serif', italic: true, color: palette.text,
    });

    const calTop = pad + 470 * scale;
    const calH = Math.max(240, 320 * scale);
    roundRect(ctx, pad, calTop, innerW, calH, 20, palette.surface, palette.border, 1.5);
    drawCalendar(ctx, pad + 26, calTop + 30, innerW - 52, calH - 60, recap, palette, frame.streakDates, null);

    const ledgerTop = calTop + calH + 46 * scale;
    ctx.strokeStyle = palette.border;
    ctx.beginPath();
    ctx.moveTo(pad, ledgerTop);
    ctx.lineTo(width - pad, ledgerTop);
    ctx.stroke();

    const rows = [
      [formatNumber(recap.total), 'CONTRIBUTIONS'],
      [formatNumber(recap.activeDays), 'ACTIVE DAYS'],
      [`${formatNumber(recap.longestStreak)}d`, 'LONGEST STREAK'],
    ];
    rows.forEach(([val, lbl], idx) => {
      const cx = pad + idx * (innerW / 3);
      fitText(ctx, val, cx, ledgerTop + 76 * scale, { size: 54, minSize: 30, weight: 800, family: 'Bricolage Grotesque', color: palette.text, max: innerW / 3 - 16 });
      fitText(ctx, lbl, cx, ledgerTop + 110 * scale, { size: 16, weight: 600, family: 'JetBrains Mono', color: palette.muted, max: innerW / 3 - 16 });
    });

    fitText(ctx, story.signatureLine, pad, height - pad - 12, {
      size: 16, minSize: 11, weight: 700, family: 'JetBrains Mono', color: palette.accent, max: innerW,
    });
  }
}

export function drawPoster(canvas, recap, palette, avatar, frameId = 'highlight', styleId = 'editorial') {
  const frames = posterFrames(recap);
  const frame = frames.find(({ id }) => id === frameId) ?? frames[0];
  const story = deriveProfileStory(recap);
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;

  if (styleId === 'bento') {
    drawBentoCard(ctx, width, height, recap, frame, palette, avatar, story);
  } else if (styleId === 'poster') {
    drawPosterCard(ctx, width, height, recap, frame, palette, avatar, story);
  } else {
    drawEditorialCard(ctx, width, height, recap, frame, palette, avatar, story);
  }
}

export function fetchAvatar(url) {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const avatar = new Image();
    avatar.crossOrigin = 'anonymous';
    avatar.onload = () => resolve(avatar);
    avatar.onerror = () => resolve(null);
    avatar.src = url;
  });
}
