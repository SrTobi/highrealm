import test from "node:test";
import assert from "node:assert/strict";
import { botMove } from "../src/bot.ts";
import { kingdom, presets } from "../src/cards.ts";
import { Game, owned } from "../src/game.ts";
import { styles, initial } from "../src/strategy.ts";
import { chanceOfMatch, effectValue } from "../src/valuation.ts";
import { seeded } from "../scripts/train.ts";

function turn(
  hand: string[],
  deck = Array<string>(7).fill("Copper"),
  set = presets["Nobles’ Ball"],
) {
  const g = new Game(["Bot", "Opponent"], set, 1, seeded(71));
  const p = g.players[0];
  p.hand = [...hand];
  p.deck = deck;
  assert.ok(g.move(1, g.revision, "End turn"));
  const play = (expected: string) => {
    const choice = botMove(g);
    assert.equal(choice, expected);
    assert.ok(g.move(0, g.revision, choice, true));
  };
  const value = (n: string) => effectValue(n, g, p, owned(p), false, 0);
  return { g, p, play, value };
}

test("all 140 Kingdom piles have purchase evaluations, including in an empty deck", () => {
  assert.equal(kingdom.length, 140);
  const { g, p } = turn(["Copper"]);
  for (const name of kingdom) {
    g.prompt = {
      seat: 0,
      kind: "gain",
      options: [name, "Silver"],
      source: "Workshop",
      context: "",
      title: "",
    };
    for (const deck of [[], ["Estate", "Silver", "Harem", "Cliff Mills"]]) {
      p.hand = [];
      p.deck = deck;
      assert.ok(g.prompt.options.includes(botMove(g)), name);
      assert.ok(
        g.prompt.options.includes(
          botMove(g, { style: "Architect", weights: initial }),
        ),
        name,
      );
    }
  }
});

test("Courtier prices the chance of a second reward without inspecting deck order", () => {
  assert.equal(chanceOfMatch(10, 0), 0);
  assert.ok(Math.abs(chanceOfMatch(10, 1) - 0.4) < 1e-10);
  assert.equal(chanceOfMatch(3, 1), 1);
  const { g, p, value } = turn(["Gold", "Silver"]);
  const single = value("Courtier");
  p.deck[0] = "Harem";
  const two = value("Courtier");
  assert.ok(two > single);
  p.deck.reverse();
  assert.equal(value("Courtier"), two);
  g.supply.Gold = 0;
  assert.ok(value("Courtier") < two);
});

test("Courtier beats other five-coin options with reliable two-type reveals", () => {
  const { g, play } = turn(
    ["Gold", "Silver"],
    ["Harem", "Mill", "Nobles", "Copper", "Copper"],
  );
  play("Play treasures");
  assert.ok(g.prompt?.options.includes("Replace"));
  play("Courtier");
});

test("Courtier preserves a follow-up Smithy and takes both rewards", () => {
  const { g, p, play } = turn(["Courtier", "Harem", "Smithy"]);
  for (const style of styles)
    assert.equal(
      botMove(g, { style, weights: initial }, seeded(41)),
      "Courtier",
    );
  play("Courtier");
  play("Harem");
  play("+3 coins");
  play("+1 action");
  assert.equal(g.coins, 3);
  assert.equal(g.actions, 1);
  play("Smithy");
  assert.equal(p.hand.length, 4);
});

test("Courtier takes Gold when there is no follow-up, and avoids a depleted pile", () => {
  for (const gold of [0, 5]) {
    const { g, p, play } = turn(["Courtier", "Harem", "Copper"]);
    g.supply.Gold = gold;
    play("Courtier");
    play("Harem");
    play("+3 coins");
    play(gold ? "Gain Gold" : "+1 buy");
    assert.equal(g.coins, 3);
    assert.equal(p.discard.includes("Gold"), !!gold);
  }
});

test("Courtier uses a single reveal to reach a discounted Province", () => {
  const { g, play } = turn(["Courtier", "Gold", "Copper", "Smithy"]);
  g.discount = 1;
  play("Courtier");
  play("Gold");
  play("+3 coins");
  play("Play treasures");
  play("Province");
});

test("Throne Room, Merchant, Baron and Conspirator need compatible deck contents", () => {
  const { p, value } = turn(["Copper"]);
  const before = ["Throne Room", "Merchant", "Baron", "Conspirator"].map(value);
  p.deck = [
    "Village",
    "Market",
    "Silver",
    "Estate",
    "Copper",
    "Copper",
    "Copper",
  ];
  for (const [i, name] of [
    "Throne Room",
    "Merchant",
    "Baron",
    "Conspirator",
  ].entries())
    assert.ok(value(name) > before[i], name);
});

test("Ironworks values the actual supply and applies both bonuses on Mill", () => {
  const { g, p, value, play } = turn(["Ironworks", "Copper"]);
  const withMill = value("Ironworks");
  g.supply.Mill = 0;
  assert.ok(value("Ironworks") < withMill);
  g.supply.Mill = 8;
  play("Ironworks");
  play("Mill");
  assert.equal(g.actions, 1);
  assert.equal(p.hand.length, 2);
});

test("a bot can rebuild a depleted economy and will not spend its last Copper on Moneylender", () => {
  const { play } = turn(["Moneylender", "Copper"], ["Estate"]);
  play("Skip actions");
  play("Play treasures");
  play("Copper");
});

test("a Mine can upgrade Gold to Diamond, and an empty upgrade market makes it skippable", () => {
  const { g, p, play } = turn(
    ["Mine", "Gold"],
    undefined,
    presets["The Royal Mint"],
  );
  play("Mine");
  play("Gold");
  play("Diamond");
  assert.deepEqual(p.hand, ["Diamond"]);
  assert.equal(g.trash[0], "Gold");
  const other = turn(["Mine", "Gold"], undefined, presets["First Settlement"]);
  other.play("Skip actions");
});
