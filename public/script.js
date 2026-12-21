import { createAudioController } from './audio.js';
import { LEGEND_CATEGORIES, OPEN_SOURCE_LEGENDS, legendAvatarUrl } from './legends.js';
import {
  buildReplayBeats,
  cardStyles,
  comparisonChange,
  deriveProfileStory,
  drawPoster,
  fetchAvatar,
  formatDate,
  formatNumber,
  formats,
  headline,
  palettes,
  posterFrames,
} from './poster.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const plural = (n, s, p = `${s}s`) => `${formatNumber(n)} ${n === 1 ? s : p}`;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const monthShort = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const monthLabels = Array.from({ length: 12 }, (_, i) => monthShort.format(new Date(Date.UTC(2026, i, 1))));

const coverEl = $('#cover');
const replayEl = $('#replay');
const studioEl = $('#studio');
const inputEl = $('#username');
const lookupMsg = $('#lookup-message');
const lookupSubmit = $('#lookup-submit');
const replayStage = $('#replay-stage');
const progressRail = $('#progress-rail');
const beatCounter = $('#beat-counter');
const pauseBtn = $('#replay-pause');
const canvasEl = $('#share-canvas');
const canvasStage = $('#canvas-stage');
const canvasTilt = $('#canvas-tilt');
const canvasDims = $('#canvas-dims');
const studioStatus = $('#studio-status');
const explorerEl = $('#explorer');
const shareReplayBtn = $('#share-replay');
const replayShareUrlInput = $('#replay-share-url');
const replayShareBtn = $('#replay-share');
const replayCurtain = $('#replay-curtain');
const confettiCanvas = $('#confetti-canvas');
const auraBannerEl = $('#aura-banner');
const coverVibeBtn = $('#cover-vibe-btn');
let curtainPendingTrack = null;
let confettiRaf = null;
let scoreDropTriggered = false;

let recap = null;
let avatar = null;
const warmedOg = new Set();
function warmOgImage(login) {
  const key = login?.toLowerCase();
  if (!key || warmedOg.has(key)) return;
  warmedOg.add(key);
  fetch(`/og/${encodeURIComponent(key)}.png`, { priority: 'low' }).catch(() => {
    warmedOg.delete(key);
  });
}
let quickRequest = null;
let detailsRequest = null;
let detailStatus = 'loading';
let activeView = 'cover';

// Studio state
let card = {
  style: 'editorial',
  moment: 'highlight',
  palette: 'obsidian',
  format: 'wide',
};

// Replay timeline state
let beats = [];
let beatIndex = 0;
let beatElapsed = 0;
let lastFrameTs = 0;
let replayPaused = false;
let replayRaf = null;
let spotlightTriggered = false;
let climaxRevealed = false;

// Set current year placeholders & cover mini-dots
for (const el of $$('[data-year]')) el.textContent = new Date().getUTCFullYear();
const coverGridEl = $('#cover-grid-a');
if (coverGridEl) {
  const sample = '012134210112344210121102344321012210123432110234312101';
  const tones = ['#3c54ff', '#6279ff', '#8ea2ff', '#c8e970', '#d8ff3e'];
  coverGridEl.innerHTML = [...sample].map((c) => `<i style="--c:${tones[Number(c)]}"></i>`).join('');
}

// Audio controller
const audio = createAudioController(syncAudioPills);
function syncAudioPills(state = audio.getState()) {
  $$('.audio-pill').forEach((btn) => {
    btn.dataset.playing = String(state.playing);
    const label = btn.querySelector('.audio-label');
    if (label) label.textContent = state.playing ? state.track.label : 'Sound off';
    btn.setAttribute('aria-label', `Soundtrack: ${state.playing ? state.track.label : 'Sound off'}. Click to switch.`);
  });
  if (coverVibeBtn) {
    coverVibeBtn.dataset.playing = String(state.playing);
    const lbl = coverVibeBtn.querySelector('.vibe-label');
    if (lbl) {
      lbl.textContent = state.playing
        ? `${state.track.label} · On`
        : state.track.id === 'off'
          ? 'Beat off'
          : 'Play beat';
    }
  }
  if (recap && replayShareUrlInput) {
    replayShareUrlInput.value = buildReplayShareUrl(recap.profile.login).href;
  }
}
syncAudioPills();

function canShareLink() {
  return typeof navigator.share === 'function';
}

function buildReplayShareUrl(user) {
  const url = new URL(`/u/${encodeURIComponent(user)}`, location.origin);
  const state = audio.getState();
  const defaultTrack = recap ? deriveProfileStory(recap).archetype.defaultTrack : 'lofi';
  if (state.playing && state.track.id !== 'off' && state.track.id !== defaultTrack) {
    url.searchParams.set('track', state.track.id);
  }
  return url;
}

function buildUrl(user, view = 'replay') {
  if (view === 'replay') return buildReplayShareUrl(user);
  const url = new URL(`/u/${encodeURIComponent(user)}`, location.origin);
  const defaultPalette = recap ? deriveProfileStory(recap).archetype.defaultPalette : 'obsidian';
  url.searchParams.set('view', 'studio');
  if (card.style !== 'editorial') url.searchParams.set('style', card.style);
  if (card.moment !== 'highlight') url.searchParams.set('moment', card.moment);
  if (card.palette !== defaultPalette) url.searchParams.set('palette', card.palette);
  if (card.format !== 'wide') url.searchParams.set('format', card.format);
  return url;
}

function loadCardFromQuery(query) {
  const reqMoment = query?.get('moment') || query?.get('frame');
  const pending = detailStatus === 'loading' && ['mix', 'compare'].includes(reqMoment);
  const story = deriveProfileStory(recap);
  card = {
    style: cardStyles.find((s) => s.id === query?.get('style'))?.id ?? 'editorial',
    moment: pending ? reqMoment : (posterFrames(recap).find((f) => f.id === reqMoment)?.id ?? 'highlight'),
    palette: palettes.find((p) => p.id === query?.get('palette'))?.id ?? story.archetype.defaultPalette ?? 'obsidian',
    format: formats.find((f) => f.id === query?.get('format'))?.id ?? 'wide',
  };
}

function setLookupStatus(text, isError = false) {
  lookupMsg.textContent = text;
  lookupMsg.classList.toggle('error', isError);
  if (isError) inputEl.setAttribute('aria-invalid', 'true');
  else inputEl.removeAttribute('aria-invalid');
}

async function fetchRecap(user, signal, quick = false) {
  const params = new URLSearchParams({ user: user.toLowerCase() });
  if (quick) params.set('view', 'quick');
  const res = await fetch(`/api/recap?${params}`, { signal });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load that GitHub profile.');
  return data;
}

async function hydrateFullRecap() {
  detailsRequest?.abort();
  const base = recap;
  const ctrl = new AbortController();
  detailsRequest = ctrl;
  detailStatus = 'loading';
  try {
    const full = await fetchRecap(base.profile.login, ctrl.signal, false);
    if (detailsRequest !== ctrl || recap !== base) return;
    recap = { ...full, feature: base.feature };
    detailStatus = 'ready';
    if (!posterFrames(recap).some((f) => f.id === card.moment)) {
      card.moment = 'highlight';
    }
    if (activeView === 'studio') {
      renderAuraBanner();
      renderStudioControls();
      repaintCanvas();
      renderExplorer();
    }
  } catch (err) {
    if (ctrl.signal.aborted || recap !== base) return;
    detailStatus = 'error';
    if (activeView === 'studio') renderExplorer();
  } finally {
    if (detailsRequest === ctrl) detailsRequest = null;
  }
}

