# Kassino

A browser game of **South African Casino**, the 40-card capture-and-build card game, playable solo against
the computer or by two people on one device, in French and English.

> Working title. "Khasino" is the name of an existing commercial game, so this project ships under its own name and art.

## Play locally

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # rules and invariant tests
npm run build      # static site in apps/web/dist, works from any static host
```

## What is in the repository

| Path | What it is |
| --- | --- |
| `packages/engine` | Rules engine: state, moves, scoring, Khasino and Pagat presets, `determinize` for fair bots. Pure TypeScript, no runtime dependencies, runs in the browser and in Node. |
| `packages/engine/src/exhaustive.ts` | Exhaustive legal-move generator. Validates every human move and is the brute-force oracle for testing faster generators. |
| `packages/bots` | AI opponents: Rookie, Casual, Regular, Sharp. A bot only ever receives `determinize(state, seat)`, never the real state, so it cannot see your cards. |
| `apps/web` | The game: React + Vite, bots in a Web Worker, English and French. |

The engine, bots and lab share one API (card ids `suit*10 + rank-1`, `State`, `Move`, `legalMoves`, `apply`,
`score`, `determinize`). The self-play training lab and its tuned bots join this repository as `apps/lab`,
with its fast move generator and trained weights going into `packages/engine` and `packages/bots`.

## Rules

The rules are the project's rules document, R1 to R19 (Khasino preset by default), plus the project rules decided
on 2026-12-21: you can never change the value of your own build; a stolen pile card is never taken alone and must
be used at once, joining a build you already own or a capture with a base; a stolen card cannot start a new build;
a steal uncovers the next card only when the stolen card was combined with a table or hand card.
The in-game Rules page states them in plain language in both languages.

## Licence

MIT
