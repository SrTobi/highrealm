import {
  Worker,
  isMainThread,
  parentPort,
  workerData,
} from "node:worker_threads";
import { writeFile } from "node:fs/promises";
import { format } from "prettier";
import { botMove } from "../src/bot.ts";
import { Game, score } from "../src/game.ts";
import { kingdom, sets, shuffle } from "../src/cards.ts";
import {
  styles,
  initial,
  ranges,
  type Weights,
  type Policy,
  type Personality,
} from "../src/strategy.ts";

// Mulberry32. Keep deck shuffles, each seat's choices and evolution independent.
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
type Trial = { set: string[]; seed: number; opponent?: Policy };
type Result = { wins: number; draws: number; losses: number; margin: number };
const empty = (): Result => ({ wins: 0, draws: 0, losses: 0, margin: 0 });

export function compete(candidate: Policy, trials: Trial[]) {
  const result = empty();
  for (const { set, seed, opponent } of trials) {
    // Identical opening hands and starting seat, with the two policies swapped.
    for (const seat of [0, 1]) {
      const g = new Game(["A", "B"], set, 0, seeded(seed), false);
      const strategies =
        seat === 0 ? [candidate, opponent] : [opponent, candidate];
      const rolls = [seeded(seed ^ 0x19571), seeded(seed ^ 0x75315)];
      while (g.prompt) {
        const i = g.prompt.seat;
        const move = botMove(g, strategies[i], rolls[i]);
        if (g.revision > 2000 || !g.move(i, g.revision, move, true)) {
          throw Error(
            JSON.stringify({
              seed,
              set,
              seat,
              strategies,
              move,
              prompt: g.prompt,
            }),
          );
        }
      }
      if (g.winners.length > 1) result.draws++;
      else if (g.winners[0] === seat) result.wins++;
      else result.losses++;
      result.margin += Math.max(
        -20,
        Math.min(20, score(g.players[seat]) - score(g.players[1 - seat])),
      );
    }
  }
  return result;
}

const keys = Object.keys(ranges) as (keyof typeof ranges)[];
function breed(random: () => number, a?: Weights, b?: Weights, scale = 0.2) {
  const child = { ...initial };
  for (const key of keys) {
    const [lo, hi] = ranges[key];
    let x = lo + (hi - lo) * random();
    if (a && b) {
      x = (random() < 0.5 ? a : b)[key];
      if (random() < 0.4) x += (random() - random()) * (hi - lo) * scale;
    }
    child[key] = Number(Math.min(hi, Math.max(lo, x)).toFixed(2));
  }
  return child;
}

