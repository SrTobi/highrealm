import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { chromium } from "playwright-core";

// Use a project subdirectory so a root-relative artwork or script URL fails.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const site = express()
  .use("/project", express.static("dist-pages"))
  .listen(0, "127.0.0.1");
try {
  await once(site, "listening");
  const url = "http://127.0.0.1:" + site.address().port + "/project/";
  const errors = [];
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 375, height: 812 },
  ]) {
    const touch = viewport.width === 375;
    const p = await browser.newPage({ viewport, hasTouch: touch });
    p.setDefaultTimeout(7500);
    p.on("pageerror", (error) => errors.push(String(error)));
    p.on("request", (r) => {
      if (!r.url().startsWith(url)) errors.push(r.url());
    });
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.goto(url);
    await p.locator(".home").waitFor();
    assert.equal(await p.getByText("Join Room").count(), 0);
    await p.getByText("Card Library", { exact: true }).click();
    assert.equal(await p.locator("dialog .tile").count(), 109);
    await p
      .locator("dialog img")
      .evaluateAll((images) => Promise.all(images.map((img) => img.decode())));
    await p.keyboard.press("Escape");
    await p.getByText("Play vs AI", { exact: true }).click();
    await p
      .getByLabel("Kingdom", { exact: true })
      .selectOption("The Silk Route");
    await p.locator("dialog .primary").click();
    await p.locator('[data-choice="buy"]').waitFor();
    if (await p.locator(".recap-popup").count())
      await p.getByLabel("Dismiss AI recap").click();
    assert.equal(await p.locator(".basics .tile").count(), 9);
    assert.equal(await p.locator(".basics [aria-label=Sunspire]").count(), 1);
    assert.equal(await p.locator(".kingdom .Duration").count(), 4);
    await p.locator(".hand [aria-label=Copper].active").first().click();
    const undo = p.getByRole("button", { name: "Undo", exact: true });
    assert.ok(await undo.isEnabled());
    await undo.click();
    assert.equal(await p.locator(".hand .tile").count(), 5);
    assert.ok(await undo.isDisabled());
    const estate = p.locator(".basics [aria-label=Estate]");
    const border = (el) => [
      getComputedStyle(el).boxShadow,
      getComputedStyle(el).outlineStyle,
    ];
    assert.equal((await estate.evaluate(border))[1], "dashed");
    await p.evaluate(() => {
      window.flights = [];
      new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes)
            window.flights.push(node.querySelector(".card-name").textContent);
      }).observe(document.querySelector(".flight-layer"), { childList: true });
    });
    if (touch) await estate.tap();
    else await estate.click();
    await p.locator(".recap-popup").waitFor();
    assert.equal(await p.locator(".waiting").count(), 0);
    assert.ok(await p.evaluate(() => window.flights.includes("Estate")));
    await p.locator('[data-choice="buy"]').waitFor();
    assert.ok(await p.locator(".recap-style").textContent());
    if (!touch) await p.getByLabel("Dismiss AI recap").click();
    await p.locator(".leave").click();
    await p.locator("dialog .btn.full").click();
    await p.locator(".home").waitFor();
    assert.equal(p.url(), url);
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Pages subdirectory, artwork and serverless solo play passed on desktop and phone.",
  );
} finally {
  await browser.close();
  site.close();
}
