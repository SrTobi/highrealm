import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/game.ts";
import { presets } from "../src/cards.ts";

function turn(hand: string[], deck = ["Copper", "Estate", "Copper"]) {
  const g = new Game(["Ada", "Ben"], presets["First Settlement"], 1);
  g.players[0].hand = [...hand];
  g.players[0].deck = [...deck];
  assert.ok(g.move(1, g.revision, "End turn"));
  const move = (choice: string) =>
    assert.ok(g.move(0, g.revision, choice), choice);
  const state = () => {
    const { revision, ...view } = g.view(0);
    return structuredClone({ view, players: g.players });
  };
  const locked = () => {
    assert.equal(g.view(0).canUndo, false);
    assert.equal(g.move(0, g.revision, "Undo"), false);
  };
  return { g, move, state, locked };
}

test("undo restores the payment, supply, prompt and log across multiple buys", () => {
  const { g, move, state, locked } = turn([
    "Festival",
    "Bridge",
    "Gold",
    "Silver",
    "Copper",
  ]);
  const initial = state();
  move("Festival");
  const festival = state();
  move("Bridge");
  const discounted = state();
  move("Silver");
  const first = state();
  assert.ok(!g.prompt?.options.includes("Play Gold"));
  move("Duchy");
  assert.equal(g.buys, 1);
  assert.ok(g.prompt?.options.includes("Copper"));
  assert.ok(g.view(0).canUndo);
  assert.equal(g.view(1).canUndo, false);
  const rev = g.revision;
  assert.equal(g.move(1, rev, "Undo"), false);
  assert.equal(g.move(0, rev - 1, "Undo"), false);
  move("Undo");
  assert.equal(g.revision, rev + 1);
  assert.equal(g.move(0, rev, "End turn"), false);
  assert.deepEqual(state(), first);
  move("Undo");
  assert.deepEqual(state(), discounted);
  move("Undo");
  assert.deepEqual(state(), festival);
  move("Undo");
  assert.deepEqual(state(), initial);
  locked();
});

test("undo clears the discard entry from both player views", () => {
  const { g, move, state } = turn(["Baron", "Estate", "Copper"]);
  const start = state();
  move("Baron");
  move("Discard Estate");
  assert.equal(g.view(1).log[0].message, "Ada discarded Estate (Baron).");
  move("Undo");
  assert.deepEqual(state(), start);
  assert.ok(!g.view(1).log.some((entry) => entry.discardedBy === 0));
});
test("skipping actions and playing Treasures can be stepped back before cleanup", () => {
  const { g, move, state } = turn(["Workshop", "Gold", "Copper"]);
  const initial = state();
  move("Skip actions");
  move("Play Gold");
  assert.equal(g.coins, 3);
  move("Undo");
  assert.equal(g.prompt?.kind, "buy");
  move("Undo");
  assert.deepEqual(state(), initial);
  move("Workshop");
  move("Silver");
  move("Undo");
  assert.deepEqual(state(), initial);
  move("Skip actions");
  move("Silver");
  assert.equal(g.turn, 1);
  assert.equal(g.move(1, g.revision, "Undo"), false);
  assert.equal(g.move(0, g.revision, "Undo"), false);
});

test("one undo returns a discounted direct buy and its payment to the Action phase", () => {
  const { g, move, state } = turn([
    "Festival",
    "Bridge",
    "Village",
    "Gold",
    "Copper",
  ]);
  g.supply.Silver = 0;
  move("Festival");
  move("Bridge");
  assert.equal(g.prompt?.kind, "action");
  assert.ok(g.prompt?.options.includes("Village"));
  assert.ok(g.prompt?.options.includes("Buy Village"));
  assert.ok(!g.prompt?.options.includes("Buy Silver"));
  const before = state();
  move("Buy Village");
  assert.equal(g.prompt?.kind, "buy");
  assert.equal(g.coins, 1);
  assert.equal(g.buys, 2);
  assert.deepEqual(g.current.hand, ["Village", "Gold", "Copper"]);
  assert.equal(g.current.discard.at(-1), "Village");
  assert.ok(!g.prompt?.options.includes("Play Gold"));
  move("Undo");
  assert.deepEqual(state(), before);
  move("Buy Gold");
  assert.equal(g.coins, 1);
  assert.deepEqual(g.current.played, ["Festival", "Bridge", "Gold"]);
  assert.equal(g.current.discard.at(-1), "Gold");
  assert.equal(g.move(0, g.revision, "Play Copper"), false);
  move("Undo");
  assert.deepEqual(state(), before);
});

