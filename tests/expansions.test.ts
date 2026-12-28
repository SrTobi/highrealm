import test from "node:test";
import assert from "node:assert/strict";
import { Game, owned, payment, score } from "../src/game.ts";
import { presets, tides, cards } from "../src/cards.ts";
import { botMove } from "../src/bot.ts";
import { coinTotals } from "../src/turns.ts";

function deal(
  hand: string[],
  deck = Array<string>(18).fill("Copper"),
  set = presets["The Silk Route"],
) {
  const g = new Game(["Ada", "Ben"], set, 1);
  const p = g.players[0];
  p.hand = hand;
  p.deck = deck;
  const move = (choice: string, ai = false) =>
    assert.ok(
      g.move(g.prompt!.seat, g.revision, choice, ai),
      choice + " at " + g.prompt?.kind,
    );
  move("End turn");
  return { g, p, move };
}
test("a doubled voyage returns twice, stays one physical card and credits the correct receipt", () => {
  const { g, p, move } = deal(["Throne Room", "Spice Cog"]);
  move("Throne Room");
  move("Spice Cog");
  assert.equal(g.coins, 4);
  assert.deepEqual(p.pending, ["Spice Cog", "Spice Cog"]);
  move("End turn", true);
  assert.deepEqual(p.played, ["Spice Cog"]);
  assert.deepEqual(g.view(1).players[0].pending, p.pending);
  assert.equal(owned(p).filter((n) => n === "Spice Cog").length, 1);
  move("End turn", true);
  assert.equal(g.coins, 4);
  assert.equal(g.buys, 3);
  assert.deepEqual(g.recaps[0].income, {});
  assert.deepEqual(p.pending, []);
  move("Estate");
  move("Undo");
  assert.equal(g.coins, 4);
  move("End turn", true);
  assert.deepEqual(g.recaps[0].arrivals, ["Spice Cog", "Spice Cog"]);
  assert.equal(coinTotals(g.recaps[0]).earned, 4);
  assert.deepEqual(g.players[0].played, []);
  assert.equal(g.players[0].discard.filter((n) => n === "Spice Cog").length, 1);
  move("End turn");
  assert.equal(g.coins, 0);
});
test("every Duration applies its printed next-turn benefits once", () => {
  for (const n of tides.filter((n) => cards[n].next)) {
    const { g, p, move } = deal([n]);
    move(n);
    move("End turn");
    move("End turn");
    const next = cards[n].next!;
    assert.deepEqual(
      [p.hand.length, g.actions, g.coins, g.buys, g.discount],
      [
        5 + (next.draw ?? 0),
        1 + (next.actions ?? 0),
        next.coins ?? 0,
        1 + (next.buys ?? 0),
        next.discount ?? 0,
      ],
      n,
    );
    move("End turn");
    move("End turn");
    assert.deepEqual(
      [p.hand.length, g.actions, g.coins, g.buys, g.discount, p.played.length],
      [5, 1, 0, 1, 0, 0],
      n,
    );
  }
});
test("durations returning this turn and new copies clean up separately", () => {
  const { g, p, move } = deal(
    ["Cliff Mills"],
    [
      "Cliff Mills",
      "Flying Fish",
      "Copper",
      "Copper",
      "Copper",
      ...Array(15).fill("Estate"),
    ],
  );
  move("Cliff Mills");
  move("End turn");
  move("End turn");
  move("Cliff Mills");
  move("Flying Fish");
  assert.equal(g.coins, 2);
  move("End turn");
  assert.deepEqual(p.pending, ["Cliff Mills"]);
  assert.deepEqual(p.played, ["Cliff Mills"]);
  assert.deepEqual(
    p.discard.filter((n) => n === "Cliff Mills"),
    ["Cliff Mills"],
  );
});
test("undo removes a scheduled voyage before it can return", () => {
  const { g, move } = deal(["Sea Caves", "Copper"]);
  move("Sea Caves");
  move("Undo");
  assert.deepEqual(g.current.pending, []);
  move("Skip actions");
  move("End turn");
  move("End turn");
  assert.equal(g.discount, 0);
});
test("Hidden Cove and Drydock only grant the promised cards", () => {
  const { g, p, move } = deal(["Hidden Cove", "Drydock", "Estate"]);
  move("Hidden Cove");
  move("Mail Boat");
  assert.ok(p.hand.includes("Mail Boat"));
  move("Drydock");
  move("Estate");
  assert.ok(!g.prompt!.options.includes("Silver"));
  assert.ok(g.prompt!.options.includes("Cliff Mills"));
  assert.ok(!g.prompt!.options.includes("Silk Armada"));
  move("Cliff Mills");
  assert.equal(p.discard.at(-1), "Cliff Mills");
});
test("tokens count once, stay public, undo with a purchase and never appear as physical cards", () => {
  const { g, move } = deal(["Festival", "Jade Cup", "Copper"]);
  move("Festival");
  move("Silk Bale");
  assert.equal(g.current.tokens, 2);
  assert.equal(g.view(1).players[0].tokens, 2);
  assert.equal(g.view(1).players[0].vp, null);
  assert.equal(score(g.current), 2);
  move("Undo");
  assert.equal(g.current.tokens, 0);
  assert.equal(score(g.current), 0);
  move("Silk Bale");
  move("End turn", true);
  assert.equal(g.recaps[0].tokens, 2);
});
test("automatic payment prefers more Jade Cups when price and card count tie", () => {
  for (const hand of [
    ["Silver", "Jade Cup"],
    ["Jade Cup", "Silver"],
  ]) {
    const { p, move } = deal(hand);
    move("Estate");
    assert.equal(p.tokens, 1);
  }
  assert.deepEqual(payment(["Silver", "Jade Cup", "Jade Cup", "Gold"], 7, 0), [
    "Jade Cup",
    "Jade Cup",
    "Gold",
  ]);
  assert.deepEqual(payment(["Jade Cup", "Copper"], 1, 0), ["Copper"]);
  assert.deepEqual(payment(["Jade Cup", "Copper", "Gold"], 3, 0), ["Gold"]);
  assert.deepEqual(payment(["Silver", "Jade Cup"], 3, 1), ["Silver"]);
});
test("a Jade Cup can still score after a gain empties the last affordable pile", () => {
  const { g, p, move } = deal(
    ["Workshop", "Jade Cup"],
    [],
    ["Workshop", "Jade Cup"],
  );
  g.supply.Copper = g.supply.Curse = 0;
  g.supply.Estate = 1;
  move("Workshop");
  move("Estate");
  assert.equal(g.prompt?.kind, "buy");
  assert.ok(g.prompt?.options.includes("Play Jade Cup"));
  move("Play Jade Cup");
  assert.equal(p.tokens, 1);
  assert.ok(g.winners.length);
});
test("Sunspire is only present with Golden Age, and the final one ends the game", () => {
  const sea = deal(["Gold"], [], presets["Lantern Harbor"]).g;
  assert.equal(sea.supply.Sunspire, undefined);
  assert.equal(sea.supply.Diamond, undefined);
  const { g, p, move } = deal(["Diamond", "Diamond", "Silver"]);
  assert.equal(g.supply.Sunspire, 8);
  g.supply.Sunspire = 1;
  move("Sunspire");
  assert.deepEqual(g.winners, [0]);
  assert.equal(score(p), 10);
});
test("scoring counts owned voyages, treasure variety and tokens across all zones", () => {
  const { p } = deal(
    ["Coral Garden", "Laurels", "Victory Arch", "Copper"],
    ["Cliff Mills", "Sea Scepter"],
  );
  p.played = ["Mail Boat"];
  p.discard = ["Sunset Isle", "Silver", "Copper"];
  p.tokens = 6;
  assert.equal(score(p), 6 + 1 + 3 + 5 + 1);
});
test("a token award from a play and its trash reverse together", () => {
  const { g, move } = deal(["Gem Cutter", "Silver"]);
  move("Gem Cutter");
  move("Silver");
  assert.equal(g.current.tokens, 2);
  assert.equal(g.current.discard.at(-1), "Gold");
  move("Undo");
  assert.deepEqual(g.current.hand, ["Gem Cutter", "Silver"]);
  assert.equal(g.current.tokens, 0);
  assert.deepEqual(g.trash, []);
});

