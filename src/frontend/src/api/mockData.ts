import type { Feedback, Kind, Priority, Project, Status } from "./types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface Seed {
  p: string;
  kind: Kind;
  title?: string;
  message: string;
  who?: [name: string | null, email: string | null];
  userId?: string;
  platform: "ios" | "macos" | "web" | "android";
  status: Status;
  priority?: Priority;
  tags?: string[];
  unread?: boolean;
  /** Hours ago the feedback was created. */
  age: number;
  /** [author, body, hours after creation] */
  thread?: Array<["u" | "a", string, number]>;
  notes?: Array<[string, number]>;
  /** What the user pointed at in the app. */
  about?: Array<[string, string]>;
}

const SEEDS: Seed[] = [
  // ── gym-tracker ──────────────────────────────────────────────
  {
    p: "gym-tracker", kind: "bug", title: "Rest timer resets when the app goes to background",
    message: "If I lock my phone during the rest timer, it's back at 0:00 when I unlock. Happens every time since the last update. I rely on it between sets so it's pretty annoying.",
    who: ["Ana Ruiz", "ana.ruiz@example.com"], userId: "usr_8f21a", platform: "ios", status: "inProgress", priority: "high",
    tags: ["timer", "regression"], unread: true, age: 3,
    thread: [["a", "Thanks Ana — I can reproduce it. It's the new background task handling in 2.4. Working on a fix now.", 1], ["u", "Great, thanks for the quick reply! Happy to test a beta if you have one.", 2.5]],
    about: [["about", "Rest timer"], ["aboutIn", "Bench press"], ["screen", "Workout"]],
    notes: [["Caused by BGTaskScheduler change in 2.4.0. Fix: persist timer end date instead of remaining seconds.", 1.2]],
  },
  {
    p: "gym-tracker", kind: "feature", title: "Apple Watch companion app",
    message: "Would love to log sets from my watch instead of pulling out my phone between every set. Even just a 'next set' button with weight/reps would be enough.",
    who: ["Marcus Lee", "marcus@example.com"], platform: "ios", status: "planned", priority: "medium", tags: ["watch", "popular"], age: 52,
    thread: [["a", "This is the #1 request — it's planned for the next major version. I'll update this thread when the beta opens.", 4]],
  },
  {
    p: "gym-tracker", kind: "bug", title: "Plate calculator shows wrong plates for 102.5 kg",
    message: "With a 20kg bar, 102.5kg should be 25+15+1.25 per side, but it shows 25+10+5+1.25. Same total but uses an extra plate.",
    who: ["Jonas Berg", null], platform: "ios", status: "new", priority: "low", tags: ["calculator"], unread: true, age: 7,
  },
  {
    p: "gym-tracker", kind: "question", title: "Can I export my workout history?",
    message: "I'm switching phones and want to make sure I don't lose 3 years of logs. Is there a CSV export or does iCloud sync handle it?",
    who: ["Priya Natarajan", "priya.n@example.com"], platform: "ios", status: "done", tags: ["sync", "export"], age: 140,
    thread: [["a", "iCloud sync handles it automatically — just sign in with the same Apple ID. There's also Settings → Data → Export CSV if you want a backup.", 2], ["u", "Perfect, everything came over. Thank you!", 26]],
  },
  {
    p: "gym-tracker", kind: "feature", title: "Supersets",
    message: "Please add a way to group two exercises as a superset so the timer only starts after both are done.",
    who: [null, null], platform: "ios", status: "new", tags: ["workouts"], unread: true, age: 20,
  },
  {
    p: "gym-tracker", kind: "general", title: "Best lifting app I've used",
    message: "Just wanted to say thanks. Clean, fast, no subscription nag screens. Recommended it to my whole gym.",
    who: ["Sofia K.", null], platform: "ios", status: "done", age: 210,
    thread: [["a", "This made my day, thank you Sofia! 🙏", 5]],
  },
  {
    p: "gym-tracker", kind: "bug", title: "Crash when deleting a custom exercise",
    message: "App crashes immediately when I swipe to delete a custom exercise that's used in a template.",
    who: ["Tom Hughes", "tom.hughes@example.com"], userId: "usr_1c9e0", platform: "ios", status: "done", priority: "urgent", tags: ["crash"], age: 300,
    thread: [["a", "Fixed in 2.3.2 — thanks for the report. The exercise is now removed from templates too.", 30]],
    notes: [["Crashlytics: ~40 users affected. Hotfix shipped.", 6]],
  },
  {
    p: "gym-tracker", kind: "feature", title: "Dark mode for the macOS app",
    message: "The Mac app ignores the system appearance and stays light. Would be nice for late-night planning.",
    who: ["Elena V.", "elena@example.com"], platform: "macos", status: "declined", tags: ["macos"], age: 400,
    thread: [["a", "The Mac app is being retired in favour of the iPad app on Apple silicon, so I won't be adding new features there. Sorry!", 12]],
  },
  {
    p: "gym-tracker", kind: "question", title: "How is 1RM calculated?",
    message: "Which formula do you use for the estimated one-rep max? Epley or Brzycki?",
    who: ["Dev Patel", null], platform: "web", status: "new", tags: ["stats"], age: 30,
  },
  {
    p: "gym-tracker", kind: "bug", title: "Weekly volume chart is empty in German locale",
    message: "Wöchentliches Volumen zeigt keine Balken an, wenn die Sprache auf Deutsch steht. On English it works fine.",
    who: ["Lukas Schmidt", "lukas.s@example.com"], platform: "ios", status: "planned", priority: "medium", tags: ["i18n", "charts"], age: 75,
  },
  {
    p: "gym-tracker", kind: "feature", title: "Import from Strong",
    message: "I have years of data in Strong. A CSV importer would get me to switch today.",
    who: ["Chris Allen", "chris@example.com"], platform: "web", status: "new", priority: "medium", tags: ["import", "popular"], age: 96,
    thread: [["u", "Here's their export format if it helps: Date, Workout Name, Exercise Name, Set Order, Weight, Reps…", 1]],
  },

  // ── baby-tracker ─────────────────────────────────────────────
  {
    p: "baby-tracker", kind: "bug", title: "Night feeds logged on the wrong day",
    message: "Feeds between midnight and 1am show up under the previous day in the summary. I think it's a timezone thing — we're in Sydney.",
    who: ["Hannah Cole", "hannah.cole@example.com"], userId: "fam_2210", platform: "ios", status: "inProgress", priority: "high", tags: ["timezone"], unread: true, age: 1.5,
    thread: [["a", "Thanks Hannah, that's definitely a timezone bug. Can you tell me which iOS version you're on?", 0.5], ["u", "iOS 26.1 on an iPhone 15. Also happens on my partner's phone (iOS 18.6).", 1.2]],
  },
  {
    p: "baby-tracker", kind: "feature", title: "Share access with grandparents (read-only)",
    message: "My parents look after the baby two days a week. It would be great if they could log naps but not delete anything.",
    who: ["Omar Haddad", "omar@example.com"], platform: "ios", status: "planned", priority: "high", tags: ["sharing", "popular"], age: 60,
    thread: [["a", "Love this. Roles (owner / caregiver / viewer) are on the roadmap for the summer.", 8], ["u", "Amazing — caregiver role is exactly what we need.", 9]],
  },
  {
    p: "baby-tracker", kind: "question", title: "Does the app work offline?",
    message: "We're going camping for a week with no signal. Will logs sync when we're back?",
    who: ["Grace Kim", null], platform: "android", status: "done", age: 180,
    thread: [["a", "Yes — everything is stored locally first and syncs when you're back online. Enjoy the trip!", 3]],
  },
  {
    p: "baby-tracker", kind: "bug", title: "Widget shows 'last feed' from yesterday",
    message: "The home screen widget is stuck on yesterday's last feed until I open the app.",
    who: ["Maya Johnson", "maya.j@example.com"], platform: "ios", status: "new", priority: "medium", tags: ["widget"], unread: true, age: 11,
  },
  {
    p: "baby-tracker", kind: "feature", title: "Growth percentile charts (WHO)",
    message: "Would love to see weight/height plotted against WHO percentiles like the pediatrician does.",
    who: ["Lena Fischer", "lena.fischer@example.com"], platform: "ios", status: "new", tags: ["charts"], age: 44,
  },
  {
    p: "baby-tracker", kind: "general",
    message: "Thank you for making this. 4am feeds are a little less chaotic with the one-tap logging.",
    who: [null, null], platform: "ios", status: "new", unread: true, age: 26,
  },
  {
    p: "baby-tracker", kind: "bug", title: "Diaper count off by one in weekly report",
    message: "Weekly report says 47 diapers but the day-by-day list adds up to 48.",
    who: ["Ben Carter", "ben@example.com"], platform: "web", status: "declined", tags: ["reports"], age: 260,
    thread: [["a", "I looked into it — the report window is Mon 00:00 to Sun 23:59 in your timezone, and one change was logged at 00:02 Monday. Working as intended, but I'll make the range clearer in the UI.", 20]],
  },
  {
    p: "baby-tracker", kind: "feature", title: "Pumping tracker",
    message: "Track pumping sessions and volume (ml) separately from feeds?",
    who: ["Aisha Bello", "aisha.bello@example.com"], platform: "android", status: "inProgress", priority: "medium", tags: ["feeding"], age: 120,
    notes: [["Design ready in Figma. Ship with 3.2.", 30]],
  },
  {
    p: "baby-tracker", kind: "question", title: "How do I merge two babies' profiles?",
    message: "I accidentally created a duplicate profile for our son. Can I merge them without losing data?",
    who: ["Rachel Green", "rachel@example.com"], platform: "ios", status: "new", priority: "low", unread: true, age: 5,
  },

  // ── budget-app ───────────────────────────────────────────────
  {
    p: "budget-app", kind: "bug", title: "Bank sync fails for N26",
    message: "Getting 'Connection error (code 502)' every time I try to refresh my N26 account since Monday.",
    who: ["Felix Wagner", "felix.wagner@example.com"], userId: "u_77310", platform: "web", status: "inProgress", priority: "urgent", tags: ["bank-sync", "n26"], unread: true, age: 2,
    thread: [["a", "Thanks Felix — our aggregator is having issues with N26 right now. I'm in touch with them and will post updates here.", 0.4], ["u", "Still failing this morning. Anything I can do on my side?", 18]],
    notes: [["Aggregator status page: degraded for N26 + DKB. ETA unknown.", 0.6]],
  },
  {
    p: "budget-app", kind: "feature", title: "Split transactions across categories",
    message: "A Costco run is groceries + household + clothes. I'd love to split one transaction into several categories.",
    who: ["Nina Petrova", "nina.p@example.com"], platform: "web", status: "planned", priority: "high", tags: ["transactions", "popular"], age: 90,
  },
  {
    p: "budget-app", kind: "question", title: "Is my bank password stored?",
    message: "Before I connect my bank — do you store my banking credentials anywhere?",
    who: ["George Miller", null], platform: "web", status: "done", tags: ["security"], age: 150,
    thread: [["a", "No — the connection goes through a regulated aggregator using OAuth. We never see or store your credentials.", 1.5]],
  },
  {
    p: "budget-app", kind: "bug", title: "CSV import ignores negative amounts in parentheses",
    message: "My bank exports refunds as (12.50). Those rows are imported as +12.50 instead of -12.50.",
    who: ["Isabel Moreno", "isa@example.com"], platform: "macos", status: "new", priority: "medium", tags: ["import"], age: 16,
  },
  {
    p: "budget-app", kind: "feature", title: "Yearly budget view",
    message: "Monthly is great but I also want to see how I'm tracking against a yearly budget for things like travel.",
    who: ["Sam Taylor", "sam@example.com"], platform: "web", status: "new", tags: ["budgets"], unread: true, age: 34,
  },
  {
    p: "budget-app", kind: "general", title: "Pricing feedback",
    message: "Would happily pay yearly instead of monthly if there was a discount.",
    who: ["Olivia Brown", "olivia.brown@example.com"], platform: "ios", status: "planned", tags: ["pricing"], age: 230,
    thread: [["a", "Yearly plan with ~20% off is coming next month!", 10]],
  },
  {
    p: "budget-app", kind: "bug", title: "Rounding error in shared budget totals",
    message: "Shared budget shows €1,204.99 for me and €1,205.00 for my partner. Same data.",
    who: ["Mateo Rossi", "mateo@example.com"], platform: "ios", status: "new", priority: "low", tags: ["shared-budgets"], age: 64,
  },
  {
    p: "budget-app", kind: "feature", title: "Recurring transaction detection",
    message: "Detect subscriptions automatically and remind me before they renew.",
    who: [null, "anon@example.com"], platform: "android", status: "new", tags: ["subscriptions", "popular"], age: 8,
  },
  {
    p: "budget-app", kind: "question", title: "Multiple currencies?",
    message: "I get paid in USD but live in Portugal. Can I have accounts in different currencies with one total in EUR?",
    who: ["Daniel Costa", "daniel.costa@example.com"], platform: "web", status: "inProgress", tags: ["currency"], unread: true, age: 40,
    thread: [["a", "Multi-currency accounts are in beta — I can add you. The combined total uses daily ECB rates.", 3], ["u", "Yes please, add me!", 4]],
  },
  {
    p: "budget-app", kind: "bug", title: "Dark mode: chart labels unreadable",
    message: "In dark mode the category labels on the donut chart are dark gray on black.",
    who: ["Yuki Tanaka", null], platform: "ios", status: "done", priority: "medium", tags: ["dark-mode", "charts"], age: 330,
    thread: [["a", "Fixed in 1.8.1, thanks Yuki!", 50]],
  },
  {
    p: "budget-app", kind: "feature", title: "Apple Pay transaction import on iOS",
    message: "Use FinanceKit to import Apple Card / Apple Cash transactions automatically.",
    who: ["Ryan O'Neil", "ryan@example.com"], platform: "ios", status: "new", priority: "medium", tags: ["ios", "import"], age: 12,
  },

  // ── recipe-box (archived) ────────────────────────────────────
  {
    p: "recipe-box", kind: "feature", title: "Scale recipes by servings",
    message: "Let me change servings from 4 to 6 and have ingredient quantities update.",
    who: ["Clara Dubois", "clara@example.com"], platform: "web", status: "done", tags: ["ingredients"], age: 900,
    thread: [["a", "Shipped! Tap the servings number on any recipe.", 72]],
  },
  {
    p: "recipe-box", kind: "bug", title: "Imported recipe loses step images",
    message: "Importing from a URL keeps the text but drops the photos for each step.",
    who: ["Peter Novak", null], platform: "web", status: "declined", tags: ["import"], age: 1000,
    thread: [["a", "Recipe Box is being sunset, so I'm not fixing import issues any more — sorry Peter. Export is available until the end of the year.", 20]],
  },
  {
    p: "recipe-box", kind: "question", title: "Will my recipes be deleted?",
    message: "Saw the app is shutting down. How long do I have to export?",
    who: ["Greta Lindholm", "g.lindholm@example.com"], platform: "ios", status: "done", age: 700,
    thread: [["a", "Until December 31st. Settings → Export gives you a ZIP with all recipes as Markdown + photos.", 4], ["u", "Got it, thanks.", 8]],
  },

  // a few more recent ones to fill the charts
  {
    p: "gym-tracker", kind: "bug", title: "HealthKit sync duplicates workouts",
    message: "Every workout appears twice in Apple Health since I enabled sync on my iPad too.",
    who: ["Kevin Ng", "kevin.ng@example.com"], platform: "ios", status: "new", priority: "high", tags: ["healthkit", "sync"], unread: true, age: 0.4,
  },
  {
    p: "baby-tracker", kind: "feature", title: "Sleep prediction",
    message: "Predict the next nap window based on the last week's sleep pattern?",
    who: ["Julia Santos", "julia@example.com"], platform: "ios", status: "new", tags: ["sleep"], age: 68,
  },
  {
    p: "budget-app", kind: "general",
    message: "The new onboarding is so much better. Took me 2 minutes to set up.",
    who: ["Ahmed Ali", null], platform: "web", status: "done", age: 100,
  },
  {
    p: "gym-tracker", kind: "question", title: "Family sharing for Pro?",
    message: "Does Pro work with Family Sharing? My wife wants to use it too.",
    who: ["Michael Brown", "mike.b@example.com"], platform: "ios", status: "new", unread: true, age: 140,
  },
  {
    p: "baby-tracker", kind: "bug", title: "Night mode too bright",
    message: "Even in night mode the 'Start feed' button is bright white and wakes the baby when I open the app.",
    who: ["Emma Wilson", "emma.w@example.com"], platform: "ios", status: "planned", priority: "medium", tags: ["night-mode"], age: 190,
  },
  {
    p: "budget-app", kind: "bug", title: "Login loop on Safari 26",
    message: "After signing in I'm redirected back to the login page. Works in Chrome.",
    who: ["Laura Martin", "laura@example.com"], platform: "web", status: "new", priority: "urgent", tags: ["auth", "safari"], unread: true, age: 22,
  },
];

