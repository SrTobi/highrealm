import { preference, weighted, type Policy } from "./strategy.ts";
import { cards, is } from "./cards.ts";
import { type Game, owned, score } from "./game.ts";

// Deliberately use the multiset of owned cards, never the order of the deck.
// Omitting the policy preserves the deterministic reference bot for evaluation.
export function botMove(g: Game, policy?: Policy, random = Math.random) {
  const { options, kind, seat, source, context } = g.prompt!;
  const p = g.players[seat],
    h = p.hand,
    all = owned(p);
  const count = (c: string, list = all) => list.filter((t) => c === t).length;
  const remaining = Math.min(g.supply.Province, g.supply.Sunspire ?? Infinity);
  const close =
    remaining <= (policy ? Math.round(policy.weights.endgame) : 3) ||
    g.empty >= 2;
  const action = (c: string) => is(c, "Action");
  const treasure = (c: string) => is(c, "Treasure");
  const voyages = all.filter((n) => cards[n].next).length;
  const sailing = p.played.some((n) => cards[n].next);
  const treasures = all.filter(treasure);
  const types = new Set(treasures);
  const money = h.reduce(
    (n, t) => n + (treasure(t) ? cards[t].coins : 0),
    g.coins,
  );
  const useful = (c: string) =>
    c === "Curse"
      ? -5
      : c === "Estate" || (!action(c) && !treasure(c))
        ? 0
        : c === "Copper"
          ? 1
          : cards[c].cost + cards[c].coins;
  const discard = (c: string) =>
    c === "Curse"
      ? -6
      : c === "Estate" && !close
        ? -3
        : c === "Copper" && treasures.length > 4
          ? -1
          : is(c, "Victory")
            ? 12
            : useful(c);
  const best = (list: string[], value: (c: string) => number) =>
    list.reduce((a, b) => (value(b) > value(a) ? b : a));
  const junk = h.filter((t) => discard(t) < 0);
  const terminals = all.filter((t) => action(t) && !cards[t].actions).length;
  const villages = all.filter((t) => cards[t].actions >= 2).length;
  // Estimate the benefit of the next hand, discounting it when piles are almost empty.
  const future = (c: string) => {
    const b = cards[c].next;
    if (!b) return 0;
    return (
      ((b.coins ?? 0) +
        (b.draw ?? 0) * 1.3 +
        (b.actions ?? 0) * (terminals > villages ? 0.95 : 0.35) +
        (b.buys ?? 0) * 0.35 +
        (b.discount ?? 0) * 1.6) *
      (close ? 0.35 : 1)
    );
  };
  const basePrice = (c: string) => {
    if (c === "Sunspire") return 180;
    if (c === "Diamond")
      return !close && remaining >= 6 && !count(c) ? 105 : 26;
    if (c === "Strongbox")
      return !close && remaining >= 7 && !count(c) && !count("Diamond")
        ? 101
        : 22;
    // Include cross-card scoring, e.g. a new Treasure type for each Victory Arch.
    if (["Victory Arch", "Laurels", "Coral Garden"].includes(c)) {
      const points = score({ ...p, hand: [...h, c] }) - score(p);
      if (!points) return -1;
      return points >= 6
        ? points * 17
        : points * (close ? 15 : policy ? policy.weights.scoring : 3.1);
    }
    if (c === "Province") return 100;
    if (c === "Silk Bale") return kind === "buy" ? 14 : 7;
    if (c === "Sea Scepter")
      return (
        9 + Math.min(voyages, 6) + (close ? Math.floor(voyages / 3) * 14 : 0)
      );
    if (c === "Jade Cup") return 20 - count(c) * 2;
    if (c === "Coronation") return (close ? 18 : 24) - count(c) * 3;
    if (c === "Grand Fountain") return 18 - count(c);
    if (c === "Opera House") return (p.tokens >= 4 ? 23 : 18) - count(c);
    if (c === "Gem Cutter" && count("Silver") && !count(c)) return 18;
    if (c === "Coin Press" && count("Copper") > 3 && !count(c)) return 12;
    if (c === "Master Builder" && !count(c)) return 17;
    if (c === "Paymaster") return 7 + 2.5 * types.size - count(c) * 3;
    if (c === "Gold Crucible")
      return (
        18 +
        Number(types.has("Gold") || types.has("Diamond")) * 3 -
        count(c) * 2
      );
    if (c === "High Aqueduct")
      return 16 + (p.tokens >= 3 ? 4 : 0) - count(c) * 2;
    if (c === "Citrus Grove") return close ? 16 : 10 - count(c);
    if (c === "Guild House" || c === "Sun Herald" || c === "Dockhand")
      return (terminals > villages ? 16 : 9) - count(c) * 2;
    // Filtering helps most with a hand full of low-value cards. For
    // Pearl Hunter use deck composition, never the actual top card.
    if (c === "Net Mender")
      return (
        6 +
        Math.min(7, all.filter((n) => useful(n) <= 0).length * 2) -
        count(c) * 3
      );
    if (c === "Pearl Hunter")
      return (
        6 +
        9 * (treasures.length / all.length) -
        count(c) * 3 -
        (terminals > villages ? 4 : 0)
      );
    if (c === "Fish Auction")
      return (
        6 +
        2 * Math.min(4, all.filter((n) => is(n, "Victory")).length) -
        count(c) * 4 -
        (terminals > villages ? 4 : 0)
      );
    if (c === "Hidden Cove" || c === "Drydock") {
      const targets = g.available.filter((n) => cards[n].next);
      if (c === "Hidden Cove")
        return (targets.some((n) => g.cost(n) <= 3) ? 14 : 7) - count(c) * 6;
      if (count(c) || !targets.length) return -1;
      const upgrade = all.some(
        (n) =>
          discard(n) < 0 && targets.some((t) => g.cost(t) <= g.cost(n) + 3),
      );
      return upgrade ? 16 : -1;
    }
    if (cards[c].next) {
      const payoff =
        cards[c].coins + cards[c].draw + cards[c].actions + future(c);
      return (
        4 +
        payoff * 2.7 +
        Math.min(
          3,
          count("Fleet Admiral") + count("Flying Fish") + count("Pearl Palace"),
        ) -
        count(c) * 1.75 -
        (!cards[c].actions && terminals >= villages + 2 ? 5 : 0)
      );
    }
    if (
      c === "Fleet Admiral" ||
      c === "Pearl Palace" ||
      c === "Flying Fish" ||
      c === "Star Pilot"
    )
      return cards[c].cost * 1.6 + Math.min(9, voyages * 3) - count(c) * 2;
    if (c === "Duchy")
      return close
        ? 40 + (policy ? 13 * count("Duke") : 0)
        : remaining <= 4
          ? 11
          : 0;
    if (c === "Estate") return policy && close ? 26 : remaining <= 2 ? 17 : -1;
    if (c === "Gardens") return close && all.length >= 20 ? 24 : 0;
    if (c === "Duke") {
      const duchies = count("Duchy");
      if (policy && close && duchies >= 2) return Math.min(85, duchies * 13);
      return close && duchies >= 2 ? 23 : 0;
    }
    if (c === "Gold") return 18;
    if (c === "Silver") return treasures.length < 5 ? 16 : 6;
    if (c === "Harem") return close ? 25 : 13;
    if (c === "Copper" || c === "Curse") return -8;
    if (c === "Chapel") return !count(c) && p.turns < 4 ? 12 : -2;
    if (c === "Witch" && g.supply.Curse && !count(c)) return 20;
    if (c === "Laboratory" || c === "Market" || c === "Sentry")
      return 15 - count(c);
    if (c === "Village" || c === "Mining Village" || c === "Festival")
      return terminals > villages ? 11 : 4;
    if (c === "Nobles") return close ? 28 : 15;
    if (c === "Throne Room" && all.filter(action).length < 4) return 0;
    const priorities = [
      "Militia",
      "Smithy",
      "Bandit",
      "Torturer",
      "Patrol",
      "Moneylender",
      "Council Room",
      "Steward",
      "Artisan",
    ];
    return (
      cards[c].cost * 1.6 +
      (priorities.includes(c) ? 4 : 0) -
      count(c) * 2 -
      (!cards[c].actions && terminals >= villages + 2 ? 6 : 0)
    );
  };
  const price = (c: string, explore = false) => {
    const base = basePrice(c);
    // A card with no sale value can still help a mandatory gain, but an
    // optional purchase should improve the deck enough to justify the draw.
    if (policy && kind === "buy" && action(c) && base > 0) {
      if (!explore && base < policy.weights.minimum && !is(c, "Victory"))
        return -1;
      if (c === "Witch" && !g.supply.Curse) return -1;
    }
    if (explore && count(c)) return -1;
    if (policy && c === "Diamond" && p.turns > 12) return 25;
    if (policy && c === "Strongbox" && p.turns > 12) return 20;
    // Keep exclusions and major scoring/upgrade decisions intact.
    if (!policy || base <= 0 || base >= 40 || c === "Estate" || c === "Duchy")
      return base;
    return (
      (explore ? base * 0.36 : base) +
      preference(
        policy,
        c,
        {
          copies: count(c),
          excessActions: terminals - villages,
          lowValue:
            count("Curse") + count("Estate") + Math.max(0, count("Copper") - 3),
          voyages,
          late: close,
        },
        explore,
      )
    );
  };
  const only = options.filter((c) => Object.hasOwn(cards, c));
  const actions = h.filter(action);
  const play = (c: string) => {
    if (policy && c === "Chapel" && !junk.length) return -1;
    if (c === "Dockhand" && !g.playedActions) return 27;
    if (c === "Drydock" && !junk.length) return -1;
    if (c === "Lion Carver" && !h.includes("Estate")) return -1;
    if (c === "Pearl Hunter") return 5 + 2 * (treasures.length / all.length);
    if (c === "Silk Weaver" && h.some((n) => is(n, "Victory"))) return 16;
    if (
      c === "Chronicler" &&
      g.playedActions < 2 &&
      actions.some((n) => n !== c && cards[n].actions)
    )
      return 5;
    if (
      cards[c].next &&
      cards[c].actions &&
      !sailing &&
      actions.some((n) =>
        ["Flying Fish", "Fleet Admiral", "Pearl Palace"].includes(n),
      )
    )
      return 24;
    if (c === "Fleet Admiral" && sailing) return 25;
    if (c === "Glassblower" && h.includes("Copper")) return 9;
    if (c === "Gem Cutter" && h.includes("Silver")) return 11;
    if (c === "Paymaster") return 5 + new Set(h.filter(treasure)).size;
    if (c === "Fish Auction" && h.some((n) => is(n, "Victory"))) return 10;
    if (c === "Coronation") return close ? 16 : 10;
    if (c === "Coin Press" && h.includes("Copper")) return 8;
    if (c === "Throne Room") return actions.some((t) => t !== c) ? 23 : -1;
    if (c === "Village" || c === "Mining Village") return 22;
    if (c === "Chapel")
      return junk.length > 1 ? (policy && p.turns < 6 ? 18 : 10) : 0;
    if (
      ["Remodel", "Replace", "Upgrade", "Trading Post"].includes(c) &&
      !junk.length
    )
      return -2;
    if (c === "Library") return 8;
    return (
      future(c) +
      cards[c].actions * 8 +
      cards[c].draw * 2 +
      cards[c].coins +
      (is(c, "Attack") ? 4 : 0) +
      cards[c].cost / 2
    );
  };
  switch (kind) {
    case "action":
    case "double": {
      const t = policy
        ? weighted(only, play, 0.95, random, 2)
        : best(only, play);
      return play(t) < 0 ? options.at(-1)! : t;
    }
    case "buy": {
      if (options.includes("Play treasures")) return "Play treasures";
      if (!only.length) return "End turn";
      // Occasionally try a first copy during deck building. Never trade a
      // major point purchase or premium upgrade for exploration.
      if (
        policy &&
        !close &&
        p.turns < policy.weights.openingTurns &&
        g.coins < 8 &&
        random() < policy.weights.exploration &&
        !only.some((n) => price(n) >= 40)
      ) {
        const curious = (n: string) => price(n, true);
        const choice = weighted(only, curious, 2.4, random, 12);
        if (curious(choice) > 0) return choice;
      }
      const t = policy
        ? weighted(
            only,
            (n) => price(n),
            policy.weights.temperature,
            random,
            10,
          )
        : best(only, price);
      return price(t) > 0 ? t : "End turn";
    }
    case "gain":
      if (source === "Master Builder" && only.some((n) => is(n, "Victory")))
        return best(only, (n) => price(n) + (is(n, "Victory") ? 22 : 0));
      if (
        source === "Hidden Cove" &&
        g.actions &&
        only.some((n) => cards[n].next)
      )
        return best(only, (n) => price(n) + (cards[n].next ? 7 : 0));
      return best(only, price);
    case "swindle":
      return best(only, (t) => -price(t));
    case "discard":
      if (source === "Glassblower")
        return only.includes("Copper") ? "Copper" : "Done";
      if (source === "Fish Auction") return best(only, (t) => -useful(t));
      if (
        source === "Net Mender" &&
        only.includes("Copper") &&
        !only.some((t) => useful(t) <= 0)
      )
        return "Copper";
    case "top":
    case "pass": {
      const t = best(only, (t) => -useful(t));
      return options.includes("Done") && useful(t) > 0 ? "Done" : t;
    }
    case "trash":
    case "trade": {
      if (source === "Gem Cutter")
        return g.supply.Gold || close ? "Silver" : "Done";
      if (source === "Coin Press") return "Copper";
      if (source === "Lion Carver")
        return only.includes("Estate") ? "Estate" : "Done";
      if (source === "Mine" && only.includes("Gold") && g.supply.Diamond)
        return "Gold";
      if (source === "Mine")
        return only.includes("Silver") && g.supply.Gold
          ? "Silver"
          : only.includes("Copper")
            ? "Copper"
            : "Pass";
      const t = best(only, (t) => -discard(t));
      return options.includes("Done") && discard(t) >= 0 ? "Done" : t;
    }
    case "recover":
    case "order":
    case "destroy": {
      const t = best(only, useful);
      return options.includes("Pass") && useful(t) < 2 ? "Pass" : t;
    }
    case "reaction":
      return options.includes("Reveal Moat")
        ? "Reveal Moat"
        : h.filter((t) => useful(t) <= 0).length >= 2
          ? "Reveal Diplomat"
          : "Pass";
    case "inspect":
      return discard(context) < 0
        ? "Trash"
        : !useful(context)
          ? "Discard"
          : "Keep";
    case "library":
      return g.actions ? "Keep" : "Set aside";
    case "vassal":
      return play(context) < 0 ? "Pass" : "Play";
    case "position":
      return options.at(-1)!;
    case "village":
      return [4, 5, 6, 7].includes(money) && money < 8 && close
        ? "Trash"
        : "Keep";
    case "mill":
      return h.length >= 2 && h.filter((t) => useful(t) <= 1).length >= 2
        ? "Discard"
        : "Pass";
    case "steward":
      return junk.length >= 2
        ? "Trash two"
        : money >= 6
          ? "+2 coins"
          : "Draw two";
    case "nobles":
      return !g.actions && actions.length >= 2 ? "+2 actions" : "Draw three";
    case "bonus":
      return [
        "+3 coins",
        "Gain Gold",
        ...(!g.actions && actions.length ? ["+1 action"] : []),
        "+1 card",
        "+1 coin",
        "+1 buy",
        "+1 action",
      ].find((t) => options.includes(t))!;
    case "show":
      return best(only, (t) => cards[t].types.length);
    case "lurker":
      return g.trash.some(action) ? "Gain from trash" : "Trash from supply";
    case "minion":
      return money - g.coins < 3 && money < 6 ? "Redraw hands" : "+2 coins";
    case "torture":
      return g.supply.Curse ? "Discard two" : "Take Curse";
    case "guess":
      return best(
        only,
        (c) =>
          count(c) - count(c, h) - count(c, p.discard) - count(c, p.played),
      );
    default:
      return options[0];
  }
}
