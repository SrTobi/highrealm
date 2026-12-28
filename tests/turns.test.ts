import test from "node:test";
import assert from "node:assert/strict";
import { Game, type Prompt } from "../src/game.ts";
import { playBots } from "../src/opponents.ts";
import { presets } from "../src/cards.ts";
import { boardChoices, coinTotals, handForDisplay } from "../src/turns.ts";

function prompt(kind: string, source: string, options: string[]): Prompt {
  return { kind, source, options, seat: 0, context: "", title: "" };
}

test("display groups duplicates and keeps dual types playable without changing the engine hand", () => {
  const hand = Object.freeze([
    "Copper",
    "Mill",
    "Estate",
    "Silver",
    "Curse",
    "Village",
    "Harem",
    "Copper",
    "Gold",
    "Duchy",
    "Mill",
  ]);
  const playable = [
    "Mill",
    "Mill",
    "Village",
    "Gold",
    "Harem",
    "Silver",
    "Copper",
    "Copper",
  ];
  assert.deepEqual(handForDisplay(hand), [
    ...playable,
    "Duchy",
    "Estate",
    "Curse",
  ]);
});

test("on-board decisions only offer commands valid in that zone", () => {
  const hand = ["Copper", "Estate", "Copper", "Moat", "Silver"];
  const supply = ["Copper", "Estate", "Silver", "Moat", "Village"];
  const actions = boardChoices(
    prompt("buy", "", [
      "Play Copper",
      "Play Silver",
      "Play treasures",
      "Copper",
      "Estate",
      "End turn",
    ]),
    hand,
    supply,
  );
  assert.equal(actions.inHand.get("Copper"), "Play Copper");
  assert.equal(actions.supply.get("Copper"), "Copper");
  assert.equal(actions.inHand.has("Estate"), false);
  assert.deepEqual(actions.inline, ["Play treasures", "End turn"]);
  const beforeBuy = boardChoices(
    prompt("action", "", [
      "Moat",
      "Play Copper",
      "Play Silver",
      "Buy Moat",
      "Buy Copper",
      "Buy Estate",
      "Skip actions",
    ]),
    hand,
    supply,
  );
  assert.equal(beforeBuy.inHand.get("Moat"), "Moat");
  assert.equal(beforeBuy.inHand.get("Copper"), "Play Copper");
  assert.equal(beforeBuy.inHand.has("Estate"), false);
  assert.deepEqual(beforeBuy.inline, ["Skip actions"]);
  assert.equal(beforeBuy.supply.get("Moat"), "Buy Moat");
  assert.equal(beforeBuy.supply.get("Copper"), "Buy Copper");
  assert.equal(beforeBuy.supply.get("Estate"), "Buy Estate");
  assert.equal(beforeBuy.supply.has("Village"), false);
  const cellar = boardChoices(
    prompt("discard", "Cellar", [...hand, "Done"]),
    hand,
    supply,
  );
  assert.equal(cellar.inHand.get("Estate"), "Estate");
  assert.equal(cellar.supply.size, 0);
  assert.deepEqual(cellar.inline, ["Done"]);
  const militia = boardChoices(
    prompt("reaction", "Militia", ["Reveal Moat", "Pass"]),
    hand,
    supply,
  );
  assert.equal(militia.inHand.get("Moat"), "Reveal Moat");
  assert.deepEqual(militia.inline, ["Pass"]);
  const bandit = boardChoices(
    prompt("trash", "Bandit", ["Silver", "Gold"]),
    hand,
    supply,
  );
  assert.equal(bandit.inHand.size, 0);
  assert.deepEqual(bandit.inline, ["Silver", "Gold"]);
  const lurker = boardChoices(
    prompt("gain", "Lurker", ["Village"]),
    hand,
    supply,
  );
  assert.equal(lurker.supply.size, 0);
  assert.deepEqual(lurker.inline, ["Village"]);
  const workshop = boardChoices(
    prompt("gain", "Workshop", ["Moat", "Village"]),
    hand,
    supply,
  );
  assert.equal(workshop.supply.get("Village"), "Village");
  assert.equal(workshop.inHand.size, 0);
});

