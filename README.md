# Git Replay

A web-first, widescreen GitHub year-in-review with a **15-second playable Replay**, custom looping audio tracks with Web Audio reveal chimes, and a live **Share Card Studio** with three distinct card designs.

## Highlights

- **Fast, verifiable data core:** Opens from public GitHub activity in ~1.5–2.5 seconds via `/api/recap?view=quick` while annual breakdowns and year-over-year comparisons hydrate silently in the background. Zero sign-in and zero ads.
- **15-second widescreen Replay:** Five choreographed, color-shifting full-viewport beats (Opening, Rhythm heatmap spotlight, Peak month equalizer, 2-step Climax Reveal, and Finale) with clickable progress rail, pause/skip, keyboard shortcuts, and `prefers-reduced-motion` support.
- **Hybrid soundtrack:** Two seamlessly looping custom MP3 tracks (`Lofi Drift` and `Night Pulse`) paired with a synthesized Web Audio reveal chime timed to the climax spotlight.
- **Share Card Studio:** Three genuinely distinct canvas card layouts (`Editorial`, `Bento`, `Poster`) × 5 colorways (including a light `Editorial Paper` print theme) × 4 formats (`16:9 Landscape`, `4:5 Portrait`, `1:1 Square`, `9:16 Story`), plus one-click PNG export, Web Share, and permalink sharing.
- **Deep-Dive Bento Explorer:** Scroll beneath the studio for the peak month daily calendar, clickable top repos with language & star counts, annual commits/PRs/reviews/issues, busiest weekday, time-of-day (UTC), and date-matched year-over-year comparison.

## Run locally

```bash
npm install
npm start
```

Open `http://127.0.0.1:4173`. Run tests with `npm test`.