async function startProfile(rawValue, { historyMode = 'push', targetView = 'replay', query = null, userInitiated = true } = {}) {
  const user = rawValue.trim().replace(/^@/, '');
  if (!/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i.test(user)) {
    setLookupStatus('Enter a valid GitHub username.', true);
    inputEl.focus();
    return;
  }

  quickRequest?.abort();
  detailsRequest?.abort();
  const ctrl = new AbortController();
  quickRequest = ctrl;
  inputEl.value = user;
  lookupSubmit.disabled = true;
  setLegendLoading(user);
  setLookupStatus(`Fetching @${user}’s public GitHub activity…`);

  try {
    const data = await fetchRecap(user, ctrl.signal, true);
    if (quickRequest !== ctrl) return;
    recap = { ...data, feature: headline(data) };
    avatar = null;
    detailStatus = 'loading';
    loadCardFromQuery(query);
    setLookupStatus('');

    const badgeHtml = `${data.profile.avatar ? `<img src="${escapeHtml(data.profile.avatar)}" alt="" width="28" height="28">` : ''}<span>@${escapeHtml(data.profile.login)} · ${data.year}</span>`;
    $('#replay-profile').innerHTML = badgeHtml;
    $('#studio-profile').innerHTML = badgeHtml;
    $('#studio-source').href = data.source;

    fetchAvatar(data.profile.avatar).then((img) => {
      if (recap?.profile.login !== data.profile.login) return;
      avatar = img;
      if (activeView === 'studio') repaintCanvas();
    });
    warmOgImage(data.profile.login);

    if (['mix','compare'].includes(card.moment)) hydrateFullRecap();
    else detailStatus = 'idle';
    clearCoverAudioUnlock();

    if (targetView === 'studio') {
      openStudio(historyMode);
    } else {
      const requestedTrack = query?.get('track');
      openReplay(historyMode, userInitiated, ['lofi', 'pulse'].includes(requestedTrack) ? requestedTrack : null);
    }
  } catch (err) {
    if (ctrl.signal.aborted) return;
    setLookupStatus(err.message || 'Could not reach GitHub. Try again.', true);
    inputEl.focus();
  } finally {
    if (quickRequest === ctrl) {
      quickRequest = null;
      lookupSubmit.disabled = false;
      setLegendLoading(null);
    }
  }
}

let coverUnlockCleanup = null;

function clearCoverAudioUnlock() {
  if (coverUnlockCleanup) {
    coverUnlockCleanup();
    coverUnlockCleanup = null;
  }
}

async function startCoverBeat() {
  clearCoverAudioUnlock();
  if (activeView !== 'cover') return;
  const state = audio.getState();
  if (state.track.id === 'off') {
    syncAudioPills();
    return;
  }
  const started = await audio.startForCover();
  if (started || activeView !== 'cover') return;

  // Browser blocked unmuted autoplay before first gesture: unlock on first interaction
  const onFirstGesture = (e) => {
    clearCoverAudioUnlock();
    if (activeView !== 'cover') return;
    if (e.target instanceof Element && e.target.closest('#cover-vibe-btn')) return;
    if (audio.getState().track.id !== 'off') audio.startForCover();
  };
  window.addEventListener('pointerdown', onFirstGesture, true);
  window.addEventListener('keydown', onFirstGesture, true);
  coverUnlockCleanup = () => {
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  };
}

function showCover(historyMode = 'push') {
  stopReplayLoop();
  stopConfetti();
  replayCurtain.hidden = true;
  quickRequest?.abort();
  detailsRequest?.abort();
  quickRequest = null;
  detailsRequest = null;
  recap = null;
  activeView = 'cover';
  lookupSubmit.disabled = false;
  setLookupStatus('');
  replayEl.hidden = true;
  studioEl.hidden = true;
  coverEl.hidden = false;
  if (historyMode === 'push') history.pushState(null, '', '/');
  window.scrollTo(0, 0);
  inputEl.focus({ preventScroll: true });
  startCoverBeat();
}

// --- 15-SECOND WIDESCREEN REPLAY ENGINE ---

function stopReplayLoop() {
  cancelAnimationFrame(replayRaf);
  replayRaf = null;
}

function renderProgressRail() {
  progressRail.innerHTML = beats.map((b, idx) =>
    `<button type="button" class="rail-seg" role="tab" data-beat="${idx}" aria-label="Beat ${idx + 1}: ${b.label}" aria-selected="${idx === beatIndex}"><i></i></button>`
  ).join('');
}

function updateRailProgress() {
  const segs = $$('.rail-seg');
  const current = beats[beatIndex];
  const frac = current ? Math.min(1, beatElapsed / current.duration) : 1;
  segs.forEach((seg, idx) => {
    const p = idx < beatIndex ? 1 : idx === beatIndex ? frac : 0;
    seg.style.setProperty('--p', p.toFixed(4));
    seg.setAttribute('aria-selected', String(idx === beatIndex));
  });
}

function renderReplayCalendarHtml() {
  const { year, days, peak } = recap;
  const first = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  const totalDays = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
  const weeks = Math.ceil((first + totalDays) / 7);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const tiles = Array(first).fill('<i class="blank"></i>');
  const d = new Date(Date.UTC(year, 0, 1));
  for (let i = first; i < first + totalDays; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const col = Math.floor(i / 7);
    const day = byDate.get(iso);
    const isPeak = peak && iso.startsWith(peak.month);
    tiles.push(`<i data-lvl="${day?.level ?? 0}" data-month="${iso.slice(0, 7)}" class="${isPeak ? 'is-peak' : ''}" style="--col:${col}"></i>`);
  }
  return `<div class="stage-calendar" style="--weeks:${weeks}" aria-hidden="true">${tiles.join('')}</div>`;
}

