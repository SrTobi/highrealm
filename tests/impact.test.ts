import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, score } from "../src/game.ts";
import { botMove } from "../src/bot.ts";
import { presets } from "../src/cards.ts";
import { pivotal } from "../src/impact.ts";
import { seeded } from "../scripts/train.ts";

function near(x: number, y: number) {
  assert.ok(Math.abs(x - y) < 1e-8, x + " ≠ " + y);
}
function deal(
  hand: string[],
  deck: string[] = [],
  preset = "First Settlement",
) {
  const game = new Game(["Ada", "Ben"], presets[preset], 1, seeded(71));
  const p = game.players[0];
  p.hand = hand;
  p.deck = deck;
  function move(choice: string) {
    assert.ok(game.prompt);
    assert.ok(
      game.move(game.prompt.seat, game.revision, choice),
      choice + " at " + game.prompt?.title,
    );
  }
  move("End turn");
  game.supply.Province = 1;
  const report = (i = 0) => game.view(i).reports![i];
  const card = (n: string, i = 0) => report(i).stats.find((s) => s.name === n)!;
  return { game, p, move, report, card };
}

test("pivotal credit respects symmetry, irrelevant coins and high-volume hands", () => {
  const shares = pivotal([3, 3, 2, 1], 8);
  for (const n of shares.slice(0, 3)) near(n, 1 / 3);
  assert.equal(shares[3], 0);
  assert.deepEqual(pivotal([3, 1, 1], 3), [1, 0, 0]);
  assert.deepEqual(pivotal([1], 2), [0]);
  const large = Array(40).fill(1);
  const first = pivotal(large, 7);
  assert.deepEqual(first, pivotal(large, 7));
  near(
    first.reduce((a, b) => a + b),
    1,
  );
});

test("Village enables Smithy and draws Gold, credit only follows played draws", () => {
  const { game, move, card, report } = deal(
    ["Village", "Smithy"],
    ["Gold", "Silver", "Copper", "Gold"],
  );
  move("Village");
  move("Smithy");
  assert.equal(game.view(1).reports, undefined);
  assert.ok(!JSON.stringify(game.view(1)).includes("drawsPlayed"));
  move("Play treasures");
  move("Province");
  const village = card("Village"),
    smithy = card("Smithy");
  assert.equal(village.actions, 2);
  assert.equal(village.actionsUsed, 1);
  assert.equal(village.drawsPlayed, 1);
  assert.equal(smithy.drawn, 3);
  assert.equal(smithy.drawsPlayed, 3);
  assert.equal(card("Copper").credit, 0);
  assert.equal(village.provinces, 1);
  assert.ok(village.credit > 0 && smithy.credit > 0 && village.indirect > 0);
  near(report().totals.attributed, 6);
  near(report().totals.wasted, 1);
  assert.equal(card("Province").direct, 6);
  assert.equal(card("Province").credit, 0);
  assert.deepEqual(game.view(0).reports, game.view(1).reports);
});

test("a Gold gained by Bandit passes credit back across turns", () => {
  const { game, move, card, report } = deal(
    ["Bandit"],
    ["Estate", "Estate", "Estate", "Estate", "Estate"],
    "Wild Gardens",
  );
  move("Bandit");
  move("End turn");
  const p = game.players[0];
  assert.ok(p.discard.includes("Gold"));
  p.hand = ["Gold", "Silver", "Silver", "Copper"];
  p.discard.splice(p.discard.indexOf("Gold"), 1);
  move("End turn");
  move("Province");
  assert.equal(card("Bandit").gains, 1);
  assert.equal(card("Gold").copies, 1);
  near(card("Bandit").via.Province, 0.45);
  near(card("Gold").efficiency, 1.05 / 6);
  assert.equal(report().best.number, 2);
  near(report().totals.attributed, 6);
});

test("undo removes temporary income and purchases, including extra Buy and discount credit", () => {
  const { game, move, card, report } = deal(
    ["Bridge", "Gold", "Gold", "Silver"],
    ["Estate", "Estate", "Estate"],
  );
  move("Bridge");
  move("Estate");
  move("Undo");
  move("Undo");
  move("Bridge");
  move("Province");
  move("Estate");
  assert.equal(card("Bridge").played, 1);
  assert.equal(card("Bridge").saved, 2);
  assert.equal(card("Bridge").buysUsed, 1);
  assert.equal(card("Estate").bought, 1);
  assert.equal(card("Estate").paid, 1);
  near(report().totals.attributed, 7);
  assert.equal(report().totals.spent, 8);
  assert.equal(game.winners[0], 0);
});

