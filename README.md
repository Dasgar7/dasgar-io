# Dasgar.io

A fast-paced **Agar.io** clone built with HTML5 Canvas and vanilla JavaScript — zero external runtime dependencies, works straight from GitHub Pages or locally.

## Features

- **Authentic Agar.io Mechanics**: Eat glowing pellets, consume smaller players (`≥ 18%` mass advantage), split-launch with `Space` (up to 16 cells), eject mass with `W`, re-merge after cooldown, hide under viruses while small, pop big blobs on viruses, and feed viruses (`7` hits) to launch them at rivals.
- **4 Game Modes**:
  - **FFA** — Classic Free-For-All.
  - **Teams** — Red vs Green vs Blue with live team-dominance bar and teammate feeding.
  - **Experimental** — Features spawning **Mother Cells** that spray pellets and absorb careless blobs.
  - **Turbo** — Faster speed, rapid re-merging, extra food, and nonstop action.
- **Smart AI Bots**: Bots forage, chase weaker targets, execute split-kills, dodge larger threats, and steer around viruses.
- **16 Procedural Vector Skins**: Including the custom **Dasgar Crown**, Earth, Mars, Galaxy, Yin-Yang, Biohazard, Neon Grid, Magma, Hypno Swirl, Doge, and custom solid colors.
- **Juicy Polish**: Soft-body jelly wobble physics, procedural Web Audio SFX, dark & light themes, live leaderboard, minimap, spectate mode, and touch controls for mobile.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | Mouse cursor | Touch & drag |
| Split | `Space` | Split button |
| Eject Mass | `W` (tap or hold) | Eject button |
| Menu / Pause | `Esc` | Menu button |

## Running Locally

Open `index.html` directly in your browser, or run the built-in static server:

```bash
npm start
# Open http://localhost:3000
```

## Running Tests

```bash
npm test
```