function renderBeatMarkup(beat) {
  const { year, profile, total, activeDays, longestStreak, peak, monthly, activity } = recap;
  const feature = headline(recap);
  const story = beat.story ?? deriveProfileStory(recap);

  if (beat.id === 'cover') {
    const tags = [
      story.archetype.label,
      ...story.languages.slice(0, 2),
      profile.company || profile.location,
    ].filter(Boolean).slice(0, 3);
    return `<div class="beat beat-cover">
      <p class="beat-kicker">${year} GITHUB REPLAY · @${escapeHtml(profile.login.toUpperCase())}</p>
      <div class="beat-cover-wrap">
        ${profile.avatar ? `<img class="beat-avatar" src="${escapeHtml(profile.avatar)}" alt="">` : ''}
        <div>
          <p class="beat-year-giant">${year}</p>
          <h1 class="beat-title">${escapeHtml(profile.name)}, <em>your year in motion.</em></h1>
        </div>
      </div>
      <p class="beat-sub">${escapeHtml(story.beatsCopy.coverSub)}</p>
      ${tags.length ? `<div class="beat-tags">${tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</div>` : ''}
    </div>`;
  }

  if (beat.id === 'rhythm') {
    const thirdPill = story.weekendShare >= 25
      ? `<div class="rhythm-pill"><strong data-count="${story.weekendShare}" data-suffix="%">${reduceMotion.matches ? `${story.weekendShare}%` : '0%'}</strong><span>Weekend code</span></div>`
      : story.activeRate > 0
        ? `<div class="rhythm-pill"><strong data-count="${story.activeRate}" data-suffix="%">${reduceMotion.matches ? `${story.activeRate}%` : '0%'}</strong><span>Days active</span></div>`
        : '';
    return `<div class="beat beat-rhythm ${reduceMotion.matches ? 'spotlight' : ''}">
      <div class="rhythm-header">
        <div>
          <p class="beat-kicker">${escapeHtml(story.beatsCopy.rhythmKicker)}</p>
          <p class="rhythm-big" data-count="${total}">${reduceMotion.matches ? formatNumber(total) : '0'}</p>
          <p class="beat-sub">${total ? `contributions logged through ${formatDate(recap.through)} (UTC).` : 'A quiet year on the public calendar so far.'}</p>
          ${story.beatsCopy.rhythmCallout ? `<p class="beat-callout">${escapeHtml(story.beatsCopy.rhythmCallout)}</p>` : ''}
        </div>
        <div class="rhythm-pills">
          <div class="rhythm-pill"><strong data-count="${activeDays}">${reduceMotion.matches ? formatNumber(activeDays) : '0'}</strong><span>Active days</span></div>
          <div class="rhythm-pill"><strong data-count="${longestStreak}" data-suffix="d">${reduceMotion.matches ? `${formatNumber(longestStreak)}d` : '0d'}</strong><span>Longest streak</span></div>
          ${thirdPill}
        </div>
      </div>
      ${renderReplayCalendarHtml()}
    </div>`;
  }

  if (beat.id === 'peak') {
    const counts = monthly?.length ? monthly : Array(12).fill(0);
    const max = Math.max(...counts, 1);
    const peakIdx = peak ? Number(peak.month.slice(-2)) - 1 : -1;
    const pct = total ? Math.round((peak?.count ?? 0) / total * 100) : 0;
    return `<div class="beat beat-peak">
      <div>
        <p class="beat-kicker">${escapeHtml(story.beatsCopy.peakKicker)}</p>
        <h1 class="beat-title">${story.beatsCopy.peakHeadline}</h1>
        <p class="beat-sub">${peak ? `${plural(peak.count, 'contribution')} in a single month (${pct}% of your ${year}).` : 'No peak month recorded on the visible calendar yet.'}</p>
        ${story.beatsCopy.peakCallout ? `<p class="beat-callout">${escapeHtml(story.beatsCopy.peakCallout)}</p>` : ''}
      </div>
      <div class="peak-eq" aria-hidden="true">
        ${counts.map((c, idx) => {
          const h = Math.max(8, Math.round((c / max) * 100));
          return `<div class="peak-col ${idx === peakIdx && c > 0 ? 'is-peak' : ''}">
            <div class="peak-bar-wrap"><div class="peak-bar" style="--h:${h}%;--idx:${idx}"></div></div>
            <span>${monthLabels[idx].slice(0, 1)}</span>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  if (beat.id === 'climax') {
    const repos = activity?.repos ?? [];
    const totalCommits = Math.max(activity?.commits ?? 0, repos[0]?.commits ?? 1);
    const proofHtml = repos.length ? `<div class="climax-proof">
      <p class="beat-kicker">${escapeHtml((peak?.name ?? String(year)).toUpperCase())} PUBLIC COMMITS</p>
      <ul>${repos.slice(0, 3).map((r) => {
        const w = Math.max(8, Math.min(100, Math.round(r.commits / totalCommits * 100)));
        const isHero = r.name === feature.repo;
        return `<li class="${isHero ? 'is-hero' : ''}">
          <div class="climax-proof-row"><span>${escapeHtml(r.name.split('/')[1] || r.name)}</span><strong>${formatNumber(r.commits)}</strong></div>
          <span class="climax-bar-track"><i style="--w:${w}%"></i></span>
        </li>`;
      }).join('')}</ul>
    </div>` : '';

    return `<div class="beat beat-climax ${reduceMotion.matches ? 'revealed' : ''}">
      <p class="climax-setup">${escapeHtml(beat.setupLine)}</p>
      <div class="climax-payoff ${proofHtml ? '' : 'single'}">
        <div>
          <p class="beat-kicker">${escapeHtml(story.beatsCopy.climaxKicker)}</p>
          <h1 class="beat-title climax-headline">${escapeHtml(feature.big)}</h1>
          <p class="beat-sub">${escapeHtml(feature.small)}</p>
        </div>
        ${proofHtml}
      </div>
    </div>`;
  }

  return `<div class="beat beat-finale">
    <p class="beat-kicker">⚡ ${year} DEV AURA VERDICT · @${escapeHtml(profile.login.toUpperCase())}</p>
    <div class="score-hero-row">
      <div class="score-slam-badge">
        <strong>${escapeHtml(story.tier.grade)}</strong>
        <span>${escapeHtml(story.tier.label)}</span>
      </div>
      <div>
        <p class="score-number-big"><span data-score-target="${story.score}">${reduceMotion.matches ? story.score : 0}</span><small>/100</small></p>
        <p class="beat-kicker" style="margin-top:4px">${escapeHtml(story.persona.title)} · ${escapeHtml(story.tier.aura)}</p>
      </div>
    </div>
    <p class="finale-verdict">${escapeHtml(story.persona.verdict)}</p>
    ${story.badges.length ? `<div class="finale-badges">${story.badges.map((b) => `<span>${escapeHtml(b)}</span>`).join('')}</div>` : ''}
    <div class="finale-grid">
      <div class="finale-stat"><strong>${formatNumber(total)}</strong><span>Contributions</span></div>
      <div class="finale-stat"><strong>${formatNumber(activeDays)}</strong><span>Active days</span></div>
      <div class="finale-stat"><strong>${formatNumber(longestStreak)}d</strong><span>Longest streak</span></div>
    </div>
    <div class="finale-actions">
      <button class="cta-btn finale-cta" id="finale-copy-link" type="button">
        ${icon('link')}
        <span>Copy 15s replay link</span>
      </button>
      <button class="hud-pill finale-studio" id="finale-open-studio" type="button">
        <span>Full score &amp; stats</span>
        ${icon('arrow_forward')}
      </button>
      <form class="finale-challenge" id="finale-challenge-form" novalidate>
        <input name="user" placeholder="beat @${escapeHtml(profile.login)}?" aria-label="Enter another GitHub username to compare" autocomplete="off" autocapitalize="none" spellcheck="false">
        <button type="submit">Go →</button>
      </form>
    </div>
  </div>`;
}

function stopConfetti() {
  cancelAnimationFrame(confettiRaf);
  confettiRaf = null;
  if (confettiCanvas) {
    const ctx = confettiCanvas.getContext('2d');
    ctx?.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }
}

function launchConfetti() {
  if (reduceMotion.matches || !confettiCanvas) return;
  stopConfetti();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  confettiCanvas.width = Math.round(w * dpr);
  confettiCanvas.height = Math.round(h * dpr);
  const ctx = confettiCanvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const colors = ['#d8ff3e', '#ff4f1f', '#2b44ff', '#ff4fa3', '#ffffff', '#3bf5a5'];
  const pieces = Array.from({ length: 78 }, (_, i) => {
    const angle = (Math.PI * 1.15) + Math.random() * (Math.PI * 0.7);
    const speed = 7 + Math.random() * 14;
    return {
      x: w * (0.25 + (i % 3) * 0.25) + (Math.random() - 0.5) * 90,
      y: h * 0.48 + (Math.random() - 0.5) * 40,
      vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 8,
      vy: Math.sin(angle) * speed - 4,
      size: 6 + Math.random() * 9,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.28,
      color: colors[i % colors.length],
      rect: i % 3 !== 0,
      life: 1,
    };
  });

  const step = () => {
    ctx.clearRect(0, 0, w, h);
    let alive = 0;
    for (const p of pieces) {
      p.vy += 0.34;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      p.life -= 0.011;
      if (p.life <= 0 || p.y > h + 40) continue;
      alive++;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.rect) {
        ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (alive > 0 && activeView === 'replay') {
      confettiRaf = requestAnimationFrame(step);
    } else {
      ctx.clearRect(0, 0, w, h);
      confettiRaf = null;
    }
  };
  confettiRaf = requestAnimationFrame(step);
}

let scoreRollRaf = null;

function stopScoreRoll() {
  if (scoreRollRaf) {
    cancelAnimationFrame(scoreRollRaf);
    scoreRollRaf = null;
  }
}

function animateFinaleScore(targetScore) {
  stopScoreRoll();
  const scoreEl = replayStage.querySelector('[data-score-target]');
  if (!scoreEl) return;
  if (reduceMotion.matches) {
    scoreEl.textContent = String(targetScore);
    scoreDropTriggered = true;
    return;
  }
  const t0 = performance.now();
  const duration = 700;
  const step = (now) => {
    if (activeView !== 'replay' || beats[beatIndex]?.id !== 'finale') {
      scoreRollRaf = null;
      return;
    }
    const p = Math.min(1, (now - t0) / duration);
    const eased = 1 - (1 - p) ** 3;
    scoreEl.textContent = String(Math.round(targetScore * eased));
    if (p < 1) {
      scoreRollRaf = requestAnimationFrame(step);
    } else {
      scoreDropTriggered = true;
      scoreRollRaf = null;
    }
  };
  scoreRollRaf = requestAnimationFrame(step);
}

function snapBeatToFinalState(beat) {
  if (beat.id === 'rhythm') {
    replayStage.querySelectorAll('[data-count]').forEach((el) => {
      el.textContent = `${formatNumber(Number(el.dataset.count))}${el.dataset.suffix || ''}`;
    });
    spotlightTriggered = true;
    replayStage.querySelector('.beat-rhythm')?.classList.add('spotlight');
  }
  if (beat.id === 'climax') {
    climaxRevealed = true;
    replayStage.querySelector('.beat-climax')?.classList.add('revealed');
  }
  if (beat.id === 'finale') {
    const scoreEl = replayStage.querySelector('[data-score-target]');
    if (scoreEl) scoreEl.textContent = String(beat.story?.score ?? 50);
    scoreDropTriggered = true;
  }
}

function enterBeat(index, { playClick = false } = {}) {
  beatIndex = Math.max(0, Math.min(beats.length - 1, index));
  beatElapsed = 0;
  spotlightTriggered = reduceMotion.matches;
  climaxRevealed = reduceMotion.matches;
  scoreDropTriggered = false;
  stopConfetti();
  stopScoreRoll();
  const beat = beats[beatIndex];
  replayEl.dataset.theme = beat.theme;
  replayStage.innerHTML = renderBeatMarkup(beat);
  replayStage.scrollTop = 0;
  beatCounter.textContent = `${String(beatIndex + 1).padStart(2, '0')} / ${String(beats.length).padStart(2, '0')}`;
  $('#beat-prev').disabled = beatIndex === 0;
  updateRailProgress();
  if (playClick) audio.playTick(1 + beatIndex * 0.08);
  if (replayPaused || reduceMotion.matches) {
    snapBeatToFinalState(beat);
  }
  if (beat.id === 'climax' && reduceMotion.matches) {
    audio.playRevealChime(beat.chimeVariant);
  }
  if (beat.id === 'finale') {
    const score = beat.story?.score ?? 50;
    audio.playScoreDrop(score >= 70);
    launchConfetti();
    if (!replayPaused && !reduceMotion.matches) animateFinaleScore(score);
  }
}

function syncPauseUi() {
  pauseBtn.innerHTML = replayPaused
    ? `${icon('play_arrow')}<span>Resume</span>`
    : `${icon('pause')}<span>Pause</span>`;
  pauseBtn.setAttribute('aria-label', replayPaused ? 'Resume replay' : 'Pause replay');
}

function tickReplay(ts) {
  if (activeView !== 'replay') return;
  if (!lastFrameTs) lastFrameTs = ts;
  const dt = Math.min(100, ts - lastFrameTs);
  lastFrameTs = ts;

  if (!replayPaused && !reduceMotion.matches) {
    beatElapsed += dt;
    const beat = beats[beatIndex];

    // Beat 2: count-up & peak spotlight wave
    if (beat.id === 'rhythm') {
      const p = Math.min(1, beatElapsed / 1350);
      const eased = 1 - (1 - p) ** 3;
      replayStage.querySelectorAll('[data-count]').forEach((el) => {
        const target = Number(el.dataset.count);
        const suffix = el.dataset.suffix || '';
        el.textContent = `${formatNumber(Math.round(target * eased))}${suffix}`;
      });
      if (!spotlightTriggered && beatElapsed >= 1450) {
        spotlightTriggered = true;
        replayStage.querySelector('.beat-rhythm')?.classList.add('spotlight');
      }
    }

    // Beat 4: climax reveal + Web Audio chime!
    if (beat.id === 'climax' && !climaxRevealed && beatElapsed >= (beat.revealAt ?? 850)) {
      climaxRevealed = true;
      replayStage.querySelector('.beat-climax')?.classList.add('revealed');
      audio.playRevealChime(beat.chimeVariant);
    }

    // Beat 5: live rolling Dev Aura Score counter
    if (beat.id === 'finale' && !scoreDropTriggered) {
      const p = Math.min(1, beatElapsed / 750);
      const eased = 1 - (1 - p) ** 3;
      const el = replayStage.querySelector('[data-score-target]');
      if (el) el.textContent = String(Math.round(Number(el.dataset.scoreTarget) * eased));
      if (p >= 1) scoreDropTriggered = true;
    }

    updateRailProgress();

    if (beatElapsed >= beat.duration) {
      if (beatIndex < beats.length - 1) {
        enterBeat(beatIndex + 1);
      } else {
        openStudio('replace');
        return;
      }
    }
  }

  replayRaf = requestAnimationFrame(tickReplay);
}

function showSharedCurtain(preferredTrack) {
  const story = beats[0]?.story ?? deriveProfileStory(recap);
  curtainPendingTrack = preferredTrack ?? story.archetype.defaultTrack ?? 'lofi';
  $('#curtain-kicker').textContent = `${recap.year} DEV AURA REPLAY · 15S`;
  $('#curtain-grade').textContent = `${story.tier.grade} · ${story.score}/100`;
  $('#curtain-profile').innerHTML = `${recap.profile.avatar ? `<img src="${escapeHtml(recap.profile.avatar)}" alt="" width="58" height="58">` : ''}<div><strong>${escapeHtml(recap.profile.name)}</strong><span>@${escapeHtml(recap.profile.login)} · ${escapeHtml(story.persona.title)}</span></div>`;
  $('#curtain-title').innerHTML = `Can you beat <em>${story.score}/100?</em>`;
  $('#curtain-sub').textContent = story.persona.verdict;
  replayCurtain.hidden = false;
  $('#curtain-play-sound').focus({ preventScroll: true });
}

function dismissCurtain({ withSound = true } = {}) {
  if (replayCurtain.hidden) return;
  replayCurtain.hidden = true;
  replayPaused = false;
  beatElapsed = 0;
  lastFrameTs = 0;
  syncPauseUi();
  if (withSound) {
    audio.startForReplay({ userInitiated: true, preferredTrack: curtainPendingTrack });
  }
  enterBeat(0);
  replayStage.focus({ preventScroll: true });
}

function openReplay(historyMode = 'push', userInitiated = true, requestedTrack = null) {
  activeView = 'replay';
  beats = buildReplayBeats(recap);
  const needsCurtain = !userInitiated && !reduceMotion.matches;
  replayPaused = reduceMotion.matches || needsCurtain;
  replayCurtain.hidden = true;
  coverEl.hidden = true;
  studioEl.hidden = true;
  replayEl.hidden = false;
  if (historyMode === 'push') history.pushState(null, '', buildUrl(recap.profile.login, 'replay'));
  if (historyMode === 'replace') history.replaceState(null, '', buildUrl(recap.profile.login, 'replay'));

  renderProgressRail();
  syncPauseUi();
  enterBeat(0);

  const preferredTrack = requestedTrack ?? beats[0]?.story?.archetype?.defaultTrack ?? null;
  if (needsCurtain) {
    audio.startForReplay({ userInitiated: false, preferredTrack });
    showSharedCurtain(preferredTrack);
  } else {
    replayStage.focus({ preventScroll: true });
    audio.startForReplay({ userInitiated, preferredTrack });
  }

  stopReplayLoop();
  lastFrameTs = 0;
  replayRaf = requestAnimationFrame(tickReplay);
}

function togglePause() {
  if (activeView !== 'replay') return;
  replayPaused = !replayPaused;
  lastFrameTs = 0;
  syncPauseUi();
  if (replayPaused) audio.pause();
  else audio.resume();
}

// --- WIDESCREEN SHARE STUDIO & DEEP-DIVE EXPLORER ---

function openStudio(historyMode = 'replace') {
  stopReplayLoop();
  replayCurtain.hidden = true;
  activeView = 'studio';
  coverEl.hidden = true;
  replayEl.hidden = true;
  studioEl.hidden = false;
  shareReplayBtn.hidden = !canShareLink();
  if (replayShareUrlInput) replayShareUrlInput.value = buildReplayShareUrl(recap.profile.login).href;
  studioStatus.textContent = '';

  if (historyMode === 'push') history.pushState(null, '', buildUrl(recap.profile.login, 'studio'));
  if (historyMode === 'replace') history.replaceState(null, '', buildUrl(recap.profile.login, 'studio'));

  stopConfetti();
  renderAuraBanner();
  renderStudioControls();
  repaintCanvas();
  Promise.all([
    document.fonts.load('800 72px "Bricolage Grotesque"'),
    document.fonts.load('italic 400 36px "Instrument Serif"'),
    document.fonts.load('600 20px "JetBrains Mono"'),
    document.fonts.load('600 24px "Plus Jakarta Sans"'),
  ]).then(repaintCanvas, () => {});

  renderExplorer();
  window.scrollTo(0, 0);
  $('#studio-heading').focus({ preventScroll: true });
}

function renderStudioControls() {
  const frames = posterFrames(recap);
  if (!frames.some((f) => f.id === card.moment)) card.moment = 'highlight';

  $('#style-options').innerHTML = cardStyles.map((s) =>
    `<button type="button" class="style-card" data-card-choice="style" data-value="${s.id}" aria-pressed="${card.style === s.id}">
      <strong>${s.name}</strong>
      <span>${s.summary}</span>
    </button>`
  ).join('');

  $('#moment-options').innerHTML = frames.map((f) =>
    `<button type="button" class="choice-chip" data-card-choice="moment" data-value="${f.id}" aria-pressed="${card.moment === f.id}">${f.name}</button>`
  ).join('');

  $('#format-options').innerHTML = formats.map((f) =>
    `<button type="button" class="choice-chip" data-card-choice="format" data-value="${f.id}" aria-pressed="${card.format === f.id}">${f.name} <small>${f.dimensions}</small></button>`
  ).join('');

  $('#palette-options').innerHTML = palettes.map((p) =>
    `<button type="button" class="swatch-btn" data-card-choice="palette" data-value="${p.id}" aria-label="${p.name}" aria-pressed="${card.palette === p.id}">
      <i class="swatch-dot" style="--sw-bg:${p.background};--sw-ac:${p.accent}"></i>
      <span>${p.name.split(' ')[0]}</span>
    </button>`
  ).join('');
}

function repaintCanvas() {
  if (!recap || !canvasEl) return;
  const format = formats.find((f) => f.id === card.format) ?? formats[0];
  const palette = palettes.find((p) => p.id === card.palette) ?? palettes[0];
  const style = cardStyles.find((s) => s.id === card.style) ?? cardStyles[0];
  const frames = posterFrames(recap);
  const moment = frames.find((f) => f.id === card.moment) ?? frames[0];

  if (canvasEl.width !== format.width) canvasEl.width = format.width;
  if (canvasEl.height !== format.height) canvasEl.height = format.height;
  canvasStage.style.setProperty('--stage-accent', palette.accent);
  canvasDims.textContent = `${format.width} × ${format.height} PNG · ${style.name}`;
  canvasEl.setAttribute('aria-label', `${recap.profile.name}, ${style.name} ${moment.name} card: ${moment.main}, ${moment.unit}`);

  drawPoster(canvasEl, recap, palette, avatar, moment.id, style.id);
}

async function exportCard(share = false) {
  const filename = `git-replay-${recap.profile.login}-${recap.year}-${card.style}-${card.format}.png`;
  try {
    const blob = await new Promise((resolve) => canvasEl.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Empty image');
    if (share) {
      const file = new File([blob], filename, { type: 'image/png' });
      await navigator.share({ title: `${recap.profile.name}’s ${recap.year} Git Replay`, files: [file] });
      studioStatus.textContent = 'Card shared.';
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      studioStatus.textContent = `Downloaded ${filename}`;
    }
  } catch (err) {
    if (err.name !== 'AbortError') {
      studioStatus.textContent = share ? 'Could not share directly — try Download PNG.' : 'Could not export PNG. Try again.';
    }
  }
}

async function copyReplayShareLink(btn, { resetLabel = 'Copy replay link', announceInStudio = false } = {}) {
  const url = buildReplayShareUrl(recap.profile.login).href;
  try {
    await navigator.clipboard.writeText(url);
    if (btn) {
      clearTimeout(btn._resetTimer);
      btn.innerHTML = `${icon('link')}<span>Replay link copied</span>`;
      btn._resetTimer = setTimeout(() => {
        btn.innerHTML = `${icon('link')}<span>${resetLabel}</span>`;
      }, 2400);
    }
    if (announceInStudio) studioStatus.textContent = 'Full 15-second replay link copied to clipboard.';
    audio.playTick(1.2);
  } catch {
    window.prompt('Copy this 15-second replay link', url);
  }
}

async function shareReplayNative() {
  const url = buildReplayShareUrl(recap.profile.login).href;
  const story = deriveProfileStory(recap);
  try {
    await navigator.share({
      title: `${recap.profile.name}’s ${recap.year} Git Replay`,
      text: `${story.signatureLine} — Watch the 15-second GitHub Replay:`,
      url,
    });
    studioStatus.textContent = 'Replay link shared.';
  } catch (err) {
    if (err.name !== 'AbortError') {
      copyReplayShareLink($('#copy-link'), { resetLabel: 'Copy replay link', announceInStudio: true });
    }
  }
}

function dateSpan(a, b) {
  return a === b ? formatDate(a) : `${formatDate(a)}–${formatDate(b)}`;
}

function renderVbars(labels, ticks, counts, unit) {
  const max = Math.max(...counts, 1);
  return `<ul class="vbars">${counts.map((c, idx) => {
    const lead = c === max && c > 0;
    const tip = `${labels[idx]}: ${plural(c, unit)}`;
    return `<li title="${tip}"><span class="vbar-track" aria-hidden="true"><i class="${lead ? 'lead' : ''}" style="--h:${Math.round(c / max * 100)}%"></i></span><span aria-hidden="true">${ticks[idx]}</span><span class="sr-only">${tip}</span></li>`;
  }).join('')}</ul>`;
}

function renderPeakCard() {
  const { peak, total, days, activity } = recap;
  if (!peak) {
    return `<article class="bento-card span-7">
      <div><p class="eyebrow">BUSIEST MONTH</p><h3>A quiet calendar</h3><p class="bento-sub">No contributions recorded on the public calendar so far this year.</p></div>
    </article>`;
  }
  const monthDays = days.filter((d) => d.date.startsWith(peak.month));
  const firstDow = new Date(`${monthDays[0].date}T00:00:00Z`).getUTCDay();
  const pct = Math.round(peak.count / Math.max(total, 1) * 100);
  const repos = activity?.repos ?? [];
  const maxCommits = Math.max(activity?.commits ?? 0, repos[0]?.commits ?? 1);
  const pr = activity?.pullRequest;

  const repoList = repos.length ? `<ul class="repo-bars">${repos.map((r) => {
    const w = Math.max(6, Math.min(100, Math.round(r.commits / maxCommits * 100)));
    const meta = [r.language, Number.isInteger(r.stars) ? `★ ${plural(r.stars, 'star')}` : null].filter(Boolean).join(' · ');
    return `<li><a href="${escapeHtml(r.url)}" target="_blank" rel="noreferrer">
      <div class="repo-row"><span class="repo-name">${escapeHtml(r.name)}</span><span class="repo-count">${plural(r.commits, 'commit')}</span></div>
      <span class="repo-track" aria-hidden="true"><i style="--w:${w}%"></i></span>
      ${meta ? `<span class="repo-meta">${escapeHtml(meta)}</span>` : ''}
    </a></li>`;
  }).join('')}</ul>` : `<p class="bento-sub">No public repository breakdown listed for ${escapeHtml(peak.name)}.</p>`;

  return `<article class="bento-card span-7">
    <div>
      <p class="eyebrow">BUSIEST MONTH SPOTLIGHT</p>
      <h3>${escapeHtml(peak.name)} · ${plural(peak.count, 'contribution')} (${pct}% of ${recap.year})</h3>
      <p class="bento-sub">${activity?.commits && activity?.repoCount ? `${plural(activity.commits, 'public commit')} across ${plural(activity.repoCount, 'repository', 'repositories')}.` : 'Daily intensity and public work.'}</p>
    </div>
    <div class="peak-split">
      <div class="month-cal" aria-label="${escapeHtml(peak.name)} daily contributions">
        ${[...'SMTWTFS'].map((w) => `<span class="wd">${w}</span>`).join('')}
        ${'<span></span>'.repeat(firstDow)}
        ${monthDays.map((d) => `<span class="m-day l${d.level}" title="${formatDate(d.date)} · ${plural(d.count, 'contribution')}">${Number(d.date.slice(-2))}</span>`).join('')}
      </div>
      <div style="display:grid;gap:14px">
        ${repoList}
        ${pr ? `<div class="pr-callout">${pr.merged ? 'Merged pull request' : 'Featured pull request'}: <a href="${escapeHtml(pr.url)}" target="_blank" rel="noreferrer">${escapeHtml(pr.title)}</a></div>` : ''}
        ${activity?.url ? `<a class="inline-link" href="${escapeHtml(activity.url)}" target="_blank" rel="noreferrer">Inspect ${escapeHtml(peak.name)} on GitHub ${icon('arrow_outward')}</a>` : ''}
      </div>
    </div>
  </article>`;
}

function renderMilestonesCard() {
  const { total, activeDays, longestStreak, streakDates, peakDate, weekdays, recent } = recap;
  const week = [...weekdays.slice(1), weekdays[0]];
  const maxW = Math.max(...week.map((w) => w.count), 0);
  const leaders = week.filter((w) => w.count === maxW);
  const topDay = maxW === 0 ? '—' : leaders.length === 1 ? leaders[0].name : `${leaders.length} days tied`;

  const hours = ['00', '04', '08', '12', '16', '20'];
  let todHtml = detailStatus === 'idle' ? '' : `<div class="mini-panel"><h4>Time of day (UTC)</h4><strong>${detailStatus === 'loading' ? 'Loading…' : 'Unavailable'}</strong><p>${detailStatus === 'loading' ? 'Reading recent public GitHub events.' : 'Not enough recent public events.'}</p></div>`;
  if (recent && recent.total >= 8) {
    const maxH = Math.max(...recent.hours);
    const wins = recent.hours.flatMap((c, i) => (c === maxH ? [i] : []));
    const winLabel = wins.length === 1 ? `${hours[wins[0]]}:00–${hours[wins[0] + 1] ?? '24'}:00 UTC` : `${wins.length} windows tied`;
    const fullH = hours.map((h, i) => `${h}:00–${hours[i + 1] ?? '24'}:00 UTC`);
    todHtml = `<div class="mini-panel">
      <h4>Peak time of day</h4>
      <strong>${winLabel}</strong>
      ${renderVbars(fullH, hours, recent.hours, 'event')}
      <p>${formatNumber(recent.total)} recent public events (${dateSpan(recent.first, recent.last)})</p>
    </div>`;
  }

  return `<article class="bento-card span-5">
    <div>
      <p class="eyebrow">CADENCE &amp; MILESTONES</p>
      <h3>${plural(activeDays, 'active day')} · ${plural(longestStreak, 'day')} streak</h3>
      <p class="bento-sub">${peakDate?.count ? `Biggest single day: ${formatDate(peakDate.date)} (${plural(peakDate.count, 'contribution')}).` : 'Calendar totals through today (UTC).'}</p>
    </div>
    <div class="mini-chart-grid">
      <div class="mini-panel">
        <h4>Busiest weekday</h4>
        <strong>${escapeHtml(topDay)}</strong>
        ${renderVbars(week.map((w) => w.name), week.map((w) => w.name.slice(0, 2)), week.map((w) => w.count), 'contribution')}
        <p>${streakDates ? `Streak: ${dateSpan(streakDates.start, streakDates.end)}` : `${formatNumber(total)} total contributions`}</p>
      </div>
      ${todHtml}
    </div>
  </article>`;
}

function renderAnnualAndComparison() {
  if (detailStatus === 'idle') {
    return `<div class="bento-card"><div class="hydration-banner">
      <span>Explore your commits, pull requests and year-over-year comparison.</span>
      <button class="secondary-btn" id="retry-details" type="button">Load annual breakdown</button>
    </div></div>`;
  }
  if (detailStatus === 'loading') {
    return `<div class="bento-card"><div class="hydration-banner"><span>Loading full annual breakdown &amp; year-over-year comparison from GitHub…</span></div></div>`;
  }
  if (detailStatus === 'error') {
    return `<div class="bento-card"><div class="hydration-banner">
      <span>Could not load annual breakdown &amp; prior-year comparison. Your highlight card is ready above.</span>
      <button class="secondary-btn" id="retry-details" type="button">Retry</button>
    </div></div>`;
  }

  const { annual, previous, year, through, monthly } = recap;
  const annualCard = annual ? `<article class="bento-card span-6">
    <div>
      <p class="eyebrow">PUBLIC ACTIVITY TIMELINE</p>
      <h3>By the numbers</h3>
      <p class="bento-sub">${annual.monthsRead < annual.monthsExpected ? `GitHub returned ${annual.monthsRead} of ${annual.monthsExpected} active months.` : `Public activity summed across your ${year} timeline.`}</p>
    </div>
    <div class="stat-quad">
      <div class="stat-box"><strong>${formatNumber(annual.commits)}</strong><span>Commits</span></div>
      <div class="stat-box"><strong>${formatNumber(annual.pulls)}</strong><span>PRs opened</span></div>
      <div class="stat-box"><strong>${formatNumber(annual.reviews)}</strong><span>PRs reviewed</span></div>
      <div class="stat-box"><strong>${formatNumber(annual.issues)}</strong><span>Issues opened</span></div>
    </div>
  </article>` : '';

  let yoyCard = '';
  if (previous) {
    const endA = formatDate(through);
    const endB = formatDate(previous.through);
    const spanText = endA === endB ? `Jan 1–${endA} in both years (UTC)` : `Jan 1–${endB} (${previous.year}) vs Jan 1–${endA} (${year})`;
    const maxM = Math.max(...monthly, ...previous.monthly, 1);
    const metrics = [
      ['Contributions', recap.total, previous.total],
      ['Active days', recap.activeDays, previous.activeDays],
      ['Longest streak', recap.longestStreak, previous.longestStreak],
    ];
    yoyCard = `<article class="bento-card span-6">
      <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
        <div>
          <p class="eyebrow">THEN &amp; NOW</p>
          <h3>${previous.year} vs ${year}</h3>
          <p class="bento-sub">${spanText}</p>
        </div>
        <div class="dual-legend"><span><i></i>${previous.year}</span><span><i></i>${year}</span></div>
      </div>
      <div class="yoy-metrics">${metrics.map(([lbl, cur, prev]) => `
        <div class="yoy-tile">
          <span class="lbl">${lbl}</span>
          <div class="yoy-vals"><span class="old">${formatNumber(prev)}</span><span>→</span><strong>${formatNumber(cur)}</strong></div>
          <span class="delta ${cur < prev ? 'down' : ''}">${comparisonChange(cur, prev)}</span>
        </div>`).join('')}</div>
      <ul class="dual-bars">${monthly.map((cur, idx) => {
        const prev = previous.monthly[idx] ?? 0;
        const tip = `${monthLabels[idx]}: ${formatNumber(prev)} in ${previous.year}, ${formatNumber(cur)} in ${year}`;
        return `<li title="${tip}"><div class="dual-pair" aria-hidden="true"><i style="--h:${Math.round(prev / maxM * 100)}%"></i><i style="--h:${Math.round(cur / maxM * 100)}%"></i></div><span>${monthLabels[idx].slice(0, 1)}</span></li>`;
      }).join('')}</ul>
      <a class="inline-link" href="${escapeHtml(previous.source)}" target="_blank" rel="noreferrer">View ${previous.year} on GitHub ${icon('arrow_outward')}</a>
    </article>`;
  }

  return `${annualCard}${yoyCard}`;
}

function renderAuraBanner() {
  if (!auraBannerEl || !recap) return;
  const story = deriveProfileStory(recap);
  const { consistencyPts, volumePts, streakPts, impactPts } = story.scoreBreakdown;
  const meters = [
    ['Consistency', consistencyPts, 30],
    ['Volume', volumePts, 30],
    ['Streak power', streakPts, 20],
    ['Peak impact', impactPts, 20],
  ];
  auraBannerEl.innerHTML = `
    <div class="aura-grade-box">
      <strong>${escapeHtml(story.tier.grade)}</strong>
      <span>${story.score} / 100</span>
      <small>${escapeHtml(story.tier.aura)}</small>
    </div>
    <div class="aura-copy">
      <p class="eyebrow">⚡ ${recap.year} DEV AURA VERDICT · ${escapeHtml(story.tier.label)}</p>
      <h2>${escapeHtml(story.persona.title)}</h2>
      <p>${escapeHtml(story.persona.verdict)}</p>
      <div class="aura-meters">
        ${meters.map(([lbl, pts, max]) => `<div class="aura-meter">
          <div class="aura-meter-row"><span>${lbl}</span><strong>${pts}/${max}</strong></div>
          <span class="aura-meter-track"><i style="--w:${Math.round(pts / max * 100)}%"></i></span>
        </div>`).join('')}
      </div>
    </div>
    <div class="aura-challenge-card">
      <span>⚡ BEAT THIS SCORE?</span>
      <p>Drop another GitHub handle to see if they beat @${escapeHtml(recap.profile.login)}’s <strong>${story.score}/100</strong>.</p>
      <form class="challenge-form" id="studio-challenge-form" novalidate>
        <input name="user" placeholder="@friend-handle" aria-label="Enter a friend's GitHub username" autocomplete="off" autocapitalize="none" spellcheck="false">
        <button type="submit">Check →</button>
      </form>
    </div>
  `;
}

function renderFingerprintCard() {
  const story = deriveProfileStory(recap);
  if (!story.fingerprintFacts.length) return '';
  return `<article class="bento-card fingerprint-card">
    <div class="fingerprint-head">
      <div>
        <p class="eyebrow">YOUR ${recap.year} FINGERPRINT · ${escapeHtml(story.archetype.label.toUpperCase())}</p>
        <h3>${escapeHtml(story.signatureLine)}</h3>
      </div>
      ${story.languages.length ? `<div class="fp-langs">${story.languages.map((l) => `<span>${escapeHtml(l)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="fingerprint-grid">
      ${story.fingerprintFacts.map((fact) => `<div class="fp-tile">
        <span class="fp-label">${escapeHtml(fact.label)}</span>
        <strong>${escapeHtml(fact.value)}</strong>
        <p>${escapeHtml(fact.detail)}</p>
      </div>`).join('')}
    </div>
  </article>`;
}

function renderExplorer() {
  explorerEl.innerHTML = `
    <div class="explorer-head">
      <div>
        <p class="eyebrow">THE DATA BEHIND THE REPLAY</p>
        <h2>Inside <em>@${escapeHtml(recap.profile.login)}’s</em> ${recap.year}.</h2>
      </div>
      <p class="eyebrow">THROUGH ${formatDate(recap.through).toUpperCase()} UTC</p>
    </div>
    <div class="bento-grid">
      ${renderFingerprintCard()}
      ${renderPeakCard()}
      ${renderMilestonesCard()}
      ${renderAnnualAndComparison()}
    </div>
  `;
}

// --- POINTER 3D TILT ON STUDIO CANVAS ---
canvasStage.addEventListener('pointermove', (e) => {
  if (reduceMotion.matches || e.pointerType === 'touch') return;
  const r = canvasStage.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  const y = (e.clientY - r.top) / r.height;
  canvasTilt.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
  canvasTilt.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`);
  canvasTilt.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
  canvasTilt.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
});
canvasStage.addEventListener('pointerleave', () => {
  canvasTilt.style.setProperty('--rx', '0deg');
  canvasTilt.style.setProperty('--ry', '0deg');
});

// --- OPEN-SOURCE LEGENDS HALL OF AURA ---
const legendsGridEl = $('#legends-grid');
const legendFiltersEl = $('#legend-filters');
const legendSearchInput = $('#legend-search-input');
const legendsShuffleBtn = $('#legends-shuffle');
const categoryAccent = Object.fromEntries(LEGEND_CATEGORIES.map((c) => [c.id, c.accent || 'lime']));
const categoryLabel = Object.fromEntries(LEGEND_CATEGORIES.map((c) => [c.id, c.label]));
let legendCategory = 'all';
let legendQuery = '';
let loadingLegendUser = null;

function setLegendLoading(user) {
  loadingLegendUser = user ? user.toLowerCase() : null;
  if (!legendsGridEl) return;
  legendsGridEl.querySelectorAll('.legend-card').forEach((cardEl) => {
    const isMatch = loadingLegendUser && cardEl.dataset.user.toLowerCase() === loadingLegendUser;
    cardEl.classList.toggle('is-loading', Boolean(isMatch));
    const pill = cardEl.querySelector('.legend-play');
    if (pill) {
      pill.innerHTML = isMatch
        ? `<span>Loading…</span>`
        : `<span>Play 15s</span>${icon('play_arrow')}`;
    }
  });
}

function renderLegendFilters() {
  if (!legendFiltersEl) return;
  legendFiltersEl.innerHTML = LEGEND_CATEGORIES.map((cat) => {
    const count = cat.id === 'all'
      ? OPEN_SOURCE_LEGENDS.length
      : OPEN_SOURCE_LEGENDS.filter((l) => l.category === cat.id).length;
    const active = legendCategory === cat.id;
    return `<button class="legend-filter${active ? ' active' : ''}" type="button" role="tab" aria-selected="${active}" data-legend-cat="${cat.id}" data-accent="${cat.accent || 'ink'}">
      <span>${escapeHtml(cat.label)}</span>
      <em>${count}</em>
    </button>`;
  }).join('');
}

function renderLegendsGrid() {
  if (!legendsGridEl) return;
  const q = legendQuery.trim().toLowerCase();
  const list = OPEN_SOURCE_LEGENDS.filter((item) => {
    if (legendCategory !== 'all' && item.category !== legendCategory) return false;
    if (!q) return true;
    return item.name.toLowerCase().includes(q)
      || item.user.toLowerCase().includes(q)
      || item.work.toLowerCase().includes(q)
      || (categoryLabel[item.category] || '').toLowerCase().includes(q);
  });

  if (!list.length) {
    legendsGridEl.innerHTML = `<div class="legends-empty">
      <p>No legend matched <strong>“${escapeHtml(legendQuery.trim())}”</strong> — drop any handle in the bar above to generate their live replay!</p>
      <button class="legend-reset-btn" type="button" id="legend-reset-btn">Show all ${OPEN_SOURCE_LEGENDS.length} legends</button>
    </div>`;
    return;
  }

  legendsGridEl.innerHTML = list.map((item) => {
    const accent = categoryAccent[item.category] || 'lime';
    const isMatch = loadingLegendUser && item.user.toLowerCase() === loadingLegendUser;
    const ghUrl = `https://github.com/${encodeURIComponent(item.user)}`;
    return `<article class="legend-card accent-${accent}${isMatch ? ' is-loading' : ''}" data-user="${escapeHtml(item.user)}" role="button" tabindex="0" aria-label="Play ${escapeHtml(item.name)}'s 15-second GitHub Replay">
      <div class="legend-card-top">
        <div class="legend-person">
          <img src="${escapeHtml(legendAvatarUrl(item.user))}" alt="" width="44" height="44" loading="lazy" decoding="async">
          <div class="legend-names">
            <strong>${escapeHtml(item.name)}</strong>
            <small>@${escapeHtml(item.user)}</small>
          </div>
        </div>
        <a class="legend-gh-link" href="${escapeHtml(ghUrl)}" target="_blank" rel="noreferrer" aria-label="View @${escapeHtml(item.user)} on GitHub" title="Open @${escapeHtml(item.user)} on GitHub">
          ${icon('arrow_outward')}
        </a>
      </div>
      <p class="legend-work">${escapeHtml(item.work)}</p>
      <div class="legend-card-foot">
        <span class="legend-cat-pill pill-${accent}">${escapeHtml(categoryLabel[item.category])}</span>
        <span class="legend-play">${isMatch ? '<span>Loading…</span>' : `<span>Play 15s</span>${icon('play_arrow')}`}</span>
      </div>
    </article>`;
  }).join('');
}

if (legendFiltersEl && legendsGridEl) {
  renderLegendFilters();
  renderLegendsGrid();

  legendFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-legend-cat]');
    if (!btn) return;
    legendCategory = btn.dataset.legendCat;
    renderLegendFilters();
    renderLegendsGrid();
  });

  legendSearchInput?.addEventListener('input', (e) => {
    legendQuery = e.target.value;
    renderLegendsGrid();
  });

  legendsGridEl.addEventListener('click', (e) => {
    if (e.target.closest('.legend-gh-link')) return;
    if (e.target.closest('#legend-reset-btn')) {
      legendCategory = 'all';
      legendQuery = '';
      if (legendSearchInput) legendSearchInput.value = '';
      renderLegendFilters();
      renderLegendsGrid();
      return;
    }
    const cardEl = e.target.closest('.legend-card');
    if (cardEl?.dataset.user) startProfile(cardEl.dataset.user, { userInitiated: true });
  });

  legendsGridEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target.closest('.legend-gh-link')) return;
    const cardEl = e.target.closest('.legend-card');
    if (cardEl?.dataset.user) {
      e.preventDefault();
      startProfile(cardEl.dataset.user, { userInitiated: true });
    }
  });

  legendsShuffleBtn?.addEventListener('click', () => {
    const pool = legendCategory === 'all'
      ? OPEN_SOURCE_LEGENDS
      : OPEN_SOURCE_LEGENDS.filter((l) => l.category === legendCategory);
    const pick = pool[Math.floor(Math.random() * pool.length)] || OPEN_SOURCE_LEGENDS[0];
    startProfile(pick.user, { userInitiated: true });
  });
}

