import { cards, is } from "./cards.ts";
import { type Game, owned } from "./game.ts";

// Deliberately use the multiset of owned cards, never the order of the deck.
export function botMove(g: Game) {
  const { options, kind, seat, source, context } = g.prompt!;
  const p = g.players[seat],
    h = p.hand,
    all = owned(p);
  const count = (c: string, list = all) => list.filter((t) => c === t).length;
  const remaining = g.supply.Province;
  const close = remaining <= 3 || g.empty >= 2;
  const action = (c: string) => is(c, "Action");
  const treasure = (c: string) => is(c, "Treasure");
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
        : c === "Copper" && all.filter(treasure).length > 4
          ? -1
          : cards[c].vp > 0
            ? 12
            : useful(c);
  const best = (list: string[], value: (c: string) => number) =>
    list.reduce((a, b) => (value(b) > value(a) ? b : a));
  const junk = h.filter((t) => discard(t) < 0);
  const terminals = all.filter((t) => action(t) && !cards[t].actions).length;
  const villages = all.filter((t) => cards[t].actions >= 2).length;
  const price = (c: string) => {
    if (c === "Province") return 100;
    if (c === "Duchy") return close ? 40 : remaining <= 4 ? 11 : 0;
    if (c === "Estate") return remaining <= 2 ? 17 : -1;
    if (c === "Gardens") return close && all.length >= 20 ? 24 : 0;
    if (c === "Duke") return close && count("Duchy") >= 2 ? 23 : 0;
    if (c === "Gold") return 18;
    if (c === "Silver") return all.filter(treasure).length < 5 ? 16 : 6;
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
  const only = options.filter((c) => Object.hasOwn(cards, c));
  const actions = h.filter(action);
  const play = (c: string) => {
    if (c === "Throne Room") return actions.some((t) => t !== c) ? 23 : -1;
    if (c === "Village" || c === "Mining Village") return 22;
    if (c === "Chapel") return junk.length > 1 ? 10 : 0;
    if (
      ["Remodel", "Replace", "Upgrade", "Trading Post"].includes(c) &&
      !junk.length
    )
      return -2;
    if (c === "Library") return 8;
    return (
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
      const t = best(only, play);
      return play(t) < 0 ? options.at(-1)! : t;
    }
    case "buy": {
      if (options.includes("Play treasures")) return "Play treasures";
      if (!only.length) return "End turn";
      const t = best(only, price);
      return price(t) > 0 ? t : "End turn";
    }
    case "gain":
      return best(only, price);
    case "swindle":
      return best(only, (t) => -price(t));
    case "discard":
    case "top":
    case "pass": {
      const t = best(only, (t) => -useful(t));
      return options.includes("Done") && useful(t) > 0 ? "Done" : t;
    }
    case "trash":
    case "trade": {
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
