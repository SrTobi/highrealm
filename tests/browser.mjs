import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const url = process.env.TABLE_URL ?? "http://127.0.0.1:4317";
const errors = [];
async function page(width, height) {
  const tab = await browser.newPage({ viewport: { width, height } });
  tab.on("pageerror", (error) => errors.push(String(error)));
  tab.setDefaultTimeout(5000);
  await tab.goto(url);
  return tab;
}
try {
  const host = await page(1280, 720),
    phone = await page(375, 812);
  for (const p of [host, phone]) {
    assert.equal(await p.title(), "Highrealm");
    assert.equal(await p.locator("h1").textContent(), "Highrealm");
    await p.getByText("Card Library", { exact: true }).click();
    assert.equal(await p.locator("dialog .tile").count(), 149);
    await p.evaluate(() => document.fonts.ready);
    const overflow = await p.locator(".catalog .tile").evaluateAll((tiles) =>
      tiles
        .filter((tile) => {
          const paper = tile.querySelector(".paper").getBoundingClientRect();
          const rules = tile
            .querySelector(".card-rules")
            .getBoundingClientRect();
          return (
            rules.top < paper.top ||
            rules.bottom > paper.bottom ||
            rules.left < paper.left ||
            rules.right > paper.right
          );
        })
        .map((tile) => tile.getAttribute("aria-label")),
    );
    assert.deepEqual(overflow, []);
    const set = p.getByLabel("Card set", { exact: true });
    for (const [name, n] of [
      ["Tides of Fortune", 25],
      ["Golden Age", 25],
      ["Wildwood", 20],
      ["Moonlit Bazaar", 20],
    ]) {
      await set.selectOption(name);
      assert.equal(await p.locator(".catalog .tile").count(), n);
      await p.locator(".catalog .tile").first().click();
      assert.equal(await p.locator("dialog.inspection h2").textContent(), name);
      await p.keyboard.press("Escape");
    }
    await set.selectOption("Veiled Court");
    assert.equal(await p.locator(".catalog .tile").count(), 26);
    await p.locator('.catalog [aria-label="Baron"]').click();
    assert.equal(
      await p.locator("dialog.inspection h2").textContent(),
      "Veiled Court",
    );
    await p.keyboard.press("Escape");
    await set.selectOption("Highrealm");
    assert.equal(await p.locator(".catalog .tile").count(), 33);
    await p.locator('.catalog [aria-label="Market"]').click();
    assert.equal(
      await p.locator("dialog.inspection h2").textContent(),
      "Highrealm",
    );
    await p.locator("dialog .info").waitFor();
    assert.deepEqual(await p.locator(".info .bonus").allTextContents(), [
      "+1 Card",
      "+1 Action",
      "+1 Buy",
      "+1 Coin",
    ]);
    const lines = await p
      .locator(".info .bonus")
      .evaluateAll((bonuses) =>
        bonuses.map((b) => b.getBoundingClientRect().top),
      );
    assert.equal(new Set(lines).size, 4);
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await p.locator(".profile").click();
    await p.locator("[name=player]").fill(p === host ? "Ada" : "Ben");
    await p.getByText("Save profile").click();
  }
  await host.getByText("Create Room", { exact: true }).click();
  const menu = host.getByLabel("Kingdom", { exact: true });
  await menu.selectOption("Random mix");
  for (const name of [
    "Highrealm",
    "Veiled Court",
    "Golden Age",
    "Wildwood",
    "Moonlit Bazaar",
  ])
    await host.getByRole("button", { name, exact: true }).click();
  assert.equal(
    await host.locator('.shelf [data-set="Tides of Fortune"]').count(),
    10,
  );
  for (const [preset, pack] of [
    ["The Stag Trail", "Wildwood"],
    ["Lantern Street", "Moonlit Bazaar"],
  ]) {
    await menu.selectOption(preset);
    assert.equal(
      await host.locator('.shelf [data-set="' + pack + '"]').count(),
      10,
    );
  }
  await menu.selectOption("Random Golden Age");
  assert.equal(
    await host.locator('.shelf [data-set="Golden Age"]').count(),
    10,
  );
  await host
    .getByLabel("Kingdom", { exact: true })
    .selectOption("Guild Quarter");
  await host.locator("dialog .primary").click();
  const code = await host.locator(".invite strong").textContent();
  await phone.goto(url + "/?room=" + code);
  await phone.locator("dialog .primary").click();
  await host.locator(".seat").nth(1).waitFor();
  await host.getByText("Start Game").click();
  for (const p of [host, phone]) {
    await p.locator(".board").waitFor();
    assert.equal(await p.locator(".hand .tile").count(), 5);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  // The starting hand fits on both screens. Every exposed strip has its own hit target.
  for (const p of [host, phone]) {
    const hand = p.locator(".hand");
    assert.equal(await hand.locator(".hand-row").count(), 1);
    assert.equal((await hand.locator(".overlapped").count()) > 0, p === phone);
    await hand.scrollIntoViewIfNeeded();
    assert.ok(
      await hand.evaluate(
        (h) =>
          h.scrollWidth <= h.clientWidth &&
          [...h.querySelectorAll(".tile")].every((tile) => {
            const box = tile.getBoundingClientRect();
            return (
              box.width >= 24 &&
              document
                .elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
                ?.closest("button") === tile
            );
          }),
      ),
    );
  }
  // Fill the sidebar without waiting for a long match. Its grid row must
  // remain the same size and the old entries must be reachable by scrolling.
  const logSize = await host.locator("aside .log").evaluate((log) => {
    const table = log.closest(".table");
    const before = table.offsetHeight;
    const entries = Array.from({ length: 120 }, () =>
      log.firstElementChild.cloneNode(true),
    );
    log.append(...entries);
    const after = table.offsetHeight;
    log.scrollTop = log.scrollHeight;
    const scrolled = log.scrollTop;
    entries.forEach((entry) => entry.remove());
    log.scrollTop = 0;
    return { before, after, scrolled };
  });
  assert.equal(logSize.before, logSize.after);
  assert.ok(logSize.scrolled > 0);
  await phone.getByLabel("Next Kingdom cards").click();
  await phone.waitForFunction(
    () => document.querySelector(".kingdom .shelf").scrollLeft > 0,
  );
  const border = (tile) =>
    tile.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.boxShadow, style.outlineStyle];
    });
  const neutral = await border(host.locator(".basics [aria-label=Province]"));
  const merchant = host.locator('.kingdom [aria-label="Merchant"]');
  await merchant.hover();
  await host.locator(".hover-card").waitFor();
  if (!(await merchant.evaluate((el) => el.classList.contains("active"))))
    assert.deepEqual(await border(merchant), neutral);
  await host.mouse.move(0, 0);
  await phone.reload();
  await phone.locator(".board").waitFor();
  const active = (await host.locator('[data-choice="buy"]').count())
    ? host
    : phone;
  const other = active === host ? phone : host;
  assert.equal(
    await active.getByText("Play treasures", { exact: true }).count(),
    0,
  );
  assert.equal(
    await active.locator(".basics [aria-label=Province].active").count(),
    0,
  );
  assert.equal(
    await active
      .locator(".basics [aria-label=Copper].active:not(.from-hand)")
      .count(),
    1,
  );
  assert.equal(
    await active.locator(".kingdom [aria-label=Cellar].from-hand").count(),
    1,
  );
  const estate = active.locator(".basics [aria-label=Estate]");
  const gold = await border(active.locator(".basics [aria-label=Copper]"));
  assert.notDeepEqual(gold, neutral);
  assert.equal((await border(estate))[1], "dashed");
  await active.getByLabel("Inspect cards").click();
  await estate.hover();
  assert.deepEqual(await border(estate), neutral);
  await active.locator('.hand [aria-label="Copper"]').first().click();
  await active.locator("dialog.inspection").waitFor();
  await active.keyboard.press("Escape");
  await active.emulateMedia({ reducedMotion: "no-preference" });
  await active.evaluate(() => {
    window.flights = [];
    new MutationObserver((list) => {
      for (const row of list)
        for (const card of row.addedNodes)
          window.flights.push(card.querySelector(".card-name").textContent);
    }).observe(document.querySelector(".flight-layer"), { childList: true });
  });
  const undo = active.getByRole("button", { name: "Undo", exact: true });
  assert.ok(await undo.isDisabled());
  await active.locator('.hand [aria-label="Copper"]').first().click();
  await active.locator(".played").filter({ hasText: "Copper" }).waitFor();
  // Wait until both clients see the play before comparing their own piles.
  await other
    .locator("aside .log > div")
    .filter({ hasText: "played Copper" })
    .first()
    .waitFor({ state: "attached" });
  assert.equal(
    await active
      .locator(".card-piles .pile")
      .first()
      .getAttribute("aria-label"),
    "In play · 1, Copper",
  );
  assert.equal(
    await other.locator(".card-piles .pile").first().getAttribute("aria-label"),
    "In play · 0",
  );
  assert.doesNotMatch(await other.locator(".played").innerText(), /Copper/);
  assert.equal(await active.locator(".hand .tile").count(), 4);
  await active.locator(".hand [aria-label=Copper]").first().click();
  await active.locator(".hand .tile").nth(3).waitFor({ state: "detached" });
  assert.deepEqual(await border(estate), gold);
  await undo.click();
  await active.locator(".hand .tile").nth(3).waitFor();
  assert.equal((await border(estate))[1], "dashed");
  await undo.click();
  await active.locator(".hand .tile").nth(4).waitFor();
  assert.ok(await undo.isDisabled());
  await active.locator(".kingdom [aria-label=Cellar].active").click();
  await other.locator('[data-choice="buy"]').waitFor();
  await host
    .locator("aside .log > div")
    .filter({ hasText: "bought Cellar" })
    .locator("img.card-thumb")
    .waitFor();
  // The two clients can receive the turn change in either order.
  await undo.waitFor({ state: "detached" });
  assert.equal(
    await active.locator(".card-piles .pile b").last().innerText(),
    "6",
  );
  assert.equal(
    await other.locator(".card-piles .pile b").last().innerText(),
    "0",
  );
  // The other player can review cleanup without seeing the newly drawn hand.
  await other.locator(".turnline").getByText("2 players").click();
  const recent = other.locator("dialog .recent-discards");
  await recent.locator("img").first().waitFor();
  assert.match(await recent.innerText(), /discarded .*\(Cleanup\)/);
  await other.keyboard.press("Escape");
  // The purchased pile may still be under the pointer while the opponent plays.
  assert.deepEqual(
    await border(active.locator(".kingdom [aria-label=Cellar]")),
    neutral,
  );
  assert.equal(await active.locator("dialog[open]").count(), 0);
  assert.ok(
    await other.getByRole("button", { name: "Undo", exact: true }).isDisabled(),
  );
  await active.waitForFunction(
    () =>
      window.flights.includes("Copper") && window.flights.includes("Cellar"),
  );
  await active.locator(".flying-card").first().waitFor({ state: "detached" });
  await active.emulateMedia({ reducedMotion: "reduce" });
  await active.evaluate(() => (window.flights = []));
  await other.locator(".leave").click();
  await other.getByRole("button", { name: "Leave room", exact: true }).click();
  await active.locator(".recap-popup").waitFor();
  assert.match(await active.locator(".recap-popup").innerText(), /Copper/);
  assert.match(await active.locator(".recap-popup").textContent(), /Bought/);
  const totals = await active
    .locator(".recap-popup .coin-totals dd")
    .allTextContents();
  assert.equal(totals.length, 3);
  assert.equal(Number(totals[0]), Number(totals[1]) + Number(totals[2]));
  assert.ok(await active.locator(".recap-popup .earned").count());
  await active.getByLabel("Dismiss AI recap").click();
  // Buy another Cellar. Both must appear within the next three draws.
  await active.locator(".kingdom [aria-label=Cellar].active").click();
  for (let turn = 0; turn < 3; turn++) {
    await active.locator(".recap-popup").waitFor();
    await active.getByLabel("Dismiss AI recap").click();
    if (await active.locator(".hand [aria-label=Cellar].active").count()) break;
    await active.locator(".basics [aria-label=Copper].active").click();
  }
  const before = await active
    .locator(".hand .tile")
    .evaluateAll((tiles) => tiles.map((t) => t.getAttribute("aria-label")));
  assert.equal(before[0], "Cellar");
  assert.deepEqual(
    await border(active.locator(".basics [aria-label=Copper]")),
    gold,
  );
  if (before.filter((name) => name === "Copper").length >= 2)
    assert.equal((await border(estate))[1], "dashed");
  const copper = active.locator(".hand [aria-label=Copper]").first();
  if (before.includes("Copper")) {
    assert.equal(
      await active.locator(".hand [aria-label=Copper].active").count(),
      0,
    );
    await copper.click();
    await active.locator('[data-choice="buy"]').waitFor();
    await undo.click();
    await active.locator('[data-choice="action"]').waitFor();
    assert.deepEqual(
      await active
        .locator(".hand .tile")
        .evaluateAll((tiles) => tiles.map((t) => t.getAttribute("aria-label"))),
      before,
    );
  }
  if (before.includes("Estate")) {
    await active.locator(".hand [aria-label=Estate]").first().click();
    await active.locator("dialog.inspection").waitFor();
    await active.keyboard.press("Escape");
    assert.equal(await active.locator(".hand .tile").count(), before.length);
  }
  await active.locator(".hand [aria-label=Cellar].active").first().click();
  const banner = active.locator('[data-choice="discard"] .discard-prompt');
  await banner.waitFor();
  assert.equal(await active.locator(".supply .tile.active").count(), 0);
  assert.match(await banner.innerText(), /Discard any number/);
  assert.match(await banner.innerText(), /Optional/);
  assert.equal(await active.locator("dialog[open]").count(), 0);
  const discards = active
    .locator(".hand")
    .getByRole("button", { name: /^Discard / });
  assert.equal(await discards.count(), 4);
  assert.equal(await active.locator(".discard-tag").count(), 4);
  const pink = await border(discards.first());
  assert.notDeepEqual(pink, gold);
  assert.notDeepEqual(pink, neutral);
  await active.getByLabel("Inspect cards").click();
  assert.equal(await discards.count(), 0);
  await active.getByLabel("Inspect cards").click();
  await discards.first().click();
  await active.locator(".hand-title").getByText("Your hand · 3").waitFor();
  assert.equal(await discards.count(), 3);
  await active.getByRole("button", { name: "Done", exact: true }).click();
  await active.locator(".hand-title").getByText("Your hand · 4").waitFor();
  assert.equal(await active.locator(".discard-tag").count(), 0);
  assert.notDeepEqual(
    await border(active.locator(".hand .tile").first()),
    pink,
  );
  assert.ok(await undo.isDisabled());
  assert.deepEqual(await active.evaluate(() => window.flights), []);
  await active.locator(".leave").click();
  await active.getByRole("button", { name: "Leave room", exact: true }).click();
  await active.locator(".home").waitFor();

  await host.getByText("Create Room", { exact: true }).click();
  await host.locator("dialog .primary").click();
  const second = await host.locator(".invite strong").textContent();
  await phone.getByText("Join Room", { exact: true }).click();
  await phone.locator("input.code").fill(second);
  await phone.locator("dialog .primary").click();
  await phone.locator(".seat").nth(1).waitFor();
  await host.locator(".leave").click();
  await host.getByRole("button", { name: "Leave room", exact: true }).click();
  await phone.getByText("Add AI", { exact: true }).click();
  await phone.getByRole("button", { name: "Remove", exact: true }).click();
  await phone.locator(".seat").nth(1).waitFor({ state: "detached" });
  assert.ok(await phone.getByText("Start Game").isDisabled());
  await phone.getByText("Add AI", { exact: true }).click();
  const personality = await phone
    .locator(".players .personality b")
    .textContent();
  assert.ok(personality);
  await phone.getByText("Start Game").click();
  await phone.locator(".board").waitFor();
  assert.ok(
    (await phone.locator(".opponent small").last().textContent()).includes(
      personality,
    ),
  );
  await phone.locator(".leave").click();
  await phone.getByRole("button", { name: "Leave room", exact: true }).click();
  await phone.locator(".home").waitFor();
  assert.deepEqual(errors, []);
  console.log("Desktop and phone multiplayer flow passed.");
} finally {
  await browser.close();
}
