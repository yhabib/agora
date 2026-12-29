import { APPS, type AppId } from "./data";
import { needs, openCards, threadOf, type Demo } from "./state";

const PRESS_DOT = "Press the small dot at the right edge of the app.";

/** The guide asks for a press on the dot of the app on the phone now. */
export const asksForDot = (s: Demo) => /Press the (small )?dot/.test(guide(s, false));

/** "Grace gets the orange dot in Baby Log." */
export const getsDot = (app: AppId) => `${APPS[app].user} gets the orange dot in ${APPS[app].name}.`;

/** One thing to try next, in a fixed order. */
const DISCOVERIES: Array<[found: "ai" | "done" | "note" | "back" | "zero", text: string]> = [
  ["ai", "ask your assistant. It is the second tab on the side of the owner."],
  ["done", "set a thread to Done. The user sees it in the app."],
  ["note", "write a private note in a thread. The user never sees it."],
  ["back", "answer back from the app. The thread needs you again."],
  ["zero", "empty the group “Needs you”."],
];

/** The next action of the visitor. `narrow` is a screen that shows one pane. */
export function guide(s: Demo, narrow: boolean): string {
  const { did, gym, ai } = s;
  if (gym.locked && s.app === "gym") return "The phone is locked. Unlock it.";
  if (s.say) return s.say;

  if (s.aiFocus) {
    if (!ai) return "This is your assistant, in its own app. Here it is scripted. Press a request.";
    if (ai.q === "needs" && needs(s).some((t) => ai.ids.includes(t.id)))
      return "It read the inbox and changed nothing. Now press the second request.";
    if (openCards(s).length) return "Nothing goes out before your yes. Approve, edit or skip each draft.";
  }

  if (did.sent === null) {
    const app = APPS[s.app];
    const widget = s.widget[s.app];
    if (widget.pointing) return `Press the thing that you mean.${s.app === "gym" ? " Here it is the timer." : ""}`;
    if (widget.open && widget.view === "new") {
      if (widget.about) return `Now the team knows what you mean: ${widget.about.about}. Press Send.`;
      if (s.app === "gym" && /^it\b/i.test(widget.text.trim())) return "The team cannot know what “it” is. Press “Point at it”, then press the timer.";
      return "Write your message, or point at the thing. Then press Send.";
    }
    if (s.app !== "gym") return `You are ${app.user}, a user of ${app.name}. ${PRESS_DOT}`;
    if (gym.bug) return `The timer went back to 1:00. That is a bug. ${PRESS_DOT}`;
    if (gym.running) return "The timer runs. Now lock the phone.";
    return "Try it. You are Ana, a user of Gym Tracker. Start the rest timer, then lock the phone.";
  }

  const { app, about } = threadOf(s, did.sent);
  const name = APPS[app].user;
  if (!did.replied) {
    if (narrow && s.pane === "app") return "Sent. Now you are the owner. Open the Inbox tab, or the Assistant tab.";
    if (s.open !== did.sent) return `Sent. Now you are the owner. Open the thread from ${name}, or ask your assistant.`;
    return about ? `${name} pointed at it: read the line “About”. Answer ${name}, then press Send.` : `Answer ${name}. Press Send.`;
  }
  if (!did.read) {
    if (narrow && s.pane !== "app") return `The dot in the app is orange now. ${name} gets no email. Open the App tab.`;
    const has = `${name} has a reply, with no email.`;
    if (s.app !== app) return `${has} Open the app “${APPS[app].name}”.`;
    if (s.widget[app].open) return `${has} Open Messages.`;
    return narrow ? `The dot is orange: ${has} Press the dot.` : `Look at the app: the dot is orange. ${has} Press the dot.`;
  }

  const next = DISCOVERIES.find(([found]) => !did[found]);
  if (!next) return "You found all of it. Agora is quiet until it is your turn.";
  const text = narrow && next[0] === "ai" ? "ask your assistant. Open the Assistant tab." : next[1];
  return `${s.loopNew ? "That is the full loop. " : ""}Try next: ${text}`;
}
