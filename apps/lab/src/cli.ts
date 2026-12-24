// Command-line entry point: arena, watch, bench, train.

import { BOT_NAMES, makeBot, parseSpec, specLabel } from '../../../packages/bots/src/bots.ts';
import { checkNetRules, resolveSpec } from './weights.ts';
import { cardsName } from '../../../packages/engine/src/cards.ts';
import { apply, determinize, legalMoves, makeRules, newGame } from '../../../packages/engine/src/engine.ts';
import { describeMove, describeTable, playGame } from './match.ts';
import { Pool, chunk, defaultThreads } from './pool.ts';
import { addStats, emptyStats, printStats } from './stats.ts';
import type { Job } from './worker.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isSlow, printArena, runArena } from './arena.ts';
import { duel, printDuel } from './duel.ts';
import type { Players } from '../../../packages/bots/src/encoding.ts';
import { defaultShardGames, generate } from './generate.ts';
import { train } from './train.ts';
import { Rng, mix } from '../../../packages/engine/src/rng.ts';

type Args = Record<string, string | boolean>;

function parseArgs(argv: string[]): { cmd: string; args: Args } {
  const cmd = argv[0] && !argv[0].startsWith('-') ? argv[0] : 'help';
  const args: Args = {};
  for (let i = cmd === 'help' && !argv[0]?.startsWith('help') ? 0 : 1; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq > 0) {
      args[a.slice(2, eq)] = a.slice(eq + 1);
      continue;
    }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else args[key] = true;
  }
  return { cmd, args };
}

function num(args: Args, key: string, def: number): number {
  const v = args[key];
  if (v === undefined || v === true) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`--${key} doit être un nombre`);
  return n;
}

function str(args: Args, key: string, def: string): string {
  const v = args[key];
  return typeof v === 'string' ? v : def;
}

function playersArg(args: Args): Players {
  const n = num(args, 'players', 2);
  if (n !== 2 && n !== 3 && n !== 4) throw new Error(`--players doit être 2, 3 ou 4 (pas ${n})`);
  return n;
}

/** Split a bot list on commas that start a new bot (a bot spec may itself contain commas). */
export function splitBots(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(',')) {
    const name = part.split(':')[0].trim();
    if (out.length && (part.includes('=') && !BOT_NAMES.includes(name))) out[out.length - 1] += ',' + part;
    else out.push(part.trim());
  }
  return out.filter(Boolean);
}

const HELP = `Labo Kassino — entraînement et arène d'IA pour le Casino sud-africain

Commandes :
  ./kassino arena --bots rookie,casual,regular,sharp --games 2000 [--sharp-games 400] [--threads N] [--rules khasino|pagat] [--seed S]
      Tournoi toutes-rondes (donnes miroir), taux de victoire avec IC 95 %, classement Elo.
  ./kassino watch --bots regular,casual [--seed 3] [--rules pagat]
      Affiche une partie coup par coup.
  ./kassino bench [--seconds 3]
      Mesure la vitesse (parties par seconde et par cœur).
  ./kassino train --name run1 [--players 2|3|4] [--generations 40] [--pop 16] [--games 200] [--gate-games 1000]
                  [--threads N] [--resume] [--from default|zero|poids.json] [--rules khasino|pagat]
      Entraîne les poids du bot « regular » par auto-apprentissage (stratégie d'évolution).
      Options : --seed S, --sigma 0.25 (taille des essais), --pool a.json,b.json,default (adversaires fixes en plus)
  ./kassino stats --bots regular,regular [--games 20000] [--rules khasino|pagat]
      Statistiques sur beaucoup de parties (victoires du 1er joueur, scores, constructions, vols…).
  ./kassino duel --bots a,b [--players 2|3|4] [--pairs 1000] [--rules khasino|pagat] [--seed S] [--out fichier.jsonl]
      Deux bots sur les mêmes donnes, places échangées, IC 95 % calculé par donne. À 3 joueurs : a contre deux b, depuis
      chacune des 3 places (part normale 33,3 %). À 4 : équipe de deux a contre équipe de deux b.
      Relancer la même commande reprend un duel interrompu.
  ./kassino generate --out dossier [--players 2|3|4] [--rules khasino|pagat] [--games 20000] [--bots a,b] [--eps 0.1] [--shard-games N] [--seed S] [--threads N]
      Écrit des positions d'auto-apprentissage pour le réseau (voir « Réseau de neurones » dans le README). Reprend tout seul.

  Seuls duel et generate jouent à 3 et 4 joueurs ; les autres commandes sont à 2 joueurs.

Bots : random, rookie, casual, regular, sharp, neural
  Options : regular:weights=runs/run1/champion.json   regular:lite=1
            sharp:worlds=20,top=6,weights=fichier.json
            neural:net=reseau.json,worlds=20,top=4,depth=4,nodes=400,weights=fichier.json
            weights=best : les poids livrés avec le jeu
`;

