import { botMove } from "./bot.ts";
import type { Game } from "./game.ts";
import { styles, suitsKingdom, type Personality } from "./strategy.ts";
import { trained } from "./trained.ts";

type Seat = { bot: boolean; personality?: Personality };

// Deal without replacement. A mid-game substitute takes an unused personality.
// Reconnecting or adding another seat must not change existing opponents.
export function assignPersonalities(
  seats: Seat[],
  set: string[],
  random = Math.random,
) {
  for (const seat of seats) {
    if (!seat.bot || seat.personality) continue;
    const available = styles.filter(
      (style) => !seats.some((s) => s.personality === style),
    );
    const suited = available.filter((style) => suitsKingdom(style, set));
    const pool = suited.length ? suited : available;
    seat.personality = pool[Math.floor(random() * pool.length)];
  }
}

// Resolve consecutive bot decisions in one update, including off-turn reactions.
// Yield on unusually long runs (e.g. repeated automatic passes) to keep the
// event loop responsive. The caller resumes without a pacing delay.
export function playBots(g: Game, seats: Seat[]) {
  let moves = 0;
  while (g.prompt && seats[g.prompt.seat].bot) {
    if (moves++ === 128) return true;
    const style = seats[g.prompt.seat].personality!;
    const choice = botMove(g, { style, weights: trained[style] });
    if (!g.move(g.prompt.seat, g.revision, choice, true)) {
      throw new Error("Illegal bot choice at " + g.prompt.kind);
    }
  }
  return false;
}