const PROJECTS: Array<Pick<Project, "id" | "name" | "description" | "color" | "apiKey" | "allowedOrigins" | "archived"> & Partial<Project> & { ageDays: number }> = [
  {
    id: "gym-tracker", name: "Gym Tracker", description: "Workout logging for iPhone, iPad and Apple Watch.",
    color: "violet", apiKey: "agp_3f9c1e7a5b2d48f0a6c9e1b7d3f5a2c8", allowedOrigins: [], archived: false, ageDays: 400,
  },
  {
    id: "baby-tracker", name: "Baby Tracker", description: "Feeds, naps and diapers for sleep-deprived parents.",
    color: "pink", apiKey: "agp_a1b2c3d4e5f60718293a4b5c6d7e8f90", allowedOrigins: [], archived: false, ageDays: 260,
    submissionsToday: 9, rejectedToday: 1,
  },
  {
    id: "budget-app", name: "Budget App", description: "Envelope budgeting with bank sync. Web + iOS.",
    color: "green", apiKey: "agp_0f1e2d3c4b5a69788796a5b4c3d2e1f0",
    allowedOrigins: ["https://app.budget.example", "https://beta.budget.example"], archived: false, ageDays: 180,
    submissionsToday: 50, rejectedToday: 12, limitedUntil: Math.ceil(Date.now() / DAY) * DAY,
  },
  {
    id: "recipe-box", name: "Recipe Box", description: "Sunset in 2026 — read-only until export deadline.",
    color: "amber", apiKey: "agp_7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a29", allowedOrigins: ["https://recipes.example"], archived: true, ageDays: 900,
  },
];

