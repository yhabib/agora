import type { Kind, Status } from "../../api/types";

export type AppId = "gym" | "baby" | "budget";

export interface SampleApp {
  id: AppId;
  name: string;
  /** The first word of the name, for an inbox row. */
  short: string;
  /** The first name of the user. */
  user: string;
  fullName: string;
  team: string;
  /** White text on it passes 4.5:1. It is the same in the two themes. */
  accent: string;
  /** The color name of `ProjectDot`. */
  dot: string;
  /** The corners of the buttons in the feedback sheet. */
  radius: string;
  kind: Kind;
  text: string;
  /** The name of the screen and its address, as the app gives them to the widget. */
  screen: string;
  url: string;
}

export const APPS: Record<AppId, SampleApp> = {
  gym: {
    id: "gym",
    name: "Gym Tracker",
    short: "Gym",
    user: "Ana",
    fullName: "Ana",
    team: "Gym Tracker team",
    accent: "#6D28D9",
    dot: "violet",
    radius: "rounded-xl",
    kind: "bug",
    text: "It resets when I lock my phone.",
    screen: "Workout",
    url: "gym.example/workout",
  },
  baby: {
    id: "baby",
    name: "Baby Log",
    short: "Baby",
    user: "Grace",
    fullName: "Grace Kim",
    team: "Baby Log team",
    accent: "#BE185D",
    dot: "pink",
    radius: "rounded-full",
    kind: "feature",
    text: "Can I add a note to a nap?",
    screen: "Log",
    url: "babylog.example/today",
  },
  budget: {
    id: "budget",
    name: "Budget",
    short: "Budget",
    user: "Nina",
    fullName: "Nina Petrova",
    team: "Budget team",
    accent: "#15803D",
    dot: "green",
    radius: "rounded-lg",
    kind: "feature",
    text: "Can I split one payment?",
    screen: "Month",
    url: "budget.example/december",
  },
};
export const APP_IDS = Object.keys(APPS) as AppId[];

/** The thing that the user points at, and the region of the screen that holds it. */
export interface About {
  about: string;
  in: string;
}

/** The name of a button, by the rules of the widget: its label, then its kind. */
export const buttonName = (label: string) => `“${label}” button`;
export const TIMER = "Rest timer";
export const REGIONS: Record<AppId, string> = { gym: "Bench press", baby: "Today", budget: "December" };
export const BABY_BUTTONS = ["Feed", "Nap", "Diaper"];

/** The things of a sample app that have a name, in the order of the screen. `active` is true if the timer shows "Reset". */
export function thingsOf(app: AppId, active: boolean): string[] {
  switch (app) {
    case "gym":
      return [TIMER, buttonName(active ? "Reset" : "Start rest"), buttonName("Lock phone")];
    case "baby":
      return [...BABY_BUTTONS.map(buttonName), "Entries"];
    case "budget":
      return ["Payments", "Text"];
  }
}

/** The kinds, with the words of the widget. */
export const KINDS: Array<{ value: Kind; label: string }> = [
  { value: "bug", label: "Problem" },
  { value: "feature", label: "Idea" },
  { value: "question", label: "Question" },
  { value: "general", label: "Other" },
];

export const STATUSES: Status[] = ["new", "planned", "inProgress", "done", "declined"];

/** The status names that the user sees in the app. */
export const USER_STATUS: Record<Status, string> = {
  new: "Received",
  planned: "Planned",
  inProgress: "In progress",
  done: "Done",
  declined: "Declined",
};

export function startReply(kind: Kind, name: string, about?: string): string {
  if (about === TIMER && kind === "bug") return `Thanks, ${name}. I see it: the rest timer resets after a lock. The fix is in the next update.`;
  switch (kind) {
    case "bug":
      return `Thanks, ${name}. I can reproduce it. The fix is in the next update.`;
    case "feature":
      return `Thanks, ${name}. Good idea. It is on the list.`;
    case "question":
      return `Thanks for the question, ${name}. The answer is yes.`;
    case "general":
      return `Thanks, ${name}. We read each message.`;
  }
}
export const USER_THANKS = "Thank you. That was fast.";

export const CATEGORIES = ["Groceries", "Home", "Travel"];
export const PAYMENTS = [
  { name: "Costco", amount: "84.20" },
  { name: "Bus pass", amount: "49.00" },
  { name: "Bakery", amount: "6.40" },
];

/** The requests that the visitor can give to the scripted assistant. */
export type Question = "needs" | "drafts";
export const QUESTIONS: Record<Question, string> = {
  needs: "What needs me?",
  drafts: "Draft the replies. Send nothing before I say yes.",
};