test("banked coins are credited to the deposit once and withdrawals do not inflate earnings", () => {
  const { game, move, report, card } = deal(
    ["Royal Vault"],
    ["Gold", "Silver", "Estate", "Estate", "Estate"],
    "Lantern Street",
  );
  move("Royal Vault");
  move("End turn");
  move("End turn");
  move("Province");
  assert.equal(report().totals.withdrawn, 3);
  assert.equal(card("Royal Vault").banked, 3);
  near(card("Royal Vault").credit, 2);
  assert.equal(report().totals.wasted, 0);
  assert.equal(report().totals.power, 11);
  assert.equal(game.players[0].bank, 0);
});

test("returns, doubling and VP tokens survive cleanup and are separate from direct points", () => {
  const { move, card, report } = deal(
    ["Throne Room", "Spice Cog"],
    ["Crescent Bay", "Jade Cup", "Copper", "Estate", "Estate"],
  );
  move("Throne Room");
  move("Spice Cog");
  move("End turn");
  move("End turn");
  move("Crescent Bay");
  move("Province");
  move("End turn");
  assert.equal(card("Spice Cog").played, 2);
  assert.equal(card("Spice Cog").coins, 8);
  assert.ok(card("Throne Room").credit > 0);
  assert.equal(card("Jade Cup").tokens, 1);
  assert.equal(card("Crescent Bay").direct, 2);
  near(report().totals.attributed, 7);
});

test("blocked attacks, Curses and thinning are counted for the right players", () => {
  const { game, move, card } = deal(
    ["Village", "Village", "Witch", "Witch", "Chapel", "Estate", "Copper"],
    ["Curse"],
  );
  game.players[1].hand = ["Moat"];
  move("Village");
  move("Village");
  move("Witch");
  move("Reveal Moat");
  move("Witch");
  move("Pass");
  move("Chapel");
  move("Estate");
  move("Copper");
  move("Curse");
  game.supply.Province = 0;
  move("End turn");
  assert.equal(card("Witch").curses, 1);
  assert.equal(card("Moat", 1).blocks, 1);
  assert.equal(card("Curse", 1).direct, -1);
  assert.equal(card("Chapel").junk, 3);
  assert.equal(card("Chapel").trashed, 3);
});

test("reports across every preset conserve score, buying power and measured uses without changing outcomes", () => {
  for (const [index, set] of Object.values(presets).entries()) {
    const names = ["A", "B", "C"];
    const g = new Game(names, set, 0, seeded(828 + index));
    const baseline = new Game(names, set, 0, seeded(828 + index), false);
    while (g.prompt) {
      const value = botMove(g);
      assert.ok(
        g.revision < 2000 && g.move(g.prompt.seat, g.revision, value, true),
      );
      assert.ok(
        baseline.move(baseline.prompt!.seat, baseline.revision, value, true),
      );
    }
    assert.deepEqual(g.winners, baseline.winners);
    assert.deepEqual(g.players, baseline.players);
    assert.equal(baseline.view(0).reports, undefined);
    for (const [seat, report] of g.view(0).reports!.entries()) {
      const p = g.players[seat];
      const { stats, totals } = report;
      near(
        stats.reduce((n, s) => n + s.direct + s.tokens, 0),
        score(p),
      );
      near(
        stats.reduce((n, s) => n + s.credit, 0),
        totals.attributed,
      );
      near(
        stats.reduce((n, s) => n + s.paid, 0),
        totals.spent,
      );
      near(
        stats.reduce((n, s) => n + s.banked, 0),
        totals.withdrawn + p.bank,
      );
      assert.ok(
        totals.attributed <=
          stats.reduce((n, s) => n + Math.max(0, s.direct) + s.tokens, 0) +
            1e-8,
      );
      for (const s of stats) {
        assert.ok(
          s.actionsUsed <= s.actions &&
            s.buysUsed <= s.buys &&
            s.drawsPlayed <= s.drawn,
        );
        near(
          Object.values(s.via).reduce((a, b) => a + b, 0),
          s.credit,
        );
      }
    }
  }
});
