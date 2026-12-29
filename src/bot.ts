import { effectValue, keepsAction, multiType } from "./valuation.ts";
import { preference, weighted, type Policy } from "./strategy.ts";
import { cards, is } from "./cards.ts";
import { type Game, owned, score } from "./game.ts";

// Deliberately use the multiset of owned cards, never the order of the deck.
// Omitting the policy gives a deterministic reference using the same rules.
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
  const income = treasures.reduce((sum, n) => sum + cards[n].coins, 0);
  const money = h.reduce(
    (n, t) => n + (treasure(t) ? cards[t].coins : 0),
    g.coins +
      p.bank +
      (h.includes("Silver") && !p.played.includes("Silver") ? g.merchants : 0),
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
        : c === "Copper" && treasures.length > 4 && income > 5
          ? -1
          : is(c, "Victory")
            ? 12
            : useful(c);
  const best = (list: string[], value: (c: string) => number) =>
    list.reduce((a, b) => (value(b) > value(a) ? b : a));
  const junk = h.filter((t) => discard(t) < 0);
  const terminals = all.filter((t) => action(t) && !keepsAction(t)).length;
  const villages = all.filter((t) => cards[t].actions >= 2).length;
  // Estimate the benefit of the next hand, discounting it when piles are almost empty.
  const future = (c: string) => {
    const b = cards[c].next;
    if (!b) return 0;
    return (
      ((b.coins ?? 0) +
        (b.bank ?? 0) * 1.15 +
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
    if (
      [
        "Victory Arch",
        "Laurels",
        "Coral Garden",
        "Wild Meadow",
        "Elder Tree",
        "Moon Palace",
      ].includes(c)
    ) {
      const withdrawal =
        kind === "buy" ? Math.max(0, g.cost(c) - money + p.bank) : 0;
      const points =
        score({ ...p, bank: p.bank - withdrawal, hand: [...h, c] }) - score(p);
      if (points<=0) return -1;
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
    if (c === "Coronation")
      return (close ? 18 : 24) + Number(!!count("Province")) * 2 - count(c) * 3;
    if (c === "Grand Fountain") return 18 - count(c);
    if (c === "Opera House") return (p.tokens >= 4 ? 23 : 18) - count(c);

    if (c === "Paymaster")
      return 7 + 2.5 * Math.min(types.size, 3) - count(c) * 3;
    if (c === "Gold Crucible")
      return (
        18 +
        Number(types.has("Gold") || types.has("Diamond")) * 3 -
        count(c) * 2
      );
    if (c === "High Aqueduct")
      return 16 + (p.tokens >= 3 ? 4 : 0) - count(c) * 2;
    if (c === "Citrus Grove")
      return close ? 16 : 10 + Number(p.tokens >= 2) * 2 - count(c);
    if (c === "Guild House")
      return (
        13 +
        Number(p.tokens >= 3) * 4 +
        Number(terminals > villages) * 2 -
        count(c) * 2
      );
    if (c === "Sun Herald" || c === "Dockhand")
      return (
        (terminals > villages ? 16 : 9) +
        Number(c === "Sun Herald" && !p.tokens) * 2 -
        count(c) * 2
      );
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
        11 * (treasures.length / Math.max(1, all.length)) -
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
        cards[c].coins +
        (cards[c].bank ?? 0) * 1.15 +
        cards[c].draw +
        cards[c].actions +
        cards[c].buys * 0.35 +
        future(c);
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
    if (c === "Fleet Admiral" || c === "Pearl Palace" || c === "Flying Fish")
      return (
        (c === "Fleet Admiral" ? 12 : c === "Pearl Palace" ? 15 : 7) +
        Math.min(7, voyages * 2.5) -
        count(c) * 2
      );
    if (c === "Star Pilot") return 9 + Math.min(8, voyages * 2) - count(c) * 2;
    if (c === "Duchy")
      return close
        ? 40 + (policy ? 13 * count("Duke") : 0)
        : remaining <= 4
          ? 11
          : 0;
    if (c === "Estate") return policy && close ? 26 : remaining <= 2 ? 17 : -1;
    if (c === "Duke") {
      const duchies = count("Duchy");
      if (policy && close && duchies >= 2) return Math.min(85, duchies * 13);
      return close && duchies >= 2 ? 23 : 0;
    }
    if (c === "Gold") return 18;
    if (c === "Silver") return income < 5 ? 28 : treasures.length < 5 ? 16 : 6;
    // A heavily trashed deck can otherwise pass forever below the cost of
    // Silver. Rebuild the minimum income before buying more draw cards.
    if (c === "Copper" && income < 5 && kind === "buy") return 20;
    if (c === "Copper" || c === "Curse") return -8;
    return effectValue(
      c,
      g,
      p,
      all,
      close,
      terminals - villages,
      policy?.weights.synergy,
    );
  };
  const price = (c: string, explore = false) => {
    let base = basePrice(c);
    // Compare the effect to spending a Buy on reliable income. Cheap utility
    // Actions can otherwise crowd out both the first Silver and the first Gold.
    // Free gains and opening experiments do not pay this opportunity cost.
    if (policy && kind === "buy" && !explore && base > 0) {
      if (c === "Silver" && !count(c)) base += 3;
      if (c === "Gold" && !count(c)) base += 2;
      if (action(c) && !is(c, "Victory") && !cards[c].next) {
        base -= Math.max(0, 5 - cards[c].cost) * 1.8;
        if (!cards[c].tokens && !is(c, "Attack")) base -= 2;
      }
    }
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
  const mineTarget = (list: string[]) => {
    const candidates = list.filter(
      (n) =>
        treasure(n) &&
        g.available.some(
          (t) =>
            treasure(t) &&
            g.cost(t) <= g.cost(n) + 3 &&
            cards[t].coins > cards[n].coins,
        ),
    );
    if (!candidates.length) return;
    return best(candidates, (n) =>
      n === "Gold" ? 3 : n === "Silver" ? 2 : n === "Copper" ? 1 : 0,
    );
  };
  const provinceTrade = (n: string) => {
    if (!g.supply.Province || is(n, "Victory") || n === "Diamond") return false;
    if (treasure(n) && g.supply.Province > 1 && income - cards[n].coins < 5)
      return false;
    const gap = g.cost("Province") - g.cost(n);
    return gap >= 0 && gap <= 2;
  };
  const play = (c: string) => {
    const others = actions.filter((n) => n !== c);
    const continues = others.some(keepsAction);
    if (c === "Money Changer")
      return h.includes("Copper") && income > 5 ? 15 : -1;
    if (c === "Base Camp" && p.discard.some((n) => action(n) && !h.includes(n)))
      return 23;
    if (
      c === "Silk Tent" &&
      !p.bank &&
      others.some((n) => cards[n].bank && keepsAction(n))
    )
      return 5;
    if (c === "Bathhouse" && !p.bank) return 20;
    if (c === "Minstrels") return p.bank ? 16 : 7;
    if (
      c === "Night Lamp" &&
      !p.bank &&
      others.some((n) => cards[n].bank && keepsAction(n))
    )
      return 4;
    if (c === "Field Guide" || c === "Stone Circle" || c === "Moss Bridge") {
      if (
        others.some(
          (n) =>
            keepsAction(n) &&
            !["Field Guide", "Stone Circle", "Moss Bridge"].includes(n),
        )
      )
        return 6;
      return c === "Moss Bridge" ? 20 : c === "Field Guide" ? 16 : 12;
    }
    if (c === "Ranger") return 14;
    if (c === "Warden") return 10;
    if (c === "Silk Trader" && h.some(treasure)) return 13;
    if (c === "Royal Vault") return 9;
    if (c === "Jeweler" && h.some((n) => treasure(n) && g.cost(n) >= 5))
      return 11;
    if (c === "Timber Mill" && new Set(h).size < h.length - 1) return 9;
    if (c === "Courtier") {
      const reveal = h.filter((n) => n !== c);
      if (!reveal.length) return h.length > 1 ? 6 : -1;
      if (reveal.some(multiType))
        return others.length && g.actions <= 1 ? 21 : 14;
      return money < g.cost("Province") && money + 3 >= g.cost("Province")
        ? 12
        : 6;
    }
    if (c === "Pawn") return 12;
    if (c === "Moneylender") return h.includes("Copper") && income > 5 ? 8 : -1;
    if (c === "Baron") return h.includes("Estate") ? 11 : close ? 2 : -1;
    if (c === "Library") return h.length >= 8 ? -1 : (8 - h.length) * 2.5;
    if (c === "Nobles") return others.length >= 2 && g.actions <= 1 ? 21 : 10;
    if (c === "Diplomat" && h.length <= 4) return 20;
    if (c === "Shanty Town") return !others.length ? 23 : continues ? 6 : 18;
    if ((c === "Replace" || c === "Remodel") && h.some(provinceTrade))
      return 16;
    if (c === "Trading Post") return junk.length >= 2 ? 11 : -1;
    if (c === "Mine") return mineTarget(h) ? 8 : -1;
    if (c === "Lurker") return 9;
    if (c === "Artisan") return 9;
    if (c === "Ironworks")
      return others.length &&
        g.available.some((n) => action(n) && g.cost(n) <= 4)
        ? 13
        : 7;
    if (c === "Workshop") return 5;
    if (c === "Bridge") return 6 + g.buys;
    if (c === "Conspirator")
      return g.playedActions >= 2 ? 15 : continues ? 3 : 6;
    if (c === "Cellar" && !h.some((n) => useful(n) <= 0)) return 1;
    if (c === "Harbinger" && p.discard.some((n) => useful(n) >= 5)) return 14;
    if (c === "Star Pilot" && p.discard.some((n) => cards[n].next)) return 17;
    if (c === "Merchant" && h.includes("Silver")) return 14;
    if (c === "Steward") return junk.length >= 2 ? 11 : 7;
    if (c === "Bandit" && g.supply.Gold) return 10;
    if (c === "Bureaucrat" && g.supply.Silver) return 8;
    if (c === "Master Builder") return 13;
    if (c === "Grand Fountain") return 15;
    if (c === "High Aqueduct" || c === "Apiary") return 12;
    if (c === "Lion Carver") return h.includes("Estate") ? 11 : -1;
    if (c === "Chapel" && !junk.length) return -1;
    if (c === "Dockhand" && !g.playedActions) return 27;
    if (
      c === "Drydock" &&
      !junk.some(
        (n) =>
          n === "Curse" ||
          g.available.some((t) => cards[t].next && g.cost(t) <= g.cost(n) + 3),
      )
    )
      return -1;
    if (c === "Pearl Hunter")
      return 5 + 2 * (treasures.length / Math.max(1, all.length));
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
    if (c === "Paymaster")
      return 5 + Math.min(3, new Set(h.filter(treasure)).size);
    if (c === "Fish Auction" && h.some((n) => is(n, "Victory"))) return 10;
    if (c === "Coronation") return close ? 16 : 10;
    if (c === "Coin Press" && h.includes("Copper")) return 8;
    if (c === "Throne Room") return actions.some((t) => t !== c) ? 23 : -1;
    if (c === "Village" || c === "Mining Village") return 22;
    if (c === "Chapel") return junk.length > 1 ? (p.turns < 6 ? 18 : 10) : 0;
    if (
      ["Remodel", "Replace", "Upgrade"].includes(c) &&
      !junk.length &&
      !h.some(
        (n) =>
          provinceTrade(n) &&
          (c !== "Upgrade" || g.cost(n) + 1 === g.cost("Province")),
      )
    )
      return -2;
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
        money < 8 &&
        random() < policy.weights.exploration &&
        !only.some((n) => price(n) >= 40)
      ) {
        const curious = (n: string) => price(n, true);
        const choice = weighted(only, curious, 2.4, random, 12);
        if (curious(choice) > 0) return choice;
      }
      // Keep savings for a future turn if the only upgrade is marginal.
      const offer = (n: string) => {
        const value = price(n);
        if (!p.bank || close || value >= 40 || is(n, "Victory")) return value;
        const spent = Math.max(0, g.cost(n) - g.coins);
        return value - spent * 3;
      };
      const t = policy
        ? weighted(only, offer, policy.weights.temperature, random, 10)
        : best(only, offer);
      return offer(t) > 0 ? t : "End turn";
    }
    case "gain":
      if (source === "Mine")
        return best(
          only,
          (n) =>
            cards[n].coins * 15 + Number(n === "Jade Cup") * 3 + cards[n].vp,
        );
      if (source === "Ironworks")
        return best(
          only,
          (n) =>
            price(n) +
            Number(action(n)) * 3 +
            Number(treasure(n)) * 2 +
            Number(is(n, "Victory")) * 4,
        );
      if (source === "Replace" && g.supply.Curse)
        return best(only, (n) => price(n) + Number(is(n, "Victory")) * 7);
      if (source === "Artisan" && g.actions)
        return best(only, (n) => price(n) + Number(action(n)) * 4);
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
      if (source === "Silk Trader") {
        const t = best(
          only,
          (n) => Number(n !== "Jade Cup") * 10 - cards[n].coins,
        );
        return t === "Jade Cup" || (t === "Silver" && g.merchants) ? "Done" : t;
      }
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
      if (source === "Coin Press" || source === "Money Changer")
        return income > 5 ? "Copper" : "Done";
      if (source === "Lion Carver")
        return only.includes("Estate") ? "Estate" : "Done";
      if (source === "Mine") return mineTarget(only) ?? "Pass";
      if (kind === "trade") {
        if (["Remodel", "Replace", "Upgrade"].includes(source)) {
          const upgrade = only.find(
            (n) =>
              provinceTrade(n) &&
              (source !== "Upgrade" || g.cost(n) + 1 === g.cost("Province")),
          );
          if (upgrade) return upgrade;
        }
        if (source === "Drydock" || source === "Upgrade") {
          const eligible = only.filter(
            (n) =>
              discard(n) < 0 &&
              g.available.some((t) =>
                source === "Drydock"
                  ? cards[t].next && g.cost(t) <= g.cost(n) + 3
                  : g.cost(t) === g.cost(n) + 1,
              ),
          );
          if (eligible.length) return best(eligible, (n) => -discard(n));
        }
      }
      const t = best(only, (t) => -discard(t));
      return options.includes("Done") && discard(t) >= 0 ? "Done" : t;
    }
    case "destroy":
      return best(only, price);
    case "recover":
    case "order": {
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
    case "money":
      return income > 5 ? "Trash Copper" : "Pass";
    case "baron":
      return "Discard Estate";
    case "bonus":
      if (source === "Courtier") {
        // Choices are applied together. A missing +3 option means we already
        // chose the coins. Preserve the last Action to play the revealed card.
        const coins = options.includes("+3 coins");
        const follow = !g.actions && actions.some((n) => play(n) > 0);
        const milestone = ["Sunspire", "Province"].some(
          (n) => g.supply[n] && money < g.cost(n) && money + 3 >= g.cost(n),
        );
        if (
          coins &&
          (milestone ||
            !follow ||
            h.some(multiType) ||
            !actions.some((n) => cards[n].actions || cards[n].draw >= 3))
        )
          return "+3 coins";
        if (follow && options.includes("+1 action")) return "+1 action";
        if (coins) return "+3 coins";
        if (
          options.includes("+1 buy") &&
          (money + 3 >= g.cost("Province") + g.cost("Estate") ||
            (close && money + 3 >= 2 * g.cost("Duchy")))
        )
          return "+1 buy";
        if (g.supply.Gold && options.includes("Gain Gold")) return "Gain Gold";
        return options.includes("+1 buy") ? "+1 buy" : options[0];
      }
      return [
        ...(!g.actions && actions.length ? ["+1 action"] : []),
        "+1 card",
        "+1 coin",
        "+1 buy",
        "+1 action",
      ].find((t) => options.includes(t))!;
    case "show":
      return best(only, (t) => cards[t].types.length);
    case "lurker":
      return g.trash.some((n) => action(n) && price(n) > 0) ||
        !g.available.some(action)
        ? "Gain from trash"
        : "Trash from supply";
    case "minion":
      return money - g.coins < 3 &&
        money < g.cost("Province") - 2 &&
        !actions.length
        ? "Redraw hands"
        : "+2 coins";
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
