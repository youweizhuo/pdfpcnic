import assert from "node:assert/strict";
import { test } from "node:test";
import { SLACK } from "../src/core/pace.ts";
import { Talk } from "../src/core/talk.ts";
import { formatClock } from "../src/core/timer.ts";
import { deck, pdfpc } from "./decks.mjs";

const T0 = 1_000_000_000_000;
const sec = (s) => T0 + s * 1000;

test("next steps through the visible pages with the clock idle until Start", () => {
  const talk = new Talk(deck(["1", "2", "3"], { meta: { pages: [{ idx: 1, hidden: true }] } }), undefined, T0);
  assert.equal(talk.state.timer.startedAt, null);
  talk.act("next", sec(5));
  assert.equal(talk.state.page, 2);
  talk.act("timerPause", sec(6));
  assert.equal(talk.state.timer.startedAt, null);
  talk.act("timerStart", sec(10));
  assert.equal(talk.state.timer.startedAt, sec(10));
  assert.equal(talk.state.page, 2);
  assert.deepEqual(talk.spentByPage(sec(15)), [0, 0, 5]);
});

test("back steps through reveal steps, then jumps to the previous slide's first step", () => {
  const talk = new Talk(deck(["1", "2", "2", "2", "3"]), undefined, T0);
  talk.go(4);
  talk.act("prev");
  assert.equal(talk.state.page, 1, "from the next slide, to this one's first step (pdfpc's rule)");
  talk.go(3);
  talk.act("prev");
  assert.equal(talk.state.page, 2);
  assert.equal(talk.nextPage(), 4);
});

test("a frozen-counter outline has its own preview, notes and timing between slides", () => {
  const labels = ["1", "1", "2", "2", "2", "3", "4"];
  const notes = ["[40s] Title", "[51s] Outline", "[20s] Build", "[20s] Build", "", "[9s] Closing", "[30s] Backup"];
  const pages = labels.map((label, idx) => ({ idx, label, overlay: idx === 3 ? 1 : 0, note: notes[idx] }));
  const d = deck(labels, { meta: { pages, endSlide: 2, savedSlide: 1 }, outline: [{ title: "Results", page: 4 }] });
  assert.deepEqual(d.slides, [[0], [1], [2, 3], [4], [5], [6]]);
  assert.deepEqual(d.pages.map((p) => p.note), ["Title", "Outline", "Build", "Build", "", "Closing", "Backup"]);
  assert.deepEqual(d.pages.map((p) => p.seconds), [40, 51, 20, null, null, 9, 30]);
  assert.deepEqual(d.sections, [{ title: "Results", slide: 3 }]);
  const talk = new Talk(d, undefined, T0);
  assert.equal(talk.progress(T0, SLACK.time).planned, 120);
  assert.equal(talk.nextPage(), 1);
  talk.act("nextSlide");
  assert.equal(talk.state.page, 1);
  assert.equal(talk.nextPage(), 3, "preview the final reveal of the next slide");
  talk.act("toBookmark");
  assert.equal(talk.state.page, 2);
  assert.equal(talk.nextPage(), 4, "preview the silent divider after the reveal");
  talk.act("prev");
  assert.equal(talk.state.page, 1);
  talk.act("last");
  assert.equal(talk.state.page, 5);
});

test("adding outline boundaries keeps the current page, closing slide and recorded times on resume", () => {
  const labels = ["1", "1", "2", "3"];
  const before = new Talk(deck(labels, { meta: { pages: [], endSlide: 1 } }), undefined, T0);
  before.go(2);
  before.act("timerStart", T0);
  const pages = labels.map((label, idx) => ({ idx, label, overlay: 0 }));
  const d = deck(labels, { meta: { pages, endSlide: 1 } });
  const after = new Talk(d, before.save(sec(10)), sec(10));
  assert.equal(after.state.page, 2);
  assert.equal(after.state.endSlide, 2);
  assert.deepEqual(after.spentBySlide(sec(10)), [0, 0, 10, 0]);
  after.act("prev", sec(10));
  const again = new Talk(d, after.save(sec(15)), sec(15));
  assert.equal(again.state.page, 1);
  assert.equal(again.state.endSlide, 2);
  assert.deepEqual(again.spentBySlide(sec(15)), [0, 5, 10, 0]);
});