// Start a known second hand without bypassing the server's move validation.
function match(hand: string[]) {
  const game = new Game(["Human", "Bot"], presets["First Settlement"], 0);
  const play = (choice: string) => {
    assert.ok(
      game.move(
        game.prompt!.seat,
        game.revision,
        choice,
        game.prompt!.seat === 1,
      ),
      choice,
    );
  };
  game.players[1].hand = hand;

  play("End turn");
  assert.equal(game.view(0).recaps.length, 0);
  return { game, play };
}
test("log illustrations follow public plays, gains and purchases without exposing the hand", () => {
  const { game, play } = match([
    "Workshop",
    "Copper",
    "Copper",
    "Gold",
    "Estate",
  ]);
  const initial = game.log.length;
  play("Workshop");
  play("Village");
  play("Play treasures");
  const before = game.view(0).log;
  assert.ok(
    !before
      .slice(0, before.length - initial)
      .some((e) => e.cards.includes("Estate")),
  );
  play("Silver");
  const log = game.view(0).log.slice(0, game.log.length - initial);
  assert.deepEqual(
    log.filter((e) => e.cards.length),
    [
      {
        message: "Bot discarded Estate (Cleanup).",
        cards: ["Estate"],
        discardedBy: 1,
      },
      { message: "Bot bought Silver for 3 coins.", cards: ["Silver"] },
      { message: "Bot played Copper ×2, Gold.", cards: ["Copper", "Gold"] },
      { message: "Bot gained Village.", cards: ["Village"] },
      { message: "Bot played Workshop.", cards: ["Workshop"] },
    ],
  );
});
test("recaps distinguish effect discards, unused cards and auto-played Treasures", () => {
  const { game, play } = match([
    "Cellar",
    "Curse",
    "Copper",
    "Copper",
    "Estate",
  ]);
  game.current.deck = [
    "Estate",
    "Province",
    "Duchy",
    "Silver",
    "Gold",
    "Copper",
  ];
  play("Cellar");
  play("Curse");
  play("Done");
  play("Estate");
  const view = game.view(0);
  const [recap] = view.recaps;
  assert.deepEqual(recap.discarded, ["Curse"]);
  assert.deepEqual(recap.cleanup, ["Estate", "Estate"]);
  assert.deepEqual(recap.played, ["Cellar", "Copper", "Copper"]);
  assert.deepEqual(
    view.log.filter((e) => e.discardedBy === 1).map((e) => e.message),
    ["Bot discarded Estate ×2 (Cleanup).", "Bot discarded Curse (Cellar)."],
  );
  assert.ok(!view.log.some((e) => e.cards.includes("Province")));
});
test("a recap keeps both buys separate from a free gain and groups only the AI's own plays", () => {
  const { game, play } = match([
    "Market",
    "Workshop",
    "Silver",
    "Copper",
    "Estate",
  ]);
  game.current.deck = ["Copper"];
  play("Market");
  play("Workshop");
  play("Village");
  play("Play treasures");
  play("Silver");
  assert.equal(game.view(0).recaps.length, 0);
  play("Estate");
  const [turn] = game.view(0).recaps;
  assert.deepEqual(turn.played, [
    "Market",
    "Workshop",
    "Silver",
    "Copper",
    "Copper",
  ]);
  assert.deepEqual(turn.bought, ["Silver", "Estate"]);
  assert.deepEqual(turn.income, { Market: 1, Silver: 2, Copper: 2 });
  assert.deepEqual(turn.paid, [3, 2]);
  assert.deepEqual(coinTotals(turn), {
    earned: 5,
    spent: 5,
    left: 0,
    saved: 0,
  });
  assert.equal(turn.turn, 1);
  assert.equal(turn.seat, 1);
  assert.equal(game.view(1).recaps.length, 1);
});
test("fast bot turns pause for each human reaction and discard", () => {
  const { game, play } = match(["Militia", "Copper"]);
  game.players[0].hand = ["Moat", "Estate", "Copper", "Copper", "Estate"];
  const run = () =>
    playBots(game, [{ bot: false }, { bot: true, personality: "Merchant" }]);
  run();
  assert.equal(game.view(0).prompt?.kind, "reaction");
  play("Pass");
  for (let n = 0; n < 2; n++) {
    run();
    assert.equal(game.view(0).prompt?.kind, "discard");
    assert.equal(game.recaps.length, 0);
    play("Estate");
  }
  run();
  assert.equal(game.prompt?.seat, 0);
  assert.equal(game.recaps.length, 1);
  assert.deepEqual(game.players[0].hand, ["Moat", "Copper", "Copper"]);
});
test("opponent reactions and discards do not appear in the bot's recap", () => {
  const { game, play } = match(["Militia", "Copper"]);
  game.players[0].hand = ["Moat", "Estate", "Copper", "Copper", "Estate"];
  play("Militia");
  play("Pass");
  play("Estate");
  play("Estate");
  assert.deepEqual(
    game.view(1).log.slice(0, 2),
    Array(2).fill({
      message: "Human discarded Estate (Militia).",
      cards: ["Estate"],
      discardedBy: 0,
    }),
  );
  play("Play treasures");
  play("Silver");
  assert.deepEqual(game.view(0).recaps[0].played, ["Militia", "Copper"]);
  assert.deepEqual(game.view(0).recaps[0].discarded, []);
  assert.deepEqual(game.view(0).recaps[0].bought, ["Silver"]);
});
test("a final AI turn includes cards removed from play and the final purchase", () => {
  const { game, play } = match(["Mining Village", "Gold", "Gold"]);
  game.supply.Province = 1;
  game.current.deck = ["Estate"];
  play("Mining Village");
  play("Trash");
  play("Play treasures");
  play("Province");
  assert.ok(game.winners.length);
  assert.deepEqual(game.view(0).recaps[0].played, [
    "Mining Village",
    "Gold",
    "Gold",
  ]);
  assert.deepEqual(game.view(0).recaps[0].bought, ["Province"]);
  assert.deepEqual(game.recaps[0].income, { "Mining Village": 2, Gold: 6 });
});

