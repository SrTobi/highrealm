import { cards, is } from "./cards.ts";
import type { Game, Player } from "./game.ts";

// Probability of at least one match among the other cards of a five-card hand.
// Only use counts of owned cards, never the order or contents of a future hand.
export function chanceOfMatch(total: number, matches: number, draws = 4) {
  let miss = 1;
  for (let i = 0; i < Math.min(draws, total); i++) {
    if (total - i <= matches) return 1;
    miss *= 1 - matches / (total - i);
  }
  return 1 - miss;
}

const action = (c: string) => is(c, "Action");
const victory = (c: string) => is(c, "Victory");
export const multiType = (c: string) => cards[c].types.length > 1;
export const keepsAction = (c: string) =>
  !!cards[c].actions || c === "Pawn" || c === "Minion" || c === "Nobles";

// Conditional cards have no reliable face-value equivalent. Price their
// targets, expected rewards and conflicts with existing Actions explicitly.
export function effectValue(
  c: string,
  g: Game,
  p: Player,
  all: string[],
  late: boolean,
  excess: number,
  synergy = 1,
) {
  const count = (name: string) => all.filter((n) => n === name).length;
  const chance = (test: (n: string) => boolean) =>
    chanceOfMatch(all.length, all.filter(test).length);
  const copies = count(c);
  const size = Math.max(1, all.length);
  const repeat = (value: number, penalty = 2) => value - copies * penalty;
  const terminal = (value: number) => repeat(value) - (excess >= 2 ? 4 : 0);
  const trashable = () =>
    count("Curse") + count("Estate") + Math.max(0, count("Copper") - 3);
  const attacks = () => g.available.some((n) => is(n, "Attack"));
  const canGain = (cap: number, test: (n: string) => boolean) =>
    g.available.some((n) => g.cost(n) <= cap && test(n));
  switch (c) {
    case "Artisan":
      return terminal(
        14 +
          Number(canGain(5, (n) => action(n) && g.cost(n) === 5)) * 6 +
          Number(canGain(5, (n) => is(n, "Treasure") && cards[n].coins >= 2)) *
            2,
      );
    case "Bandit":
      return terminal(g.supply.Gold ? 15 : 6);
    case "Bureaucrat":
      return terminal(g.supply.Silver ? 10 : 4);
    case "Cellar":
      return repeat(
        6 +
          Math.min(
            7,
            all.filter(
              (n) =>
                n === "Curse" ||
                (victory(n) && !action(n) && !is(n, "Treasure")),
            ).length * 1.5,
          ),
        4,
      );
    case "Chapel":
      return !copies && trashable() >= 2 ? (p.turns < 5 ? 14 : 9) : -1;
    case "Council Room":
      return terminal(14 + Number(excess < 0) * 3 - (g.players.length - 2));
    case "Festival":
      return repeat(13 + (excess > 0 ? 5 : 0));
    case "Gardens": {
      const points =
        Math.floor((all.length + 1) / 10) +
        ((all.length + 1) % 10 === 0 ? copies : 0);
      return points && (late || points >= 3) ? points * (late ? 14 : 4) : 0;
    }
    case "Harbinger":
      return repeat(
        9 +
          Math.min(
            5,
            all.filter((n) => cards[n].cost >= 5 && !victory(n)).length,
          ),
      );
    case "Laboratory":
      return repeat(17, 1);
    case "Library":
      return terminal(
        15 +
          Math.min(4, count("Festival") + count("Village") + count("Cellar")),
      );
    case "Market":
      return repeat(16, 1);
    case "Merchant":
      return repeat(8 + 7 * chance((n) => n === "Silver") * synergy);
    case "Militia":
      return terminal(13);
    case "Mine":
      return terminal(
        10 +
          5 *
            chance(
              (n) =>
                (n === "Silver" && !!g.supply.Gold) ||
                (n === "Gold" && !!g.supply.Diamond),
            ) +
          Number(!!g.supply.Diamond) * 3,
      );
    case "Moat":
      return terminal(attacks() ? 12 : 6);
    case "Moneylender":
      return count("Copper")
        ? terminal(6 + 7 * chance((n) => n === "Copper"))
        : -1;
    case "Poacher":
      return repeat(14 - 3 * g.empty);
    case "Remodel":
    case "Replace":
    case "Upgrade": {
      const useful = all.some(
        (n) =>
          !victory(n) &&
          g.cost(n) + (c === "Upgrade" ? 1 : 2) >= g.cost("Province"),
      );
      if (!trashable() && !useful) return -1;
      const value =
        10 +
        Number(useful) * (late ? 7 : 2) +
        Math.min(3, count("Estate") + count("Curse"));
      if (c === "Upgrade") return repeat(value + 1);
      return terminal(value + Number(c === "Replace" && !!g.supply.Curse) * 2);
    }
    case "Sentry":
      return repeat(13 + Math.min(5, trashable()), 3);
    case "Smithy":
      return terminal(13);
    case "Throne Room": {
      const target = chance((n) => action(n) && n !== "Throne Room");
      return target ? repeat(6 + target * 14 * synergy, 4) : -1;
    }
    case "Vassal":
      return terminal(8 + (8 * all.filter(action).length * synergy) / size);
    case "Village":
      return repeat(excess > 0 ? 15 : 8);
    case "Witch":
      return terminal(g.supply.Curse ? 20 : 5);
    case "Workshop":
      return terminal(canGain(4, (n) => g.cost(n) === 4 && action(n)) ? 12 : 8);
    case "Baron":
      return terminal(5 + 11 * chance((n) => n === "Estate") * synergy);
    case "Bridge":
      return terminal(
        11 + Math.min(6, count("Festival") + count("Village") + copies * 2),
      );
    case "Conspirator":
    case "Chronicler":
      return repeat(
        9 +
          Math.min(
            8,
            all.filter((n) => action(n) && keepsAction(n)).length * 1.6,
          ),
      );
    case "Courtier": {
      const two = chance(multiType);
      // One revealed type gives +3 coins. A second reward can keep the chain
      // alive or gain Gold. That also mitigates collisions with other Actions.
      return repeat(
        14 +
          two * (g.supply.Gold ? 8 : 5) * synergy -
          (excess >= 2 ? 4 * (1 - two) : 0),
        3,
      );
    }
    case "Courtyard":
      return terminal(10);
    case "Diplomat":
      return repeat(11 + Number(attacks()) * 2 + Number(excess > 0) * 2);
    case "Harem":
      return late ? 29 : 14;
    case "Ironworks":
      return terminal(
        10 +
          Number(canGain(4, action)) * 3 +
          Number(canGain(4, multiType)) * 3 * synergy,
      );
    case "Lurker":
      return repeat(
        7 +
          Number(g.trash.some(action)) * 6 +
          Number(g.available.some((n) => action(n) && g.cost(n) >= 5)) * 3,
        4,
      );
    case "Masquerade":
      return terminal(10 + Math.min(5, trashable()));
    case "Mill":
      return repeat(12 + Number(trashable() >= 3) * 2 + Number(late) * 4);
    case "Mining Village":
      return repeat(excess > 0 ? 16 : 11);
    case "Minion":
      return repeat(13 + Math.min(4, copies * 2), 0.5);
    case "Nobles":
      return late ? 29 : repeat(17);
    case "Patrol":
      return terminal(13 + 3 * chance(victory));
    case "Pawn":
      return repeat(10, 1);
    case "Secret Passage":
      return repeat(14 + Number(trashable() > 2) * 2);
    case "Shanty Town":
      return repeat(10 + 3 * (1 - chance(action)) + Number(excess > 0) * 3);
    case "Steward":
      return terminal(11 + Math.min(4, trashable()));
    case "Swindler":
      return terminal(10 + Number(!!g.supply.Curse) * 2);
    case "Torturer":
      return terminal(16);
    case "Trading Post":
      return trashable() >= 2
        ? terminal(12 + Number(!!g.supply.Silver) * 3)
        : -1;
    case "Wishing Well":
      return repeat(
        10 + (7 * Math.max(0, ...[...new Set(all)].map(count))) / size,
      );
    case "Apiary":
      return repeat(9 + Number(!p.tokens) * 2);
    case "Glassblower":
      return terminal(10 + 4 * chance((n) => n === "Copper"));
    case "Silk Weaver":
      return repeat(9 + 7 * chance(victory) * synergy);
    case "State Coach":
      return terminal(16);
    case "Lion Carver":
      return count("Estate")
        ? terminal(7 + 8 * chance((n) => n === "Estate"))
        : -1;
    case "Coin Press":
      return count("Copper")
        ? terminal(7 + 6 * chance((n) => n === "Copper"))
        : -1;
    case "Gem Cutter":
      return terminal(10 + 9 * chance((n) => n === "Silver"));
    case "Master Builder":
      return repeat(12 + Number(canGain(4, victory)) * 5, 4);
    default:
      throw Error("Missing purchase evaluation for " + c);
  }
}
