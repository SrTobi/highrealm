import test from "node:test";
import assert from "node:assert/strict";
import { compete, seeded } from "../scripts/train.ts";
import {
  initial,
  preference,
  styles,
  weighted,
  type Personality,
} from "../src/strategy.ts";
import { Game } from "../src/game.ts";
import { presets } from "../src/cards.ts";
import { botMove } from "../src/bot.ts";

test("weighted choices favor high priorities, split ties and reject bad buys", () => {
  const values: Record<string, number> = { A: 12, B: 10, C: 10, D: 1, E: -1 };
  const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  for (let i = 0; i < 1000; i++) {
    counts[
      weighted(
        Object.keys(values),
        (n) => values[n],
        2,
        () => (i + 0.5) / 1000,
        10,
      )
    ]++;
  }
  assert.ok(counts.A > counts.B && counts.B > 0);
  assert.ok(Math.abs(counts.B - counts.C) <= 1);
  assert.equal(counts.D + counts.E, 0);
  assert.equal(
    weighted(
      ["A", "B"],
      (n) => (n === "A" ? 1 : -1),
      2,
      () => assert.fail("no random draw necessary"),
      10,
    ),
    "A",
  );
});

test("each personality favors its specialty, including deck-dependent strategies", () => {
  const examples: Record<Personality, string> = {
    Merchant: "Silver",
    Architect: "Laboratory",
    Conqueror: "Witch",
    Collector: "Grand Fountain",
    Navigator: "Cliff Mills",
    Purist: "Chapel",
    Strategist: "Village",
  };
  for (const style of styles) {
    const deck = {
      copies: 0,
      excessActions: 1,
      lowValue: 3,
      voyages: 0,
      late: false,
    };
    const p = { style, weights: initial };
    assert.ok(preference(p, examples[style], deck) > 0, style);
    if (style === "Strategist")
      assert.ok(
        preference(p, "Village", { ...deck, excessActions: 0 }) <
          preference(p, "Village", deck),
      );
  }
});

test("choice randomness is independent of hidden draws and other hands", () => {
  const g = new Game(["A", "B"], presets["Against the Wind"], 0, seeded(10));
  assert.ok(g.move(0, g.revision, "Play treasures", true));
  const policy = { style: "Architect", weights: initial } as const;
  const before = botMove(g, policy, seeded(77));
  g.current.deck.reverse();
  g.players[1].hand = ["Province", "Gold"];
  assert.equal(botMove(g, policy, seeded(77)), before);
});

test("replaying a seeded duel reproduces results and switching seats cancels identical policies", () => {
  const p = { style: "Merchant", weights: initial } as const;
  const trial = { seed: 752, set: presets["The Silk Route"] };
  const duel = compete(p, [trial]);
  assert.deepEqual(compete(p, [trial]), duel);
  assert.equal(duel.wins + duel.losses + duel.draws, 2);
  const mirror = compete(p, [{ ...trial, opponent: p }]);
  assert.equal(mirror.wins, mirror.losses);
  assert.equal(mirror.margin, 0);
});

test("the bot considers Duke once Duchies are worth collecting", () => {
  const g = new Game(
    ["A", "B"],
    ["Duke", ...presets["First Settlement"].slice(0, 9)],
    1,
    seeded(71),
  );
  g.players[0].hand = ["Gold", "Silver"];
  g.players[0].deck = ["Duchy", "Duchy", "Duchy", "Duchy"];
  g.supply.Province = 2;
  g.move(1, g.revision, "End turn");
  g.move(0, g.revision, "Play treasures", true);
  assert.equal(
    botMove(g, { style: "Collector", weights: initial }, seeded(51)),
    "Duke",
  );
});