// --- EVENT WIRING ---
$('#lookup').addEventListener('submit', (e) => {
  e.preventDefault();
  startProfile(inputEl.value, { userInitiated: true });
});
inputEl.addEventListener('input', () => { if (!quickRequest) setLookupStatus(''); });
$$('.run-profile').forEach((btn) => btn.addEventListener('click', () => startProfile(btn.dataset.user, { userInitiated: true })));

$('#replay-exit').addEventListener('click', () => showCover('push'));
$('#replay-skip').addEventListener('click', () => openStudio('push'));
pauseBtn.addEventListener('click', togglePause);
$('#beat-prev').addEventListener('click', () => { if (beatIndex > 0) enterBeat(beatIndex - 1, { playClick: true }); });
$('#beat-next').addEventListener('click', () => {
  if (beatIndex < beats.length - 1) enterBeat(beatIndex + 1, { playClick: true });
  else openStudio('push');
});

progressRail.addEventListener('click', (e) => {
  const seg = e.target.closest('[data-beat]');
  if (seg) enterBeat(Number(seg.dataset.beat), { playClick: true });
});

let swipeStart = null;
let swipeConsumed = false;

replayStage.addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1 || e.target.closest('button, a, input, form, label')) {
    swipeStart = null;
    return;
  }
  swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
  swipeConsumed = false;
}, { passive: true });

