import { WORDS } from "./shared.js";
import type { AgoraWidgetLabels } from "./widget.js";

const ENGLISH: AgoraWidgetLabels = {
  ...WORDS,
  heading: "Send feedback",
  kindLegend: "What is it about?",
  kinds: { bug: "Problem", feature: "Idea", question: "Question", general: "Other" },
  message: "Message",
  messagePlaceholder: "What happened, or what would help?",
  email: "Email (optional)",
  emailHint: "Only if you'd like a reply by email.",
  send: "Send",
  sending: "Sending…",
  close: "Close",
  thanksTitle: "Sent. Thank you.",
  thanksBody: "The dot at this edge turns orange when we reply.",
  thanksBodyPill: "We reply here. A dot on the Feedback button tells you.",
  another: "Send another",
  errorGeneric: "Something went wrong. Please try again.",
  errorRateLimited: "Too many messages right now. Please try again later.",
  addEmail: "Add an email address",
  footer: "Sends your browser and page details.",
  unavailable: "Feedback is not available now.",
  tabNew: "New",
  tabMessages: "Messages",
  viewMessage: "View message",
  replyPlaceholder: "Reply…",
  replySend: "Send reply",
  noMessages: "No messages yet.",
  statuses: { new: "Received", planned: "Planned", inProgress: "In progress", done: "Done", declined: "Declined" },
  back: "Back",
  newReplyFrom: "New reply from",
  errorEmpty: "Write a message first.",
  errorEmail: "Check the email address.",
  replied: "{team} replied",
  writeOne: "Write a message",
  more: "More",
  hideMark: "Hide the dot at the edge",
  showMark: "Show the dot at the edge",
  hiddenNote: "Hidden. Feedback is in the menu.",
  aboutScreen: "This screen",
  point: "Point at it",
  pointChange: "Change",
  aboutRemove: "Remove the item",
  pointTouch: "Tap the thing you mean",
  pointPointer: "Click the thing you mean",
  cancel: "Cancel",
  sentWith: "What is sent with it",
  never: "Nothing that you typed in the app is sent.",
  kindsOf: {
    button: "button",
    link: "link",
    tab: "tab",
    field: "field",
    text: "Text",
    heading: "Heading",
    picture: "Picture",
    row: "Row",
  },
  named: "“{name}” {kind}",
};

/** The close icon. */
export const X = '<path d="M6 6l12 12M18 6L6 18"/>';

/** The English words, with the words of the host over them. */
export function allLabels(own: Partial<AgoraWidgetLabels> = {}): AgoraWidgetLabels {
  return {
    ...ENGLISH,
    ...own,
    kinds: { ...ENGLISH.kinds, ...own.kinds },
    statuses: { ...ENGLISH.statuses, ...own.statuses },
    kindsOf: { ...ENGLISH.kindsOf, ...own.kindsOf },
  };
}
