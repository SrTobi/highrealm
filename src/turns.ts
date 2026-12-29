import { cards, is } from "./cards.ts";
import type { Prompt } from "./game.ts";

export type TurnActivity = {
  played: string[];
  arrivals: string[];
  tokens: number;
  banked: number;
  withdrawn: number;
  bought: string[];
  discarded: string[];
  cleanup: string[];
  // Actual income by card and prices in purchase order, including free buys.
  income: Record<string, number>;
  paid: number[];
};

export type Recap = TurnActivity & {
  id: number;
  seat: number;
  turn: number;
};

export function groupCards(names: string[]) {
  const groups = new Map<string, number>();
  for (const name of names) groups.set(name, (groups.get(name) ?? 0) + 1);
  return [...groups];
}

export function coinTotals(turn: TurnActivity) {
  const earned = Object.values(turn.income).reduce((sum, n) => sum + n, 0);
  const spent = turn.paid.reduce((sum, n) => sum + n, 0);
  const fullPrice = turn.bought.reduce((sum, c) => sum + cards[c].cost, 0);
  return { earned, spent, left: earned - spent, saved: fullPrice - spent };
}

function handGroup(name: string) {
  if (is(name, "Action")) return 0;
  if (is(name, "Treasure")) return 1;
  if (is(name, "Victory")) return 2;
  return 3;
}

export function handForDisplay(hand: readonly string[]) {
  return [...hand].sort((a, b) => {
    const group = handGroup(a);
    return (
      group - handGroup(b) ||
      (group === 1 ? cards[b].coins - cards[a].coins : 0) ||
      a.localeCompare(b)
    );
  });
}

// Card names can refer to distinct zones, e.g. Bandit targets revealed
// Treasures, while Chapel targets the hand.
export function boardChoices(
  q: Prompt | null,
  hand: string[],
  piles: string[],
) {
  const inHand = new Map<string, string>();
  const supply = new Map<string, string>();
  const inline = new Set(q?.options);
  if (q) {
    const allowed = q.options;
    function offer(map: Map<string, string>, card: string, command = card) {
      if (allowed.includes(command)) {
        map.set(card, command);
        inline.delete(command);
      }
    }
    for (const name of hand) {
      switch (q.kind) {
        case "buy":
          offer(inHand, name, "Play " + name);
          break;
        case "reaction":
          offer(inHand, name, "Reveal " + name);
          break;
        case "money":
          offer(inHand, name, "Trash " + name);
          break;
        case "baron":
          offer(inHand, name, "Discard " + name);
          break;
        case "trash":
          if (q.source !== "Bandit") offer(inHand, name);
          break;
        case "action":
          offer(inHand, name);
          offer(inHand, name, "Play " + name);
          break;
        case "discard":
        case "trade":
        case "top":
        case "show":
        case "pass":
        case "double":
          offer(inHand, name);
      }
    }
    if (q.kind === "action") {
      for (const name of piles) offer(supply, name, "Buy " + name);
    } else if (
      ["buy", "destroy", "swindle", "guess"].includes(q.kind) ||
      (q.kind === "gain" && q.source !== "Lurker")
    ) {
      for (const name of piles) offer(supply, name);
    }
  }
  return { inHand, supply, inline: [...inline] };
}
