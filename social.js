import { Resvg } from '@resvg/resvg-js';
import { fileURLToPath } from 'node:url';
import { summarizeCalendar } from './github.js';

const font = fileURLToPath(new URL('./fonts/Lato-Black.ttf', import.meta.url));
const ink = '#121511';
const green = ['#e5e9df', '#b0ee90', '#64d868', '#21a748', '#086633'];

// Only validated GitHub handles and computed numbers enter the SVG.
export function card(user, days, year) {
  const { total, activeDays, longestStreak } = user
    ? summarizeCalendar(days)
    : { total: 0, activeDays: 0, longestStreak: 0 };
  const offset = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  const text = (x, y, size, label, color = ink, anchor = 'start') =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${label}</text>`;
  const rect = (x, y, w, h, color, r = 0) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" rx="${r}"/>`;
  const title = user ? '@' + user : 'Your year on GitHub';
  const step = Math.min(20, 1060 / Math.ceil((offset + 366) / 7));
  const cells = days
    .map(({ level }, i) =>
      rect(
        72 + Math.floor((offset + i) / 7) * step,
        291 + ((offset + i) % 7) * 20,
        step - 3,
        17,
        green[level] || green[0],
        3,
      ),
    )
    .join('');
  const stats = [
    [60, total, 'CONTRIBUTIONS'],
    [493, activeDays, 'ACTIVE DAYS'],
    [838, longestStreak, 'LONGEST STREAK'],
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="Lato" font-weight="900">
    ${rect(0, 0, 1200, 630, '#f7f4ea')}
    ${rect(0, 0, 1200, 96, ink)}
    ${text(56, 64, 43, 'GIT REPLAY', '#ceff35')}
    ${text(1144, 62, 31, year + '  /  15 SEC', '#ffffff', 'end')}
    ${text(54, 211, Math.min(94, Math.floor(1030 / title.length)), title)}
    ${rect(58, 260, 1102, 206, ink)}${rect(48, 250, 1102, 206, ink)}${rect(53, 255, 1092, 196, 'white')}
    ${cells}
    ${
      user
        ? stats
            .map(([x, n, label]) => text(x, 551, 72, n.toLocaleString('en')) + text(x, 588, 23, label))
            .join('')
        : text(58, 561, 54, 'Get your Dev Aura score in 15 seconds.')
    }
  </svg>`;
  return new Resvg(svg, { font: { loadSystemFonts: false, fontFiles: [font] } }).render().asPng();
}

export function socialHead(html, user, origin, year, pagePath = '') {
  const path = pagePath || (user ? `/u/${encodeURIComponent(user)}` : '/');
  const pageUrl = origin + path;
  const domain = new URL(origin).host;
  const title = user ? `@${user}’s ${year} Git Replay` : 'Git Replay — Your year on GitHub';
  const description = user
    ? `See @${user}’s contribution graph, active days and longest streak in a 15-second replay.`
    : 'Turn your GitHub contribution graph into a 15-second replay and discover your Dev Aura score.';
  const image = user
    ? `${origin}/og/${encodeURIComponent(user.toLowerCase())}.png`
    : `${origin}/og/default.png`;
  const alt = user
    ? `@${user}’s ${year} GitHub contribution calendar and streak statistics`
    : 'Git Replay — Your year on GitHub';
  const tags = {
    'og:type': 'website',
    'og:site_name': 'Git Replay',
    'og:title': title,
    'og:description': description,
    'og:url': pageUrl,
    'og:image': image,
    'og:image:secure_url': image,
    'og:image:width': 1200,
    'og:image:height': 630,
    'og:image:type': 'image/png',
    'og:image:alt': alt,
    'twitter:card': 'summary_large_image',
    'twitter:domain': domain,
    'twitter:url': pageUrl,
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:image:alt': alt,
  };
  const meta = [
    `<link rel="canonical" href="${pageUrl}">`,
    ...Object.entries(tags).map(
      ([key, value]) => `<meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${value}">`,
    ),
  ].join('\n  ');
  const withDesc = user
    ? html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`)
    : html;
  return withDesc.replace(
    /<title>.*?<\/title>/,
    (old) => (user ? '<title>' + title + '</title>' : old) + '\n  ' + meta,
  );
}