test("AI plays a Duration before drawing with Fleet Admiral", () => {
  const { g, move } = deal(
    ["Flying Fish", "Cliff Mills", "Fleet Admiral"],
    undefined,
    presets["Lantern Harbor"],
  );
  assert.equal(botMove(g), "Cliff Mills");
  move(botMove(g), true);
  assert.equal(botMove(g), "Fleet Admiral");
  move(botMove(g), true);
  assert.equal(g.coins, 2);
});

test("AI upgrades early, then targets points when either ending pile runs low", () => {
  const { g, move } = deal(["Gold", "Gold", "Gold"]);
  move(botMove(g), true);
  assert.equal(botMove(g), "Diamond");
  for (const pile of ["Province", "Sunspire"]) {
    g.supply[pile] = 2;
    assert.equal(botMove(g), "Province");
    g.supply[pile] = 8;
  }
  const rich = deal(["Diamond", "Diamond", "Silver"]);
  rich.move(botMove(rich.g), true);
  assert.equal(botMove(rich.g), "Sunspire");
});

test("AI uses its token count to price Laurels", () => {
  const { g, p, move } = deal(
    ["Gold", "Silver"],
    undefined,
    presets["City of Light"],
  );
  move(botMove(g), true);
  assert.equal(botMove(g), "Grand Fountain");
  p.tokens = 18;
  assert.equal(botMove(g), "Laurels");
});

test("AI turns an Estate into two draws and trades Silver for Gold and tokens", () => {
  const { g, move } = deal(
    ["Net Mender", "Estate", "Silver"],
    undefined,
    presets["Lantern Harbor"],
  );
  move(botMove(g), true);
  assert.equal(g.prompt?.title, "Discard 1 card?");
  assert.equal(botMove(g), "Estate");
  const trade = deal(
    ["Gem Cutter", "Silver"],
    undefined,
    presets["The Royal Mint"],
  );
  trade.move(botMove(trade.g), true);
  assert.equal(botMove(trade.g), "Silver");
  trade.move(botMove(trade.g), true);
  assert.equal(trade.g.current.tokens, 2);
  assert.deepEqual(trade.g.current.discard, ["Gold"]);
});

test("AI estimates Pearl Hunter from the deck without peeking at card order", () => {
  const { g, p, move } = deal(
    ["Gold", "Copper"],
    ["Estate", ...Array(9).fill("Copper"), "Gold"],
    presets["Against the Wind"],
  );
  move(botMove(g), true);
  const choice = botMove(g);
  assert.equal(choice, "Pearl Hunter");
  p.deck.reverse();
  assert.equal(botMove(g), choice);
});
