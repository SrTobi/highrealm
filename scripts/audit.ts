import { botMove } from "../src/bot.ts";
import { Game, owned } from "../src/game.ts";
import { assignPersonalities } from "../src/opponents.ts";
import { trained } from "../src/trained.ts";
import { kingdom, presets, shuffle } from "../src/cards.ts";
import { seeded } from "./train.ts";
import type { Personality } from "../src/strategy.ts";

function audit(sets: string[][]) {
  const cards = Object.fromEntries(
    kingdom.map((n) => [n, { games: 0, offers: 0, buys: 0, plays: 0 }]),
  );
  let decisions = 0;
  for (const [index, set] of sets.entries()) {
    for (const n of set) cards[n].games++;
    const seats: { bot: boolean; personality?: Personality }[] = Array.from(
      { length: 2 + (index % 3) },
      () => ({ bot: true }),
    );
    assignPersonalities(seats, set, seeded(index + 24310));
    const g = new Game(
      seats.map((_, i) => String(i)),
      set,
      0,
      seeded(index + 83251),
      false,
    );
    const bots = seats.map(({ personality: style }, i) => ({
      policy: { style: style!, weights: trained[style!] },
      random: seeded(91207 + index * 4 + i),
    }));
    const count = () =>
      g.trash.length +
      g.players.reduce((sum, p) => sum + owned(p).length, 0) +
      Object.values(g.supply).reduce((a, b) => a + b, 0);
    const start = count();
    while (g.prompt) {
      const q = g.prompt;
      const { policy, random } = bots[q.seat];
      const choice = botMove(g, policy, random);
      if (q.kind === "buy" && !q.options.includes("Play treasures")) {
        for (const n of q.options) if (cards[n]) cards[n].offers++;
        if (cards[choice]) cards[choice].buys++;
      }
      if (g.revision > 2000 || !g.move(q.seat, g.revision, choice, true))
        throw Error("Invalid move in game " + index + " " + choice);
      const last = g.recaps[0];
      if (last?.id === g.revision)
        for (const n of last.played) if (cards[n]) cards[n].plays++;
      decisions++;
    }
    if (!g.winners.length || count() !== start)
      throw Error("Invalid result in game " + index);
  }
  return { games: sets.length, decisions, cards };
}

// One shuffled block deals every Kingdom card exactly once across ten tables.
const random = seeded(371650);
const sets: string[][] = [];
for (let i = 0; i < 200; i++) {
  const block = shuffle([...kingdom], random);
  while (block.length) sets.push(block.splice(0, 10));
}
const mixed = audit(sets);
const nobles = audit(
  Array.from({ length: 1000 }, () => presets["Nobles’ Ball"]),
);
console.log(JSON.stringify({ mixed, nobles }, null, 2));
