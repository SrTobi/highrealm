import { keepsAction } from "./valuation.ts";
import { cards, is } from "./cards.ts";

export const personalities = {
  Merchant: "Builds buying power with Treasures and extra Buys.",
  Architect: "Chains Actions and draws more cards.",
  Conqueror: "Favors attacks that disrupt rival hands and decks.",
  Collector: "Pursues VP tokens and alternative scoring cards.",
  Navigator: "Sets up next-turn benefits and Duration combinations.",
  Purist: "Trashes weak cards and filters out poor draws.",
  Strategist: "Adapts to the available piles and gaps in its deck.",
};
export type Personality = keyof typeof personalities;
export const styles = Object.keys(personalities) as Personality[];

// Bounds are in the same units as the hand-written purchase priorities.
// Evolution can adjust the emphasis but cannot eliminate a style or all variation.
export const ranges = {
  silver: [1, 11],
  gold: [-1, 10],
  draw: [0, 6],
  village: [-4, 4],
  attack: [-1, 9],
  thinning: [-3, 4],
  duration: [-3, 5],
  points: [0, 7],
  terminal: [-6, 2],
  duplicate: [-3, 1],
  focus: [3.5, 8],
  temperature: [1.1, 2.8],
  exploration: [0.13, 0.28],
  endgame: [2.5, 5.4],
  minimum: [3, 10],
  scoring: [3, 9],
  synergy: [0.65, 1.35],
} as const;
export type Weights = Record<keyof typeof ranges, number> & {
  openingTurns: number;
};
export type Policy = { style: Personality; weights: Weights };
export const initial: Weights = {
  silver: 1,
  gold: 0,
  draw: 0,
  village: 0,
  attack: 0,
  thinning: 0,
  duration: 0,
  points: 0,
  terminal: 0,
  duplicate: 0,
  focus: 6,
  temperature: 2.5,
  exploration: 0.21,
  endgame: 3,
  minimum: 3,
  scoring: 3.1,
  synergy: 1,
  openingTurns: 10,
};

const thinning = new Set([
  "Herbalist",
  "Money Changer",
  "Chapel",
  "Moneylender",
  "Sentry",
  "Steward",
  "Trading Post",
  "Upgrade",
  "Replace",
  "Remodel",
  "Mine",
  "Drydock",
  "Coin Press",
  "Gem Cutter",
  "Lion Carver",
  "Masquerade",
]);
const filters = new Set(["Cellar", "Net Mender", "Glassblower", "Mill"]);
const sailing = new Set([
  "Flying Fish",
  "Star Pilot",
  "Fleet Admiral",
  "Pearl Palace",
  "Sea Scepter",
  "Coral Garden",
]);

// Prefer personalities whose signature effects are present in this Kingdom.
export function suitsKingdom(style: Personality, set: string[]) {
  switch (style) {
    case "Navigator":
      return set.some((n) => cards[n].next);
    case "Purist":
      return set.some((n) => thinning.has(n) || filters.has(n));
    case "Conqueror":
      return set.some((n) => is(n, "Attack"));
    case "Architect":
      return set.some((n) => cards[n].actions >= 2 || cards[n].draw);
    case "Collector":
      return set.some(
        (n) =>
          is(n, "Victory") ||
          cards[n].tokens ||
          cards[n].text.includes("VP token"),
      );
    default:
      return true;
  }
}

type Deck = {
  copies: number;
  excessActions: number;
  lowValue: number;
  voyages: number;
  late: boolean;
};

export function preference(
  { style, weights: w }: Policy,
  name: string,
  d: Deck,
  explore = false,
) {
  const c = cards[name];
  const draw =
    name === "Library" || name === "Nobles" || name === "Field Guide"
      ? 1
      : Math.min(1, c.draw / 2);
  const village = c.actions >= 2;
  const attack = is(name, "Attack");
  const points =
    is(name, "Victory") || !!c.tokens || c.text.includes("VP token");
  const trim = thinning.has(name) && d.lowValue > 0;
  let focus = 0;
  switch (style) {
    case "Merchant":
      focus = is(name, "Treasure")
        ? 1
        : c.bank || c.next?.bank || (c.buys && c.coins)
          ? 0.65
          : 0;
      break;
    case "Architect":
      focus = village && d.excessActions > 0 ? 1 : draw;
      break;
    case "Conqueror":
      focus = attack ? 1 : 0;
      break;
    case "Collector":
      focus = points ? 1 : 0;
      break;
    case "Navigator":
      focus = c.next ? 1 : sailing.has(name) && d.voyages ? 0.85 : 0;
      break;
    case "Purist":
      focus = trim ? 1 : filters.has(name) ? 0.75 : 0;
      break;
    case "Strategist":
      if (d.excessActions > 0 && village) focus = 1;
      else if (d.lowValue >= 3 && trim && !d.copies) focus = 0.85;
      else if (d.voyages >= 2 && sailing.has(name)) focus = 1;
      else if (!d.copies && (attack || draw || c.next)) focus = 0.55;
      break;
  }
  // While trying a new card, lean more on the personality than on the
  // shared ranking. This keeps even a strong universal opener from
  // crowding out the other viable cards on every deal.
  if (explore) return 7 * focus + 0.85 * c.cost;
  const action = is(name, "Action");
  // Keep the first copy attractive without buying the same card every turn.
  const bias =
    (focus * w.focus) / (1 + 0.45 * d.copies) +
    (name === "Silver" ? w.silver : name === "Gold" ? w.gold : 0) +
    draw * w.draw +
    (village ? w.village : 0) +
    (attack ? w.attack : 0) +
    (trim ? w.thinning : 0) +
    (c.next ? w.duration : 0) +
    (points ? w.points : 0) +
    (action && !keepsAction(name) && d.excessActions > 0 ? w.terminal : 0) +
    (action ? Math.min(d.copies, 3) * w.duplicate : 0);
  return bias * (d.late && !points ? 0.4 : 1);
}

// Softmax over competitive moves. Subtract the best value before exponentiating.
// Ties get equal chances, and one legal choice consumes no random draws.
export function weighted(
  options: string[],
  value: (name: string) => number,
  temperature: number,
  random: () => number,
  window: number,
) {
  const scores = options.map(value);
  const peak = Math.max(...scores);
  if (peak <= 0) return options[scores.indexOf(peak)];
  const choices: string[] = [];
  const weights: number[] = [];
  scores.forEach((s, i) => {
    if (s <= 0 || s < peak - window) return;
    choices.push(options[i]);
    weights.push(Math.exp((s - peak) / temperature));
  });
  if (choices.length === 1) return choices[0];
  let roll = random() * weights.reduce((a, b) => a + b, 0);
  for (const [i, weight] of weights.entries()) {
    roll -= weight;
    if (roll < 0) return choices[i];
  }
  return choices.at(-1)!;
}