async function cmdArena(args: Args): Promise<void> {
  const bots = splitBots(str(args, 'bots', 'random,rookie,casual,regular'));
  const games = num(args, 'games', 2000);
  const threads = num(args, 'threads', defaultThreads());
  const rules = str(args, 'rules', 'khasino');
  const seed = num(args, 'seed', 1);
  makeRules(rules);
  console.log(`Arène : ${bots.join(' | ')} — ${games} parties par confrontation, ${threads} threads, règles ${rules}, graine ${seed}`);
  const sharpGames = num(args, 'sharp-games', games);
  const out = await runArena({ bots, games, threads, rules, seed, sharpGames, out: str(args, 'out', 'results') });
  printArena(out);
}

function cmdWatch(args: Args): void {
  const bots = splitBots(str(args, 'bots', 'regular,casual'));
  if (bots.length !== 2) throw new Error('watch : il faut exactement deux bots (--bots a,b)');
  const specs = bots.map((b) => resolveSpec(parseSpec(b)));
  const seed = num(args, 'seed', 3);
  const rules = makeRules(str(args, 'rules', 'khasino'));
  checkNetRules(specs, str(args, 'rules', 'khasino'));
  const players = specs.map(makeBot);
  const names = specs.map(specLabel);
  console.log(`Partie — graine ${seed}, règles ${rules.preset}`);
  console.log(`Joueur 1 : ${names[0]}   Joueur 2 : ${names[1]}   (le joueur 1 commence)`);
  let deal = 0;
  let turn = 0;
  const res = playGame(rules, seed, players, mix(seed, 7), (s, m, seat) => {
    if (s.deal !== deal) {
      deal = s.deal;
      console.log(`\n=== Donne ${deal} ===`);
    }
    turn++;
    console.log(`\n${describeTable(s)}`);
    console.log(`  Tas : J1 ${s.piles[0].length} cartes${s.piles[0].length ? ' (dessus ' + cardsName(s.piles[0].slice(-1)) + ')' : ''}, J2 ${s.piles[1].length} cartes${s.piles[1].length ? ' (dessus ' + cardsName(s.piles[1].slice(-1)) + ')' : ''}`);
    console.log(`  Main J${seat + 1} : ${cardsName(s.hands[seat].slice().sort((a, b) => (a % 10) - (b % 10) || a - b))}`);
    console.log(`${String(turn).padStart(2)}. J${seat + 1} (${names[seat]}) ${describeMove(s, m)}`);
  });
  const d = res.detail;
  const who = (p: number): string => (p < 0 ? 'personne' : `J${p + 1}`);
  console.log('\n=== Fin de la partie ===');
  console.log(`Cartes : J1 ${d.cards[0]}, J2 ${d.cards[1]}   Piques : J1 ${d.spades[0]}, J2 ${d.spades[1]}   As : J1 ${d.aces[0]}, J2 ${d.aces[1]}   10♦ : ${who(d.tenDiamonds)}   2♠ : ${who(d.twoSpades)}`);
  console.log(`Score : J1 (${names[0]}) ${d.points[0]} – J2 (${names[1]}) ${d.points[1]}  →  ${d.points[0] === d.points[1] ? 'égalité' : `victoire de J${d.points[0] > d.points[1] ? 1 : 2}`}`);
}

