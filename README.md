# Dasgar.io

A fast-paced, **mobile-first Agar.io clone** built with HTML5 Canvas and vanilla JavaScript. No runtime dependencies. Play it in any phone or desktop browser, or install it to your home screen as a fullscreen app that also works offline.

## Mobile Features

- **Floating virtual joystick**: put your thumb down anywhere and drag. Speed follows how far you push the stick, and the base slides along if your thumb drifts past the edge. When you let go, your blob keeps drifting the way it was going, like on Agar.io mobile.
- **Follow Finger mode** (Settings → Touch Controls): the blob chases your finger instead of using a joystick.
- **Thumb buttons**: a large **SPLIT** button and an **EJECT** button you can hold for continuous fire. They work at the same time as the joystick (multi-touch).
- **Haptics**: vibration when you split, eat a blob, pop on a virus, or die. You can turn it off in Settings. Note: iOS Safari doesn't support web vibration.
- **Phone-friendly layout**: icon-only HUD buttons, a compact top-5 leaderboard that always shows your own rank (tap it to expand), a small minimap, safe-area support for notches and home indicators, and portrait or landscape play.
- **Installable PWA**: has a web manifest, app icons, and a service worker so it runs offline. Android shows an **Install** button in the lobby. On iOS the lobby explains how to use **Share → Add to Home Screen**. There's also a fullscreen toggle in the browser.
- **Built for performance**: phones start in a lighter graphics mode (1x resolution, no shadow blur). Turn on **HD Graphics** in Settings for the full look.
- **No accidental zooming**: pinch-zoom, double-tap zoom, the long-press magnifier, and page bounce are all blocked on the game surface.

## Gameplay

- **The classic Agar.io rules**: eat pellets, swallow smaller players (you need about 18% more mass), split up to 16 cells, eject mass, re-merge after a cooldown, hide under viruses while you're small, and pop big blobs on them. Feed a virus 7 times to shoot it at someone.
- **4 game modes**: FFA, Teams (Red, Green and Blue, with a live dominance bar), Experimental (Mother Cells that spray pellets) and Turbo.
- **Smart AI bots**: they forage, hunt, split-kill, run from bigger threats and steer around viruses.
- **16 skins plus custom colors**, including the **Dasgar Crown**. Also: jelly wobble physics, Web Audio sound effects, dark and light themes, spectate mode, and a personal best saved on your device.

## Controls

| Action | Phone / Tablet | Desktop |
|---|---|---|
| Move | Drag anywhere (joystick) or follow finger | Mouse |
| Split | **SPLIT** button | `Space` |
| Eject Mass | **EJECT** button (hold to repeat) | `W` (hold to repeat) |
| Menu | ☰ button | `Esc` |

## Running Locally

```bash
npm start
# Open http://localhost:3000 (to try it on your phone, use your computer's LAN IP)
```

Opening `index.html` directly also works, but offline/installable mode needs the page served over `http(s)`.

## Tests & Tools

```bash
npm test       # engine tests (physics, splitting, viruses, joystick steering, all modes)
npm run icons  # regenerate the PNG app icons in icons/
```
