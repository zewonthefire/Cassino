# Cassino 40

A browser game of **South African Casino**, the 40-card capture-and-build card game, playable solo against
the computer or by two people on one device, in French and English.

> The game is named Cassino 40. "Khasino" is an existing commercial game, so this project uses its own name and art; the "Khasino" rules preset only names the rules source. Check the name before any public release.

## Play locally

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # engine, cross-check and lab tests
npm run lab -- help  # self-play lab
npm run build      # static site in apps/web/dist, works from any static host
```

## What is in the repository

| Path | What it is |
| --- | --- |
| `packages/engine` | The one rules engine: state, moves, fast move generator, scoring, Khasino and Pagat presets, `determinize` for fair bots. Pure TypeScript, no runtime dependencies, runs in the browser and in Node. |
| `packages/engine/src/exhaustive.ts` | Exhaustive legal-move generator. Validates every human move (the fast generator caps rare variants) and is the oracle the fast one is cross-checked against. |
| `packages/bots` | AI opponents: Rookie, Casual, Regular, Sharp, with the weights trained in the lab (`weights/best.json`), and Master, a value network. A sixth, experimental level is Master imagining several moves ahead. Master is offered only for the games (players and rules) that have a network in `src/master.ts`; the game loads that network when Master first plays. A bot only ever receives `determinize(state, seat)`, never the real state. |
| `apps/web` | The game: React + Vite, bots in a Web Worker, English and French. |
| `apps/lab` | Self-play training lab: multi-core arena, training, statistics, value networks for two, three and four players (`./kassino help`, notes in French). |

## Rules

The rules are the project's rules document, R1 to R19 (Khasino preset by default), plus the project rules decided
on 2026-12-21: you can never change the value of your own build; a stolen pile card is never taken alone and must
be used at once, joining a build you already own or a capture with a base; a stolen card cannot start a new build;
a steal uncovers the next card only when the stolen card was combined with a table or hand card.
The in-game Rules page states them in plain language in both languages.

## Licence

MIT
