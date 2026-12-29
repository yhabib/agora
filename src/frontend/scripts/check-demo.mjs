// Checks the model of the landing page demo. `npm run build` runs it after the
// prerender, which builds the server entry.
import assert from "node:assert/strict";
import {
  START,
  cardOf,
  closed,
  guide,
  needs,
  openCards,
  reduce,
  stepOf,
  threadOf,
  turnAt,
  unseen,
  waiting,
} from "../node_modules/.agora/ssr/entry-server.js";

const run = (state, ...events) => events.reduce(reduce, state);
const e = (type, fields) => ({ type, ...fields });
const ids = (threads) => threads.map((t) => t.id);

const META = "Chrome 131 · Linux · en-US";
const send = [e("openWidget"), e("sendFeedback", { meta: META })];
/** The same, after the visitor points at the timer. */
const point = [e("openWidget"), e("point"), e("pick", { name: "Rest timer", region: "Bench press" }), e("picked")];
const open = (id) => e("openThread", { id });
const lockTwice = [e("start", { now: 0 }), e("lock", { now: 2000 }), e("unlock")];

const bug = run(START, ...lockTwice);
const sent = run(START, ...send);
const pointed = run(START, ...lockTwice, ...point);
const sentPointed = run(pointed, e("sendFeedback", { meta: META }));
const replied = run(sent, open(42), e("reply"));
const read = run(replied, e("closeWidget"), e("openWidget"), e("openWidgetThread", { id: 42 }));
const done = run(sent, open(42), e("setStatus", { status: "done" }));
const drafts = run(sent, e("ask", { q: "drafts" }));