replayStage.addEventListener('touchend', (e) => {
  if (!swipeStart || !e.changedTouches.length) return;
  const dx = e.changedTouches[0].clientX - swipeStart.x;
  const dy = e.changedTouches[0].clientY - swipeStart.y;
  const dt = performance.now() - swipeStart.t;
  swipeStart = null;
  if (dt < 600 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    swipeConsumed = true;
    if (dx < 0) {
      if (beatIndex < beats.length - 1) enterBeat(beatIndex + 1, { playClick: true });
      else openStudio('push');
    } else if (beatIndex > 0) {
      enterBeat(beatIndex - 1, { playClick: true });
    }
  }
}, { passive: true });

replayStage.addEventListener('click', (e) => {
  if (e.target.closest('#finale-open-studio')) { openStudio('push'); return; }
  const copyBtn = e.target.closest('#finale-copy-link');
  if (copyBtn) { copyReplayShareLink(copyBtn, { resetLabel: 'Copy 15s replay link' }); return; }
  if (swipeConsumed) { swipeConsumed = false; return; }
  if (e.target.closest('button, a, input, form, label')) return;
  if (!replayCurtain.hidden) return;
  // Reels-style tap left edge (prev beat) / tap right side (next beat)
  const rect = replayStage.getBoundingClientRect();
  const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
  if (relX < 0.28) {
    if (beatIndex > 0) enterBeat(beatIndex - 1, { playClick: true });
  } else if (beatIndex < beats.length - 1) {
    enterBeat(beatIndex + 1, { playClick: true });
  }
});

