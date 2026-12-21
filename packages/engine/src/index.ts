// Rules engine shared by the game, the bots and the self-play lab (apps/lab).
// Pure TypeScript with .ts imports, so Node runs it directly and Vite bundles it for the browser.
export * from './cards.ts';
export * from './rng.ts';
export * from './engine.ts';
export * from './extras.ts';
export { legalMovesExhaustive, hasSubsetSum, partitionable } from './exhaustive.ts';
