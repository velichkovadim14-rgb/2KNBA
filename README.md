# HOOP LEGENDS 🏀

A modern 3D arcade basketball game that runs in your browser. It's built with Three.js and has no build step.

## How to play

Open `index.html` in Chrome, Edge or Firefox. You can double-click it, or serve the folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Features
- **Full 3D games**: 3v3 or 5v5 with a game clock, shot clock, quarters and overtime, plus a broadcast camera, crowds and arena lighting.
- **Shot meter**: hold <kbd>Space</kbd> and let go in the green zone. Sprint at the rim for dunks or layups.
- **5 courts**: Metro Arena, Classic Gym, Skyline Rooftop, Sunset Beach and Neon Underground.
- **9 opponents on a ladder**: beat a team to unlock the next, harder one (68 → 95 OVR).
- **6 playable stars**: each has their own attributes. 3 are free and 3 can be unlocked.
- **My Team progression**: winning earns XP. Every level-up gives all players +1 OVR, and you can train teammates or upgrade your star with coins.
- **Shop**: 9 basketballs with visual effects (fire trails, neon glow, gold, diamond…) and small shooting bonuses, plus players and courts.
- **Coins**: every game pays out. Wins pay more, and you also get bonuses for opponent strength, winning margin, first wins and your stats.
- **Settings**: difficulty (Rookie → Hall of Fame), quarter length, team size, control mode, camera (Broadcast/Close/Wide/Baseline), render quality, shadows, volume and shot meter.

## Controls
| Key | Action |
|---|---|
| WASD / Arrows | Move |
| Shift | Sprint |
| Space (hold/release) | Shoot · dunk/layup near the rim · jump/block on defense |
| E | Pass (aim with direction) · call for the ball · steal on defense |
| F | Crossover / juke |
| Q | Switch defender (Ball Handler mode) |
| Esc / P | Pause |

Progress is saved automatically in your browser (localStorage).
All teams, players and courts are fictional.
