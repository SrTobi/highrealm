import { test } from "node:test";
import assert from "node:assert/strict";
import { presets } from "../src/cards.ts";
import { LocalTable, type Room } from "../src/local.ts";

test("Pages returns all three AI turns in a single update without advancing timers", (t) => {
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
  const currentBuy = () => {
    const game = latest();
    assert.equal(game?.prompt?.kind, "buy");
    assert.ok(game);
    return game;
  };
  const initial = currentBuy();
  const styles = () =>
    updates
      .at(-1)
      ?.players.slice(1)
      .map((p) => p.personality) ?? [];
  const opponents = styles();
  assert.ok(opponents.every(Boolean));
  assert.equal(new Set(opponents).size, 3);
  const before = initial.recaps.length;
  table.command("move", "Play Copper", initial.revision);
  assert.ok(latest()?.canUndo);
  table.command("move", "Undo", latest()!.revision);
  assert.deepEqual(latest()?.hand, initial.hand);
  const prior = updates.length;
  table.command("move", "Estate", latest()!.revision);
  assert.equal(updates.length, prior + 1);
  assert.equal(latest()?.canUndo, false);
  const next = currentBuy();
  assert.deepEqual(styles(), opponents);
  assert.equal(next.recaps.length, before + 3);
  assert.equal(initial.recaps.length, before);
  assert.equal(next.players[0].turns, 1);
  table.command("move", "Estate", next.revision);
  assert.equal(latest()?.prompt?.seat, 0);
  table.command("leave");
  const count = updates.length;
  t.mock.timers.tick(60000);
  assert.equal(updates.length, count);
  assert.equal(updates.at(-1), undefined);
});