replayStage.addEventListener('submit', (e) => {
  const form = e.target.closest('#finale-challenge-form');
  if (!form) return;
  e.preventDefault();
  const nextUser = form.elements.user?.value?.trim();
  if (nextUser) startProfile(nextUser, { userInitiated: true });
});

auraBannerEl?.addEventListener('submit', (e) => {
  const form = e.target.closest('#studio-challenge-form');
  if (!form) return;
  e.preventDefault();
  const nextUser = form.elements.user?.value?.trim();
  if (nextUser) startProfile(nextUser, { userInitiated: true });
});

coverVibeBtn?.addEventListener('click', () => {
  clearCoverAudioUnlock();
  audio.togglePreview();
});

replayShareBtn.addEventListener('click', (e) => copyReplayShareLink(e.currentTarget, { resetLabel: 'Share replay' }));
$('#curtain-play-sound').addEventListener('click', () => dismissCurtain({ withSound: true }));
$('#curtain-play-muted').addEventListener('click', () => dismissCurtain({ withSound: false }));

$$('.audio-pill').forEach((btn) => btn.addEventListener('click', () => audio.cycleTrack()));

$('#studio-home').addEventListener('click', () => showCover('push'));
$('#studio-replay').addEventListener('click', () => openReplay('push', true));
$('#download-png').addEventListener('click', () => exportCard(false));
shareReplayBtn.addEventListener('click', () => shareReplayNative());
$('#copy-link').addEventListener('click', (e) => copyReplayShareLink(e.currentTarget, { resetLabel: 'Copy replay link', announceInStudio: true }));
replayShareUrlInput.addEventListener('click', () => replayShareUrlInput.select());