const OS: Record<Seed["platform"], string[]> = {
  ios: ["iOS 26.1", "iOS 26.0.1", "iOS 18.6"],
  macos: ["macOS 26.1", "macOS 15.6"],
  web: ["Chrome 142 · macOS", "Safari 26 · macOS", "Firefox 145 · Windows"],
  android: ["Android 16", "Android 15"],
};
const DEVICE: Record<Seed["platform"], string[]> = {
  ios: ["iPhone 17 Pro", "iPhone 15", "iPhone 16", "iPad Air"],
  macos: ["MacBook Air M3", "Mac mini M4"],
  web: [],
  android: ["Pixel 9", "Galaxy S25"],
};
const VERSIONS: Record<string, string[]> = {
  "gym-tracker": ["2.4.0", "2.4.1", "2.3.2"],
  "baby-tracker": ["3.1.0", "3.1.2"],
  "budget-app": ["1.9.0", "1.8.1", "1.9.1"],
  "recipe-box": ["0.9.4"],
};
const LOCALES = ["en-US", "en-GB", "de-DE", "es-ES", "pt-PT", "fr-FR", "en-AU"];

export function seed(now: number): { projects: Project[]; feedback: Feedback[] } {
  let mid = 1;
  let nid = 1;
  const pick = <T,>(arr: T[], i: number) => arr[i % arr.length];
  const feedback: Feedback[] = SEEDS.map((s, i) => {
    const createdAt = Math.round(now - s.age * HOUR);
    const messages = (s.thread ?? []).map(([a, body, h]) => ({
      id: mid++,
      author: a === "u" ? ("user" as const) : ("admin" as const),
      body,
      createdAt: Math.min(now - 60_000, Math.round(createdAt + h * HOUR)),
    }));
    const notes = (s.notes ?? []).map(([body, h]) => ({ id: nid++, body, createdAt: Math.round(createdAt + h * HOUR) }));
    const metadata: [string, string][] = [
      ["platform", s.platform],
      ["os", pick(OS[s.platform], i)],
      ["appVersion", pick(VERSIONS[s.p], i)],
    ];
    const device = DEVICE[s.platform];
    if (device.length) metadata.push(["device", pick(device, i)]);
    metadata.push(["locale", pick(LOCALES, i * 3)]);
    if (s.platform === "web") metadata.push(["url", `https://${s.p.replace("-", "")}.app/settings`]);
    metadata.push(...(s.about ?? []));
    const last = messages.length ? messages[messages.length - 1].createdAt : createdAt;
    const title = s.title ?? s.message.split("\n")[0].slice(0, 120);
    return {
      id: 100 + SEEDS.length - i,
      projectId: s.p,
      kind: s.kind,
      status: s.status,
      priority: s.priority ?? null,
      title,
      message: s.message,
      name: s.who?.[0] ?? null,
      email: s.who?.[1] ?? null,
      userId: s.userId ?? null,
      metadata,
      tags: s.tags ?? [],
      unread: !!s.unread,
      messages,
      notes,
      createdAt,
      updatedAt: last,
      lastActivityAt: last,
    };
  });

  const projects: Project[] = PROJECTS.map(({ ageDays, ...p }) => ({
    feedbackCount: 0,
    unreadCount: 0,
    openCount: 0,
    waitingCount: 0,
    lastFeedbackAt: null,
    submissionsToday: 0,
    rejectedToday: 0,
    limitedUntil: null,
    ...p,
    createdAt: now - ageDays * DAY,
  }));
  return { projects, feedback };
}
