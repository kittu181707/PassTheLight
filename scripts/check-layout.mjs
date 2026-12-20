/* global getComputedStyle,location, document, window, innerHeight, innerWidth, requestAnimationFrame */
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
const screens = [390, 360, 844, 1366, 1920, 2130];
const sizes = [
  [360, 640],
  [1366, 768],
  [844, 390],
  [320, 568],
  [390, 844],
  [2130, 1104],
  [1920, 1080],
  [414, 896],
  [430, 932],
  [600, 960],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1536, 864],
  [2560, 1440],
  [667, 375],
  [932, 430],
  ...[1366, 1920].flatMap((w) =>
    [
      [1.25, 1],
      [1.5, 1],
      [2, 1],
      [1, 0.8],
      [1, 1.25],
    ].map(([d, z]) => [w, w === 1366 ? 768 : 1080, d, z]),
  ),
];
const phases = [
  "lobby",
  "holding",
  "memory",
  "incoming",
  "after-catch",
  "stage2",
  "stage8",
  "stage20",
  "host-ready",
  "guest-ready",
  "countdown",
  "lit",
  "route-near",
  "route-near-overview",
  "route-far",
  "route-far-overview",
  "generating",
  "ready",
];
function inspect() {
  const errors = [],
    scope = document.querySelector("dialog[open]") || document,
    root = document.documentElement;
  if (root.scrollHeight > innerHeight + 1 || root.scrollWidth > innerWidth + 1)
    errors.push("overflow");
  const visible = (e) =>
    e.getClientRects().length &&
    e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const bounds = (e) => e.getBoundingClientRect();
  const label = (e) =>
    e.dataset.hud || e.getAttribute("aria-label") || e.className || e.tagName;
  // The lit header spans the grid, but only the sound control is painted.
  // Compare that control with the greeting text, not the two full-width rows.
  function hudBounds(el) {
    if (el.matches('[data-lit="true"] .sceneTop'))
      return bounds(el.querySelector(".soundToggle"));
    if (el.matches('[data-lit="true"] .greeting')) {
      const text = document.createRange();
      text.selectNodeContents(el);
      return text.getBoundingClientRect();
    }
    return bounds(el);
  }
  const hud = [],
    targets = [];
  for (const el of scope.querySelectorAll(
    "button,a,select,input,textarea,summary,audio,video,[role=dialog],[data-hud],h1,h2,[role=status],.progressLine strong,.sceneTop strong",
  )) {
    if (!visible(el)) continue;
    const r = bounds(el);
    if (
      r.top < -1 ||
      r.left < -1 ||
      r.bottom > innerHeight + 1 ||
      r.right > innerWidth + 1
    )
      errors.push(
        "clipped " +
          label(el) +
          " " +
          [r.x, r.y, r.width, r.height].map(Math.round),
      );
    if (
      el.matches("h1,h2,[role=status],strong,button,[data-hud]") &&
      !el.hasAttribute("data-ellipsis") &&
      el.scrollWidth > el.clientWidth + 1
    )
      errors.push("text " + label(el));
    if (el.matches("[data-hud]")) {
      const r = hudBounds(el);
      for (const prev of hud) {
        const b = hudBounds(prev);
        if (
          Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1 &&
          Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1
        )
          errors.push("overlap " + label(prev) + " " + label(el));
      }
      hud.push(el);
    }
    if (!el.matches("button,a,select,input,textarea,summary,audio,video"))
      continue;
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2,
      hit = document.elementFromPoint(x, y);
    if (r.height < 43.9 || r.width < 43.9 || !el.contains(hit))
      errors.push(
        "target " +
          label(el) +
          " " +
          [r.width, r.height].map(Math.round) +
          " hit " +
          (hit ? label(hit) : "none"),
      );
    if (el.matches("button:enabled")) targets.push([x, y]);
  }
  for (const el of document.querySelectorAll(
    "dialog[open],.panel.lobby,.members,.action",
  )) {
    if (!visible(el)) continue;
    const b = bounds(el);
    if (
      b.left < -1 ||
      b.top < -1 ||
      b.right > innerWidth + 1 ||
      b.bottom > innerHeight + 1 ||
      el.scrollHeight > el.clientHeight + 2 ||
      el.scrollWidth > el.clientWidth + 2
    )
      errors.push(
        "container " +
          label(el) +
          " " +
          [
            b.top,
            b.bottom,
            el.scrollHeight - el.clientHeight,
            el.scrollWidth - el.clientWidth,
          ].map(Math.round),
      );
  }
  const scene = document.querySelector(".ritual");
  if (scene) {
    const s = bounds(scene),
      fir = scene.querySelector(".fir canvas"),
      f = bounds(fir);
    if (
      Math.abs(f.width / f.height - 6 / 7) > 0.002 ||
      Math.min(f.left, s.right - f.right) < s.width * 0.03 - 1 ||
      Math.min(f.top, s.bottom - f.bottom) < s.height * 0.03 - 1
    )
      errors.push("tree bounds");
    for (const c of scene.querySelectorAll(".fir canvas")) {
      const w = c.width,
        h = c.height,
        ctx = c.getContext("2d");
      for (const edge of [
        [0, 0, w, 8],
        [0, h - 8, w, 8],
        [0, 0, 8, h],
        [w - 8, 0, 8, h],
      ]) {
        if (ctx.getImageData(...edge).data.some((a, i) => i % 4 === 3 && a))
          errors.push("tree edge");
      }
    }
    const star = scene.querySelector(".starStage canvas"),
      b = bounds(star),
      style = getComputedStyle(star);
    if (
      ["x", "y", "width", "height"].some((k) => Math.abs(b[k] - s[k]) > 1) ||
      style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
      style.backgroundImage !== "none" ||
      style.boxShadow !== "none" ||
      style.borderWidth !== "0px"
    )
      errors.push("star layer");
    const gl = star.getContext("webgl2"),
      pixel = new Uint8Array(4);
    if (!gl || gl.isContextLost()) errors.push("star unavailable");
    else if (scene.dataset.phase === "countdown") {
      if (visible(star)) errors.push("star visible during countdown");
    } else
      for (const x of [0, star.width - 1])
        for (const y of [0, star.height - 1]) {
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          if (pixel[3]) errors.push("star corner");
        }
    if (
      scope === document &&
      scene.dataset.phase !== "countdown" &&
      scene.dataset.phase !== "stage"
    ) {
      const a = bounds(scene.querySelector(".starAnchor"));
      if (a.top < 0 || a.bottom > innerHeight)
        errors.push("star outside viewport");
      if (
        scene.dataset.lit === "true" &&
        Math.abs(a.y + a.height / 2 - f.top - (f.height * 38) / 700) > 3
      )
        errors.push("topper misplaced");
      const caption = scene.querySelector(".sceneCaption");
      if (caption && visible(caption)) {
        const box = bounds(caption);
        if (box.right > a.left && box.bottom > a.top && box.top < a.bottom)
          errors.push("star obscures caption");
      }
    }
    if (scope === document) {
      const tip = document.elementFromPoint(
        f.left + f.width / 2,
        f.top + (f.height * 38) / 700,
      );
      if (!tip?.matches(".starStage,.ritual,.grove,canvas,.fir"))
        errors.push("covered tip " + tip?.className);
    }
  }
  return { errors, targets };
}
let failures = 0;
async function check(width, height, scale = 1, zoom = 1) {
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    deviceScaleFactor: scale,
    isMobile: width < 900,
  });
  p.setDefaultTimeout(13000);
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
  if (
    !process.env.PHASES &&
    [390, 360, 844, 1280, 1366, 1920].includes(width) &&
    scale === 1 &&
    zoom === 1
  )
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
                document.elementFromPoint(
                  r.x + r.width / 2,
                  r.y + r.height / 2,
                ),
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
  await p.evaluate((z) => {
    document.documentElement.style.zoom = z;
  }, zoom);
  const capture =
    !process.env.QUICK && screens.includes(width) && scale === 1 && zoom === 1;
  for (const phase of phases) {
    if (process.env.PHASES && !process.env.PHASES.split(",").includes(phase))
      continue;
    try {
      await p.evaluate((s) => (location.hash = s), phase);
      await p
        .locator('[data-fixture="' + phase + '"]')
        .waitFor({ state: "attached" });
      await p.evaluate(() => document.fonts.ready);
      if (phase !== "lobby")
        await p
          .locator(".starStage canvas[data-ready]")
          .waitFor({ state: "attached" });
      if (phase === "memory") await p.locator(".memory[open]").waitFor();
      if (phase === "generating") await p.locator(".filmShine").waitFor();
      if (phase === "ready") await p.locator(".cinema video").waitFor();
      if (phase === "after-catch") await p.locator(".playback").waitFor();
      if (phase.startsWith("route")) {
        await p.locator(".mapControls").waitFor();
        if (phase.endsWith("overview"))
          await p.getByText("Overview", { exact: true }).tap();
        else if (capture) await p.waitForTimeout(1220);
      }
      await p.waitForTimeout(
        capture && !phase.startsWith("route-") ? 800 : 130,
      );
      if (!capture)
        await p.evaluate(() =>
          document
            .getAnimations()
            .filter(
              (a) =>
                a.constructor.name === "CSSTransition" ||
                a.animationName === "sheetUp",
            )
            .forEach((a) => a.finish()),
        );
      if (phase.startsWith("route") && !phase.endsWith("overview")) {
        await p.getByRole("button", { name: "Pause", exact: true }).tap();
      }
      const result = await p.evaluate(inspect);
      issues.push(...result.errors);
      if (capture)
        await p.screenshot({
          path:
            "docs/screens/p12/" + width + "x" + height + "/" + phase + ".png",
        });
      if (
        ((phase === "stage20" && width === 1366) ||
          (phase === "route-far" && width === 390)) &&
        scale === 1 &&
        zoom === 1
      ) {
        const cdp = await p.context().newCDPSession(p);
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        if (phase === "route-far") {
          await p.getByText("Overview", { exact: true }).tap();
          await p.getByText("Replay", { exact: true }).tap();
        }
        console.log(
          "4x frame ms",
          phase,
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
      if (phase === "guest-ready") {
        await p.locator(".browseGems").tap();
        const memory = p.locator(".displayMemory[open]");
        await memory.locator("select").tap({ trial: true });
        await memory.locator(".close").tap();
        await memory.waitFor({ state: "hidden" });
      }
      // Capture trusted taps without letting the fixture navigate or invoke live actions.
      if (capture) {
        const current = await p.evaluate(inspect);
        issues.push(...current.errors);
        await p.evaluate(() => {
          window.tapped = 0;
          window.blockTap = (e) => {
            if (e.isTrusted && e.target.closest("button")) window.tapped++;
            e.preventDefault();
            e.stopImmediatePropagation();
          };
          window.addEventListener("click", window.blockTap, true);
        });
        for (const [x, y] of current.targets) await p.touchscreen.tap(x, y);
        if (
          (await p.evaluate(() => {
            window.removeEventListener("click", window.blockTap, true);
            return window.tapped;
          })) !== current.targets.length
        )
          issues.push("missed touch");
      }
    } catch (e) {
      issues.push(e.message.slice(0, 110));
    }
    if (issues.length) failures++;
    console.log(
      [width, height, scale, zoom].join("/"),
      phase,
      issues.length ? JSON.stringify(issues.slice(0, 7)) : "PASS",
    );
    issues.length = 0;
  }
  await p.close();
}
try {
  const plan = sizes
    .filter(
      (size) =>
        !process.env.WIDTHS ||
        process.env.WIDTHS.split(",").includes(size[0] + ""),
    )
    .filter((size) => !process.env.ZOOM || (size[3] !== 1 && size[3]))
    .sort(
      (a, b) =>
        (a[3] === 1.25 ? -2 : a[3] === 0.8 ? -1 : 0) -
        (b[3] === 1.25 ? -2 : b[3] === 0.8 ? -1 : 0),
    );
  const run = async () => {
    while (plan.length) await check(...plan.shift());
  };
  await Promise.all(
    Array.from({ length: Number(process.env.LAYOUT_WORKERS || 2) }, run),
  );
} finally {
  await browser.close();
  await server.close();
}
if (failures) process.exitCode = 1;
