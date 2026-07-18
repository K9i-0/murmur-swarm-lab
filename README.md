# MURMUR

![MURMUR — Collective Flight Laboratory](public/og-v3.png)

MURMUR is an interactive collective-flight laboratory based on Reynolds' Boids model. A flock of animated small birds follows simple local rules while the user changes its environment in real time.

## Features

- Four interaction tools: seeds, hawk, wind, and shockwave
- Animated wingbeats and direction-aware flying birds
- Three short missions with live progress tracking
- Adjustable separation, alignment, cohesion, perception, speed, and noise
- Murmuration, bait-ball, and migration presets
- Motion trails, pause/resume, and simulation reset
- Responsive canvas interface for desktop and touch devices

## Local development

Requires Node.js `>=22.13.0`.

```bash
npm install
npm run dev
```

Create a production build with:

```bash
npm run build
```

## Stack

- React 19
- Next.js-compatible App Router via vinext
- Canvas 2D
- TypeScript
- Cloudflare Workers-compatible output

## Project structure

- `app/page.tsx` — simulation, interactions, missions, and interface
- `app/globals.css` — visual system and responsive layout
- `.openai/hosting.json` — Sites deployment metadata

## License

No license has been granted yet. All rights reserved by the repository owner.
