import test from "node:test";
import assert from "node:assert/strict";
import { Game, score } from "../src/game.ts";
import { presets } from "../src/cards.ts";
import { botMove } from "../src/bot.ts";
import { seeded } from "../scripts/train.ts";
import { coinTotals, boardChoices } from "../src/turns.ts";

function deal(
  hand: string[],
  deck = Array<string>(18).fill("Copper"),
  preset = "Lantern Street",
  bank = 0,
) {
  const g = new Game(["Ada", "Ben"], presets[preset], 1, seeded(71));
  const p = g.players[0];
  Object.assign(p, { hand, deck, bank });
  function move(value: string, bot = false) {
    assert.ok(g.prompt);
    assert.ok(
      g.move(g.prompt.seat, g.revision, value, bot),
      value + " at " + g.prompt?.kind,
    );
  }
  move("End turn");
  return { g, p, move };
}

test("a purchase spends hand income before savings and undo restores the entire payment", () => {
  const { g, move } = deal(
    ["Fruit Seller", "Gold", "Silver"],
    undefined,
    "Lantern Street",
    4,
  );
  move("Fruit Seller");
  assert.equal(g.current.bank, 5);
  assert.equal(g.view(1).players[0].bank, 5);
  assert.equal(g.view(1).players[0].vp, null);
  move("Province");
  assert.equal(g.current.bank, 2);
  assert.equal(g.coins, 0);
  assert.equal(g.buys, 1);
  assert.deepEqual(g.current.hand, []);
  move("Undo");
  assert.equal(g.current.bank, 5);
  assert.deepEqual(g.current.hand, ["Gold", "Silver"]);
  assert.equal(g.supply.Province, 8);
  move("Silver");
  assert.equal(g.current.bank, 5);
  assert.deepEqual(g.current.hand, ["Silver"]);
  move("Estate");
  assert.equal(g.players[0].bank, 5);
  assert.equal(g.current.bank, 0);
});

test("buying straight from Actions applies Merchant bonuses, discounts and bank shortfall exactly once", () => {
  const { g, p, move } = deal(
    ["Merchant", "Bridge", "Village", "Silver", "Copper"],
    undefined,
    "Lantern Street",
    2,
  );
  move("Merchant");
  move("Bridge");
  assert.ok(g.prompt?.options.includes("Province"));
  move("Province", true);
  assert.equal(p.bank, 1);
  move("End turn", true);
  const recap = g.recaps[0];
  assert.equal(recap.withdrawn, 1);
  assert.deepEqual(coinTotals(recap), {
    earned: 7,
    spent: 7,
    left: 0,
    saved: 1,
  });
  assert.equal(recap.income.Merchant, 1);
  assert.equal(recap.income.Bank, 1);
  const direct = deal(["Night Lamp", "Gold"], undefined, "Lantern Street", 5);
  assert.equal(
    boardChoices(direct.g.prompt, direct.p.hand, ["Province"]).supply.get(
      "Province",
    ),
    "Buy Province",
  );
  direct.move("Buy Province");
  assert.equal(direct.p.bank, 0);
  assert.deepEqual(direct.p.discard, ["Province", "Gold", "Night Lamp"]);
});

test("banked income from a repeated voyage persists and is credited to the right turn", () => {
  const { g, p, move } = deal(["Throne Room", "Sand Caravan"]);
  move("Throne Room", true);
  move("Sand Caravan", true);
  move("End turn", true);
  assert.equal(p.bank, 2);
  assert.equal(g.recaps[0].banked, 2);
  move("End turn", true);
  assert.equal(p.bank, 4);
  assert.equal(p.hand.length, 7);
  move("End turn", true);
  assert.equal(g.recaps[0].banked, 2);
  assert.equal(g.recaps[0].withdrawn, 0);
  assert.equal(p.bank, 4);
});

test("purchase bonuses only pay on buys and cannot fund their own cost", () => {
  const { g, p, move } = deal(["Copper"]);
  g.gain(p, "Coin Pouch");
  assert.equal(p.bank, 0);
  assert.ok(!g.prompt?.options.includes("Coin Pouch"));
  for (const [name, hand, bank, expected] of [
    ["Coin Pouch", ["Silver"], 0, 1],
    ["Blue Urn", ["Gold"], 1, 1],
    ["Blue Urn", ["Gold", "Copper"], 2, 2],
    ["Star Ruby", ["Gold", "Gold", "Copper"], 0, 2],
  ] as const) {
    const t = deal(
      [...hand],
      undefined,
      name === "Coin Pouch" ? "Lantern Street" : "The Sapphire Road",
      bank,
    );
    t.move(name);
    assert.equal(t.p.bank, expected, name);
  }
  move("End turn");
});