function rank(candidates: Policy[], trials: Trial[]) {
  return candidates
    .map((policy) => {
      const r = compete(policy, trials);
      // One point for a win and half for a tie. Use capped VP margin as a tiebreak.
      return {
        policy,
        fitness: r.wins + 0.5 * r.draws + r.margin / (200 * trials.length),
      };
    })
    .sort((a, b) => b.fitness - a.fitness)
    .map((e) => e.policy);
}
// Score each personality independently. Breeding and all generation of
// deals stay on the main thread in a fixed order, regardless of worker timing.
function tournament(candidates: Policy[], trials: Trial[]): Promise<Policy[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { candidates, trials },
    });
    worker.once("error", reject);
    worker.once("message", resolve);
    worker.once("exit", (code) => {
      if (code !== 0) reject(Error("Training worker exited with code " + code));
    });
  });
}
const config = {
  seed: 824918,
  population: 14,
  generations: 6,
  elite: 4,
  pairs: 44,
  selectionPairs: 160,
  openingTurns: [1, 3, 6, 10],
  calibrationPairs: 384,
  testPairs: 384,
};
async function train() {
  const random = seeded(config.seed);
  const pick = <T>(a: T[]) => a[Math.floor(random() * a.length)];
  const seen = new Set<string>();
  const pools = Object.values(sets);
  function trials(size: number, leaders: Policy[] = []): Trial[] {
    return Array.from({ length: size }, (_, i) => {
      const pool = i % 2 ? kingdom : pools[(i / 2) % pools.length];
      let set: string[], key: string;
      do {
        set = shuffle([...pool], random).slice(0, 10);
        key = [...set].sort().join("|");
      } while (seen.has(key));
      seen.add(key);
      return {
        set,
        seed: Math.floor(random() * 2 ** 32),
        opponent: leaders.length && i % 3 ? pick(leaders) : undefined,
      };
    });
  }
  // Retain a balanced candidate alongside random exploration.
  const balanced: Weights = {
    ...initial,
    silver: 7,
    gold: 6,
    draw: 3,
    points: 5,
    attack: 5,
    duration: 3,
    terminal: -4,
    village: -1,
    thinning: 0,
    duplicate: -0.4,
    focus: 4,
    temperature: 1.55,
    exploration: 0.16,
    minimum: 6,
    scoring: 7,
    endgame: 4,
  };
  const populations = styles.map((style) => ({
    style,
    candidates: Array.from({ length: config.population }, (_, i) => ({
      style,
      weights: i === 0 ? initial : i === 1 ? balanced : breed(random),
    })),
    finalists: [
      { style, weights: initial },
      { style, weights: balanced },
    ],
  }));
  let leaders = populations.map((p) => p.candidates[0]);
  for (let gen = 0; gen < config.generations; gen++) {
    const schedule = trials(config.pairs, leaders);
    const ranked = await Promise.all(
      populations.map((p) => tournament(p.candidates, schedule)),
    );
    leaders = populations.map((p, i) => {
      const elite = ranked[i].slice(0, config.elite);
      p.finalists.push(elite[0]);
      p.candidates = p.candidates.map(
        (_, i) =>
          elite[i] ?? {
            style: p.style,
            weights: breed(
              random,
              pick(elite).weights,
              pick(elite).weights,
              0.5 - gen * 0.055,
            ),
          },
      );
      return elite[0];
    });
    console.log("Finished generation", gen + 1, "of", config.generations);
  }
  const selection = trials(config.selectionPairs, leaders);
  const winners = await Promise.all(
    populations.map(async (p) => (await tournament(p.finalists, selection))[0]),
  );
  console.log("Comparing exploration periods against the reference bot.");
  const calibration = trials(config.calibrationPairs);
  const champions = await Promise.all(
    winners.map(
      async (p) =>
        (
          await tournament(
            config.openingTurns.map((openingTurns) => ({
              style: p.style,
              weights: { ...p.weights, openingTurns },
            })),
            calibration,
          )
        )[0],
    ),
  );
  const weights = Object.fromEntries(
    champions.map((p) => [p.style, p.weights]),
  );
  console.log("Finalists selected. Running held-out matches.");
  const test = trials(config.testPairs);
  const results: Partial<Record<Personality, Record<string, Result>>> = {};
  for (const p of champions) {
    results[p.style] = {
      deterministic: compete(p, test),
      untrained: compete(
        p,
        test.map((t) => ({
          ...t,
          opponent: { style: p.style, weights: initial },
        })),
      ),
    };
    console.log(p.style, results[p.style]);
  }
  const source =
    '// Generated by npm run train. See training/results.json for held-out results.\nimport type {Personality,Weights} from "./strategy.ts";\nexport const trained:Record<Personality,Weights> = ' +
    JSON.stringify(weights) +
    ";\n";
  const games = {
    evolution:
      styles.length * config.population * config.generations * config.pairs * 2,
    selection:
      styles.length * (config.generations + 2) * config.selectionPairs * 2,
    calibration:
      styles.length * config.openingTurns.length * config.calibrationPairs * 2,
    evaluation: styles.length * config.testPairs * 4,
  };
  await writeFile(
    "src/trained.ts",
    await format(source, { parser: "typescript" }),
  );
  await writeFile(
    "training/results.json",
    JSON.stringify({ config, games, results }, null, 2) + "\n",
  );
  console.log("Completed", games);
}
if (!isMainThread && workerData?.candidates)
  parentPort!.postMessage(rank(workerData.candidates, workerData.trials));
else if (import.meta.main) await train();