test("a jump can be undone with back and redone with forward", () => {
  const talk = new Talk(deck(["1", "2", "3", "4"]), undefined, T0);
  talk.act("last");
  assert.equal(talk.state.page, 3);
  talk.act("back");
  assert.equal(talk.state.page, 0);
  talk.act("forward");
  assert.equal(talk.state.page, 3);
  assert.equal(talk.state.timer.startedAt, null);
});

test("links go to their page, or do what their named action says", () => {
  const talk = new Talk(deck(["1", "2", "3"]), undefined, T0);
  talk.follow({ page: 2 });
  assert.equal(talk.state.page, 2);
  talk.follow({ action: "GoBack" });
  assert.equal(talk.state.page, 0);
  talk.follow({ action: "NextPage" });
  assert.equal(talk.state.page, 1);
  talk.follow({ url: "https://example.com/" });
  assert.equal(talk.state.page, 1);
  assert.equal(talk.state.timer.startedAt, null);
});

test("reset only while paused: a stray key can't zero the clock mid-talk", () => {
  const talk = new Talk(deck(["1", "2"]), undefined, T0);
  talk.act("next", sec(0));
  talk.act("timerStart", sec(0));
  assert.match(talk.act("timerReset", sec(10)), /Pause it first/);
  assert.equal(talk.state.timer.startedAt, sec(0));
  talk.act("timerPause", sec(10));
  assert.match(talk.act("timerReset", sec(11)), /^Clock reset/);
  talk.act("prev", sec(12));
  assert.equal(talk.state.timer.startedAt, null);
});

test("the room sees the frozen page, black, and the laser only on the page it shows", () => {
  const talk = new Talk(deck(["1", "2", "3"]), undefined, T0);
  assert.equal(talk.point({ x: 0.5, y: 0.5 }), false, "the laser is off");
  talk.act("laserMode");
  assert.equal(talk.point({ x: 0.5, y: 0.5 }), true);
  talk.act("freeze");
  talk.act("next");
  assert.deepEqual(talk.audience, { page: 0, black: false, laser: null });
  talk.act("prev");
  assert.deepEqual(talk.audience, { page: 0, black: false, laser: { x: 0.5, y: 0.5 } });
  talk.act("blank");
  talk.act("escape");
  assert.deepEqual(talk.audience, { page: 0, black: false, laser: null });
  assert.equal(talk.state.frozen, null);
});

test("back on slide 1 with time on the clock, the talk looks stale", () => {
  const talk = new Talk(deck(["1", "2"]), undefined, T0);
  assert.equal(talk.stale, false);
  talk.act("next", sec(0));
  talk.act("timerStart", sec(0));
  talk.act("prev", sec(30));
  assert.equal(talk.stale, true);
  // Started on slide 1 itself, it isn't: that's the talk starting.
  const started = new Talk(deck(["1", "2"]), undefined, T0);
  started.act("timerStart", sec(0));
  assert.equal(started.stale, false);
});

test("on the end slide after other slides, a run is over", () => {
  const talk = new Talk(deck(["1", "2", "3", "4"], { meta: { pages: [], endSlide: 2 } }), undefined, T0);
  talk.act("next", sec(0));
  talk.act("timerStart", sec(0));
  assert.equal(talk.finished, false);
  talk.act("next", sec(60));
  assert.equal(talk.finished, true, "on the end slide, after time on slide 2");
  talk.act("next", sec(70));
  assert.equal(talk.finished, true, "and past it, on a backup slide");
  talk.act("first", sec(80));
  assert.equal(talk.finished, false);
  // Started on the end slide itself, nothing has been run.
  const there = new Talk(deck(["1", "2"]), undefined, T0);
  there.go(1, false, sec(0));
  there.act("timerStart", sec(0));
  assert.equal(there.finished, false);
});

