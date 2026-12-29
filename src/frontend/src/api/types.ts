// Friendly TypeScript mirror of the Candid service in src/backend/backend.did.
// variants → string unions, opt → `T | null`, nat → number, ns timestamps → ms.

export const KINDS = ["bug", "feature", "question", "general"] as const;
export type Kind = (typeof KINDS)[number];

export const STATUSES = ["new", "planned", "inProgress", "done", "declined"] as const;
export type Status = (typeof STATUSES)[number];
export const OPEN_STATUSES: readonly Status[] = ["new", "planned", "inProgress"];

export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type Author = "user" | "admin";
export type SortOrder = "newest" | "oldest" | "activity";

export const PROJECT_COLORS = [
  "slate",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "sky",
  "blue",
  "indigo",
  "violet",
  "pink",
] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];

export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  apiKey: string;
  allowedOrigins: string[];
  archived: boolean;
  createdAt: number;
  feedbackCount: number;
  unreadCount: number;
  openCount: number;
  /** Open, and nothing needs the team. */
  waitingCount: number;
  lastFeedbackAt: number | null;
  submissionsToday: number;
  /** Submissions and user messages over a rate limit, since 00:00 UTC or the last reset. */
  rejectedToday: number;
  /** When a project at its limit for the day accepts feedback again. */
  limitedUntil: number | null;
}

export interface CreateProjectInput {
  id: string;
  name: string;
  description: string;
  color: string;
  allowedOrigins: string[];
}

export type UpdateProjectInput = Omit<CreateProjectInput, "id">;

export interface Message {
  id: number;
  author: Author;
  body: string;
  createdAt: number;
}

export interface Note {
  id: number;
  body: string;
  createdAt: number;
}

export interface FeedbackSummary {
  id: number;
  projectId: string;
  kind: Kind;
  status: Status;
  priority: Priority | null;
  title: string;
  preview: string;
  name: string | null;
  email: string | null;
  tags: string[];
  unread: boolean;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
  lastActivityAt: number;
}

export interface Feedback {
  id: number;
  projectId: string;
  kind: Kind;
  status: Status;
  priority: Priority | null;
  title: string;
  message: string;
  name: string | null;
  email: string | null;
  userId: string | null;
  metadata: [string, string][];
  tags: string[];
  unread: boolean;
  messages: Message[];
  notes: Note[];
  createdAt: number;
  updatedAt: number;
  lastActivityAt: number;
}

export interface ListQuery {
  projectId: string | null;
  status: Status | null;
  kind: Kind | null;
  priority: Priority | null;
  tag: string | null;
  search: string | null;
  unreadOnly: boolean;
  openOnly: boolean;
  closedOnly: boolean;
  sort: SortOrder;
  offset: number;
  limit: number;
}

export interface ListResult {
  items: FeedbackSummary[];
  total: number;
}

/** `priority: null` clears it; an omitted field is left unchanged. */
export interface FeedbackPatch {
  status?: Status;
  priority?: Priority | null;
  kind?: Kind;
  tags?: string[];
}

export interface BulkPatch {
  status?: Status;
  read?: boolean;
}

export interface Stats {
  total: number;
  unread: number;
  open: number;
  byStatus: Record<Status, number>;
  byKind: Record<Kind, number>;
  byProject: Record<string, number>;
  /** Submissions per UTC day, last 14 days, oldest first. */
  daily: number[];
}

export interface Me {
  principal: string;
  isAdmin: boolean;
  isController: boolean;
}

export interface AgoraApi {
  readonly mode: "canister" | "mock";
  /** Backend canister id (for integration snippets). */
  readonly canisterId: string;

  whoami(): Promise<Me>;
  /** `false` on a new install. */
  hasAdmin(): Promise<boolean>;
  /** Makes the caller the first admin. */
  claimAdmin(code: string): Promise<void>;
  /** Writes the setup code to the canister log again. */
  writeSetupCode(): Promise<void>;
  listAdmins(): Promise<string[]>;
  addAdmin(principal: string): Promise<void>;
  removeAdmin(principal: string): Promise<void>;

  listProjects(): Promise<Project[]>;
  createProject(input: CreateProjectInput): Promise<Project>;
  updateProject(id: string, input: UpdateProjectInput): Promise<Project>;
  setProjectArchived(id: string, archived: boolean): Promise<Project>;
  rotateProjectKey(id: string): Promise<Project>;
  resetLimits(id: string): Promise<Project>;
  deleteProject(id: string): Promise<void>;

  listFeedback(query: ListQuery): Promise<ListResult>;
  getFeedback(id: number): Promise<Feedback>;
  markRead(id: number, read: boolean): Promise<void>;
  updateFeedback(id: number, patch: FeedbackPatch): Promise<Feedback>;
  bulkUpdate(ids: number[], patch: BulkPatch): Promise<number>;
  reply(id: number, body: string): Promise<Feedback>;
  addNote(id: number, body: string): Promise<Feedback>;
  deleteNote(id: number, noteId: number): Promise<Feedback>;
  deleteFeedback(id: number): Promise<void>;
  getStats(): Promise<Stats>;
}

export type AgoraErrorCode =
  | "notAuthorized"
  | "notFound"
  | "invalid"
  | "conflict"
  | "rateLimited"
  | "network";

export class AgoraError extends Error {
  readonly code: AgoraErrorCode;
  constructor(code: AgoraErrorCode, message: string) {
    super(message);
    this.name = "AgoraError";
    this.code = code;
  }

  static from(code: AgoraErrorCode, detail?: string): AgoraError {
    switch (code) {
      case "notAuthorized":
        return new AgoraError(code, "You don't have permission to do that.");
      case "notFound":
        return new AgoraError(code, detail ? `${detail} not found.` : "Not found. It may have been deleted.");
      case "invalid":
        return new AgoraError(code, capitalize(detail ?? "Invalid input."));
      case "conflict":
        return new AgoraError(code, capitalize(detail ?? "That conflicts with existing data."));
      case "rateLimited":
        return new AgoraError(code, "Slow down — too many requests. Try again in a moment.");
      case "network":
        return new AgoraError(code, detail ?? "Couldn't reach the Internet Computer. Check your connection.");
    }
  }
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function errorMessage(e: unknown): string {
  if (e instanceof AgoraError) return e.message;
  if (e instanceof Error) {
    if (/fetch|network|Failed to fetch/i.test(e.message)) return AgoraError.from("network").message;
    return e.message.length > 160 ? e.message.slice(0, 160) + "…" : e.message;
  }
  return "Something went wrong.";
}