$('.studio-controls').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-card-choice]');
  if (!btn) return;
  const key = btn.dataset.cardChoice;
  const value = btn.dataset.value;
  if (card[key] === value) return;
  card[key] = value;
  renderStudioControls();
  repaintCanvas();
  studioStatus.textContent = '';
  history.replaceState(null, '', buildUrl(recap.profile.login, 'studio'));
  audio.playTick(1.15);
  if (!reduceMotion.matches) {
    canvasTilt.animate([{ opacity: .75, transform: 'scale(.985)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
  }
});

explorerEl.addEventListener('click', (e) => {
  if (e.target.closest('#retry-details')) {
    hydrateFullRecap();
    renderExplorer();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (activeView !== 'replay') return;
  if (e.key === ' ') {
    e.preventDefault();
    if (!replayCurtain.hidden) dismissCurtain({ withSound: true });
    else togglePause();
  }
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    if (beatIndex < beats.length - 1) enterBeat(beatIndex + 1, { playClick: true });
    else openStudio('push');
  }
  if (e.key === 'ArrowLeft' && beatIndex > 0) {
    e.preventDefault();
    enterBeat(beatIndex - 1, { playClick: true });
  }
  if (e.key.toLowerCase() === 'm') { e.preventDefault(); audio.cycleTrack(); }
  if (e.key === 'Escape') { e.preventDefault(); openStudio('push'); }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && activeView === 'replay' && !replayPaused) togglePause();
});