test("a direct final buy during Actions pays with Merchant and immediately cleans up", () => {
  const { game, play } = match(["Merchant", "Cellar", "Silver"]);
  game.current.deck = ["Estate"];
  play("Merchant");
  assert.equal(game.prompt?.kind, "action");
  assert.equal(game.view(1).handCoins, 3);
  assert.equal(game.view(0).handCoins, 0);
  assert.ok(!game.move(1, game.revision, "Buy Smithy"));
  assert.ok(!game.move(0, game.revision, "Buy Silver"));
  play("Buy Silver");
  assert.equal(game.turn, 0);
  assert.ok(!game.view(1).canUndo);
  const [recap] = game.recaps;
  assert.deepEqual(recap.income, { Merchant: 1, Silver: 2 });
  assert.deepEqual(recap.bought, ["Silver"]);
  assert.deepEqual(recap.paid, [3]);
  assert.deepEqual(recap.cleanup, ["Cellar", "Estate"]);
});
test("a direct buy cannot interrupt an unresolved action", () => {
  const { game, play } = match(["Cellar", "Moat", "Gold"]);
  play("Cellar");
  assert.equal(game.view(1).handCoins, 0);
  assert.equal(game.move(1, game.revision, "Buy Silver"), false);
  play("Done");
  assert.ok(game.prompt?.options.includes("Buy Silver"));
});
test("buy directly with exact change, retaining unneeded Treasures for a second buy", () => {
  const { game, play } = match([
    "Market",
    "Gold",
    "Silver",
    "Copper",
    "Estate",
  ]);
  game.current.deck = ["Copper"];
  play("Market");
  assert.equal(game.view(1).handCoins, 7);
  assert.equal(game.view(0).handCoins, 0);
  assert.equal(game.coins, 1);
  assert.equal(game.move(1, game.revision, "Not a card"), false);
  play("Silver"); // 1 in play and one Silver instead of two Coppers
  assert.deepEqual(game.current.hand, ["Gold", "Copper", "Estate", "Copper"]);
  assert.deepEqual(game.current.played, ["Market", "Silver"]);
  assert.equal(game.coins, 0);
  assert.equal(game.view(1).handCoins, 5);
  assert.ok(!game.prompt?.options.includes("Gold"));
  play("Duchy");
  assert.deepEqual(game.recaps[0].bought, ["Silver", "Duchy"]);
  assert.deepEqual(game.recaps[0].played, [
    "Market",
    "Silver",
    "Gold",
    "Copper",
    "Copper",
  ]);
});
test("Treasure payment avoids overpaying even if it takes more cards", () => {
  const { game, play } = match(["Gold", "Copper", "Copper"]);
  play("Estate");
  assert.deepEqual(game.recaps[0].played, ["Copper", "Copper"]);
});
test("automatic payments respect discounts, free piles and existing coins", () => {
  const { game, play } = match(["Bridge", "Gold", "Silver"]);
  play("Bridge");
  assert.equal(game.discount, 1);
  play("Estate");
  assert.equal(game.coins, 0);
  assert.deepEqual(game.current.hand, ["Gold", "Silver"]);
  play("Copper");
  assert.deepEqual(game.recaps[0].played, ["Bridge"]);
  assert.deepEqual(game.recaps[0].paid, [1, 0]);
  assert.deepEqual(coinTotals(game.recaps[0]), {
    earned: 1,
    spent: 1,
    left: 0,
    saved: 1,
  });
});
test("surplus coins from an indivisible Treasure carry across buys", () => {
  const { game, play } = match(["Market", "Gold"]);
  game.current.deck = ["Estate"];
  play("Market");
  play("Estate");
  assert.equal(game.coins, 2);
  assert.equal(game.view(1).handCoins, 0);
  play("Estate");
  assert.deepEqual(game.recaps[0].played, ["Market", "Gold"]);
});
test("first Silver always gets the Merchant bonus, even when paying automatically", () => {
  const { game, play } = match(["Merchant", "Market", "Silver", "Silver"]);
  game.current.deck = ["Estate", "Estate"];
  play("Merchant");
  play("Market");
  assert.equal(game.view(1).handCoins, 5);
  play("Silver");
  assert.equal(game.coins, 1);
  assert.equal(game.view(1).handCoins, 2);
  assert.equal(game.move(1, game.revision, "Smithy"), false);
  assert.deepEqual(game.current.hand, ["Silver", "Estate", "Estate"]);
  play("Silver");
  assert.deepEqual(game.recaps[0].played, [
    "Merchant",
    "Market",
    "Silver",
    "Silver",
  ]);
});
test("manual play and auto-pay share a single Merchant bonus", () => {
  const { game, play } = match(["Merchant", "Silver", "Silver", "Harem"]);
  game.current.deck = ["Estate"];
  play("Merchant");
  play("Play Silver");
  assert.equal(game.coins, 3);
  assert.equal(game.view(1).handCoins, 4);
  assert.equal(game.move(1, game.revision, "Province"), false);
  play("Duchy");
  assert.deepEqual(game.recaps[0].played, ["Merchant", "Silver", "Silver"]);
  assert.deepEqual(game.recaps[0].income, { Merchant: 1, Silver: 4 });
});

