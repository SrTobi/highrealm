import { test } from "node:test";
import assert from "node:assert/strict";
import { presets } from "../src/cards.ts";
import { LocalTable, type Room } from "../src/local.ts";

test("Pages solo play hands control back after AI turns and cancels pending turns on leave", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const table = new LocalTable();
  const updates: (Room | undefined)[] = [];
  table.update = (state) => updates.push(state);
  table.start("Ada", 7, {
    create: true,
    bots: 3,
    set: presets["First Settlement"],
  });
  const latest = () => updates.at(-1)?.game;
  const waitForBuy = () => {
    for (let i = 0; i < 30 && !latest()?.prompt; i++) t.mock.timers.tick(1000);
    const game = latest();
    assert.equal(game?.prompt?.kind, "buy");
    assert.ok(game);
    return game;
  };
  const initial = waitForBuy();
  const before = initial.recaps.length;
  table.command("move", "Estate", initial.revision);
  assert.ok(latest()?.canUndo);
  table.command("move", "Undo", latest()!.revision);
  assert.deepEqual(latest()?.hand, initial.hand);
  table.command("move", "Estate", latest()!.revision);
  table.command("move", "End turn", latest()!.revision);
  const next = waitForBuy();
  assert.equal(next.recaps.length, before + 3);
  assert.equal(initial.recaps.length, before);
  assert.equal(next.players[0].turns, 1);
  table.command("move", "Estate", next.revision);
  table.command("move", "End turn", latest()!.revision);
  assert.equal(latest()?.prompt, null);
  table.command("leave");
  const count = updates.length;
  t.mock.timers.tick(60000);
  assert.equal(updates.length, count);
  assert.equal(updates.at(-1), undefined);
});