const aboutDialog = $('#about');
$('[data-about]').addEventListener('click', () => aboutDialog.showModal());
$('.dialog-close').addEventListener('click', () => aboutDialog.close());
aboutDialog.addEventListener('click', (e) => {
  if (e.target === aboutDialog) aboutDialog.close();
});
$('#about-cta').addEventListener('click', () => {
  aboutDialog.close();
  inputEl.focus();
  inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#about-try-sample').addEventListener('click', () => {
  aboutDialog.close();
  startProfile('torvalds', { userInitiated: true });
});

function openFromLocation() {
  const query = new URLSearchParams(location.search);
  const pathUser = location.pathname.match(/^\/u\/([^/]+)\/?$/)?.[1];
  const user = pathUser ? decodeURIComponent(pathUser) : query.get('user');
  const view = query.get('view') === 'studio' || query.get('step') === '3' ? 'studio' : 'replay';
  if (!user) {
    if (activeView !== 'cover') showCover('none');
    else startCoverBeat();
    return;
  }
  clearCoverAudioUnlock();
  if (recap?.profile.login.toLowerCase() === user.toLowerCase()) {
    loadCardFromQuery(query);
    const requestedTrack = query.get('track');
    if (view === 'studio') openStudio('none');
    else openReplay('none', false, ['lofi', 'pulse'].includes(requestedTrack) ? requestedTrack : null);
  } else {
    startProfile(user, { historyMode: 'replace', targetView: view, query, userInitiated: false });
  }
}

window.addEventListener('popstate', openFromLocation);
openFromLocation();
