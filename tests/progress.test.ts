import { test } from "node:test";
import assert from "node:assert/strict";
import type { ImpactReport } from "../src/impact.ts";
import { Game, owned, score, type RoundSnapshot } from "../src/game.ts";
import { cards, is, presets } from "../src/cards.ts";
import { botMove } from "../src/bot.ts";
import { seeded } from "../scripts/train.ts";

function move(g: Game, choice: string) {
  assert.ok(g.prompt);
  assert.ok(
    g.move(g.prompt.seat, g.revision, choice),
    choice + " at " + g.prompt?.title,
  );
}

test("the starting player defines round boundaries and the closing attack reaches every final score", () => {
  const g = new Game(["A", "B", "C"], presets["Wild Gardens"], 2, seeded(71));
  for (let turn = 0; turn < 3; turn++) move(g, "End turn");
  assert.equal(g.turn, 2);
  assert.equal(g.view(0).rounds, undefined);
  assert.equal(g.view(2).reports, undefined);
  // A acts second and ends the match. C already played and B will miss the turn.
  g.players[0].hand = ["Witch", "Gold", "Gold", "Silver"];
  g.supply.Province = 1;
  move(g, "End turn");
  move(g, "Witch");
  move(g, "Province");
  const { rounds, reports, firstSeat } = g.view(0);
  assert.equal(firstSeat, 2);
  assert.ok(rounds && reports);
  assert.equal(rounds.length, 3);
  assert.deepEqual(rounds[0][0], {
    vp: 3,
    tokens: 0,
    deck: 10,
    actions: 0,
    treasures: 7,
    victories: 3,
    curses: 0,
    treasureValue: 7,
    bank: 0,
    drawn: 0,
    trashed: 0,
    gained: 0,
  });
  assert.equal(rounds[1][2].vp, 3);
  assert.equal(rounds[2][2].vp, 2);
  assert.equal(rounds[2][1].curses, 1);
  assert.equal(rounds[2][1].gained, 1);
  assert.equal(rounds[2][0].drawn, 2);
  assert.equal(rounds[2][0].actions, 1);
  assert.deepEqual(
    reports.map((r) => r.turns.length),
    [2, 1, 2],
  );
  assert.deepEqual(reports[0].turns[1].bought, ["Province"]);
  assert.deepEqual(g.view(1).rounds, rounds);
});

test("multi-type cards count in each category, variable scores reflect the bank in that round and undo leaves no purchases", () => {
  const g = new Game(["A", "B"], presets["Lantern Street"], 1, seeded(32));
  const p = g.players[0];
  p.hand = ["Royal Vault", "Harem", "Mill", "Moon Palace"];
  p.deck = Array(12).fill("Copper");
  move(g, "End turn");
  move(g, "Royal Vault");
  move(g, "Silver");
  move(g, "Undo");
  move(g, "End turn");
  move(g, "End turn");
  g.supply.Province = 1;
  move(g, "Province");
  const { rounds, reports } = g.view(1);
  assert.ok(rounds && reports);
  const a = rounds[1][0],
    b = rounds[2][0];
  assert.equal(a.deck, 16);
  assert.equal(a.actions, 2);
  assert.equal(a.treasures, 13);
  assert.equal(a.treasureValue, 14);
  assert.equal(a.victories, 3);
  assert.equal(a.vp, 7);
  assert.equal(a.bank, 3);
  assert.equal(a.gained, 0);
  assert.equal(b.bank, 0);
  assert.equal(b.vp, 12);
  assert.equal(b.gained, 1);
  assert.deepEqual(
    reports[0].turns.map((t) => [t.power, t.spent, t.unspent, t.bought]),
    [
      [5, 0, 2, []],
      [8, 8, 0, ["Province"]],
    ],
  );
});

test("charts reconcile with match totals and final collections across presets", () => {
  for (const [index, set] of Object.values(presets).entries()) {
    const g = new Game(
      ["A", "B", "C", "D"].slice(0, 2 + (index % 3)),
      set,
      1,
      seeded(1926 + index),
    );
    while (g.prompt)
      assert.ok(
        g.revision < 2000 &&
          g.move(g.prompt.seat, g.revision, botMove(g), true),
      );
    const { rounds, reports } = g.view(0);
    assert.ok(rounds && reports);
    assert.equal(rounds.length, 1 + Math.max(...g.players.map((p) => p.turns)));
    for (const [i, p] of g.players.entries()) {
      const final: RoundSnapshot = rounds.at(-1)![i],
        list = owned(p);
      const report: ImpactReport = reports[i];
      const turns: ImpactReport["turns"] = report.turns;
      const { stats, totals } = report;
      assert.equal(final.vp, score(p));
      assert.equal(final.deck, list.length);
      assert.equal(final.actions, list.filter((n) => is(n, "Action")).length);
      assert.equal(
        final.treasureValue,
        list.reduce((v, n) => v + (is(n, "Treasure") ? cards[n].coins : 0), 0),
      );
      assert.equal(turns.length, p.turns);
      assert.equal(
        turns.reduce((n, t) => n + t.power, 0),
        totals.power,
      );
      assert.equal(
        turns.reduce((n, t) => n + t.spent, 0),
        totals.spent,
      );
      assert.equal(
        turns.reduce((n, t) => n + t.unspent, 0),
        totals.wasted,
      );
      assert.equal(
        turns.reduce((n, t) => n + t.discounts, 0),
        stats.reduce((n, s) => n + s.saved, 0),
      );
      assert.equal(
        turns.reduce((n, t) => n + t.actionsPlayed, 0),
        stats
          .filter((s) => is(s.name, "Action"))
          .reduce((n, s) => n + s.played, 0),
      );
      assert.equal(
        rounds.reduce((n, r) => n + r[i].drawn, 0),
        stats.reduce((n, s) => n + s.drawn, 0),
      );
      assert.equal(
        rounds.reduce((n, r) => n + r[i].trashed, 0),
        stats.reduce((n, s) => n + s.trashed, 0),
      );
    }
  }
});