function timeGames(a: string, b: string, seconds: number, maxGames = Infinity): { gps: number; games: number; plies: number } {
  const rules = makeRules('khasino');
  const bots = [makeBot(parseSpec(a)), makeBot(parseSpec(b))];
  const t0 = performance.now();
  let games = 0, plies = 0;
  while ((performance.now() - t0) / 1000 < seconds && games < maxGames) {
    const r = playGame(rules, mix(99, games), games % 2 ? [bots[1], bots[0]] : bots, mix(5, games));
    plies += r.plies;
    games++;
  }
  const el = (performance.now() - t0) / 1000;
  return { gps: games / el, games, plies };
}

function cmdBench(args: Args): void {
  const sec = num(args, 'seconds', 3);
  console.log(`Banc d'essai (1 thread, ${sec} s par mesure ; avec N threads, multiplier environ par le nombre de cœurs physiques) :`);
  // Raw move generation speed.
  const rules = makeRules('khasino');
  const rng = new Rng(1);
  let calls = 0, moves = 0;
  const t0 = performance.now();
  while ((performance.now() - t0) / 1000 < sec) {
    const s = newGame(rules, new Rng(rng.next()));
    while (!s.done) {
      const ms = legalMoves(determinize(s, s.toMove, rng));
      calls++;
      moves += ms.length;
      apply(s, ms[rng.int(ms.length)]);
    }
  }
  const el = (performance.now() - t0) / 1000;
  console.log(`  générateur de coups        : ${(calls / el / 1000).toFixed(1)} k positions/s (${(moves / calls).toFixed(1)} coups légaux en moyenne)`);
  for (const [a, b] of [['random', 'random'], ['casual', 'casual'], ['regular:lite=1', 'regular:lite=1'], ['regular', 'regular']]) {
    const r = timeGames(a, b, sec);
    console.log(`  ${(a + ' vs ' + b).padEnd(30)} : ${r.gps.toFixed(1).padStart(7)} parties/s/cœur  (${r.games} parties)`);
  }
  const r = timeGames('sharp', 'regular', Math.max(sec * 4, 10), 40);
  console.log(`  ${'sharp vs regular'.padEnd(30)} : ${r.gps.toFixed(2).padStart(7)} parties/s/cœur  (${r.games} parties, ${(1 / r.gps).toFixed(1)} s par partie)`);
  console.log(`  cœurs logiques disponibles : ${defaultThreads()}`);
}

async function cmdStats(args: Args): Promise<void> {
  const bots = splitBots(str(args, 'bots', 'regular,regular'));
  if (bots.length !== 2) throw new Error('stats : il faut exactement deux bots (--bots a,b)');
  const specs = bots.map((b) => resolveSpec(parseSpec(b)));
  const games = num(args, 'games', 20000);
  const threads = num(args, 'threads', defaultThreads());
  const rules = str(args, 'rules', 'khasino');
  const seed = num(args, 'seed', 1);
  checkNetRules(specs, rules);
  const slow = specs.some(isSlow);
  const decks = Array.from({ length: games }, (_, k) => mix(seed, 0x57a7, k));
  const jobs: Job[] = chunk(decks, slow ? 2 : 200).map((ds, i) => ({ id: i, rules, a: specs[0], b: specs[1], decks: ds, seed, kind: 'stats' }));
  const pool = new Pool(threads);
  const total = emptyStats();
  const t0 = performance.now();
  try {
    let done = 0;
    await pool.runAll(jobs, (r) => {
      if (r.stats) addStats(total, r.stats);
      done += r.games;
      process.stderr.write(`\r  ${done}/${games} parties`);
    });
  } finally {
    await pool.close();
  }
  process.stderr.write('\n');
  printStats(`${bots[0]} (1er) contre ${bots[1]} (2e), règles ${rules}`, total);
  const sec = (performance.now() - t0) / 1000;
  mkdirSync('results', { recursive: true });
  const file = `results/stats-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`;
  writeFileSync(file, JSON.stringify({ bots, games, rules, seed, seconds: sec, stats: total }, null, 2));
  console.log(`\nDurée : ${sec.toFixed(1)} s. Résultats enregistrés dans ${file}`);
}

