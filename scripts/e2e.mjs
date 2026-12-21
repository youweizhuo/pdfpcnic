// End-to-end check in a real Chrome: loads the demo deck, walks through
// navigation, the audience window, freeze, black, laser, overview, go-to and
// resume, and saves screenshots to e2e-out/.
//
//   CHROME_PATH=/path/to/chrome npm run e2e            # single file over file://
//   CHROME_PATH=/path/to/chrome npm run e2e -- site    # site build over http
//   CHROME_PATH=/path/to/chrome npm run e2e -- https://youweizhuo.github.io/pdfpcnic/

import assert from "node:assert/strict";
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch } from "./launch.mjs";

const chrome = process.env.CHROME_PATH;
if (!chrome) {
  console.error("Set CHROME_PATH to a Chrome or Chromium binary.");
  process.exit(2);
}
const remote = process.argv[2]?.startsWith("http") ? process.argv[2] : null;
const mode = remote || process.argv[2] === "site" ? "site" : "single";
const out = resolve("e2e-out", remote ? "remote" : mode);
mkdirSync(out, { recursive: true });

let server;
let url = remote;
if (remote) {
  // tested as deployed
} else if (mode === "site") {
  const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };
  server = createServer((req, res) => {
    const path = join(resolve("dist"), decodeURIComponent(new URL(req.url, "http://x").pathname));
    const file = existsSync(path) && statSync(path).isDirectory() ? join(path, "index.html") : path;
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${server.address().port}/`;
} else {
  url = pathToFileURL(resolve("dist/pdfpcnic.html")).href;
}

const browser = await launch({
  executablePath: chrome,
  headless: true,
  // A laptop, a projector to its right, and a third screen beyond.
  args: ["--no-sandbox", "--window-size=1440,900", "--screen-info={0,0 1440x900}{1440,0 1920x1080}{3360,0 1280x800}"],
  defaultViewport: null,
});
const errors = [];
const watch = (p, name) => {
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && errors.push(`${name}: ${m.text()}`));
};

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.log(`  FAIL ${name}\n       ${err.message.split("\n").join("\n       ")}`);
    process.exitCode = 1;
  }
}

try {
  if (mode === "site") {
    // As if the user had allowed window placement before.
    const cdp = await browser.target().createCDPSession();
    await cdp.send("Browser.grantPermissions", { origin: new URL(url).origin, permissions: ["windowManagement", "wakeLockScreen"] });
  }
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  watch(page, "presenter");
  // Each canvas notes how wide the last picture drawn into it was: a slide drawn ahead shows at once at full size.
  await page.evaluateOnNewDocument(() => {
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...rest) {
      this.canvas.dataset.drawn = String(image.width);
      return drawImage.call(this, image, ...rest);
    };
    // The real wake lock, with a note of each one asked for.
    window.wakeLocks = [];
    const request = WakeLock.prototype.request;
    WakeLock.prototype.request = async function (type) {
      const lock = await request.call(this, type);
      window.wakeLocks.push(lock);
      return lock;
    };
  });
  await page.goto(url);
  await page.screenshot({ path: `${out}/start.png` });

  const state = () => page.evaluate(() => structuredClone(window.pdfpcnic.state));
  const press = async (...keys) => {
    for (const k of keys) {
      const [mod, key] = k.includes("+") && k.length > 1 ? k.split("+") : [null, k];
      if (mod) await page.keyboard.down(mod);
      await page.keyboard.press(key);
      if (mod) await page.keyboard.up(mod);
    }
    await new Promise((r) => setTimeout(r, 120));
  };
  const text = (sel) => page.$eval(sel, (e) => e.textContent);
  const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.action);
  // For text the presenter redraws on the audience's fullscreenchange, which comes a frame after fullscreenElement.
  const textMatches = (sel, re) =>
    page.waitForFunction((sel, re) => new RegExp(re).test(document.querySelector(sel).textContent), { timeout: 5000 }, sel, re.source);
  const painted = (p, sel) =>
    p.$eval(sel, (c) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let lo = 255;
      let hi = 0;
      for (let i = 0; i < d.length; i += 4 * 97) {
        lo = Math.min(lo, d[i]);
        hi = Math.max(hi, d[i]);
      }
      return c.width > 0 && hi - lo > 40;
    });

  const input = await page.$("#files");

  await check(mode === "site" ? "the demo deck loads when asked for" : "the offline copy leaves the demo out", async () => {
    if (mode !== "site") {
      assert.equal(await page.$("#demo"), null);
      return;
    }
    const pdfs = [];
    page.on("request", (r) => r.url().endsWith(".pdf") && pdfs.push(r.url()));
    await page.click("#demo");
    await page.waitForFunction(() => window.pdfpcnic.deck?.pages.length === 10, { timeout: 20000 });
    assert.equal(pdfs.length, 1, "the demo PDF wasn't fetched once, on the click");
  });

  await page.evaluate(() => (window.shown = window.pdfpcnic.deck));
  // The audience window comes with the deck, in Present's click. For the offline copy, the browser blocks it here, as
  // one would with pop-ups blocked.
  if (mode !== "site") await page.evaluate(() => ([window.allowed, window.open] = [window.open, () => null]));
  await input.uploadFile(resolve("demo/demo.pdf"), resolve("demo/demo.pdfpc"));
  if (mode !== "site") {
    // On the start page, the deck waits for Present. (With the demo open, the site's opens at once.)
    await check("on the start page, the version shows by the name, and a deck waits for Present", async () => {
      assert.match(await text("#version"), /^\d+\.\d+\.\d+$/);
      await page.waitForSelector("#ready:not([hidden])", { timeout: 20000 });
      assert.equal(await text("#ready-name"), "demo.pdf + demo.pdfpc");
      assert.equal(await text("#ready-info"), "8 slides · 10 min");
      assert.equal(await page.evaluate(() => window.pdfpcnic.deck), undefined);
      assert.equal(await page.evaluate(() => document.activeElement.id), "present");
    });
    await page.keyboard.press("Enter");
  }
  await page.waitForFunction(() => window.pdfpcnic.deck && window.pdfpcnic.deck !== window.shown, { timeout: 20000 });

  await check("deck loads with pdfpc metadata", async () => {
    const d = await page.evaluate(() => ({
      pages: window.pdfpcnic.deck.pages.length,
      slides: window.pdfpcnic.deck.slides.length,
      end: window.pdfpcnic.deck.endSlide,
      hidden: window.pdfpcnic.deck.pages.filter((p) => p.hidden).map((p) => p.index),
    }));
    assert.deepEqual(d, { pages: 10, slides: 8, end: 6, hidden: [7] });
    assert.match(await text("#notes"), /Welcome.*Click the slide/s);
    assert.deepEqual(await page.$eval("#slide-counter", (e) => [e.tagName, e.tabIndex, e.parentElement.previousElementSibling.id]), ["SPAN", -1, "talkbar"]);
    assert.equal(await text("#slide-counter"), "1/7");
  });

  await check("current and next slides render", async () => {
    await page.waitForFunction(() => document.querySelector("#current canvas")?.width > 0);
    await new Promise((r) => setTimeout(r, 800));
    assert.ok(await painted(page, "#current canvas"), "current slide is blank");
    assert.ok(await painted(page, "#next canvas"), "next slide is blank");
  });

  await page.screenshot({ path: `${out}/ready.png` });

  await check("setup and slide navigation leave the clock idle, then s starts it in place", async () => {
    assert.equal((await state()).timer.startedAt, null);
    assert.equal(await text("#timer-state span"), "Click Start s");
    assert.equal(await text("#timer-state .hint-button"), "Start");
    assert.equal(await text("#timer-state kbd"), "s");
    if (mode === "site") await textMatches("#guide", /^Click Projector for fullscreen on /);
    // Follow the visible order along the notes, then move to the clock. Reset is disabled while idle.
    for (const id of ["timer-toggle", "blank", "freeze", "laserMode", "timer", "finish"]) {
      await page.keyboard.press("Tab");
      assert.equal(await focused(), id);
    }
    for (const id of ["timer", "laserMode", "freeze", "blank"]) {
      await press("Shift+Tab");
      assert.equal(await focused(), id);
    }
    await press("Space");
    assert.equal((await state()).black, true, "Space did not activate the focused Black button");
    await press("b", "?");
    assert.equal(await page.$eval("#help", (e) => e.hidden), false);
    await press("Escape", "p");
    assert.equal((await state()).timer.startedAt, null, "a setup key started the clock");
    await press("ArrowRight");
    assert.equal((await state()).page, 1);
    assert.equal((await state()).timer.startedAt, null);
    await page.$eval("#current", (e) => e.dispatchEvent(new WheelEvent("wheel", { deltaY: 80 })));
    assert.equal((await state()).page, 2);
    assert.equal((await state()).timer.startedAt, null);

    const [width, height] = await page.evaluate(() => [innerWidth, innerHeight]);
    await page.mouse.move(width - 3, height / 2);
    await page.waitForFunction(() => document.querySelector("#strip").getBoundingClientRect().left < innerWidth - 100);
    const [x, y] = await page.$$eval("#strip li:not(.divider)", (items) => {
      const item = items[1];
      item.scrollIntoView({ block: "center" });
      const r = item.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    });
    await page.mouse.click(x, y);
    assert.equal((await state()).page, 1);
    assert.equal((await state()).timer.startedAt, null);
    await page.mouse.move(width / 2, height / 2);
    await press("s");
    assert.ok((await state()).timer.startedAt > 0);
    assert.equal((await state()).page, 1);
    assert.equal(await page.$eval("#timer-state", (e) => e.hidden), true);
  });

  await check("clicking the current slide advances with the clock idle, including after a reset", async () => {
    await press("Home", "p", "Shift+R");
    assert.equal((await state()).timer.startedAt, null);
    await page.click("#current canvas");
    const advanced = await state();
    assert.equal(advanced.page, 1);
    assert.equal(advanced.timer.startedAt, null);
    assert.equal(await page.$eval("#timer-state", (e) => e.hidden), false);

    await press("s");
    const started = await state();
    assert.ok(started.timer.startedAt > 0);
    assert.equal(started.page, 1);
    assert.equal(await page.$eval("#timer-state", (e) => e.hidden), true);

    await press("p", "Shift+R");
    assert.equal((await state()).timer.startedAt, null);
    await page.click("#current canvas");
    assert.equal((await state()).page, 2);
    assert.equal((await state()).timer.startedAt, null);
    await press("ArrowLeft", "s");
    assert.ok((await state()).timer.startedAt > 0);
    assert.equal((await state()).page, 1);
  });

  if (mode !== "site") {
    await check("clicking the solo slide advances with the clock idle", async () => {
      await press("Home", "p", "Shift+R", "Shift+W");
      try {
        await page.waitForSelector("#solo:not([hidden]) canvas");
        await page.click("#solo canvas");
        assert.equal((await state()).page, 1);
        assert.equal((await state()).timer.startedAt, null);
      } finally {
        await press("Escape", "s");
      }
    });
  }

  await check("a step into a new slide finds the next slide's place drawn ahead, at full size, not dark or blurry", async () => {
    // Time to draw ahead, as a presenter takes before the next step.
    await new Promise((r) => setTimeout(r, 1500));
    // Into slide 3, whose next slide (page 6) hadn't been in the next slide's place yet. Looked at in the same
    // moment as the key, before anything could be drawn after it.
    const [now, drawn, width] = await page.evaluate(() => {
      const c = document.querySelector("#next canvas");
      delete c.dataset.drawn;
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
      return [window.pdfpcnic.state.page, c.dataset.drawn, c.width];
    });
    assert.equal(now, 2);
    assert.ok(drawn !== undefined && Number(drawn) >= width, `drawn ${drawn ?? "nothing (dark)"} into ${width} pixels`);
    await press("ArrowLeft");
    assert.equal((await state()).page, 1);
  });

  await check("reveal steps: step forward, Shift+PageDown skips, back jumps to first step", async () => {
    const steps = () => page.$eval("#slide-counter", (e) => [
      e.querySelector(".slide-num").textContent,
      e.querySelector(".step-dots")?.getAttribute("aria-label") ?? null,
      e.querySelectorAll(".step-dot.done").length,
    ]);
    await press("ArrowRight");
    assert.equal((await state()).page, 2);
    assert.deepEqual(await steps(), ["3/7", "step 1 of 3", 1]);
    await page.click("#slide-counter");
    assert.equal((await state()).page, 2, "the slide counter changed slides");
    assert.equal(await page.$eval("#goto", (e) => e.open), false, "the slide counter opened the go-to dialog");
    // Each step here has a window of its own; the talk bar spans all three.
    await press("ArrowRight");
    assert.deepEqual(await steps(), ["3/7", "step 2 of 3", 2]);
    assert.equal(await page.$eval("#pace-slide", (e) => e.title), "This slide: planned 03:30–04:10, 40 s");
    await press("ArrowLeft");
    await press("Shift+PageDown");
    assert.equal((await state()).page, 5);
    assert.deepEqual(await steps(), ["4/7", null, 0]);
    await press("ArrowLeft");
    assert.equal((await state()).page, 2);
  });

  await check("the talk bar keeps the whole timed slide visible while the yellow slice follows each step", async () => {
    const timingSpan = (selector) => page.$eval(`#talkbar ${selector}`, (element) => {
      const { left, width } = element.getBoundingClientRect();
      return { left, width, hidden: element.hidden, color: getComputedStyle(element).backgroundColor };
    });
    const whole = await timingSpan(".slide-window");
    assert.equal(whole.hidden, false);
    assert.equal(whole.color, "rgba(255, 214, 10, 0.3)");
    // The demo plans 60, 40 and 50 seconds for these three steps.
    for (const [start, length] of [[0, 60], [60, 40], [100, 50]]) {
      const active = await timingSpan(".window");
      assert.deepEqual(await timingSpan(".slide-window"), whole);
      assert.equal(active.hidden, false);
      assert.equal(active.color, "rgb(255, 214, 10)");
      assert.ok(Math.abs(active.left - whole.left - whole.width * start / 150) < 1, `step at ${start}s starts in the wrong place`);
      assert.ok(Math.abs(active.width - whole.width * length / 150) < 1, `step at ${start}s has the wrong width`);
      await press("ArrowRight");
    }
    assert.equal((await timingSpan(".slide-window")).hidden, true);
    assert.equal((await timingSpan(".window")).hidden, false);
    await press("ArrowLeft");
  });

  await check("hidden slide is skipped", async () => {
    await press("End");
    assert.equal((await state()).page, 8);
    assert.equal(await text("#slide-counter .slide-num"), "7/7");
    assert.equal(await page.$eval("#next", (e) => e.classList.contains("backup")), true);
    await press("ArrowRight");
    assert.equal(await text("#slide-counter .slide-num"), "8/8");
    assert.equal(await text("#slide-counter .backup-tag"), "backup");
    await press("ArrowLeft");
    await press("ArrowLeft");
    assert.equal((await state()).page, 6);
    await press("ArrowRight");
    assert.equal((await state()).page, 8);
    await press("ArrowLeft");
  });

  await page.screenshot({ path: `${out}/presenter.png` });

  if (mode !== "site") {
    await check("blocked, the window that comes with the deck is left to its button, with no error", async () => {
      assert.equal((await browser.pages()).length, 1, "a window opened");
      assert.equal(await text("#audience-button"), "Projector");
      assert.equal(await page.$eval("#error", (e) => e.hidden), true);
    });
    await page.evaluate(() => (window.open = window.allowed));
  }
  const popupTarget = browser.waitForTarget((t) => t.opener() === page.target(), { timeout: 10000 });
  if (mode !== "site") await press("o");
  const audience = await (await popupTarget).page();
  watch(audience, "audience");
  await check(mode === "site" ? "the audience window opens with the deck and shows the slide" : "o opens the audience window, and it shows the slide", async () => {
    await audience.waitForFunction(() => document.querySelector("#stage canvas")?.width > 0, { timeout: 10000 });
    await new Promise((r) => setTimeout(r, 800));
    assert.ok(await painted(audience, "#stage canvas"), "audience slide is blank");
  });

  if (mode === "site") {
    await check("the audience opens on this screen; Shift+W makes it fullscreen on another, or where it was moved", async () => {
      const where = () => audience.evaluate(() => ({ x: screenX, w: outerWidth, full: !!document.fullscreenElement }));
      const full = (on) => audience.waitForFunction((on) => !!document.fullscreenElement === on, { timeout: 5000 }, on);
      assert.ok((await where()).x < 1440, "audience not on the presenter's screen");
      await page.screenshot({ path: `${out}/audience-open.png` });
      await press("Shift+W");
      await full(true);
      assert.deepEqual(await where(), { x: 1440, w: 1920, full: true });
      await audience.evaluate(() => document.exitFullscreen());
      await full(false);
      // Out of fullscreen, it stays on that screen rather than going back behind the presenter.
      await audience.waitForFunction(() => screen.availLeft === 1440, { timeout: 3000 });
      // Dragged to the third screen first: fullscreen there.
      await audience.evaluate(() => moveTo(3400, 50));
      await audience.waitForFunction(() => screen.availLeft === 3360);
      await press("Shift+W");
      await full(true);
      assert.deepEqual(await where(), { x: 3360, w: 1280, full: true });
      await audience.evaluate(() => document.exitFullscreen());
      await full(false);
    });
  }

  await check("Shift+W makes the audience fullscreen, pressed in either window, and so does its button", async () => {
    const exit = () => audience.evaluate(() => document.fullscreenElement && document.exitFullscreen());
    const shiftW = async (p) => {
      await p.keyboard.down("Shift");
      await p.keyboard.press("W");
      await p.keyboard.up("Shift");
    };
    const full = (on) => audience.waitForFunction((on) => !!document.fullscreenElement === on, { timeout: 3000 }, on);
    await exit();
    await audience.bringToFront();
    await shiftW(audience);
    await full(true);
    await exit();
    await page.bringToFront();
    await shiftW(page);
    await full(true);
    // A selected preparation action stays selected; the fullscreen shortcut still toggles.
    await page.waitForSelector("#audience-button.on", { timeout: 3000 });
    await page.click("#audience-button");
    await full(true);
    await exit();
    await page.click("#audience-button");
    await full(true);
    await exit();
  });

  await check("Esc steps back: the help, then the laser, then the presenter's fullscreen; never the audience's", async () => {
    const full = (p, on) => p.waitForFunction((on) => !!document.fullscreenElement === on, { timeout: 3000 }, on);
    await press("Shift+W");
    await full(audience, true);
    await press("w");
    await full(page, true);
    await press("l", "?");
    await press("Escape");
    assert.equal(await page.$eval("#help", (e) => e.hidden), true, "the help stayed");
    assert.equal(await page.evaluate(() => !!document.fullscreenElement), true, "the first Esc left fullscreen");
    await press("Escape");
    assert.equal((await state()).laser, false);
    assert.equal(await page.evaluate(() => !!document.fullscreenElement), true, "the second Esc left fullscreen");
    await press("Escape");
    await full(page, false);
    // Pressed in the audience window, the same, and the room keeps its slide. (On with pdfpc's 2, this time.)
    await press("2");
    await audience.bringToFront();
    await audience.keyboard.press("Escape");
    await page.waitForFunction(() => !window.pdfpcnic.state.laser, { timeout: 3000 });
    await audience.keyboard.press("Escape");
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(await audience.evaluate(() => !!document.fullscreenElement), true, "Esc took the audience out of fullscreen");
    await audience.evaluate(() => document.exitFullscreen());
    await full(audience, false);
    await page.bringToFront();
  });

  await check("On one screen, Esc ends the audience's fullscreen too, the laser first", async () => {
    const full = (on) => audience.waitForFunction((on) => !!document.fullscreenElement === on, { timeout: 3000 }, on);
    await page.evaluate(() => Object.defineProperty(screen, "isExtended", { get: () => false, configurable: true }));
    try {
      await press("Shift+W");
      await full(true);
      await press("l");
      await audience.bringToFront();
      await audience.keyboard.press("Escape");
      await page.waitForFunction(() => !window.pdfpcnic.state.laser, { timeout: 3000 });
      assert.equal(await audience.evaluate(() => !!document.fullscreenElement), true, "the first Esc left fullscreen");
      await audience.keyboard.press("Escape");
      await full(false);
    } finally {
      await page.evaluate(() => delete screen.isExtended);
      await page.bringToFront();
    }
  });

  await check("freeze holds the audience on its slide", async () => {
    await press("f", "ArrowRight");
    const s = await state();
    assert.equal(s.frozen, 6);
    assert.equal(s.page, 8);
    // Said over the current slide, and marked in the strip.
    assert.equal(await text("#audience-state strong"), "Frozen on slide 5");
    assert.equal(await text("#audience-state .hint-button"), "Freeze");
    assert.equal(await page.$eval("#strip li.frozen .num", (e) => e.textContent), "5");
    await press("f");
    assert.equal((await state()).frozen, null);
  });

  await check("black screen covers the audience", async () => {
    await press("b");
    assert.equal(await audience.$eval("#black", (e) => e.hidden), false);
    assert.equal(await text("#audience-state strong"), "Screen black");
    assert.equal(await text("#audience-state .hint-button"), "Black");
    await press("b");
    assert.equal(await audience.$eval("#black", (e) => e.hidden), true);
    assert.equal(await page.$eval("#audience-state", (e) => e.hidden), true);
  });

  await check("a presentation remote: . is black, F5 reloads nothing, in either window and over a dialog", async () => {
    await press(".");
    assert.equal(await audience.$eval("#black", (e) => e.hidden), false);
    await press(".");
    assert.equal(await audience.$eval("#black", (e) => e.hidden), true);
    // Whether F5 was kept from the browser; null if it never arrived.
    const f5 = async (win) => {
      await win.bringToFront();
      await win.evaluate(() => {
        window.f5Blocked = null;
        addEventListener("keydown", (e) => (window.f5Blocked = e.defaultPrevented), { once: true });
      });
      await win.keyboard.press("F5");
      return win.evaluate(() => window.f5Blocked);
    };
    assert.equal(await f5(audience), true, "F5 left to the browser in the audience window");
    assert.equal(await f5(page), true, "F5 left to the browser");
    await press(",");
    assert.equal(await f5(page), true, "F5 left to the browser with settings open");
    await press("Escape");
  });

  await check("laser follows the presenter's mouse onto the audience; the mouse over the audience window doesn't move it", async () => {
    await press("Home", "l");
    const box = await (await page.$("#current canvas")).boundingBox();
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await new Promise((r) => setTimeout(r, 150));
    const laser = await audience.$eval(".laser-dot", (e) => ({ hidden: e.hidden, left: e.offsetLeft, w: e.offsetWidth }));
    assert.equal(laser.hidden, false);
    const stage = await audience.$eval("#stage canvas", (c) => ({ left: c.offsetLeft, w: c.clientWidth }));
    assert.ok(Math.abs(laser.left + laser.w / 2 - (stage.left + stage.w / 2)) < 4, "laser not centered");
    await page.screenshot({ path: `${out}/laser.png` });
    await audience.screenshot({ path: `${out}/audience.png` });
    const at = (await state()).laserAt;
    await audience.mouse.move(20, 20);
    await new Promise((r) => setTimeout(r, 150));
    assert.deepEqual((await state()).laserAt, at);
    await press("1");
  });

  await check("overview opens from Help or v and picks with arrows and Enter", async () => {
    await press("?");
    await page.click('#help [data-action="overview"]');
    await page.click('#overview [data-action="overview"]');
    assert.equal(await page.$eval("#overview", (e) => e.hidden), true);
    await press("v");
    assert.equal(await page.$eval("#overview", (e) => e.hidden), false);
    await new Promise((r) => setTimeout(r, 600));
    await page.screenshot({ path: `${out}/overview.png` });
    await press("PageDown");
    assert.equal((await state()).page, 0, "Page Down changed the live slide while in overview");
    await press("ArrowRight", "Enter");
    assert.equal(await page.$eval("#overview", (e) => e.hidden), true);
    assert.equal((await state()).page, 2);
  });

  await check("go to slide with g", async () => {
    await press("g");
    await page.keyboard.type("5");
    await press("Enter");
    assert.equal((await state()).page, 6);
    assert.match(await text("#notes"), /各位老师好/);
  });

  await check("a note's length becomes the pace panel", async () => {
    // Slide 5 of the demo takes 2:00, 06:30 → 08:30 when added up, of a 10 minute talk planned to 09:30.
    assert.equal(await page.$eval("#pace-slide", (e) => e.title), "This slide: planned 06:30–08:30, 2:00");
    assert.match(await page.$eval("#finish", (e) => e.title), /^Where the talk would end at this pace: .+\. Planned to end at 09:30; target 10:00\. Click \(e\) for how early or late\.$/);
    assert.match(await page.$eval("#notes > :first-child", (e) => e.textContent), /^各位老师好/);
    // Its reference in grey, and under the next slide (7: 6 is hidden), how that one starts, in grey too.
    assert.deepEqual(await page.$$eval("#notes-body .ref", (refs) => refs.map((e) => [e.textContent.slice(0, 3), getComputedStyle(e).color])), [["ref", "rgb(142, 142, 147)"]]);
    assert.match(await text("#next-notes"), /^The end slide/);
    assert.equal(await page.$eval("#next-notes", (e) => getComputedStyle(e).color), "rgb(142, 142, 147)");
    assert.equal(await page.$eval("#next-notes", (e) => getComputedStyle(e).overflowY), "auto", "the next notes don't scroll");
    const at = (s) => page.evaluate((s) => (window.pdfpcnic.state.timer = { startedAt: Date.now() - s * 1000, pausedAt: null, pausedFor: 0 }), s);
    const settle = () => new Promise((r) => setTimeout(r, 400));
    // Come back to the slide at `s` seconds into the talk, afresh: setting the
    // clock back first wipes each slide's time, as a reset would.
    const reach = async (s) => {
      await at(0);
      await settle();
      await press("Shift+PageUp");
      await at(s);
      await press("Shift+PageDown");
      await settle();
    };
    const cls = (sel) => page.$eval(sel, (e) => e.className);
    const fill = () => cls("#talkbar .spent");
    // By the clock, where the talk would end if you moved on now, colored by the pace. Reached
    // on time, with its two minutes ahead and the plan's 30 s of spare time:
    // moving on now would end 2:30 early, at 7:30.
    await reach(390);
    assert.match(await text("#finish"), /^7:(29|30)$/);
    assert.match(await cls("#finish"), /t-early/);
    assert.match(await page.$eval("#finish", (e) => e.title), /: 2:(29|30) early\./);
    assert.match(await fill(), /t-early/);
    // The talk's line lies along the next slide's foot, edge to edge, as this slide's along the current one's,
    // and runs on paler to where the talk would end: 2:30 before the target, on a scale of 11:00.
    const line = await page.evaluate(() => {
      const bar = document.querySelector("#talkbar");
      const [b, c] = [bar.getBoundingClientRect(), document.querySelector("#next canvas").getBoundingClientRect()];
      return { left: b.left - c.left, right: b.right - c.right, top: b.top - c.bottom, end: (bar.querySelector(".projected").getBoundingClientRect().right - b.left) / b.width };
    });
    assert.ok(line.left === 0 && line.right === 0 && line.top === 0, `the line isn't along the next slide's foot: ${JSON.stringify(line)}`);
    assert.ok(Math.abs(line.end - 450 / 660) < 0.01, `projected end at ${line.end}`);
    assert.match(await cls("#talkbar .projected"), /t-early/);
    // Where the talk would end at the clock's right, and over it the red line's time, the target end.
    assert.match(await text("#finish"), /^7:(29|30)$/);
    assert.equal(await text("#target-at"), "10:00");
    const above = await page.evaluate(() => {
      const [t, f] = ["#target-at", "#finish"].map((s) => document.querySelector(s).getBoundingClientRect());
      return { right: Math.round(t.right - f.right), above: t.bottom <= f.top };
    });
    assert.ok(above.right === 0 && above.above, `the target end isn't over where the talk would end: ${JSON.stringify(above)}`);
    // A minute into its two: half the spoken characters dim, none of the reference.
    await at(450);
    await settle();
    // The edge is sharp, as a typewriter's: one highlight, no shades.
    const dim = () =>
      page.evaluate(() => {
        const said = [...(CSS.highlights.get("spoken") ?? [])].map((r) => r.toString()).join("").replace(/\s/g, "");
        if (!said) return null;
        const first = document.querySelector("#notes-body p").textContent.replace(/\s/g, "");
        return { share: said.length / first.length, inFirst: first.startsWith(said), shades: CSS.highlights.size };
      });
    const half = await dim();
    assert.ok(half && Math.abs(half.share - 0.5) < 0.05 && half.inFirst && half.shades === 1, `notes dimmed: ${JSON.stringify(half)}`);
    // This slide's line moves on several times a second, not once, and stops with the clock.
    const widths = async () => {
      const seen = new Set();
      for (let i = 0; i < 10; i++) {
        seen.add(await page.$eval("#slide-fill", (e) => e.getBoundingClientRect().width));
        await new Promise((r) => setTimeout(r, 100));
      }
      return seen.size;
    };
    assert.ok((await widths()) >= 4, "the line moves in steps of a second");
    await press("p");
    assert.equal(await widths(), 1);
    await press("p");
    await press(",");
    await page.click('#set-dim [data-dim="off"]');
    assert.equal(await dim(), null);
    await page.click("#set-defaults");
    await press("Escape");
    // Fifty seconds over both the slide's time and the projected target, inside the default late margin.
    await reach(420);
    await at(590);
    await settle();
    assert.match(await cls("#slide-fill"), /t-on/);
    assert.match(await fill(), /t-on/);
    await page.click("#finish");
    assert.equal(await text("#finish"), "on time");
    await press("e");
    await press(",");
    assert.deepEqual(await page.$$eval("#set-early, #set-late", (inputs) => inputs.map((input) => input.value)), ["60", "60"]);
    await page.$eval("#set-late", (input) => {
      input.value = 30;
      input.dispatchEvent(new Event("input"));
    });
    assert.equal(await page.$eval("#set-early", (input) => input.value), "60");
    assert.match(await cls("#slide-fill"), /t-late/);
    assert.match(await cls("#finish"), /t-late/);
    await page.click("#set-defaults");
    assert.match(await cls("#slide-fill"), /t-on/);
    await press("Escape");
    // Reached 1:30 into its window: moving on now ends a minute early, which
    // is within the early margin.
    await reach(480);
    assert.match(await cls("#finish"), /t-on/);
    // 2:30 on it: the slide is 30 s over, inside its margin; the talk would end 1:30 late, serious.
    await at(630);
    await settle();
    assert.match(await cls("#slide-fill"), /t-on/);
    assert.match(await page.$eval("#finish", (e) => e.title), /: 1:3\d late\./);
    assert.match(await cls("#finish"), /t-serious/);
    // 4:00 on it: two minutes over, very serious; the talk would end 3:00 late.
    await at(720);
    await settle();
    assert.match(await cls("#slide-fill"), /t-severe/);
    assert.match(await page.$eval("#finish", (e) => e.title), /: 3:0\d late\./);
    assert.match(await fill(), /t-severe/);
    assert.match(await text("#finish"), /^13:0\d$/);
    assert.deepEqual(await page.$$eval("#timer, #finish", (es) => es.map((e) => getComputedStyle(e).fontWeight)), ["300", "300"], "a clock is bold");
    // Clicked, or e, where the talk would end says how early or late instead, and back.
    await page.hover("#finish");
    await new Promise((r) => setTimeout(r, 450));
    assert.equal(await page.$("#strip.open"), null, "the thumbnails covered the projected-end button");
    await page.click("#finish");
    assert.match(await text("#finish"), /^3:0\d late$/);
    assert.match(await page.$eval("#finish", (e) => e.title), /^How early or late/);
    await press("e");
    assert.match(await text("#finish"), /^13:0\d$/);
    await press("p");
    // t turns the clock to the time of day, and only the clock. t again, back
    // on the talk's clock.
    await press("t");
    const day = (ms) =>
      page.evaluate(
        (ms) =>
          [0, 2000].map((d) =>
            new Date(ms - d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " "),
          ),
        ms,
      );
    assert.ok((await day(Date.now())).includes(await text("#timer")), "the clock as the time of day");
    assert.match(await text("#finish"), /^13:0\d$/, "the talk's end stays on the talk's clock");
    assert.equal(await text("#target-at"), "10:00", "the target stays on the talk's clock");
    assert.match(await text("#timer"), /^\d{1,2}:\d\d [AP]M$/, "a time of day says AM or PM, not to be taken for the clock");
    // The whole row fits on its line, however wide the times.
    const row = await page.$eval(".clock", (e) => [e.scrollWidth, e.clientWidth]);
    assert.ok(row[0] <= row[1], `the clock's row overflows: ${row}`);
    await press("t");
    await new Promise((r) => setTimeout(r, 1500));
    assert.match(await text("#timer"), /^0:12:\d\d$/);
    assert.match(await text("#finish"), /^13:0\d$/);
    assert.equal(await text("#target-at"), "10:00");
    // A click does what t does, and leaves the timer as it was. Settings holds the clock and the talk's end apart.
    const place = () => page.$eval(".clock", (e) => [...e.children].map((c) => c.getBoundingClientRect().top).join());
    const [placed, paused] = [await place(), (await state()).timer.pausedAt];
    await page.click("#timer");
    assert.match(await text("#timer"), /^\d{1,2}:\d\d [AP]M$/, "a click on the clock shows the time of day");
    assert.match(await text("#finish"), /^13:0\d$/, "the talk's end stays on the talk's clock");
    assert.equal(await place(), placed);
    assert.equal((await state()).timer.pausedAt, paused, "a click on the clock paused or resumed it");
    await page.click("#timer");
    assert.match(await text("#timer"), /^0:12:\d\d$/);
    const shownOn = (id) => page.$eval(`#${id} button.on`, (b) => b.textContent);
    await press(",");
    assert.deepEqual([await shownOn("set-times"), await shownOn("set-end")], ["Elapsed", "Time"]);
    await page.click('#set-end [data-end="pace"]');
    assert.deepEqual([await shownOn("set-times"), await shownOn("set-end")], ["Elapsed", "Early / late"]);
    await page.click('#set-times [data-times="day"]');
    assert.deepEqual([await shownOn("set-times"), await shownOn("set-end")], ["Time of day", "Early / late"]);
    await page.click('#set-times [data-times="clock"]');
    await page.click('#set-end [data-end="time"]');
    await press("Escape");
    assert.match(await text("#timer"), /^0:12:\d\d$/);
    assert.match(await text("#finish"), /^13:0\d$/);
    await press("p");
    await page.screenshot({ path: `${out}/pace-late.png` });
    // A slide keeps its time over visits: on to the end slide for a minute and
    // back, it's still two minutes over, then counts on.
    await press("Shift+PageDown");
    await at(780);
    await press("Shift+PageUp");
    await at(790);
    await settle();
    assert.match(await cls("#slide-fill"), /t-severe/);
    // A backup slide runs against its own length and isn't on the plan: the
    // talk would go on from slide 5, so the detour counts as late.
    await press("g");
    await page.keyboard.type("8");
    await press("Enter");
    await at(805);
    await settle();
    assert.equal(await page.$eval("#pace-slide", (e) => e.title), "This slide: 30 s, off the talk's plan");
    assert.match(await page.$eval("#notes > :first-child", (e) => e.textContent), /^Backup material/);
    const share = await page.$eval("#slide-fill", (e) => e.getBoundingClientRect().width / e.parentElement.getBoundingClientRect().width);
    assert.ok(Math.abs(share - 0.5) < 0.05, `backup line at ${share}`);
    assert.match(await page.$eval("#finish", (e) => e.title), /: 4:2\d late\./);
    // Back on slide 5, its own time picks up where it stopped.
    await press("Shift+Backspace");
    await settle();
    assert.match(await cls("#slide-fill"), /t-severe/);
    // Fixed scale: 10:00 plus 10% room, so the target sits at 1/1.1, and this
    // slide's planned part (06:30–08:30) in yellow where planned.
    const where = await page.$eval("#talkbar", (bar) => {
      const b = bar.getBoundingClientRect();
      const f = (e) => [(e.getBoundingClientRect().left - b.left) / b.width, (e.getBoundingClientRect().right - b.left) / b.width];
      return { target: f(bar.querySelector(".target")), mine: f(bar.querySelector(".window")) };
    });
    const near = (a, b) => Math.abs(a - b) < 0.01;
    assert.ok(near(where.target[0], 0.909), `target at ${where.target}`);
    assert.ok(near(where.mine[0], 390 / 660) && near(where.mine[1], 510 / 660), `this slide at ${where.mine}`);
    // 50 s early: on time with a minute of slack, early with 5% (30 s here).
    await reach(490);
    assert.match(await cls("#finish"), /t-on/);
    await page.screenshot({ path: `${out}/pace.png` });
    await press(",");
    await page.click('#set-unit [data-unit="share"]');
    assert.match(await page.$eval("#set-early + output", (e) => e.textContent), /^\d+% \(/);
    await page.$eval("#set-early", (e) => {
      e.value = 5;
      e.dispatchEvent(new Event("input"));
    });
    assert.match(await cls("#finish"), /t-early/);
    await page.click("#set-defaults");
    assert.match(await cls("#finish"), /t-on/);
    assert.equal(await page.$eval('#set-unit [data-unit="time"]', (e) => e.classList.contains("on")), true);
    await press("Escape");
  });

  const cta = (sel) => page.$eval(sel, (e) => e.classList.contains("cta"));
  const toggle = () => page.$eval("#timer-toggle > :not(.off)", (e) => e.firstChild.textContent.trim());
  const ctaIs = (sel, on) => page.waitForFunction((sel, on) => document.querySelector(sel).classList.contains("cta") === on, { timeout: 5000 }, sel, on);

  await check("the button in the notes bar pauses and resumes the timer; the slide indicator explains how to continue", async () => {
    assert.equal(await toggle(), "Pause");
    const notesHeight = () => page.$eval("#next-notes", (e) => e.getBoundingClientRect().height);
    const running = await notesHeight();
    await page.click("#timer-toggle");
    assert.ok((await state()).timer.pausedAt > 0);
    assert.equal(await toggle(), "Resume");
    assert.equal(await page.$eval("#timer-state", (e) => e.hidden), false);
    assert.equal(await text("#timer-state strong"), "Clock paused");
    assert.equal(await text("#timer-state span"), "Click Resume p");
    assert.equal(await text("#timer-state .hint-button"), "Resume");
    assert.equal(await text("#timer-state kbd"), "p");
    assert.equal(await cta("#timer-toggle"), true);
    assert.equal(await page.$eval("#timer-toggle", (e) => getComputedStyle(e).borderColor), "rgb(168, 85, 247)");
    // Pausing affects the clock only; audience notices can coexist with it.
    assert.equal((await state()).black, false);
    assert.equal((await state()).frozen, null);
    await press("f");
    assert.equal(await page.$eval("#audience-state", (e) => e.hidden), false);
    assert.equal(await text("#audience-state span"), "Click Freeze f to unfreeze");
    assert.equal(await text("#audience-state kbd"), "f");
    const cardLayout = () => page.evaluate(() => {
      const [audience, timer] = ["#audience-state", "#timer-state"].map((s) => document.querySelector(s));
      const [a, t] = [audience, timer].map((e) => e.getBoundingClientRect());
      const slide = document.querySelector("#current").getBoundingClientRect();
      return {
        joined: a.right === t.left && a.top === t.top && a.bottom === t.bottom,
        anchored: Math.abs(slide.bottom - a.bottom - 16) < 1,
        visible: a.left >= slide.left && t.right <= slide.right && a.top >= slide.top,
        sharp: [audience, timer].every((e) => getComputedStyle(e).borderRadius === "0px"),
        keycaps: [audience, timer].every((e) => /monospace/.test(getComputedStyle(e.querySelector("kbd")).fontFamily)),
      };
    });
    const expectedCards = { joined: true, anchored: true, visible: true, sharp: true, keycaps: true };
    assert.deepEqual(await cardLayout(), expectedCards);
    const viewport = page.viewport();
    try {
      await page.setViewport({ width: 320, height: 480 });
      assert.deepEqual(await cardLayout(), expectedCards, "frozen at 320×480");
      await press("b");
      assert.deepEqual(await cardLayout(), expectedCards, "black and frozen at 320×480");
    } finally {
      await page.setViewport(viewport);
      if ((await state()).black) await press("b");
      await press("f");
    }
    assert.doesNotMatch(await text("#guide"), /Paused:|click Resume|press s to start/);
    // The hint and the target end read as large as the buttons' labels.
    const sizes = await page.evaluate(() => ["#guide", "#target-at", "#timer-toggle"].map((s) => getComputedStyle(document.querySelector(s)).fontSize));
    assert.deepEqual(sizes, ["15px", "15px", "15px"]);
    // A line too long for the column wraps, whole, and moves neither the buttons nor the clock.
    const wrapped = await page.evaluate(() => {
      const guide = document.querySelector("#guide");
      const at = () => ["#timer", ".foot"].map((s) => document.querySelector(s).getBoundingClientRect().top).join();
      const [before, height, text] = [at(), guide.offsetHeight, guide.textContent];
      guide.textContent = "A line far too long for its column. ".repeat(6);
      const result = { same: at() === before, taller: guide.offsetHeight > height, whole: guide.scrollHeight <= guide.clientHeight && guide.scrollWidth <= guide.clientWidth };
      guide.textContent = text;
      return result;
    });
    assert.deepEqual(wrapped, { same: true, taller: true, whole: true });
    assert.equal(await page.$eval("#timer", (e) => e.classList.contains("paused")), true);
    // The guide's line is kept while empty: the next notes over it keep their size.
    assert.equal(await notesHeight(), running);
    // Resume stays prominent when paused, including once the audience is ready.
    assert.equal(await cta("#timer-reset"), false);
    assert.equal(await cta("#audience-button"), false);
    await press("Shift+W");
    await ctaIs("#timer-reset", false);
    assert.equal(await cta("#audience-button"), false);
    assert.equal(await cta("#timer-toggle"), true);
    await page.click("#timer-toggle");
    assert.equal((await state()).timer.pausedAt, null);
    assert.equal(await page.$eval("#timer-state", (e) => e.hidden), true);
    assert.equal(await cta("#timer-toggle"), false);
    await ctaIs("#timer-reset", false);
    await page.click("#timer-toggle");
    assert.ok((await state()).timer.pausedAt > 0);
    await page.click("#timer-toggle");
    assert.equal((await state()).timer.pausedAt, null);
  });

  // Nothing under the clock comes and goes: the talk bar stays put whatever the clock does.
  const barTop = () => page.$eval("#talkbar", (e) => e.getBoundingClientRect().top);
  const runningTop = await barTop();

  await check("reset: Shift+R only while paused, the button with a second click while running", async () => {
    const running = (await state()).timer.startedAt;
    await press("Shift+R");
    assert.equal((await state()).timer.startedAt, running);
    const toastStyle = await page.$eval("#toast", (e) => {
      const style = getComputedStyle(e);
      const rect = e.getBoundingClientRect();
      return {
        warn: e.classList.contains("warn"),
        topAnchored: rect.top < 80,
        sharp: style.borderRadius === "0px",
        fontSize: style.fontSize,
        buttons: [...e.querySelectorAll(".hint-button")].map((b) => b.textContent),
        key: e.querySelector("kbd")?.textContent ?? null,
      };
    });
    assert.deepEqual(toastStyle, {
      warn: true,
      topAnchored: true,
      sharp: true,
      fontSize: "15px",
      buttons: ["Pause", "Reset"],
      key: "p",
    });
    await page.click("#timer-reset");
    assert.equal((await state()).timer.startedAt, running, "one click reset a running timer");
    assert.match(await text("#timer-reset"), /^Click again/);
    await page.click("#timer-reset");
    assert.equal((await state()).timer.startedAt, null);
    assert.equal(await text("#timer"), "0:00:00");
    assert.equal(await text("#toast"), "Clock reset to 0:00:00.");
    assert.equal(await toggle(), "Start");
    assert.equal(await page.$eval("#timer-state", (e) => e.hidden), false);
    assert.equal(await text("#timer-state strong"), "Clock not started");
    assert.equal(await text("#timer-state span"), "Click Start s");
    assert.equal(await text("#timer-state kbd"), "s");
    assert.equal(await page.$eval("#timer-toggle", (e) => getComputedStyle(e).borderColor), "rgb(168, 85, 247)");
    assert.equal(await cta("#timer-toggle"), true, "Start doesn't stand out before the talk");
    assert.equal(await page.$eval("#timer-reset", (e) => e.disabled), true);
    assert.equal(await barTop(), runningTop);
    await press("ArrowRight", "ArrowLeft");
    assert.equal((await state()).timer.startedAt, null);
    await page.click("#timer-toggle");
    assert.ok((await state()).timer.startedAt > 0);
    await press("p");
    assert.equal(await barTop(), runningTop);
    await page.screenshot({ path: `${out}/paused.png` });
    await page.click("#timer-reset");
    assert.equal((await state()).timer.startedAt, null, "one click didn't reset a paused timer");
    await press("s");
    assert.ok((await state()).timer.startedAt > 0);
  });

  await check("back on slide 1 with time on the clock, Reset is offered", async () => {
    assert.equal(await cta("#timer-reset"), false);
    await press("Home");
    assert.match(await text("#guide"), /from a rehearsal: click Reset/);
    assert.equal(await text("#guide .hint-button"), "Reset");
    assert.equal(await page.$eval("#guide", (e) => e.classList.contains("next")), true);
    assert.equal(await cta("#timer-reset"), true);
    assert.equal(await cta("#timer-toggle"), false);
    assert.equal(await barTop(), runningTop);
    await page.screenshot({ path: `${out}/stale-clock.png` });
    // The audience out of fullscreen: neither a preparation mode nor Reset is highlighted.
    await audience.evaluate(() => document.exitFullscreen());
    await ctaIs("#timer-reset", false);
    assert.equal(await cta("#audience-button"), false);
    await press("g");
    await page.keyboard.type("5");
    await press("Enter");
    assert.equal((await state()).page, 6);
    assert.equal(await cta("#timer-reset"), false);
  });

  await check("Save run keeps a run's times; dropped back, the plan is compared with them, the clock standing still", async () => {
    const downloads = resolve(out, "downloads");
    rmSync(downloads, { recursive: true, force: true });
    mkdirSync(downloads, { recursive: true });
    const cdp = await browser.target().createCDPSession();
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
    // Comparison keeps the controls' rows, counter and clock in place. The footer's
    // Save run label widens to End comparison, so Help may move along that row.
    const spots = () =>
      page.$$eval(".slide-tools button, .timer-controls button, .foot button, #slide-counter, #timer, #guide", (els) =>
        els.map((e) => [e.id || e.dataset.action, e.closest(".foot") ? null : Math.round(e.getBoundingClientRect().x), Math.round(e.getBoundingClientRect().y)]),
      );
    // A second and a half on this slide, so the run has some time to save, however quick the checks before.
    assert.equal(await page.$eval("#save-run", (e) => e.hidden), true);
    await new Promise((r) => setTimeout(r, 1500));
    await press("End");
    await textMatches("#guide", /^Click Save run to keep this run's times, to compare with the plan\.$/);
    assert.equal(await page.$eval("#guide", (e) => e.className), "guide hint");
    const before = await spots();
    await page.click("#save-run");
    let saved;
    for (let i = 0; i < 50 && !saved; i++) {
      await new Promise((r) => setTimeout(r, 100));
      saved = readdirSync(downloads).find((f) => /^demo-\d{8}-\d{4}\.pdfpc$/.test(f));
    }
    assert.ok(saved, `no run file in ${readdirSync(downloads)}`);
    const run = JSON.parse(readFileSync(join(downloads, saved), "utf8"));
    assert.equal(run.endSlide, 6);
    // Lengths only.
    for (const p of run.pages) if (p.note) assert.match(p.note, /^\[\d+s\]$/);
    assert.ok(run.pages.some((p) => p.note), "no slide took time");
    assert.equal(await text("#guide"), "Last planned slide: backup slides follow.", "saved, the guide stops asking");
    await press("ArrowRight");
    assert.equal(await page.$eval("#save-run", (e) => e.hidden), true, "Save run showed on a backup slide");
    await press("ArrowLeft");

    await input.uploadFile(join(downloads, saved));
    await page.waitForSelector("#presenter.comparing", { timeout: 5000 });
    assert.equal(await text("#guide"), `Comparing with ${saved}.`);
    assert.match(await text("#compare-slide"), /^1:00 [\d:]+( s)? [+−]/, `the end slide: planned 1:00, then the run's, then the difference: ${await text("#compare-slide")}`);
    assert.match(await text("#compare-talk"), /^9:30 /);
    assert.equal(await text("#next-notes"), "", "times only: no notes");
    assert.deepEqual(await spots(), before);
    // The slide's line as the run would have left it: the end slide took less than its minute, so part-filled, in blue.
    const fill = await page.$eval("#slide-fill", (e) => [e.className, e.style.transform]);
    assert.match(fill[0], /t-early/);
    assert.match(fill[1], /^scaleX\(0(\.\d+)?\)$/);
    // Each thumbnail has its slide's line too; the hidden slide, given no time either way, none.
    const lines = () => page.$$eval(".strip .cmp", (els) => els.filter((e) => !e.hidden).length);
    assert.equal(await lines(), 7);
    // The clock stands still, paused, and its keys and buttons leave it so.
    const clock = await text("#timer");
    const timer = (await state()).timer;
    assert.ok(timer.pausedAt !== null, "the clock wasn't paused");
    await press("p", "Shift+R", "s");
    await new Promise((r) => setTimeout(r, 1200));
    assert.equal(await text("#timer"), clock);
    assert.deepEqual((await state()).timer, timer);
    assert.deepEqual(await page.$$eval("#timer-toggle, #timer-reset", (els) => els.map((e) => e.disabled)), [true, true]);
    assert.equal(await page.$eval("#timer-state", (e) => e.hidden), true);
    assert.equal(await cta("#timer-toggle"), false);
    assert.equal(await text("#save-run"), "End comparison");
    await page.screenshot({ path: `${out}/compare-run.png` });

    // Another export of the notes: the words each note doesn't share, marked.
    const v2 = JSON.parse(readFileSync("demo/demo.pdfpc", "utf8"));
    assert.match(v2.pages[8].note, /marks the planned end/);
    v2.pages[8].note = v2.pages[8].note.replace("marks the planned end", "signals the planned end");
    writeFileSync(`${out}/demo-v2.pdfpc`, JSON.stringify(v2));
    await input.uploadFile(`${out}/demo-v2.pdfpc`);
    await textMatches("#guide", /^Comparing with demo-v2\.pdfpc\.$/);
    await textMatches("#next-notes", /signals the planned end/);
    const marked = () =>
      page.evaluate(() => ["removed", "added"].map((name) => [...(CSS.highlights.get(name) ?? [])].map((r) => r.toString())));
    assert.deepEqual(await marked(), [["marks"], ["signals"]]);
    assert.equal(await text("#compare-slide"), "1:00 1:00 same");
    assert.deepEqual(await spots(), before);
    await page.screenshot({ path: `${out}/compare-notes.png` });

    // A broken re-export leaves the active notes, comparison and paused run in place.
    const beforeInvalid = await state();
    const beforeInvalidNotes = await text("#notes");
    await page.evaluate(() => {
      const files = new DataTransfer();
      files.items.add(new File(["{"], "demo.pdfpc"));
      window.dispatchEvent(new DragEvent("drop", { dataTransfer: files, cancelable: true }));
    });
    await page.waitForSelector("#error:not([hidden])");
    assert.match(await text("#error-text"), /demo\.pdfpc.*JSON/);
    assert.equal(await text("#notes"), beforeInvalidNotes);
    assert.deepEqual(await state(), beforeInvalid);
    assert.match(await text("#guide"), /^Comparing with demo-v2\.pdfpc\.$/);
    await page.click("#error-close");

    // A new export of the deck's own file keeps the comparison, spent times, and a moved endSlide; Esc doesn't end it, End comparison does.
    await press("ArrowLeft", "Control+e");
    assert.equal((await state()).endSlide, 4);
    await page.$eval("#toast", (e) => (e.textContent = ""));
    await input.uploadFile(resolve("demo/demo.pdfpc"));
    // The notes reload, the marks gone a moment, and the guide's line the same throughout: this toast is when they're back.
    await textMatches("#toast", /^Loaded notes from demo\.pdfpc\.$/);
    assert.equal((await state()).endSlide, 4, "reloading unchanged .pdfpc lost Ctrl+E endSlide");
    const resetEnd = JSON.parse(readFileSync("demo/demo.pdfpc", "utf8"));
    resetEnd.endSlide = 5;
    writeFileSync(`${out}/demo.pdfpc`, JSON.stringify(resetEnd));
    await page.$eval("#toast", (e) => (e.textContent = ""));
    await input.uploadFile(`${out}/demo.pdfpc`);
    await textMatches("#toast", /^Loaded notes from demo\.pdfpc\.$/);
    assert.equal((await state()).endSlide, 5, "an edited endSlide in .pdfpc didn't apply");
    await page.$eval("#toast", (e) => (e.textContent = ""));
    await input.uploadFile(resolve("demo/demo.pdfpc"));
    await textMatches("#toast", /^Loaded notes from demo\.pdfpc\.$/);
    assert.equal((await state()).endSlide, 6);
    await press("End");
    await textMatches("#guide", /^Comparing with demo-v2\.pdfpc\.$/);
    assert.deepEqual(await marked(), [["marks"], ["signals"]]);
    await press("Escape");
    assert.notEqual(await page.$("#presenter.comparing"), null, "Esc ended the comparison");
    await page.click("#save-run");
    assert.equal(await page.$("#presenter.comparing"), null);
    assert.equal(await text("#save-run"), "Save run");
    assert.match(await text("#guide"), /^Click Save run/, "reloading .pdfpc lost the run's spent times");
    assert.deepEqual(await marked(), [[], []]);
    assert.match(await text("#next-notes"), /^Backup material/, "the next slide's notes are back");
    assert.equal(await lines(), 0);
    assert.deepEqual(await spots(), before);
    // Still paused: going on is the presenter's to choose.
    assert.ok((await state()).timer.pausedAt !== null);
    await press("p");
    await press("g");
    await page.keyboard.type("5");
    await press("Enter");
    assert.equal((await state()).page, 6);
  });

  await check("an error stays, its text selectable, until closed", async () => {
    writeFileSync(`${out}/notes.txt`, "not a deck");
    await (await page.$("#files")).uploadFile(`${out}/notes.txt`);
    try {
      await page.waitForSelector("#error:not([hidden])");
      assert.equal(await text("#error-text"), "notes.txt is neither a PDF nor a .pdfpc file.");
      assert.equal(await page.$eval("#error", (e) => getComputedStyle(e).pointerEvents), "auto");
      // A note comes and goes under it; the error outlasts it.
      await press("Home");
      await new Promise((r) => setTimeout(r, 5000));
      assert.equal(await page.$eval("#error", (e) => e.hidden), false);
      await page.screenshot({ path: `${out}/error.png` });
    } finally {
      await page.click("#error-close");
      assert.equal(await page.$eval("#error", (e) => e.hidden), true);
      await press("g");
      await page.keyboard.type("5");
      await press("Enter");
      assert.equal((await state()).page, 6);
    }
  });

  await check("[ and ] trade current-slide size for room for notes", async () => {
    const box = () => page.$eval("#current", (e) => e.getBoundingClientRect().height);
    const notes = () => page.$eval("#notes", (e) => e.getBoundingClientRect().height);
    const [before, room] = [await box(), await notes()];
    await press("[");
    assert.ok((await box()) < before && (await notes()) > room, "[ didn't shrink the slide");
    await press("]");
    assert.equal(await box(), before);
  });

  await check("settings: slide and notes sizes, and back to defaults", async () => {
    await page.click("#help-button");
    await page.click('#help [data-action="settings"]');
    assert.equal(await page.$eval("#help", (e) => e.hidden), true);
    assert.equal(await page.$eval("#settings", (e) => e.open), true);
    assert.equal(await page.$("#settings kbd"), null);
    const groups = await page.$$eval("#settings .settings-group", (cards) => cards.map((card) => {
      const { x, y, height, right } = card.getBoundingClientRect();
      const style = getComputedStyle(card);
      return { title: card.querySelector("h3").textContent, x, y, height, right, panel: style.backgroundColor, border: style.borderTopWidth };
    }));
    const [display, clock, pace] = groups;
    assert.deepEqual(groups.map((group) => group.title), ["Display", "Clock", "Pace colors"]);
    assert.ok(groups.every((group) => group.height > 0 && group.border === "1px" && group.panel === display.panel));
    assert.notEqual(display.panel, await page.$eval("#settings", (e) => getComputedStyle(e).backgroundColor));
    assert.ok(display.y === pace.y && display.right < pace.x && clock.x === display.x && clock.y > display.y);
    assert.deepEqual(await page.$$eval("#set-times button, #set-end button", (buttons) => buttons.map((button) => button.textContent)),
      ["Elapsed", "Time of day", "Time", "Early / late"]);
    assert.equal(await page.$eval("#set-stage + output", (e) => e.textContent), "100%");
    const width = () => page.$eval("#current", (e) => e.getBoundingClientRect().width);
    const before = await width();
    const set = (id, v) =>
      page.$eval(id, (e, v) => {
        e.value = v;
        e.dispatchEvent(new Event("input"));
      }, v);
    await set("#set-stage", 70);
    await set("#set-notes", 30);
    assert.ok(Math.abs((await width()) / before - 0.7) < 0.02, "slide didn't shrink to 70%");
    assert.equal(await page.$eval("#notes", (e) => getComputedStyle(e).fontSize), "30px");
    // Keys belong to the dialog while it's open.
    await press("ArrowRight");
    assert.equal((await state()).page, 6);
    await page.click("#set-defaults");
    assert.equal(await width(), before);
    await press("Escape");
    assert.equal(await page.$eval("#settings", (e) => e.open), false);
  });

  await check("drag handles: the slide against its notes, and the thumbnails", async () => {
    const drag = async (sel, dx, dy) => {
      const b = await (await page.$(sel)).boundingBox();
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 5 });
      await page.mouse.up();
    };
    const height = () => page.$eval("#current", (e) => e.getBoundingClientRect().height);
    // This slide's line lies along the slide's foot, edge to edge, at any size.
    const flush = async () => {
      await new Promise((r) => setTimeout(r, 100));
      const [c, t] = await page.evaluate(() =>
        ["#current canvas", ".slidebar-track"].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()),
      );
      for (const k of ["left", "right"]) assert.equal(t[k], c[k], `the line's ${k} edge isn't the slide's`);
      assert.equal(t.top, c.bottom, "the line doesn't touch the slide");
    };
    await flush();
    const before = await height();
    await drag("#stage-split", 0, -80);
    assert.ok((await height()) < before - 40, "the slide didn't shrink");
    // The next slide with it.
    const next = await page.$eval("#next", (e) => e.getBoundingClientRect().height);
    assert.ok(Math.abs(next - (await height())) < 1, `the next slide isn't as large: ${next}`);
    await flush();
    await drag("#stage-split", 0, 200);
    assert.equal(await height(), before);
    // 0 puts the layout back as at first: equal columns, the current slide full size.
    const widths = () => page.evaluate(() => ["#notes", ".side"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().width)));
    await drag("#split", -150, 0);
    await drag("#stage-split", 0, -80);
    const [notes, side] = await widths();
    assert.ok(side > notes + 100, `the columns didn't move: ${notes} ${side}`);
    await press("0");
    const [notes0, side0] = await widths();
    assert.ok(Math.abs(notes0 - side0) < 2, `the columns aren't equal: ${notes0} ${side0}`);
    assert.equal(await height(), before);
    // A cancelled pointer drag still clears .dragging.
    const cancelled = await page.evaluate(() => {
      const split = document.querySelector("#split");
      split.dispatchEvent(new PointerEvent("pointerdown", { button: 0, pointerId: 7, bubbles: true }));
      const active = split.classList.contains("dragging");
      split.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 7, bubbles: true }));
      return [active, split.classList.contains("dragging")];
    });
    assert.deepEqual(cancelled, [true, false]);
    // The thumbnails stay off the right edge until the mouse rests there, stay while it's over them, and go once it leaves.
    const shown = () => page.$eval("#strip", (e) => e.getBoundingClientRect().left < innerWidth - 50);
    const [w, h] = await page.evaluate(() => [innerWidth, innerHeight]);
    assert.equal(await shown(), false);
    await new Promise((r) => setTimeout(r, 800));
    await page.$eval("#next canvas", (c) => (window.nextSeen = c.toDataURL()));
    await page.mouse.move(w - 3, h / 2);
    await page.waitForFunction(() => document.querySelector("#strip").getBoundingClientRect().left < innerWidth - 100, { timeout: 2000 });
    await page.mouse.move(w - 60, h / 2, { steps: 5 });
    await new Promise((r) => setTimeout(r, 700));
    assert.equal(await shown(), true, "the thumbnails went while the mouse was over them");
    // Resting on one shows its slide in the next slide's place, until the mouse leaves the thumbnails.
    const [x, y] = await page.$eval("#strip li:not(.divider)", (e) => {
      e.scrollIntoView({ block: "center" });
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    });
    await page.mouse.move(x, y, { steps: 3 });
    await page.waitForFunction(() => document.querySelector("#next canvas").toDataURL() !== window.nextSeen, { timeout: 3000 });
    await page.mouse.move(w / 2, h - 5);
    assert.ok(await page.$eval("#strip", (e) => e.getBoundingClientRect().left >= innerWidth - 1), "the thumbnails lingered after the mouse left");
    await page.waitForFunction(() => document.querySelector("#next canvas").toDataURL() === window.nextSeen, { timeout: 3000 });
    // Passing by the edge doesn't bring them in.
    await page.mouse.move(w - 3, h / 2);
    await page.mouse.move(w / 2, h - 5);
    await new Promise((r) => setTimeout(r, 700));
    assert.equal(await shown(), false, "the thumbnails came in as the mouse passed");
  });

  await check("the display is kept awake while a deck is open, again after the page was hidden", async () => {
    const held = () => page.evaluate(() => window.wakeLocks.filter((l) => !l.released).length);
    assert.equal(await held(), 1);
    // The browser lets go when the page is hidden, and the page asks again when it's back.
    await page.evaluate(async () => {
      await window.wakeLocks.at(-1).release();
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForFunction(() => window.wakeLocks.filter((l) => !l.released).length === 1, { timeout: 2000 });
  });

  await check("help sheet", async () => {
    await press("?");
    assert.equal(await page.$eval("#help", (e) => e.hidden), false);
    await page.screenshot({ path: `${out}/help.png` });
    const help = await page.evaluate(() => ({
      groups: [...document.querySelectorAll("#help-grid h3")].map((h) => h.textContent),
      rows: document.querySelectorAll("#help-grid tr").length,
      lit: [...document.querySelectorAll("#help-grid tr:is(.key, .mouse) td:first-child")].map((td) => td.textContent),
      fits: document.querySelector(".help-card").scrollHeight <= document.querySelector(".help-card").clientHeight,
    }));
    assert.deepEqual(help.groups, ["Move", "Audience", "Presenter"]);
    assert.ok(help.rows > 25, `only ${help.rows} rows`);
    assert.ok(help.lit.includes("Esc") && help.lit.includes("Drag a divider"), `highlighted: ${help.lit}`);
    assert.ok(help.fits, "the help doesn't fit its window");
    assert.deepEqual(await page.$$eval("#help header .overlay-actions button", (buttons) => buttons.map((button) => button.textContent)),
      ["Open files…", "Close"]);
    assert.equal(await page.$(".foot #open-files"), null);
    const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 5000 }), page.click("#help header #open-files")]);
    await chooser.cancel();
    await press("Escape");
    assert.equal(await page.$eval("#help", (e) => e.hidden), true);
  });

  await check("narrow and portrait layouts keep controls and the end of the notes visible", async () => {
    const viewport = page.viewport();
    try {
      await press("g");
      await page.keyboard.type("2");
      await press("Enter");
      for (const { width, height } of [{ width: 760, height: 600 }, { width: 390, height: 844 }, { width: 320, height: 480 }]) {
        await page.setViewport({ width, height });
        await page.waitForFunction(() =>
          [["#current canvas", "#pace-slide"], ["#next canvas", "#talkbar"]].every(([slide, line]) => {
            const canvas = document.querySelector(slide).getBoundingClientRect();
            const bar = document.querySelector(line).getBoundingClientRect();
            return Math.abs(bar.top - canvas.bottom) < 1 && Math.abs(bar.left - canvas.left) < 1 && Math.abs(bar.width - canvas.width) < 1;
          }),
        );
        const layout = await page.evaluate(() => {
          const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
          const presenter = document.querySelector("#presenter");
          const notes = document.querySelector("#notes");
          notes.scrollTop = notes.scrollHeight;
          const last = document.createRange();
          last.selectNodeContents(notes.querySelector("li:last-child"));
          const lines = last.getClientRects();
          const line = lines[lines.length - 1];
          const timer = rect(".timer-controls");
          const tools = rect(".slide-tools");
          return {
            fits: presenter.scrollWidth <= presenter.clientWidth &&
              [".notes-bar", ".clock", ".foot"].every((s) => rect(s).bottom <= innerHeight),
            lastLineVisible: line.top >= rect("#notes").top && line.bottom <= rect(".notes-bar").top,
            controlsInOrder: timer.top < tools.top || (timer.top === tools.top && timer.right <= tools.left),
          };
        });
        assert.deepEqual(layout, { fits: true, lastLineVisible: true, controlsInOrder: true }, `${width}×${height}`);
        if (width === 390) await page.screenshot({ path: `${out}/portrait.png` });
      }
    } finally {
      await page.setViewport(viewport);
    }
  });

  await check("an unnumbered outline has its own preview and thumbnail, and Go to uses printed numbers", async () => {
    const notes = JSON.parse(readFileSync("demo/demo.pdfpc", "utf8"));
    // Turn the last reveal of slide 3 into a divider with the same PDF label.
    notes.pages[4].overlay = 0;
    notes.pages[4].note = "[10s] Section outline";
    writeFileSync(`${out}/demo.pdfpc`, JSON.stringify(notes));
    await input.uploadFile(resolve("demo/demo.pdf"), `${out}/demo.pdfpc`);
    await page.waitForFunction(() => window.pdfpcnic.deck?.slides.length === 9);
    await press("ArrowRight", "ArrowRight");
    assert.match(await text("#notes-body"), /^Three reveal/);
    assert.equal((await text("#next-notes-body")).trim(), "Section outline");
    await press("Shift+PageDown");
    assert.equal((await state()).page, 4);
    assert.equal(await text("#slide-counter"), "—/7");
    assert.equal(await text("#strip li.current .num"), "—");
    assert.equal((await text("#notes-body")).trim(), "Section outline");
    await press("g", "4", "Enter");
    assert.equal((await state()).page, 5);
    assert.equal(await text("#slide-counter"), "4/7");
    await press("End");
    assert.equal((await state()).page, 8);
  });

  await check("a reload resumes the page, timer, and what the audience was seeing", async () => {
    // The demo deck isn't kept; load it as a user would, then reload.
    await input.uploadFile(resolve("demo/demo.pdf"), resolve("demo/demo.pdfpc"));
    await page.waitForFunction(() => window.pdfpcnic.state?.page === 0);
    await press("s", "ArrowRight", "f", "ArrowRight", "b");
    await new Promise((r) => setTimeout(r, 600));
    const before = await state();
    await page.reload();
    await page.waitForSelector("#resume:not([hidden])");
    assert.match(await text("#resume"), /demo\.pdf at page 3/);
    await page.click("#resume");
    await page.waitForFunction(() => window.pdfpcnic.state);
    const after = await state();
    assert.equal(after.page, 2);
    assert.equal(after.timer.startedAt, before.timer.startedAt);
    assert.equal(after.black, true);
    assert.equal(after.frozen, 1);
  });

  await check("links on the slide: outlined for the presenter, jump in either window, back returns", async () => {
    writeFileSync(`${out}/links.pdf`, pdfWithLinks());
    await (await page.$("#files")).uploadFile(`${out}/links.pdf`);
    await page.waitForFunction(() => window.pdfpcnic.deck?.name === "links.pdf", { timeout: 20000 });
    assert.match(await text("#notes-body .empty"), /Drop a \.pdfpc file/);
    assert.doesNotMatch(await text("#toast"), /No \.pdfpc file/);
    const links = "#current .slide-links a";
    await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 3, { timeout: 5000 }, links);
    const box = await (await page.$("#current canvas")).boundingBox();
    const first = await (await page.$(links)).boundingBox();
    // The first link covers x 50–250 of the 800 pt wide page.
    assert.ok(Math.abs(first.x - (box.x + box.width / 16)) < 2 && Math.abs(first.width - box.width / 4) < 2, "link box off the slide's");
    const look = await page.$eval(links, (a) => ({ outline: getComputedStyle(a).outlineStyle, border: getComputedStyle(a.parentElement).borderTopWidth }));
    assert.deepEqual(look, { outline: "solid", border: "0px" }, "the presenter's outline, without the PDF's red border");
    const web = await page.$eval(`${links}[href^="https:"]`, (a) => ({ href: a.href, target: a.target }));
    assert.deepEqual(web, { href: "https://example.com/", target: "_blank" });
    await page.hover(links);
    await page.screenshot({ path: `${out}/links.png` });
    const clickLink = async (p, i) => {
      await p.waitForFunction((i) => document.querySelectorAll(".slide-links a")[i], { timeout: 5000 }, i);
      await (await p.$$(".slide-links a"))[i].click();
      await new Promise((r) => setTimeout(r, 400));
    };
    await clickLink(page, 0);
    let s = await state();
    assert.equal(s.page, 2, "the link to page 3 didn't land there (or the click also stepped on)");
    assert.deepEqual(s.back, [0]);
    await press("Shift+Backspace");
    assert.equal((await state()).page, 0);
    await clickLink(page, 1);
    assert.equal((await state()).page, 3, "the named destination didn't land on page 4");
    await press("Home");
    // The same in the audience window, unmarked. The presenter has reloaded since it opened the window: the
    // site takes the window back, the offline file (a new origin each load) replaces it.
    await press("o");
    await new Promise((r) => setTimeout(r, 1000));
    const popup = (await browser.pages()).filter((p) => p !== page).at(-1);
    if (popup !== audience) watch(popup, "audience");
    assert.equal(popup === audience, mode === "site", "the audience window wasn't taken back (site) or replaced (offline file)");
    await popup.waitForFunction(() => document.querySelectorAll(".slide-links a").length === 3, { timeout: 10000 });
    assert.equal(await popup.$eval(".slide-links a", (a) => getComputedStyle(a).outlineStyle), "none");
    await clickLink(popup, 0);
    s = await state();
    assert.equal(s.page, 2, "a link clicked in the audience window didn't jump");
  });

  await check("Forget drops the kept deck", async () => {
    await page.reload();
    await page.waitForSelector("#forget:not([hidden])");
    await page.click("#forget");
    assert.equal(await page.$("#resume"), null);
    await new Promise((r) => setTimeout(r, 300));
    await page.reload();
    await page.waitForSelector("#files");
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(await page.$eval("#resume", (e) => e.hidden), true);
  });

  if (mode === "site") {
    await check("a PDF without embedded fonts gets pdf.js's CMaps and fonts from the site", async () => {
      const fetched = new Map();
      page.on("response", (r) => r.url().includes("/pdfjs/") && fetched.set(r.url().split("/pdfjs/")[1], r.status()));
      writeFileSync(`${out}/no-fonts.pdf`, pdfWithoutFonts());
      await (await page.$("#files")).uploadFile(`${out}/no-fonts.pdf`);
      await page.waitForSelector("#ready:not([hidden])", { timeout: 20000 });
      await page.click("#present");
      await page.waitForFunction(() => window.pdfpcnic.deck?.name === "no-fonts.pdf", { timeout: 20000 });
      await page.waitForFunction(() => document.querySelector("#current canvas")?.width > 0);
      await new Promise((r) => setTimeout(r, 1000));
      assert.equal(fetched.get("cmaps/UniGB-UCS2-H.bcmap"), 200, `fetched: ${JSON.stringify([...fetched])}`);
      assert.ok(await painted(page, "#current canvas"), "the slide is blank");
      await page.screenshot({ path: `${out}/no-fonts.png` });
    });
  } else {
    await check("the offline copy carries the licenses", async () => {
      const html = readFileSync("dist/pdfpcnic.html", "utf8");
      for (const name of ["MIT License", "pdfjs-dist", "marked", "dompurify"]) assert.ok(html.includes(name), name);
    });
  }

  await check("hidden behind another tab, the presenter still draws slides for the audience", async () => {
    const other = await browser.newPage();
    try {
      await other.bringToFront();
      assert.equal(await page.evaluate(() => document.visibilityState), "hidden");
      // pdf.js draws in animation-frame steps, which a hidden tab doesn't get.
      const step = () => new Promise((r) => (requestAnimationFrame(() => r(true)), setTimeout(() => r(false), 2000)));
      assert.equal(await page.evaluate(step), true);
    } finally {
      await other.close();
      await page.bringToFront();
    }
  });

  await check("screen sharing fills the same audience window without fullscreen", async () => {
    const sharing = await browser.newPage();
    try {
      watch(sharing, "sharing presenter");
      await sharing.goto(url);
      const opened = browser.waitForTarget((t) => t.opener() === sharing.target());
      await (await sharing.$("#files")).uploadFile(resolve("demo/demo.pdf"), resolve("demo/demo.pdfpc"));
      await sharing.waitForSelector("#ready:not([hidden])");
      await sharing.click("#present");
      await sharing.waitForFunction(() => window.pdfpcnic.state);
      const popup = await (await opened).page();
      watch(popup, "sharing audience");
      const target = popup.target();
      await sharing.click('[data-action="prepareSharing"]');
      await sharing.waitForFunction(() => window.pdfpcnic.audience.status.forSharing, { timeout: 5000 });
      await popup.waitForFunction(
        () =>
          !document.fullscreenElement &&
          (outerWidth >= screen.availWidth - 16 || outerHeight >= screen.availHeight - 16) &&
          Math.abs(innerWidth / innerHeight - 16 / 9) < 0.02,
        { timeout: 5000 },
      ).catch(async (error) => {
        const bounds = await popup.evaluate(() =>
          `inner ${innerWidth}×${innerHeight}, outer ${outerWidth}×${outerHeight}, screen ${screen.availWidth}×${screen.availHeight}`,
        );
        throw new Error(`the sharing window did not fit: ${bounds}`, { cause: error });
      });
      assert.equal(await sharing.evaluate(() => window.pdfpcnic.audience.status.forSharing), true);
      assert.equal(await sharing.$eval("#audience-button", (e) => e.classList.contains("cta")), false);
      await sharing.click('[data-action="prepareSharing"]');
      assert.equal(popup.target(), target, "preparing sharing replaced the captured window");
      assert.equal(await popup.evaluate(() => !!document.fullscreenElement), false);
      await sharing.bringToFront();
      await sharing.keyboard.press("ArrowRight");
      await popup.close();
      await sharing.waitForSelector("#sharing-controls.audience-closed", { timeout: 5000 });
      assert.match(await sharing.$eval("#guide", (e) => e.textContent), /Sharing.*reopen/);
      const reopening = browser.waitForTarget((t) => t.opener() === sharing.target());
      await sharing.click("#sharing-controls");
      const reopened = await (await reopening).page();
      await sharing.waitForFunction(() => window.pdfpcnic.audience.status.forSharing);
      assert.doesNotMatch(await sharing.$eval("#guide", (e) => e.textContent), /Audience window closed/);
      await reopened.close();
    } finally {
      await sharing.close();
    }
  });

  await check("reloading notes fits the sharing window to the restored audience slide", async () => {
    const pdf = `${out}/mixed.pdf`;
    const notes = `${out}/mixed.pdfpc`;
    writeFileSync(
      pdf,
      pdfFrom([
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 450] /Resources <<>> >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 450 800] /Resources <<>> >>",
      ]),
    );
    writeFileSync(notes, JSON.stringify({ pdfpcFormat: 2, pages: [] }));
    const sharing = await browser.newPage();
    try {
      watch(sharing, "mixed-size presenter");
      await sharing.goto(url);
      const opened = browser.waitForTarget((t) => t.opener() === sharing.target());
      const input = await sharing.$("#files");
      await input.uploadFile(pdf, notes);
      await sharing.waitForSelector("#ready:not([hidden])");
      await sharing.click("#present");
      const popup = await (await opened).page();
      watch(popup, "mixed-size audience");
      await sharing.waitForFunction(() => window.pdfpcnic.state?.page === 0);
      await sharing.bringToFront();
      await sharing.keyboard.press("End");
      await sharing.waitForFunction(() => window.pdfpcnic.state?.page === 1);
      await sharing.click('[data-action="prepareSharing"]');
      await sharing.waitForFunction(() => window.pdfpcnic.audience.status.forSharing);
      // Check the requested viewport size because Chrome can constrain the popup's actual bounds.
      await popup.evaluate(() => {
        const resize = window.resizeTo;
        window.resizeTo = (width, height) => {
          const viewportWidth = width - Math.max(0, outerWidth - innerWidth);
          const viewportHeight = height - Math.max(0, outerHeight - innerHeight);
          window.requestedAspect = viewportWidth / viewportHeight;
          resize.call(window, width, height);
        };
      });

      await input.uploadFile(notes);
      await sharing.waitForFunction(() => document.querySelector("#toast").textContent === "Loaded notes from mixed.pdfpc.");
      const ratio = await popup.evaluate(() => window.requestedAspect);
      assert.ok(Math.abs(ratio - 450 / 800) < 0.02, `the restored portrait slide requested window aspect ratio ${ratio}`);
      await popup.close();
    } finally {
      await sharing.close();
    }
  });

  await check("no errors in either window", async () => {
    assert.deepEqual(errors, []);
  });
} finally {
  await browser.close();
  server?.close();
}
console.log(`${passed} checks passed (${mode}); screenshots in ${out}`);

