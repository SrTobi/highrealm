import { chromium } from "playwright-core";
import express from "express";
import { once } from "node:events";
import { Server } from "socket.io";
import assert from "node:assert/strict";
import { Game } from "../src/game.ts";
import { botMove } from "../src/bot.ts";
import { presets } from "../src/cards.ts";
import { seeded } from "../scripts/train.ts";

// Serve a complete, deterministic game through the normal room message.
const names = ["Ada", "Aldric", "Rowan", "Elara"];
const set = presets["Six Realms"];
const g = new Game(names, set, 0, seeded(71));
while (g.prompt) {
  assert.ok(
    g.revision < 2000 && g.move(g.prompt.seat, g.revision, botMove(g), true),
  );
}
const site = express().use(express.static("dist")).listen(0, "127.0.0.1");
const io = new Server(site);
io.on("connection", (s) =>
  s.emit("room", {
    code: "TEST1",
    me: 0,
    players: names.map((name, i) => ({
      name,
      avatar: i ? -i : 7,
      host: !i,
      bot: !!i,
      online: true,
    })),
    set,
    game: g.view(0),
  }),
);
await once(site, "listening");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const errors = [];
  for (const [width, height] of [
    [1280, 800],
    [375, 812],
    [320, 640],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 500,
    });
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(String(e)));
    await p.goto("http://127.0.0.1:" + site.address().port);
    await p.locator(".standing").first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    const check = async (name) => {
      await p.locator(".match-report img").evaluateAll((images) =>
        Promise.all(
          images.map((image) => {
            image.loading = "eager";
            return image.decode();
          }),
        ),
      );
      await p.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a instanceof CSSTransition)
            .map((a) => a.finished.catch(() => {})),
        ),
      );
      if (process.env.REPORT_SHOTS)
        await p.screenshot({ path: "/tmp/impact-" + name + width + ".png" });
      for (const selector of ["dialog", "#report-content"]) {
        assert.ok(
          await p
            .locator(selector)
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          name + " overflow " + width + " " + selector,
        );
      }
    };
    assert.equal(await p.getByRole("tab").count(), 3);
    assert.equal(await p.locator(".standing").count(), 4);
    assert.ok(await p.locator(".honors strong").count());
    await check("scores");
    await p.locator(".standing summary").first().click();
    assert.ok(await p.locator(".standing[open] .collection img").count());
    await p.getByRole("tab", { name: "Card Impact" }).click();
    await check("cards");
    await p.locator(".impact-list summary").first().click();
    await p.locator("details[open] .impact-detail").waitFor();
    await check("detail");
    await p.getByLabel("Rank cards by").selectOption("Efficiency");
    await p.getByLabel("View player").selectOption("2");
    await p.getByRole("tab", { name: "Statistics" }).click();
    await check("comparison");
    assert.equal(await p.locator(".match-comparison thead th").count(), 5);
    assert.deepEqual(
      await p
        .locator(".match-comparison tbody tr")
        .first()
        .locator("td")
        .allTextContents(),
      g.view(0).players.map((q) => String(q.vp)),
    );
    await p.getByRole("tab", { name: "Scores" }).click();
    assert.equal(await p.getByLabel("View player").inputValue(), "2");
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Finished game, all three tabs, player selection and drill-down passed at 320, 375 and 1280px.",
  );
} finally {
  await browser.close();
  io.close();
}