/** Three slides planned for 1, 2 and 1 minutes. */
const timed = () =>
  deck(["1", "2", "3"], { meta: pdfpc({ 0: "[60s]", 1: "[120s]", 2: "[60s]" }) });

test("pace: this slide against its window, the talk against its end", () => {
  const talk = new Talk(timed(), undefined, T0);
  let p = talk.progress(T0, SLACK.time);
  assert.equal(p.started, false);
  assert.equal(p.planned, 240);
  assert.equal(p.target, 240);
  assert.equal(p.slide.tone, "idle");
  assert.deepEqual(p.segments, [
    { slide: 0, start: 0, end: 60 },
    { slide: 1, start: 60, end: 180 },
    { slide: 2, start: 180, end: 240 },
  ]);

  talk.act("next", T0);
  talk.act("timerStart", T0);
  talk.progress(T0, SLACK.time);
  p = talk.progress(sec(90), SLACK.time);
  assert.equal(p.slide.over, -30);
  assert.equal(p.late, -90, "moving on now ends the talk 1:30 early");
  assert.equal(p.tone, "early");
  assert.equal(talk.used(sec(90)), 0.75);

  assert.equal(talk.progress(sec(180), SLACK.time).slide.tone, "on");
  assert.equal(talk.used(sec(180)), 1, "the slide bar stays full during the margin");
  assert.equal(talk.progress(sec(181), SLACK.time).slide.tone, "late");
  assert.equal(talk.progress(sec(240), SLACK.time).tone, "on");
  assert.equal(talk.progress(sec(241), SLACK.time).tone, "late");

  p = talk.progress(sec(270), SLACK.time);
  assert.equal(p.slide.over, 150);
  assert.equal(p.slide.tone, "severe");
  assert.equal(p.late, 90);
  assert.equal(p.tone, "serious");
});

test("a slide keeps its time over visits", () => {
  const talk = new Talk(timed(), undefined, T0);
  talk.act("next", T0);
  talk.act("timerStart", T0);
  talk.progress(T0, SLACK.time);
  talk.act("prev", sec(100));
  talk.progress(sec(100), SLACK.time);
  talk.act("next", sec(110));
  assert.equal(talk.progress(sec(120), SLACK.time).slide.over, 110 - 120, "100 s before, 10 s now, of 120");
});

test("moving the end slide changes the plan and the bar", () => {
  const talk = new Talk(timed(), undefined, T0);
  talk.act("next");
  talk.act("endSlide");
  assert.deepEqual(talk.onBar, [0, 1]);
  assert.equal(talk.progress(T0, SLACK.time).planned, 180);
});

test("a backup slide joins the plan when the end slide passes it, with its length", () => {
  const d = deck(["1", "2", "3"], { meta: pdfpc({ 0: "[60s]", 1: "[60s]", 2: "[45s]" }, { endSlide: 1 }) });
  const talk = new Talk(d, undefined, T0);
  assert.equal(talk.progress(T0, SLACK.time).planned, 120);
  talk.go(2);
  talk.act("endSlide");
  const p = talk.progress(T0, SLACK.time);
  assert.equal(p.planned, 165);
  assert.deepEqual(p.segments[2], { slide: 2, start: 120, end: 165 });
});

test("a hidden slide's time leaves the plan", () => {
  const meta = { pages: [{ idx: 0, label: "1", note: "[60s]" }, { idx: 1, label: "2", note: "[60s]", hidden: true }, { idx: 2, label: "3", note: "[60s]" }] };
  const p = new Talk(deck(["1", "2", "3"], { meta }), undefined, T0).progress(T0, SLACK.time);
  assert.equal(p.planned, 120);
  assert.deepEqual(p.segments, [{ slide: 0, start: 0, end: 60 }, { slide: 2, start: 60, end: 120 }]);
});