test("bank effects resolve in order and the bot enables a Silk Tent before playing it", () => {
  const { g, p, move } = deal([
    "Fruit Seller",
    "Silk Tent",
    "Patron",
    "Money Changer",
    "Copper",
    "Night Lamp",
  ]);
  assert.equal(botMove(deal(["Fruit Seller", "Silk Tent"]).g), "Fruit Seller");
  move("Fruit Seller");
  move("Silk Tent");
  assert.equal(p.hand.length, 6);
  move("Money Changer");
  assert.deepEqual(g.prompt?.options, ["Copper", "Done"]);
  move("Copper");
  assert.equal(p.bank, 3);
  assert.deepEqual(g.trash, ["Copper"]);
  move("Patron");
  assert.equal(p.hand.length, 5);
  move("Night Lamp");
  assert.equal(g.coins, 1);
  assert.equal(p.bank, 4);
});

test("Silk Trader uses only eligible hand cards, with an optional discard", () => {
  const { g, move, p } = deal(["Silk Trader", "Gold", "Estate"]);
  move("Silk Trader");
  assert.deepEqual(g.prompt?.options, ["Gold", "Done"]);
  move("Gold");
  assert.equal(p.bank, 4);
  assert.deepEqual(p.discard, ["Gold"]);
  assert.equal(g.coins, 1);
  move("Undo");
  assert.deepEqual(g.current.hand, ["Silk Trader", "Gold", "Estate"]);
  assert.equal(g.current.bank, 0);
});

test("a doubled Action counts as one name, and arrivals do not count as plays", () => {
  const { g, p, move } = deal(["Throne Room", "Stone Circle", "Field Guide"]);
  move("Throne Room");
  move("Stone Circle");
  assert.equal(g.coins, 4);
  move("Field Guide");
  assert.equal(p.hand.length, 3);
  const t = deal(
    ["Kingfisher"],
    [
      "Copper",
      "Stone Circle",
      "Copper",
      "Copper",
      "Copper",
      "Copper",
      "Copper",
    ],
  );
  t.move("Kingfisher");
  t.move("End turn");
  t.move("End turn");
  t.move("Stone Circle");
  assert.equal(t.g.coins, 1);
});

test("Herbalist offers duplicates only and Ranger excludes cards in all owned zones", () => {
  const { g, p, move } = deal(
    ["Herbalist", "Estate", "Copper", "Ranger"],
    ["Estate", "Falcon"],
    "The Stag Trail",
  );
  p.discard.push("Red Fox");
  move("Herbalist");
  assert.deepEqual(g.prompt?.options, ["Estate", "Done"]);
  move("Estate");
  move("Ranger");
  assert.ok(g.prompt?.options.includes("Trail Scout"));
  for (const name of [
    "Red Fox",
    "Falcon",
    "Herbalist",
    "Ranger",
    "Stone Circle",
  ])
    assert.ok(!g.prompt?.options.includes(name));
  move("Trail Scout");
  assert.ok(p.hand.includes("Trail Scout"));
  move("Trail Scout");
  assert.ok(p.hand.includes("Falcon"));
  assert.equal(g.coins, 2);
  assert.equal(g.view(0).canUndo, false);
});

test("hand variety checks run after draws and count duplicate names only once", () => {
  const { g, move } = deal(
    ["Red Fox", "Royal Stag", "Silver", "Hollow Oak", "Estate"],
    ["Estate", "Duchy", "Estate"],
  );
  move("Red Fox");
  assert.equal(g.coins, 0);
  move("Royal Stag");
  assert.equal(g.coins, 2);
  move("Hollow Oak");
  assert.equal(g.coins, 4);
  const t = deal(["Falcon", "Silver"], ["Estate", "Gold"]);
  t.move("Falcon");
  assert.equal(t.g.actions, 2);
});

test("Base Camp only recovers an Action missing from hand", () => {
  const { g, move, p } = deal(["Base Camp", "Red Fox"]);
  p.discard.push("Village", "Red Fox", "Silver");
  move("Base Camp");
  assert.deepEqual(g.prompt?.options, ["Village", "Pass"]);
  move("Village");
  assert.ok(p.hand.includes("Village"));
  assert.deepEqual(p.discard, ["Red Fox", "Silver"]);
});

test("scoring counts unique names across zones and caps each Moon Palace at six", () => {
  const { p } = deal(
    ["Moon Palace", "Elder Tree", "Wild Meadow"],
    ["Ranger", "Ranger"],
  );
  p.discard.push("Red Fox", "Red Fox");
  p.played.push("Kingfisher");
  assert.equal(score(p), 3 + 2 + 1);
  p.bank = 12;
  assert.equal(score(p), 6 + 2 + 1);
  p.bank = 3;
  assert.equal(score(p), 4 + 2 + 1);
});