test("a Treasure shortcut respects the Merchant bonus and undoes in one step", () => {
  const { g, move, state } = turn([
    "Merchant",
    "Village",
    "Silver",
    "Copper",
    "Estate",
  ]);
  move("Merchant");
  const initial = state();
  assert.equal(g.prompt?.kind, "action");
  assert.equal(g.move(0, g.revision, "Play Estate"), false);
  assert.equal(g.move(0, g.revision, "Play Gold"), false);
  move("Play Silver");
  assert.equal(g.coins, 3);
  assert.equal(g.prompt?.kind, "buy");
  // Village is still available to buy, but cannot be played from hand.
  assert.equal(g.move(0, g.revision, "Play Village"), false);
  move("Undo");
  assert.deepEqual(state(), initial);
  move("Village");
});

test("a whole action can be undone during or after its nested choices", () => {
  const { g, move, state } = turn([
    "Throne Room",
    "Remodel",
    "Estate",
    "Copper",
  ]);
  const before = state();
  for (const complete of [false, true]) {
    move("Throne Room");
    move("Remodel");
    move("Estate");
    move("Village");
    move("Copper");
    assert.equal(g.prompt?.kind, "gain");
    if (complete) move("Estate");
    move("Undo");
    assert.deepEqual(state(), before);
  }
});

test("draws clear previous moves, but later independent plays remain reversible", () => {
  const { move, locked, state } = turn(["Festival", "Village", "Copper"]);
  move("Festival");
  move("Village");
  locked();
  const afterDraw = state();
  move("Play Copper");
  move("Undo");
  assert.deepEqual(state(), afterDraw);
  locked();
});

test("conditional draws, inspections and public hand reveals are barriers", () => {
  const { move, locked } = turn(["Steward", "Estate"]);
  move("Steward");
  move("+2 coins");
  move("Undo");
  move("Steward");
  move("Draw two");
  locked();
  for (const choices of [
    ["Cellar", "Estate", "Done"],
    ["Vassal"],
    ["Sentry"],
    ["Shanty Town"],
    ["Courtier", "Estate"],
    ["Wishing Well", "Gold"],
  ]) {
    const game = turn(
      [choices[0], "Festival", "Estate", "Copper"],
      ["Silver", "Village", "Estate"],
    );
    for (const choice of choices) game.move(choice);
    game.locked();
  }
});

test("attacks cannot probe reactions or reverse another player's choices", () => {
  const { g, move, locked } = turn(["Festival", "Militia", "Copper"]);
  g.players[1].hand = ["Moat", "Estate", "Copper", "Copper", "Copper"];
  move("Festival");
  move("Militia");
  locked();
  assert.equal(g.move(1, g.revision, "Undo"), false);
  assert.ok(g.move(1, g.revision, "Reveal Moat"));
  locked();
  const noReaction = turn(["Bureaucrat"]);
  noReaction.g.players[1].hand = ["Copper", "Copper"];
  noReaction.move("Bureaucrat");
  noReaction.locked();
});

test("an extra buy keeps free piles available, but a final buy ends the turn", () => {
  const { g, move } = turn(["Festival"]);
  move("Festival");
  move("Estate");
  assert.equal(g.buys, 1);
  assert.equal(g.coins, 0);
  assert.ok(g.view(0).canUndo);
  assert.ok(g.prompt?.options.includes("Copper"));
  move("Copper");
  assert.equal(g.turn, 1);
  assert.equal(g.players[0].turns, 1);
  assert.equal(g.view(0).canUndo, false);
});

test("cleanup skips an unusable extra buy and clears undo even when the next seat passes", () => {
  const { g, move, locked } = turn(
    ["Festival"],
    ["Gold", "Silver", "Estate", "Estate", "Estate"],
  );
  g.supply.Copper = g.supply.Curse = 0;
  g.players[1].hand = ["Estate"];
  move("Festival");
  move("Estate");
  assert.equal(g.turn, 0);
  assert.deepEqual(
    g.players.map((p) => p.turns),
    [1, 2],
  );
  assert.equal(g.prompt?.kind, "buy");
  assert.ok(g.prompt?.options.includes("Play Gold"));
  locked();
});

test("a final buy that empties the Province pile immediately scores the game", () => {
  const { g, move } = turn(["Gold", "Gold", "Silver"]);
  g.supply.Province = 1;
  move("Province");
  assert.equal(g.supply.Province, 0);
  assert.ok(g.winners.length);
  assert.equal(g.move(0, g.revision, "Undo"), false);
});