const scenarios = {
  "1. The bug": () => {
    assert.equal(bug.gym.bug, true);
    assert.equal(bug.gym.running, false);
    assert.equal(bug.gym.left, 60);
  },
  "2. Send feedback": () => {
    assert.equal(sent.threads.length, 4);
    assert.equal(threadOf(sent, 42).unread, true);
    assert.deepEqual(ids(needs(sent)), [42, 41, 40]);
    assert.equal(sent.did.sent, 42);
    assert.match(sent.wire.req, /^POST \/api\/v1\/feedback/);
  },
  "3. Reply": () => {
    assert.deepEqual(ids(waiting(replied)), [42, 38]);
    assert.equal(unseen(replied, "gym"), 1);
    assert.equal(replied.did.replied, true);
    assert.equal(replied.did.read, false);
  },
  "4. Read the reply": () => {
    assert.equal(unseen(read, "gym"), 0);
    assert.equal(read.did.read, true);
    assert.equal(stepOf(read), 3);
  },
  "5. Answer back": () => {
    const s = run(read, e("userReply"));
    const t = threadOf(s, 42);
    assert.equal(t.unread, true);
    assert.equal(s.did.back, true);
    assert.deepEqual(t.items[turnAt(t)], { type: "user", body: "Thank you. That was fast.", at: "now" });
  },
  "6. Status Done": () => {
    assert.equal(threadOf(done, 42).unread, false);
    assert.deepEqual(ids(closed(done)), [42]);
    assert.equal(done.open, 42);
    assert.equal(done.gym.fixed, true);
    assert.equal(done.did.done, true);
  },
  "7. The fix": () => {
    const s = run(done, ...lockTwice);
    assert.equal(s.gym.bug, false);
    assert.equal(s.gym.running, true);
  },
  "8. A private note": () => {
    const s = run(sent, open(42), e("compose", { mode: "note" }), e("draft", { text: "x" }), e("addNote"), e("openWidgetThread", { id: 42 }));
    assert.deepEqual(threadOf(s, 42).items, [{ type: "note", body: "x", at: "now" }]);
    assert.equal(unseen(s, "gym"), 0);
    assert.match(s.wire.res, /"messages": \[\]/);
    assert.equal(s.did.note, true);
  },
  "9. Send and close, then undo": () => {
    const s = run(START, open(41), e("replyAndClose", { desktop: true }));
    assert.equal(threadOf(s, 41).status, "done");
    assert.deepEqual(s.toast, { id: 41, was: "new" });
    assert.match(s.say, /Grace.*Baby Log/);
    assert.deepEqual(ids(needs(s)), [40]);
    assert.equal(s.open, 40);
    assert.equal(run(START, open(41), e("replyAndClose", { desktop: false })).open, null);
    const undone = run(s, e("undo"));
    assert.equal(threadOf(undone, 41).status, "new");
    assert.equal(threadOf(undone, 41).items.length, 1);
  },
  "10. Handled": () => {
    const s = run(START, e("move", { by: 1, desktop: true }), e("handled", { desktop: true }));
    assert.ok(ids(waiting(s)).includes(41));
    assert.equal(s.cursor, 40);
  },
  "11. The steps": () => {
    const story = (s) => ({ ...s, motion: null, focus: null, say: null, touched: null });
    const inbox = run(START, ...point, e("sendFeedback", { meta: META }), e("pane", { pane: "inbox" }), open(42));
    const app = run(inbox, e("reply"), e("pane", { pane: "app" }));
    const expected = [START, inbox, app, run(app, e("openWidget"), e("openWidgetThread", { id: 42 }))];
    expected.forEach((s, step) => assert.deepEqual(story(run(START, e("scene", { step, meta: META }))), story(s)));
  },
  "12. Each event on the start state": () => {
    const events = [
      e("app", { app: "baby" }), ...lockTwice, e("reset"), e("tick", { now: 1 }), e("babyAdd", { name: "Nap" }), e("category", { index: 0 }),
      e("openWidget"), e("closeWidget"), e("widgetTab", { view: "list" }), e("kind", { kind: "bug" }), e("text", { text: "x" }), e("another"),
      e("point"), e("pick", { name: "x", region: "y" }), e("picked"), e("cancelPoint"), e("unpick"), e("details", { open: true }),
      e("sendFeedback", { meta: META }), e("openWidgetThread", { id: 38 }), e("closePeek"), e("arrived", { app: "gym" }), e("userDraft", { text: "x" }), e("userReply"),
      e("tab", { tab: "closed" }), e("move", { by: -1, desktop: false }), open(40), e("closeThread"), e("compose", { mode: "note" }),
      e("reply"), e("replyAndClose", { desktop: true }), e("addNote"), e("setStatus", { status: "done" }), e("handled", { desktop: true }),
      e("needsYou"), e("undo"), e("menu"), e("draft", { text: "x" }), e("draft", { text: "x", id: 40 }), e("ask", { q: "needs" }),
      e("editDraft", { id: 40 }), e("approve", { id: 40 }), e("skip", { id: 40 }), e("pane", { pane: "ai" }), e("side", { side: "ai" }),
      e("scene", { step: 2, meta: META }), e("again"),
    ];
    const before = structuredClone(START);
    for (const event of events) assert.equal(typeof reduce(START, event), "object", event.type);
    assert.deepEqual(START, before, "An event changed the start state");
  },
  "13. What needs me?": () => {
    const s = run(START, e("ask", { q: "needs" }));
    assert.deepEqual(s.ai.ids, [40, 41]);
    assert.equal(s.ai.calls.length, 2);
    assert.deepEqual(s.threads, START.threads);
    assert.equal(s.wire.who, "ai");
    assert.match(guide(s, false), /^It read the inbox/);
  },
  "14. Draft the replies": () => {
    assert.deepEqual(drafts.ai.ids, [40, 41, 42]);
    assert.equal(drafts.ai.calls.length, 3);
    assert.deepEqual(drafts.threads, sent.threads);
    assert.deepEqual(openCards(drafts), [40, 41, 42]);
  },
  "15. Approve": () => {
    const s = run(drafts, e("approve", { id: 42 }));
    assert.deepEqual(ids(waiting(s)), [42, 38]);
    assert.deepEqual(threadOf(s, 42).items, [{ type: "admin", body: "Thanks, Ana. I can reproduce it. The fix is in the next update.", at: "now" }]);
    assert.equal(unseen(s, "gym"), 1);
    assert.equal(s.did.replied, true);
    assert.equal(s.did.ai, true);
    assert.match(s.wire.req, /^reply\(42/);
    assert.deepEqual(openCards(s), [40, 41]);
  },
  "16. Edit and skip": () => {
    const s = run(drafts, e("editDraft", { id: 40 }), e("draft", { text: "x", id: 40 }), e("approve", { id: 40 }), e("skip", { id: 41 }));
    assert.equal(threadOf(s, 40).items[0].body, "x");
    assert.equal(threadOf(s, 41).unread, true);
    assert.equal(threadOf(s, 41).items.length, 0);
    assert.deepEqual(openCards(s), [42]);
    assert.match(s.say, /^Skipped/);
  },
  "17. An answer by hand closes the draft": () => {
    const s = run(drafts, open(41), e("reply"));
    assert.equal(cardOf(s, 41), "inbox");
    assert.equal(run(s, e("approve", { id: 41 })), s);
  },
  "18. Approve all": () => {
    const s = run(drafts, ...[40, 41, 42].map((id) => e("approve", { id })));
    assert.deepEqual(needs(s), []);
    assert.equal(s.did.zero, true);
    assert.deepEqual(openCards(s), []);
  },
  "19. The focus on the assistant": () => {
    const s = run(START, e("side", { side: "ai" }));
    assert.equal(s.aiFocus, true);
    assert.equal(run(s, e("start", { now: 0 })).aiFocus, false);
  },
  "20. The guide after the loop": () => {
    assert.equal(read.loopNew, true);
    assert.equal(guide(read, false), "That is the full loop. Try next: ask your assistant. It is the second tab on the side of the owner.");
  },
  "21. The first meeting": () => {
    assert.equal(bug.intro, "gym");
    assert.match(guide(bug, false), /Press the small dot at the right edge of the app\.$/);
  },
  "22. The first meeting ends": () => {
    const s = run(bug, e("openWidget"));
    assert.equal(s.intro, null);
    assert.equal(s.met, true);
    assert.match(guide(s, false), /^The team cannot know/);
  },
  "23. The point step": () => {
    const { about, pointing, text } = pointed.widget.gym;
    assert.equal(pointing, false);
    assert.deepEqual(about, { about: "Rest timer", in: "Bench press" });
    assert.equal(text, START.widget.gym.text);
    assert.equal(guide(pointed, false), "Now the team knows what you mean: Rest timer. Press Send.");
    assert.deepEqual(pointed.focus, { key: "w-send" });
    assert.deepEqual(run(START, point[0], e("text", { text: "" }), ...point.slice(1)).focus, { key: "w-text" });
    assert.equal(run(pointed, e("unpick")).widget.gym.about, null);
  },
  "24. Send with a pick": () => {
    const t = threadOf(sentPointed, 42);
    assert.equal(t.about.about, "Rest timer");
    assert.equal(t.screen, "Workout");
    assert.match(t.draft, /^Thanks, Ana\. I see it/);
    assert.ok(sentPointed.wire.req.includes('"about": "Rest timer"'));
    assert.equal(sentPointed.widget.gym.about, null);
  },
  "25. Cancel the point step": () => {
    const s = run(bug, e("openWidget"), e("point"), e("cancelPoint"));
    assert.equal(s.widget.gym.pointing, false);
    assert.equal(s.widget.gym.about, null);
    assert.equal(s.widget.gym.open, true);
  },
  "26. A sent sheet closes when the visitor acts as the owner": () => {
    assert.equal(sent.widget.gym.open, true);
    for (const event of [open(42), e("side", { side: "ai" }), e("pane", { pane: "inbox" }), e("compose", { mode: "note" })])
      assert.equal(run(START, e("move", { by: 1, desktop: false }), ...send, event).widget.gym.open, false, event.type);
    assert.equal(run(sent, e("pane", { pane: "app" })).widget.gym.open, true);
    assert.equal(run(sent, e("openWidgetThread", { id: 42 }), open(42)).widget.gym.open, true);
  },
  "27. The return": () => {
    assert.match(guide(run(sentPointed, open(42)), false), /^Ana pointed at it/);
    assert.equal(replied.widget.gym.fresh, true);
    assert.equal(replied.widget.gym.peek, 42);
    assert.match(guide(replied, false), /^Look at the app: the dot is orange\./);
    assert.equal(guide(run(replied, e("app", { app: "baby" })), false), "Ana has a reply, with no email. Open the app “Gym Tracker”.");
    const arrived = run(replied, e("arrived", { app: "gym" }));
    assert.equal(arrived.widget.gym.fresh, false);
    assert.deepEqual({ ...arrived, widget: null }, { ...replied, widget: null });
  },
  "28. The first meeting shows one time": () => {
    const s = run(bug, e("start", { now: 0 }));
    assert.equal(s.intro, null);
    assert.equal(s.met, true);
    assert.equal(run(s, e("reset"), ...lockTwice).intro, null);
    assert.equal(run(START, e("openWidget"), e("closeWidget"), ...lockTwice).intro, null);
  },
  "29. The drafts": () => {
    assert.equal(drafts.widget.gym.open, false);
    assert.equal(openCards(drafts).length, 3);
  },
  // These are not in a specification.
  "30. An answer by hand closes a card that you edit or skip": () => {
    const s = run(drafts, e("editDraft", { id: 41 }), open(41), e("reply"), e("skip", { id: 40 }), open(40), e("reply"));
    assert.equal(cardOf(s, 41), "inbox");
    assert.equal(cardOf(s, 40), "inbox");
  },
  "31. A thread that is open in the sheet, but not in view": () => {
    const viewed = run(sent, e("openWidgetThread", { id: 42 }));
    const otherApp = run(viewed, e("app", { app: "baby" }), open(42), e("reply"));
    assert.equal(unseen(otherApp, "gym"), 1);
    assert.equal(run(otherApp, e("app", { app: "gym" })).did.read, true);
    const otherPane = run(viewed, e("pane", { pane: "inbox" }), open(42), e("reply", { narrow: true }));
    assert.equal(otherPane.did.read, false);
    assert.equal(run(otherPane, e("pane", { pane: "app" })).did.read, true);
    assert.equal(run(viewed, open(42), e("reply")).did.read, true);
  },
  "32. A second round has a draft too": () => {
    const s = run(read, e("userReply"), e("ask", { q: "drafts" }), e("approve", { id: 42 }));
    assert.equal(threadOf(s, 42).items.length, 3);
  },
};

let failed = 0;
for (const [name, check] of Object.entries(scenarios)) {
  try {
    check();
  } catch (error) {
    failed++;
    console.error(`check-demo: FAILED: ${name}\n${error.message}`);
  }
}
if (failed) process.exit(1);
console.log(`check-demo: ok, ${Object.keys(scenarios).length} scenarios`);
