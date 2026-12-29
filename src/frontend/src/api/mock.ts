import { MOCK_CANISTER_ID } from "../lib/ic";
import { seed } from "./mockData";
import {
  AgoraError,
  KINDS,
  OPEN_STATUSES,
  STATUSES,
  type AgoraApi,
  type Feedback,
  type FeedbackSummary,
  type Project,
} from "./types";

export const MOCK_PRINCIPAL = "x4k2e-wnuqm-yfh6q-b2opm-oe4gz-5xqrt-dmm3j-qmlk2-4wsz6-cnpqh-mae";
/** For `?mock=setup`. */
export const MOCK_SETUP_CODE = "0000-0000-0000-0000-0000-0000-0000-0000";
const OTHER_ADMIN = "2vxsx-ae4lm-5c3ha-n7ple-ewb3q-7m7rl-uivnq-ldqyy-x2b3w-lzbgy-uqe";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const latency = () => sleep(120 + Math.random() * 260);
const clone = <T,>(v: T): T => structuredClone(v);

/** In-memory backend with realistic data. Enabled with VITE_MOCK=1. */
export function createMockApi(opts: { isAdmin: boolean; hasAdmin?: boolean }): AgoraApi {
  const now = Date.now();
  const db = seed(now);
  let admins = [MOCK_PRINCIPAL, OTHER_ADMIN];
  let isAdmin = opts.isAdmin;
  let hasAdmin = opts.hasAdmin ?? true;
  let nextMsg = 5000;

  const findF = (id: number): Feedback => {
    const f = db.feedback.find((x) => x.id === id);
    if (!f) throw AgoraError.from("notFound", "Feedback");
    return f;
  };
  const findP = (id: string): Project => {
    const p = db.projects.find((x) => x.id === id);
    if (!p) throw AgoraError.from("notFound", "Project");
    return p;
  };
  const withCounts = (p: Project): Project => {
    const items = db.feedback.filter((f) => f.projectId === p.id);
    return {
      ...p,
      feedbackCount: items.length,
      unreadCount: items.filter((f) => f.unread).length,
      openCount: items.filter((f) => OPEN_STATUSES.includes(f.status)).length,
      waitingCount: items.filter((f) => !f.unread && OPEN_STATUSES.includes(f.status)).length,
      lastFeedbackAt: items.length ? Math.max(...items.map((f) => f.createdAt)) : null,
    };
  };
  const toSummary = (f: Feedback): FeedbackSummary => ({
    id: f.id,
    projectId: f.projectId,
    kind: f.kind,
    status: f.status,
    priority: f.priority,
    title: f.title,
    preview: f.message.slice(0, 200),
    name: f.name,
    email: f.email,
    tags: f.tags,
    unread: f.unread,
    messageCount: f.messages.length,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    lastActivityAt: f.lastActivityAt,
  });
  const guard = async () => {
    await latency();
    if (!isAdmin) throw AgoraError.from("notAuthorized");
  };
  const key = () =>
    "agp_" + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

  // Lets the "Check again" flow be demoed: granting access via the not-admin screen.
  (window as unknown as { agoraMockGrant?: () => void }).agoraMockGrant = () => {
    isAdmin = true;
  };

  return {
    mode: "mock",
    canisterId: MOCK_CANISTER_ID,

    async whoami() {
      await latency();
      return { principal: MOCK_PRINCIPAL, isAdmin, isController: true };
    },
    async hasAdmin() {
      await latency();
      return hasAdmin;
    },
    async claimAdmin(code) {
      await latency();
      if (hasAdmin) throw AgoraError.from("notAuthorized");
      if (code !== MOCK_SETUP_CODE) throw AgoraError.from("invalid", "invalid setup code");
      hasAdmin = isAdmin = true;
      admins = [MOCK_PRINCIPAL];
    },
    async writeSetupCode() {
      await latency();
    },
    async listAdmins() {
      await guard();
      return [...admins];
    },
    async addAdmin(p) {
      await guard();
      const t = p.trim();
      if (!/^[a-z0-9]{5}(-[a-z0-9]{1,5})+$/.test(t)) throw new AgoraError("invalid", "That isn't a valid principal.");
      if (admins.includes(t)) throw new AgoraError("conflict", "That principal is already an admin.");
      admins = [...admins, t];
    },
    async removeAdmin(p) {
      await guard();
      if (admins.length <= 1) throw new AgoraError("invalid", "You can't remove the last admin.");
      admins = admins.filter((a) => a !== p);
    },

    async listProjects() {
      await guard();
      return db.projects.map(withCounts).map(clone);
    },
    async createProject(input) {
      await guard();
      if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(input.id))
        throw new AgoraError("invalid", "Project id must be 2–40 lowercase letters, digits or dashes.");
      if (db.projects.some((p) => p.id === input.id))
        throw new AgoraError("conflict", `A project with id "${input.id}" already exists.`);
      if (!input.name.trim()) throw new AgoraError("invalid", "Name is required.");
      const p: Project = {
        ...input,
        apiKey: key(),
        archived: false,
        createdAt: Date.now(),
        feedbackCount: 0,
        unreadCount: 0,
        openCount: 0,
        waitingCount: 0,
        lastFeedbackAt: null,
        submissionsToday: 0,
        rejectedToday: 0,
        limitedUntil: null,
      };
      db.projects.push(p);
      return clone(p);
    },
    async updateProject(id, input) {
      await guard();
      const p = findP(id);
      Object.assign(p, input);
      return clone(withCounts(p));
    },
    async setProjectArchived(id, archived) {
      await guard();
      const p = findP(id);
      p.archived = archived;
      return clone(withCounts(p));
    },
    async rotateProjectKey(id) {
      await guard();
      const p = findP(id);
      p.apiKey = key();
      return clone(withCounts(p));
    },
    async resetLimits(id) {
      await guard();
      const p = findP(id);
      Object.assign(p, { submissionsToday: 0, rejectedToday: 0, limitedUntil: null });
      return clone(withCounts(p));
    },
    async deleteProject(id) {
      await guard();
      findP(id);
      db.projects = db.projects.filter((p) => p.id !== id);
      db.feedback = db.feedback.filter((f) => f.projectId !== id);
    },

    async listFeedback(q) {
      await guard();
      const s = q.search?.trim().toLowerCase();
      let items = db.feedback.filter(
        (f) =>
          (!q.projectId || f.projectId === q.projectId) &&
          (!q.status || f.status === q.status) &&
          (!q.kind || f.kind === q.kind) &&
          (!q.priority || f.priority === q.priority) &&
          (!q.tag || f.tags.includes(q.tag)) &&
          (!q.unreadOnly || f.unread) &&
          (!q.openOnly || OPEN_STATUSES.includes(f.status)) &&
          (!q.closedOnly || !OPEN_STATUSES.includes(f.status)) &&
          (!s ||
            [f.title, f.message, f.name ?? "", f.email ?? "", ...f.messages.map((m) => m.body)]
              .join("\n")
              .toLowerCase()
              .includes(s)),
      );
      items = items.sort((a, b) =>
        q.sort === "oldest"
          ? a.createdAt - b.createdAt
          : q.sort === "activity"
            ? b.lastActivityAt - a.lastActivityAt
            : b.createdAt - a.createdAt,
      );
      const limit = Math.min(q.limit, 100);
      return { total: items.length, items: items.slice(q.offset, q.offset + limit).map(toSummary).map(clone) };
    },
    async getFeedback(id) {
      await guard();
      return clone(findF(id));
    },
    async markRead(id, read) {
      await guard();
      findF(id).unread = !read;
    },
    async updateFeedback(id, patch) {
      await guard();
      const f = findF(id);
      if ((patch.status && patch.status !== f.status) || (patch.kind && patch.kind !== f.kind)) f.updatedAt = Date.now();
      if (patch.status) f.status = patch.status;
      if (patch.kind) f.kind = patch.kind;
      if (patch.priority !== undefined) f.priority = patch.priority;
      if (patch.tags) f.tags = [...new Set(patch.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
      return clone(f);
    },
    async bulkUpdate(ids, patch) {
      await guard();
      let count = 0;
      for (const id of ids) {
        const f = db.feedback.find((x) => x.id === id);
        if (!f) continue;
        if (patch.status && patch.status !== f.status) {
          f.status = patch.status;
          f.updatedAt = Date.now();
        }
        if (patch.read !== undefined) f.unread = !patch.read;
        count++;
      }
      return count;
    },
    async reply(id, body) {
      await guard();
      const f = findF(id);
      if (!body.trim()) throw new AgoraError("invalid", "Reply can't be empty.");
      const t = Date.now();
      f.messages.push({ id: nextMsg++, author: "admin", body: body.trim(), createdAt: t });
      f.lastActivityAt = t;
      f.updatedAt = t;
      f.unread = false;
      return clone(f);
    },
    async addNote(id, body) {
      await guard();
      const f = findF(id);
      if (!body.trim()) throw new AgoraError("invalid", "Note can't be empty.");
      f.notes.push({ id: nextMsg++, body: body.trim(), createdAt: Date.now() });
      return clone(f);
    },
    async deleteNote(id, noteId) {
      await guard();
      const f = findF(id);
      f.notes = f.notes.filter((n) => n.id !== noteId);
      return clone(f);
    },
    async deleteFeedback(id) {
      await guard();
      findF(id);
      db.feedback = db.feedback.filter((f) => f.id !== id);
    },
    async getStats() {
      await guard();
      const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<(typeof STATUSES)[number], number>;
      const byKind = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<(typeof KINDS)[number], number>;
      const byProject: Record<string, number> = {};
      const daily = new Array<number>(14).fill(0);
      const DAY = 86_400_000;
      const today = Math.floor(Date.now() / DAY);
      for (const f of db.feedback) {
        byStatus[f.status]++;
        byKind[f.kind]++;
        byProject[f.projectId] = (byProject[f.projectId] ?? 0) + 1;
        const d = today - Math.floor(f.createdAt / DAY);
        if (d >= 0 && d < 14) daily[13 - d]++;
      }
      return {
        total: db.feedback.length,
        unread: db.feedback.filter((f) => f.unread).length,
        open: db.feedback.filter((f) => OPEN_STATUSES.includes(f.status)).length,
        byStatus,
        byKind,
        byProject,
        daily,
      };
    },
  };
}