test("the recap explains a discounted Province with no Treasure cards", () => {
  const { game, play } = match([
    "Festival",
    "Bridge",
    "Baron",
    "Estate",
    "Copper",
  ]);
  for (const choice of [
    "Festival",
    "Bridge",
    "Baron",
    "Discard Estate",
    "Province",
    "End turn",
  ])
    play(choice);
  const turn = game.recaps[0];
  assert.deepEqual(turn.income, { Festival: 2, Bridge: 1, Baron: 4 });
  assert.deepEqual(turn.bought, ["Province"]);
  assert.deepEqual(turn.paid, [7]);
  assert.deepEqual(coinTotals(turn), {
    earned: 7,
    spent: 7,
    left: 0,
    saved: 1,
  });
});
test("stacked discounts reduce each price independently, even to zero", () => {
  const { game, play } = match(["Throne Room", "Bridge", "Gold"]);
  for (const choice of [
    "Throne Room",
    "Bridge",
    "Play Gold",
    "Estate",
    "Silver",
    "End turn",
  ])
    play(choice);
  assert.deepEqual(game.recaps[0].income, { Bridge: 2, Gold: 3 });
  assert.deepEqual(game.recaps[0].paid, [0, 1]);
  assert.deepEqual(coinTotals(game.recaps[0]), {
    earned: 5,
    spent: 1,
    left: 4,
    saved: 4,
  });
});
test("undo restores the coin breakdown before a bot takes the seat", () => {
  const { game, play } = match(["Bridge", "Gold"]);
  for (const choice of [
    "Bridge",
    "Play Gold",
    "Estate",
    "Undo",
    "Undo",
    "Undo",
  ])
    assert.ok(game.move(1, game.revision, choice));
  play("Skip actions");
  play("Estate");
  assert.deepEqual(game.recaps[0].income, { Gold: 3 });
  assert.deepEqual(game.recaps[0].paid, [2]);
  assert.deepEqual(coinTotals(game.recaps[0]), {
    earned: 3,
    spent: 2,
    left: 1,
    saved: 0,
  });
});

test("opponent gains keep the destination and move that caused them across fast turns", () => {
  for (const [attack, to] of [
    ["Witch", "discard"],
    ["Torturer", "hand"],
  ]) {
    const { game, play } = match([attack, "Gold"]);
    const run = () =>
      playBots(game, [{ bot: false }, { bot: true, personality: "Merchant" }]);
    const before = game.revision;
    run();
    if (attack === "Torturer") {
      assert.equal(game.prompt?.kind, "torture");
      play("Take Curse");
      run();
    }
    const gains = game.view(0).log.filter((e) => e.incoming);
    assert.equal(gains.length, 1);
    assert.deepEqual(gains[0].cards, ["Curse"]);
    assert.deepEqual(gains[0].incoming, {
      seat: 0,
      to,
      revision: before + (attack === "Witch" ? 1 : 2),
    });
    assert.ok(game.revision > gains[0].incoming!.revision);
  }
  const { game, play } = match(["Witch", "Copper"]);
  game.players[0].hand.push("Moat");
  play("Witch");
  play("Reveal Moat");
  assert.ok(!game.log.some((e) => e.incoming));
});