test("a talk with lengths only on its backup slides still splits its length evenly", () => {
  const d = deck(["1", "2", "3"], { meta: pdfpc({ 2: "[45s]" }, { endSlide: 1, duration: 10 }) });
  assert.equal(new Talk(d, undefined, T0).progress(T0, SLACK.time).planned, 600);
});

test("a talk without lengths splits its length evenly", () => {
  const talk = new Talk(deck(["1", "2", "3", "4"], { meta: { pages: [], duration: 20 } }), undefined, T0);
  const p = talk.progress(T0, SLACK.time);
  assert.equal(p.planned, 1200);
  assert.deepEqual(p.segments[1], { slide: 1, start: 300, end: 600 });
});

test("a reload picks up the talk where it was, with its time per slide", () => {
  const d = timed();
  const talk = new Talk(d, undefined, T0);
  talk.act("next", T0);
  talk.act("timerStart", T0);
  talk.progress(T0, SLACK.time);
  const saved = talk.save(sec(30));
  assert.deepEqual(saved.spent, { "1": 30 });

  const again = new Talk(d, saved, sec(40));
  assert.equal(again.state.page, 1);
  assert.equal(again.state.timer.startedAt, T0);
  again.progress(sec(40), SLACK.time);
  assert.equal(again.progress(sec(50), SLACK.time).slide.over, 30 + 10 - 120);

  // Saved sessions from before 1.9 ("slide:start:end") still resume.
  const legacy = new Talk(d, { ...saved, spent: { "1:60:180": 30 } }, sec(40));
  legacy.progress(sec(40), SLACK.time);
  assert.equal(legacy.progress(sec(50), SLACK.time).slide.over, 30 + 10 - 120);

  // Re-loading .pdfpc with edited lengths keeps time already spent on that slide.
  const edited = deck(["1", "2", "3"], { meta: pdfpc({ 0: "[60s]", 1: "[90s]", 2: "[60s]" }) });
  const reloaded = new Talk(edited, saved, sec(30));
  assert.equal(reloaded.progress(sec(40), SLACK.time).slide.over, 40 - 90);
});

test("reveal steps with their own lengths keep their own spent times", () => {
  const d = deck(["1", "2", "2", "3"], { meta: pdfpc({ 0: "[30s]", 1: "[40s] Step 1.", 2: "[50s] Step 2.", 3: "[30s]" }) });
  const talk = new Talk(d, undefined, T0);
  talk.act("next", sec(0));
  talk.act("timerStart", sec(0));
  talk.act("next", sec(35));
  talk.act("next", sec(90));
  assert.deepEqual(talk.spentByPage(sec(110)), [0, 35, 55, 20]);
  assert.deepEqual(talk.spentBySlide(sec(110)), [0, 90, 20]);
});

test("an old or another deck's session starts afresh", () => {
  const d = timed();
  const saved = new Talk(d, undefined, T0).save(T0);
  assert.equal(new Talk(d, { ...saved, page: 2 }, T0 + 9 * 3600_000).state.page, 0);
  assert.equal(new Talk(d, { ...saved, page: 2, pdfName: "other.pdf" }, T0).state.page, 0);
  assert.equal(new Talk(d, { ...saved, page: 2 }, T0).state.page, 2);
});

test("a time of day says AM or PM, from midnight round to midnight", () => {
  const at = (h, m) => formatClock(new Date(2026, 10, 3, h, m).getTime());
  assert.equal(at(0, 5), "12:05 AM");
  assert.equal(at(9, 30), "9:30 AM");
  assert.equal(at(12, 0), "12:00 PM");
  assert.equal(at(14, 35), "2:35 PM");
  assert.equal(at(23, 59), "11:59 PM");
});