/**
 * Four pages of colored boxes; the first links to page 3 (an explicit
 * destination, with a hyperref-style red border), to page 4 (a named
 * destination) and to a web page.
 */
function pdfWithLinks() {
  const colors = ["0.2 0.4 0.8", "0.8 0.3 0.2", "0.2 0.7 0.3", "0.6 0.3 0.7"];
  const pages = colors.map((_, i) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 450] /Contents ${7 + i} 0 R${i === 0 ? " /Annots [11 0 R 12 0 R 13 0 R]" : ""} >>`);
  const contents = colors.map((c) => {
    const ops = `${c} rg 0 0 800 450 re f 1 1 1 rg 50 300 200 100 re f 300 300 200 100 re f 550 300 200 100 re f`;
    return `<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`;
  });
  return pdfFrom([
    "<< /Type /Catalog /Pages 2 0 R /Names << /Dests << /Names [(four) [6 0 R /Fit]] >> >> >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R 6 0 R] /Count 4 >>",
    ...pages,
    ...contents,
    "<< /Type /Annot /Subtype /Link /Rect [50 300 250 400] /Border [0 0 2] /C [1 0 0] /Dest [5 0 R /Fit] >>",
    "<< /Type /Annot /Subtype /Link /Rect [300 300 500 400] /Border [0 0 0] /A << /S /GoTo /D (four) >> >>",
    "<< /Type /Annot /Subtype /Link /Rect [550 300 750 400] /Border [0 0 0] /A << /S /URI /URI (https://example.com/) >> >>",
  ]);
}

/** A PDF file of these objects, numbered from 1, the first being the catalog. */
function pdfFrom(objects) {
  let pdf = "%PDF-1.7\n";
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}

/** A one-page PDF whose text uses fonts it doesn't embed: Chinese in STSong-Light through a predefined CMap, and Helvetica. */
function pdfWithoutFonts() {
  const text = "BT /F1 40 Tf 80 300 Td <4F60597D002000500044004600200043004D00610070> Tj ET BT /F2 32 Tf 80 200 Td (Helvetica, not embedded) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 450] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /FontDescriptor << /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 93 >> >>] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.7\n";
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}
