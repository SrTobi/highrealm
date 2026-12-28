import test from "node:test";
import assert from "node:assert/strict";
import { handGap, handRows } from "../src/hand.ts";

const opening = ["Copper", "Copper", "Copper", "Estate", "Estate"];

test("full-size cards stay separate when there is space, with a clear overlap just below the threshold", () => {
  const full = 5 * 100 + 4 * handGap;
  const [wide] = handRows(opening, full, 100);
  assert.ok(wide.cards.every((c) => c.width === 100));
  const [narrow] = handRows(opening, full - 1, 100);
  assert.equal(narrow.face, 100);
  assert.ok(narrow.cards[0].width <= 70);
  assert.equal(narrow.cards[2].width, 100);
  assert.equal(narrow.cards[4].width, 100);
});

test("phone hands leave separate targets and a full face for each group", () => {
  for (const width of [224, 278, 293, 425]) {
    const rows = handRows(opening, width, 120);
    assert.equal(rows.length, 1);
    const [{ cards, face }] = rows;
    assert.ok(cards[0].width >= 24 && cards[0].width < face);
    assert.deepEqual(
      cards.map((c) => c.width),
      [cards[0].width, cards[0].width, face, cards[0].width, face],
    );
  }
});

test("large hands wrap without splitting small groups, losing copies or overlapping different cards", () => {
  const names = ["Village", "Gold", "Copper", "Copper", "Estate"];
  assert.deepEqual(
    handRows(names, 293, 125).map((r) => r.cards.map((c) => c.name)),
    [
      ["Village", "Gold"],
      ["Copper", "Copper", "Estate"],
    ],
  );
  const large = [...names, ...Array(14).fill("Curse")];
  for (let width = 220; width <= 1200; width += 7) {
    const rows = handRows(large, width, 120);
    assert.deepEqual(
      rows.flatMap((r) => r.cards.map((c) => c.name)),
      large,
    );
    for (const { cards, face } of rows) {
      let used = 0;
      cards.forEach((card, i) => {
        const next = cards[i + 1];
        if (card.width < face) {
          assert.equal(next?.name, card.name);
          assert.ok(card.width >= 24);
        } else if (next) used += handGap;
        used += card.width;
      });
      assert.ok(used <= width);
    }
  }
});