async function cmdTrain(args: Args): Promise<void> {
  const name = str(args, 'name', '');
  if (!name) throw new Error('train : il faut un nom de run (--name run1)');
  await train({
    name,
    generations: num(args, 'generations', 40),
    pop: num(args, 'pop', 16),
    games: num(args, 'games', 200),
    gateGames: num(args, 'gate-games', 1000),
    reportGames: num(args, 'report-games', 400),
    threads: num(args, 'threads', defaultThreads()),
    rules: str(args, 'rules', 'khasino'),
    players: playersArg(args),
    seed: num(args, 'seed', 1),
    resume: args.resume === true,
    from: str(args, 'from', 'default'),
    dir: str(args, 'dir', 'runs'),
    sigma: num(args, 'sigma', 0.25),
    pool: str(args, 'pool', '') ? str(args, 'pool', '').split(',') : [],
  });
}

async function cmdDuel(args: Args): Promise<void> {
  const bots = splitBots(str(args, 'bots', 'sharp:worlds=20,top=4,weights=best,regular:weights=best'));
  const seed = num(args, 'seed', 1);
  const players = playersArg(args);
  const s = await duel({
    bots,
    players,
    pairs: num(args, 'pairs', 1000),
    rules: str(args, 'rules', 'khasino'),
    seed,
    threads: num(args, 'threads', defaultThreads()),
    out: str(args, 'out', `runs/duel-${bots.map((b) => b.split(':')[0]).join('-')}-${players === 2 ? '' : `${players}j-`}${seed}.jsonl`),
  });
  printDuel(bots, s, players);
}

async function cmdGenerate(args: Args): Promise<void> {
  const out = str(args, 'out', '');
  if (!out) throw new Error('generate : il faut un dossier (--out runs/nn/essai/data)');
  const bots = splitBots(str(args, 'bots', 'regular:weights=best,regular:weights=best'));
  await generate({
    out,
    players: playersArg(args),
    bots,
    games: num(args, 'games', 20000),
    shardGames: num(args, 'shard-games', defaultShardGames(bots)),
    eps: num(args, 'eps', 0.1),
    rules: str(args, 'rules', 'khasino'),
    seed: num(args, 'seed', 1),
    threads: num(args, 'threads', defaultThreads()),
  });
}

async function main(): Promise<void> {
  const { cmd, args } = parseArgs(process.argv.slice(2));
  if (!['duel', 'generate', 'train'].includes(cmd) && playersArg(args) !== 2) throw new Error(`${cmd} : deux joueurs seulement (--players sert à duel, generate et train)`);
  switch (cmd) {
    case 'arena':
      return cmdArena(args);
    case 'watch':
      return cmdWatch(args);
    case 'bench':
      return cmdBench(args);
    case 'train':
      return cmdTrain(args);
    case 'stats':
      return cmdStats(args);
    case 'duel':
      return cmdDuel(args);
    case 'generate':
      return cmdGenerate(args);
    case 'help':
      console.log(HELP);
      return;
    default:
      console.log(`Commande inconnue : ${cmd}\n`);
      console.log(HELP);
      process.exitCode = 1;
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('cli.ts')) {
  main().catch((e: Error) => {
    console.error(`Erreur : ${e.message}`);
    if (process.env.KASSINO_DEBUG) console.error(e.stack);
    process.exit(1);
  });
}
