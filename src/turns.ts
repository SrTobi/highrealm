import { cards, is } from "./cards.ts";
import type { Prompt } from "./game.ts";

export type Recap = {
  id: number;
  seat: number;
  turn: number;
  played: string[];
  bought: string[];
};

// Group cards by how they can be played. Dual-type cards stay in their
// playable group, even when Victory-only cards are tucked away.
export function victoryOnly(name: string) {
  return cards[name].types.length === 1 && is(name, "Victory");
}

function handGroup(name: string) {
  if (is(name, "Action")) return 0;
  if (is(name, "Treasure")) return 1;
  if (is(name, "Victory")) return 2;
  return 3;
}

export function handForDisplay(hand: readonly string[], tucked: boolean) {
  const visible = tucked ? hand.filter((n) => !victoryOnly(n)) : [...hand];
  return visible.sort((a, b) => {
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
    if (
      ["buy", "destroy", "swindle", "guess"].includes(q.kind) ||
      (q.kind === "gain" && q.source !== "Lurker")
    ) {
      for (const name of piles) offer(supply, name);
    }
  }
  return { inHand, supply, inline: [...inline] };
}
