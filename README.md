# Stickman Dragon Game — Improvements

This project contains enhanced versions of the **Dragon Run** stickman game from [mmmmmray/stickman-dragon-game](https://github.com/mmmmmray/stickman-dragon-game).

## Files

| File | Description |
|------|-------------|
| `core-original.js` | Baseline copy of the original `core.js` |
| `index-original.html` | Baseline copy of the original `index.html` |
| `upgrades-original.js` | Baseline copy of the original `upgrades.js` |
| `core.js` | Improved game logic (all 9 features) |
| `index.html` | Improved HTML with new UI elements |
| `upgrades.js` | Improved upgrade system |

## Revert Strategy

Every change is made on top of clearly-marked original sections. To revert any feature:

1. **Restore original files**: Copy `*-original.js/html` over the modified versions
2. **Git branches**: If you push to GitHub, each feature is on its own branch — delete the branch to revert

## Implemented Features

1. **Combo / Style System** — Chain dashes, near-misses, and hits for score multipliers with flashy "SICK!"/"WICKED!" feedback
2. **Enemy Variety** — Dragon hatchlings and fire imps spawn alongside the boss
3. **Screen-Shake & Hit Stop** — Impact freeze + camera shake on dashes, potions, damage
4. **Daily Challenge / Seed System** — Seeded RNG for reproducible runs; daily seed for competition
5. **Unlockable Characters** — Tanky, Speedster, and Glass Cannon stickman variants
6. **Juice / Visual Polish** — Dash trails, screen flash on damage, particle explosions
7. **Pause Menu Settings** — Volume sliders, graphics quality toggle
8. **Boss Health Phases** — Multi-phase bosses with pattern changes at HP thresholds
9. **Local High Score / Run History** — Persist best score, farthest level, deaths in localStorage

## How to Deploy

1. Copy the improved files over the originals in your GitHub repo
2. Or push them to a new branch and open a PR
