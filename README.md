# MURMUR

![MURMUR — Collective Systems Playground](public/og-v2.png)

MURMUR is an interactive collective-systems playground based on Reynolds' Boids model. A swarm of tiny mochi characters follows simple local rules while the user changes its environment in real time.

## Features

- Four interaction tools: food, predator, wind, and shockwave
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
