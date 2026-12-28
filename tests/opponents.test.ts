import { seeded } from "../scripts/train.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { botMove } from "../src/bot.ts";
import { Game } from "../src/game.ts";
import { assignPersonalities } from "../src/opponents.ts";
import { ranges, styles, type Personality } from "../src/strategy.ts";
import { trained } from "../src/trained.ts";
import { presets } from "../src/cards.ts";

test("replacements get unused styles without changing other seats", () => {
  const seats: { bot: boolean; personality?: Personality }[] = [
    { bot: false },
    { bot: false },
    { bot: true },
    { bot: true },
  ];
  assignPersonalities(seats, presets["First Settlement"], () => 0);
  assert.deepEqual(
    seats.map((s) => s.personality),
    [undefined, undefined, "Merchant", "Architect"],
  );
  seats[1].bot = true;
  assignPersonalities(seats, presets["First Settlement"], () => 0);
  assert.deepEqual(
    seats.map((s) => s.personality),
    [undefined, "Conqueror", "Merchant", "Architect"],
  );
  assignPersonalities(seats, presets["First Settlement"], () =>
    assert.fail("no reroll on reconnect"),
  );
});

test("an attack-free Kingdom with no Durations prioritizes other styles", () => {
  const seats: { bot: boolean; personality?: Personality }[] = Array.from(
    { length: 3 },
    () => ({ bot: true }),
  );
  assignPersonalities(seats, presets["City of Light"], () => 0.5);
  assert.ok(
    seats.every(
      (s) => s.personality !== "Conqueror" && s.personality !== "Navigator",
    ),
  );
});

test("every trained style has bounded weights and keeps a decisive Province purchase", () => {
  const g = new Game(["A", "B"], presets["First Settlement"], 1);
  g.players[0].hand = ["Gold", "Gold", "Silver"];
  g.move(1, g.revision, "End turn");
  g.move(0, g.revision, "Play treasures");
  for (const style of styles) {
    const weights = trained[style];
    assert.ok([1, 3, 6, 10].includes(weights.openingTurns));
    for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
      const [min, max] = ranges[key];
      assert.ok(weights[key] >= min && weights[key] <= max, style + " " + key);
    }
    assert.equal(
      botMove(g, { style, weights }, () => 0.999),
      "Province",
    );
  }
});

test("a single opening offers multiple purchases and different distributions by strategy", () => {
  const set = [
    "Witch",
    "Village",
    "Laboratory",
    "Market",
    "Smithy",
    "Grand Fountain",
    "Sentry",
    "Spice Cog",
    "Cliff Mills",
    "Militia",
  ];
  const g = new Game(["A", "B"], set, 1);
  g.players[0].hand = Array(5).fill("Copper");
  g.players[0].deck = ["Copper", "Copper", "Estate", "Estate", "Estate"];
  g.move(1, g.revision, "End turn");
  g.move(0, g.revision, "Play treasures");
  const openings = styles.map((style) => {
    const random = seeded(71);
    return Array.from({ length: 400 }, () =>
      botMove(g, { style, weights: trained[style] }, random),
    );
  });
  assert.ok(openings.every((choices) => new Set(choices).size >= 3));
  assert.ok(new Set(openings.map((choices) => choices.join())).size >= 5);
  for (const choice of openings.flat()) {
    assert.ok(g.prompt?.options.includes(choice));
    assert.ok(!["Copper", "Curse", "End turn"].includes(choice));
  }
});
