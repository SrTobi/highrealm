import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { Game, owned, score, type Prompt } from "../src/game.ts";
import {
  cards,
  presets,
  kingdom,
  sets,
  base,
  veiledCourt,
  tides,
  goldenAge,
  royalSupply,
  shuffle,
} from "../src/cards.ts";
import { botMove } from "../src/bot.ts";

function promptValue(step: IteratorResult<Prompt, boolean>) {
  assert.ok(!step.done);
  return step.value;
}
function fixture() {
  return new Game(["Ada", "Ben"], presets["First Settlement"], 0);
}
function move(g: Game, choice: string) {
  assert.ok(g.prompt);
  assert.ok(g.move(g.prompt.seat, g.revision, choice), choice);
}
test("every card has unique local art and every preset has ten valid Kingdom piles", () => {
  assert.equal(base.length, 26);
  assert.equal(veiledCourt.length, 26);
  assert.equal(tides.length, 25);
  assert.equal(goldenAge.length + royalSupply.length, 25);
  assert.equal(sets.Wildwood.length, 20);
  assert.equal(sets["Moonlit Bazaar"].length, 20);
  assert.equal(kingdom.length, 140);
  assert.equal(new Set(kingdom).size, kingdom.length);
  assert.equal(new Set(Object.values(cards).map((c) => c.art)).size, 149);
  for (const c of Object.values(cards))
    assert.ok(existsSync("public/art/" + c.art + ".webp"));
  for (const list of Object.values(presets)) {
    assert.equal(new Set(list).size, 10);
    assert.ok(list.every((n) => kingdom.includes(n)));
  }
});
test("setup, private hands, stale commands and buying", () => {
  const g = fixture();
  assert.equal(g.supply.Province, 8);
  assert.equal(g.supply.Copper, 46);
  assert.equal(g.supply.Curse, 10);
  assert.equal(g.current.hand.length, 5);
  assert.equal(score(g.current), 3);
  assert.equal(g.view(1).prompt, null);
  assert.equal(g.view(1).players[0].hand, 5);
  assert.equal(g.view(1).players[0].vp, null);
  assert.equal(g.move(1, g.revision, "Play treasures"), false);
  assert.equal(g.move(0, g.revision, "Province"), false);
  const previous = g.revision;
  move(g, "Play treasures");
  assert.equal(g.move(0, previous, "Estate"), false);
  move(g, "Estate");
  assert.equal(g.players[0].turns, 1);
  assert.equal(g.view(0).canUndo, false);
  assert.equal(g.turn, 1);
  assert.equal(score(g.players[0]), 4);
});
test("Moat blocks a Witch, even after Diplomat draws it", () => {
  const g = fixture(),
    q = g.players[1];
  q.hand = ["Diplomat", "Estate", "Copper", "Silver", "Copper"];
  q.deck = ["Moat", "Gold"];
  const effect = g.play("Witch");
  assert.equal(promptValue(effect.next())?.seat, 1);
  effect.next("Reveal Diplomat");
  effect.next("Estate");
  effect.next("Copper");
  assert.equal(promptValue(effect.next("Copper"))?.kind, "reaction");
  assert.equal(effect.next("Reveal Moat").done, true);
  assert.equal(g.supply.Curse, 10);
  assert.ok(q.hand.includes("Moat"));
});
test("Throne Room on Mining Village grants both plays but only one trash", () => {
  const g = fixture(),
    p = g.current;
  p.hand = ["Mining Village"];
  const effect = g.play("Throne Room");
  assert.equal(promptValue(effect.next())?.kind, "double");
  assert.equal(promptValue(effect.next("Mining Village"))?.kind, "village");
  assert.ok(effect.next("Trash").done);
  assert.equal(g.coins, 2);
  assert.equal(g.actions, 5);
  assert.deepEqual(g.trash, ["Mining Village"]);
  assert.equal(p.hand.length, 2);
});
test("Bridge changes Upgrade costs and Ironworks pays both bonuses", () => {
  const g = new Game(["A", "B"], presets["Nobles’ Ball"], 0);
  g.current.hand = ["Copper"];
  g.play("Bridge").next();
  const effect = g.play("Upgrade");
  effect.next();
  const choices = promptValue(effect.next("Copper"))?.options;
  assert.ok(choices?.includes("Estate"));
  effect.next("Estate");
  const iron = g.play("Ironworks"),
    before = g.current.hand.length;
  iron.next();
  iron.next("Mill");
  assert.equal(g.current.hand.length, before + 1);
  assert.equal(g.actions, 3);
});
test("required discard prompts count down only cards the player can discard", () => {
  const g = fixture();
  const defender = g.players[1];
  defender.hand = ["Estate", "Estate", "Copper", "Copper", "Silver"];
  const attack = g.play("Militia");
  const first = promptValue(attack.next());
  assert.equal(first?.seat, 1);
  assert.equal(first?.title, "Discard 2 cards");
  assert.ok(!first?.options.includes("Done"));
  assert.equal(promptValue(attack.next("Estate"))?.title, "Discard 1 card");
  assert.ok(attack.next("Estate").done);
  assert.equal(defender.hand.length, 3);

  g.current.hand = ["Copper"];
  g.supply.Estate = g.supply.Curse = 0;
  g.current.deck = [];
  const poacher = g.play("Poacher");
  assert.equal(promptValue(poacher.next())?.title, "Discard 1 card");
});
test("Masquerade collects choices before distributing cards", () => {
  const g = fixture();
  g.current.hand = ["Estate"];
  g.players[1].hand = ["Silver"];
  const effect = g.play("Masquerade");
  effect.next();
  const choice = promptValue(effect.next("Estate"));
  assert.deepEqual(choice?.options, ["Silver"]);
  effect.next("Silver");
  effect.next("Done");
  assert.ok(g.current.hand.includes("Silver"));
  assert.deepEqual(g.players[1].hand, ["Estate"]);
});
test("empty Province, three empty piles, fewer turns, and shared wins", () => {
  for (const same of [true, false]) {
    const g = fixture();
    if (same) {
      g.players[1].turns = 1;
      g.supply.Province = 0;
    } else {
      g.supply.Gold = g.supply.Silver = g.supply.Curse = 0;
    }
    move(g, "End turn");
    assert.deepEqual(g.winners, same ? [0, 1] : [1]);
  }
});
test("victory points include all zones, Gardens, Duke, hybrid cards and curses", () => {
  const p = fixture().current;
  Object.assign(p, {
    hand: ["Gardens", "Duke", "Duchy"],
    deck: ["Duchy", "Mill", "Curse"],
    played: ["Harem"],
    discard: ["Nobles", "Gold", "Copper"],
  });
  assert.equal(score(p), 13);
});
test("inspected cards still score until trashed, including during reordering", () => {
  for (const trash of [false, true]) {
    const g = fixture();
    const p = g.players[1];
    p.hand = ["Sentry"];
    p.deck = ["Copper", "Province", "Estate"];
    move(g, "End turn");
    move(g, "Sentry");
    assert.equal(g.view(1).players[1].vp, 7);
    assert.equal(g.view(0).players[1].vp, null);
    assert.equal(g.view(0).prompt, null);
    move(g, trash ? "Trash" : "Keep");
    assert.equal(g.view(1).players[1].vp, trash ? 1 : 7);
    move(g, "Keep");
    if (!trash) {
      assert.equal(g.prompt?.kind, "order");
      assert.equal(g.view(1).players[1].vp, 7);
      move(g, "Estate");
    }
    assert.deepEqual(p.deck, trash ? ["Estate"] : ["Estate", "Province"]);
    assert.equal(score(p), trash ? 1 : 7);
  }
});
test("Library keeps set-aside cards owned but out of the draw pile", () => {
  const g = fixture();
  const p = g.players[1];
  p.hand = ["Library"];
  p.deck = ["Mill", "Nobles"];
  move(g, "End turn");
  move(g, "Library");
  move(g, "Set aside");
  assert.equal(g.prompt?.context, "Nobles");
  assert.equal(score(p), 3);
  assert.deepEqual(p.discard, []);
  move(g, "Keep");
  assert.deepEqual(p.hand, ["Nobles"]);
  assert.deepEqual(p.discard, ["Mill"]);
  assert.deepEqual(p.aside, []);
  assert.equal(score(p), 3);
});
test("Bandit changes the defender's VP only after they choose a Treasure to trash", () => {
  const g = fixture();
  g.players[1].hand = ["Bandit"];
  move(g, "End turn");
  const defender = g.players[0];
  defender.deck = ["Harem", "Strongbox"];
  const before = score(defender);
  move(g, "Bandit");
  assert.equal(g.view(0).players[0].vp, before);
  move(g, "Strongbox");
  assert.equal(score(defender), before - 1);
  assert.equal(defender.discard.at(-1), "Harem");
  assert.deepEqual(defender.aside, []);
});
test("AI plays full games across presets and mixed Kingdoms without losing cards", () => {
  let seed = 127;
  const random = Math.random;
  Math.random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    for (let i = 0; i < 36; i++) {
      const g = new Game(
        ["A", "B", "C", "D"].slice(0, 2 + (i % 3)),
        Object.values(presets)[i] ?? shuffle([...kingdom]).slice(0, 10),
      );
      const inventory = () =>
        [
          ...g.trash,
          ...g.players.flatMap(owned),
          ...Object.entries(g.supply).flatMap(([c, n]) => Array(n).fill(c)),
        ].sort();
      const before = inventory();
      while (g.prompt && g.revision < 3000) {
        assert.ok(g.move(g.prompt.seat, g.revision, botMove(g), true));
        assert.deepEqual(inventory(), before, g.prompt?.source);
      }
      assert.ok(g.winners.length > 0);
      assert.ok(g.players.every((p) => !p.aside.length));
    }
  } finally {
    Math.random = random;
  }
});
test("a bot purchase is recapped even when control returns to that bot immediately", () => {
  const g = fixture();
  g.supply.Copper = g.supply.Curse = 0;
  g.players[1].hand = ["Estate"];
  assert.ok(g.move(0, g.revision, "Estate", true));
  assert.equal(g.turn, 0);
  assert.equal(g.recaps[0].turn, 1);
  assert.deepEqual(g.recaps[0].bought, ["Estate"]);
});

test("a player with no actions or affordable piles passes automatically", () => {
  const g = fixture();
  g.supply.Copper = g.supply.Curse = 0;
  g.players[1].hand = ["Estate"];
  move(g, "End turn");
  assert.equal(g.players[1].turns, 1);
  assert.equal(g.prompt?.seat, 0);
  assert.equal(g.view(0).canUndo, false);
});
