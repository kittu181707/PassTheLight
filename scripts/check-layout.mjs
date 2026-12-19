/* global location, document, window, innerHeight, innerWidth, requestAnimationFrame */
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
const chrome = [
  process.env.CHROME_PATH,
  process.env.LOCALAPPDATA + "/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && existsSync(p));
if (!chrome) throw Error("Set CHROME_PATH to an installed Chrome executable");
process.env.VITE_CONNECT_AWS = "false";
const server = await createServer({
  root: resolve("web"),
  cacheDir: resolve("node_modules/.layout-vite"),
  server: { port: 5281, host: "127.0.0.1", open: false },
});
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({
  executablePath: chrome,
  args: ["--enable-gpu", "--enable-unsafe-swiftshader"],
});
const sizes = [
  [390, 844],
  [360, 640],
  [844, 390],
  [1280, 720],
  [1366, 768],
  [1920, 1080],
];
const phases = [
  "lobby",
  "holding",
  "incoming",
  "after-catch",
  "stage2",
  "stage20",
  "countdown",
  "lit",
  "route",
  "generating",
  "ready",
];
let failures = 0;
async function check(width, height) {
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    isMobile: width < 900,
  });
  p.setDefaultTimeout(7000);
  const issues = [];
  await p.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: {
        getUserMedia: async () => {
          throw new Error("Fixture microphone disabled");
        },
      },
    });
  });
  p.on("pageerror", (e) => issues.push(e.message.slice(0, 80)));
  p.on("dialog", (dialog) => dialog.dismiss());
  await p.route("**/fixture/**", (r) => {
    const op = r.request().url().split("/").at(-1);
    const data =
      op === "film"
        ? p.url().endsWith("ready")
          ? {
              status: "ready",
              url: base + "sample",
              download: base + "download",
            }
          : { status: "rendering" }
        : op === "journey"
          ? { hops: [{ fromId: "AAAAAAA2", toId: "AAAAAAA3", at: 1 }] }
          : op === "catch"
            ? { version: 3, alreadyCaught: true, voiceUrl: base + "voice" }
            : null;
    return r.fulfill({
      status: data ? 200 : 409,
      json: { ...data, serverNow: Date.now() },
    });
  });
  // Exercise the real picker, including a failed first download and retry.
  try {
    let attempts = 0;
    const pattern = "**/cities.bin*";
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await p.route(pattern, async (r) => {
      if (++attempts === 1) {
        await gate;
        await r.abort();
      } else await r.continue();
    });
    await p.goto(base + "create");
    if (attempts) throw Error("places fetched before opening");
    await p.locator(".placeTrigger").tap();
    const search = p.getByRole("combobox"),
      options = p.getByRole("option");
    async function checkPicker(state) {
      const errors = await p.locator(".placeDialog").evaluate((dialog) => {
        const issues = [];
        for (const box of [document.documentElement, dialog]) {
          if (
            box.scrollHeight > box.clientHeight + 1 ||
            box.scrollWidth > box.clientWidth + 1
          )
            issues.push("overflow");
        }
        for (const el of dialog.querySelectorAll(
          "button,input,[role=option]",
        )) {
          const r = el.getBoundingClientRect();
          if (
            r.height < 44 ||
            r.width < 44 ||
            r.top < 0 ||
            r.left < 0 ||
            r.bottom > innerHeight ||
            r.right > innerWidth ||
            !el.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            )
          )
            issues.push(el.tagName + " hit or size");
        }
        return issues;
      });
      if (errors.length) throw Error(state + " " + errors.join(", "));
      console.log(width, state, "PASS");
    }
    await p.getByText("Loading places…").waitFor();
    try {
      await checkPicker("loading");
    } finally {
      release();
    }
    await p.getByRole("button", { name: "Retry" }).tap();
    await options.nth(7).waitFor({ timeout: 30000 });
    await checkPicker("results");
    await search.press("ArrowDown");
    if ((await options.nth(1).getAttribute("aria-selected")) !== "true")
      throw Error("ArrowDown");
    await search.press("ArrowUp");
    await search.press("Escape");
    await p.locator(".placeTrigger").tap();
    await search.fill("Starfield Hollowzz");
    await p.getByText("Pick the nearest bigger place").tap();
    await search.fill("a");
    await options.nth(7).waitFor();
    await checkPicker("nearest");
    await search.fill("tenali andhra");
    await options.filter({ hasText: "Tenali" }).first().tap();
    await p
      .locator(".placeTrigger")
      .filter({ hasText: "Starfield Hollowzz" })
      .waitFor();
    await p.locator(".placeTrigger").tap();
    await search.fill("zurich");
    await options.filter({ hasText: "Zürich" }).first().waitFor();
    await search.press("Enter");
    await p.locator(".placeTrigger").filter({ hasText: "Zürich" }).waitFor();
    if (attempts !== 2) throw Error("unexpected download count");
  } catch (e) {
    failures++;
    console.log(width, "picker FAIL", e.message.slice(0, 140));
  }
  await p.goto(base + "lab/layout#lobby");
  for (const phase of phases) {
    try {
      await p.evaluate((s) => (location.hash = s), phase);
      await p
        .locator('[data-fixture="' + phase + '"]')
        .waitFor({ state: "attached" });
      if (phase === "route") await p.locator(".mapControls").waitFor();
      if (phase === "generating") await p.locator(".filmShine").waitFor();
      if (phase === "ready") await p.locator(".cinema video").waitFor();
      if (phase === "after-catch") await p.locator(".playback").waitFor();
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(140);
      const result = await p.evaluate(() => {
        const root = document.documentElement;
        document
          .querySelectorAll("[data-tap-id]")
          .forEach((b) => b.removeAttribute("data-tap-id"));
        const scope = document.querySelector("dialog[open]") || document;
        const errors = [],
          taps = [];
        if (root.scrollHeight > innerHeight || root.scrollWidth > innerWidth)
          errors.push("document overflow");
        for (const el of scope.querySelectorAll(
          "button,a,input,select,textarea,summary,video,audio,[role=option]",
        )) {
          if (
            !el.getClientRects().length ||
            !el.checkVisibility() ||
            el.closest("details:not([open]) form")
          )
            continue;
          const r = el.getBoundingClientRect(),
            x = r.x + r.width / 2,
            y = r.y + r.height / 2;
          const label = (
            el.getAttribute("aria-label") ||
            el.textContent.trim() ||
            el.tagName
          ).slice(0, 19);
          const hit = document.elementFromPoint(x, y);
          if (
            r.height < 43.9 ||
            r.width < 43.9 ||
            !el.contains(hit) ||
            r.top < -0.5 ||
            r.left < -0.5 ||
            r.bottom > innerHeight + 0.5 ||
            r.right > innerWidth + 0.5
          )
            errors.push([
              label,
              Math.round(r.width),
              Math.round(r.height),
              Math.round(x),
              Math.round(y),
              hit?.className?.baseVal ?? hit?.tagName,
            ]);
          if (!el.matches("button:enabled")) continue;
          el.dataset.tapId = String(taps.length);
          taps.push({ id: taps.length, label });
        }
        for (const el of scope.querySelectorAll(
          ".panel,.roster,.members,.handoff,.playStage,.journey,.treeView,.ritual,.lobbyGrid",
        )) {
          if (el.clientHeight && el.scrollHeight > el.clientHeight + 2)
            errors.push(
              "overflow " +
                el.className +
                " " +
                (el.scrollHeight - el.clientHeight),
            );
        }
        return { errors, taps };
      });
      issues.push(...result.errors);
      if (!issues.length) {
        // Touch the actual enabled buttons. Restore transient dialogs between checks.
        for (const { id, label } of result.taps.sort(
          (a, b) =>
            (a.label.startsWith("Film ready")
              ? 2
              : +a.label.startsWith("Close")) -
            (b.label.startsWith("Film ready")
              ? 2
              : +b.label.startsWith("Close")),
        )) {
          const prepared = await p.evaluate(
            ({ id, label }) => {
              const b = label.startsWith("Film ready")
                ? document.querySelector(".readyChip")
                : document.querySelector('[data-tap-id="' + id + '"]');
              if (!b || !b.checkVisibility()) return null;
              if (b.disabled) return "disabled";
              const r = b.getBoundingClientRect(),
                x = r.x + r.width / 2,
                y = r.y + r.height / 2;
              if (!b.contains(document.elementFromPoint(x, y))) return null;
              window.__clicked = false;
              b.addEventListener(
                "click",
                (e) => {
                  window.__clicked = e.isTrusted;
                },
                { once: true },
              );
              return { x, y };
            },
            { id, label },
          );
          if (prepared === "disabled") continue;
          if (!prepared) {
            issues.push("unreachable " + label);
            continue;
          }
          await p.touchscreen.tap(prepared.x, prepared.y);
          const ok = await p.evaluate(() => window.__clicked);
          if (!ok) issues.push("tap " + label);
          if (phase === "route" && label === "Close globe") {
            await p.locator(".mapDialog").waitFor({ state: "hidden" });
            await p.locator(".ending .primary").tap();
            await p.locator(".mapControls").waitFor();
          }
          if (phase === "route" && label.startsWith("Film ready"))
            await p.locator(".cinema[open]").waitFor();
          if (!["route", "generating", "ready"].includes(phase)) {
            if (label === "Our film")
              await p.locator(".cinema[open]").waitFor();
            await p.evaluate(() =>
              document
                .querySelectorAll("dialog[open]")
                .forEach((d) => d.close()),
            );
          }
        }
      }
      if (phase === "stage20" && width === 1366) {
        const cdp = await p.context().newCDPSession(p);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        await p.locator(".sceneCanvas[data-ready]").waitFor();
        console.log(
          "4x ms per frame",
          await p.evaluate(
            () =>
              new Promise((done) => {
                let n = 0,
                  start = performance.now();
                function frame(t) {
                  if (++n === 90) done(((t - start) / 90).toFixed(2));
                  else requestAnimationFrame(frame);
                }
                requestAnimationFrame(frame);
              }),
          ),
        );
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      }
    } catch (e) {
      issues.push(e.message.split("\n")[0]);
    }
    if (issues.length) failures++;
    console.log(
      width,
      phase,
      issues.length ? JSON.stringify(issues.slice(0, 6)) : "PASS",
    );
    issues.length = 0;
  }
  await p.close();
}
try {
  for (const size of sizes) await check(...size);
} finally {
  await browser.close();
  await server.close();
}
if (failures) process.exitCode = 1;
