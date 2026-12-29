import { Actor, HttpAgent, type Identity } from "@icp-sdk/core/agent";
import { Principal } from "@icp-sdk/core/principal";
import * as B from "../bindings/backend";
import { idlFactory, type _SERVICE } from "../bindings/declarations/backend.did";
import { canisterEnv } from "../lib/ic";
import {
  AgoraError,
  type AgoraApi,
  type AgoraErrorCode,
  type Feedback,
  type FeedbackSummary,
  type Kind,
  type Priority,
  type Project,
  type Stats,
  type Status,
} from "./types";

// The generated wrapper uses string enums whose values equal the variant names,
// so a cast is all it takes to convert in either direction.
const toEnum = <T>(v: string): T => v as unknown as T;
const ns = (t: bigint): number => Number(t / 1_000_000n);
const n = (v: bigint): number => Number(v);
const opt = <T>(v: T | undefined | null): T | null => (v === undefined ? null : v);

type Res<T> = { __kind__: "ok"; ok: T } | { __kind__: "err"; err: B.Error_ };

function unwrap<T>(r: Res<T>, what?: string): T {
  if (r.__kind__ === "ok") return r.ok;
  const e = r.err;
  const code = e.__kind__ as AgoraErrorCode;
  const detail = e.__kind__ === "invalid" ? e.invalid : e.__kind__ === "conflict" ? e.conflict : what;
  throw AgoraError.from(code, detail);
}

async function call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AgoraError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    if (/Failed to fetch|NetworkError|network/i.test(msg)) throw AgoraError.from("network");
    if (/trapped|reject/i.test(msg)) {
      const m = /Reject text: ([^\n]+)/.exec(msg);
      throw new AgoraError("invalid", m ? m[1] : "The canister rejected the call.");
    }
    throw e;
  }
}

function project(p: B.Project): Project {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    color: p.color,
    apiKey: p.apiKey,
    allowedOrigins: p.allowedOrigins,
    archived: p.archived,
    createdAt: ns(p.createdAt),
    feedbackCount: n(p.feedbackCount),
    unreadCount: n(p.unreadCount),
    openCount: n(p.openCount),
    waitingCount: n(p.waitingCount),
    lastFeedbackAt: p.lastFeedbackAt === undefined ? null : ns(p.lastFeedbackAt),
    submissionsToday: n(p.submissionsToday),
    rejectedToday: n(p.rejectedToday),
    limitedUntil: p.limitedUntil === undefined ? null : ns(p.limitedUntil),
  };
}

function summary(f: B.FeedbackSummary): FeedbackSummary {
  return {
    id: n(f.id),
    projectId: f.projectId,
    kind: f.kind as Kind,
    status: f.status as Status,
    priority: opt(f.priority) as Priority | null,
    title: f.title,
    preview: f.preview,
    name: opt(f.name),
    email: opt(f.email),
    tags: f.tags,
    unread: f.unread,
    messageCount: n(f.messageCount),
    createdAt: ns(f.createdAt),
    updatedAt: ns(f.updatedAt),
    lastActivityAt: ns(f.lastActivityAt),
  };
}

function feedback(f: B.Feedback): Feedback {
  return {
    id: n(f.id),
    projectId: f.projectId,
    kind: f.kind as Kind,
    status: f.status as Status,
    priority: opt(f.priority) as Priority | null,
    title: f.title,
    message: f.message,
    name: opt(f.name),
    email: opt(f.email),
    userId: opt(f.userId),
    metadata: f.metadata,
    tags: f.tags,
    unread: f.unread,
    messages: f.messages.map((m) => ({
      id: n(m.id),
      author: m.author as "user" | "admin",
      body: m.body,
      createdAt: ns(m.createdAt),
    })),
    notes: f.notes.map((x) => ({ id: n(x.id), body: x.body, createdAt: ns(x.createdAt) })),
    createdAt: ns(f.createdAt),
    updatedAt: ns(f.updatedAt),
    lastActivityAt: ns(f.lastActivityAt),
  };
}

function record<K extends string>(pairs: Array<[unknown, bigint]>, keys: readonly K[]): Record<K, number> {
  const out = Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
  for (const [k, v] of pairs) out[k as K] = n(v);
  return out;
}

function parsePrincipal(text: string): Principal {
  try {
    return Principal.fromText(text.trim());
  } catch {
    throw new AgoraError("invalid", "That isn't a valid principal.");
  }
}

export function createCanisterApi(identity: Identity): AgoraApi {
  const env = canisterEnv();
  const canisterId = env.backendId;
  if (!canisterId) {
    throw new AgoraError(
      "network",
      "Backend canister id missing: the ic_env cookie wasn't set. Deploy with icp-cli or run `npm run dev:mock`.",
    );
  }
  const agent = HttpAgent.createSync({ identity, rootKey: env.rootKey });
  const actor = B.createActor(canisterId, { agent });
  // The generated wrapper can't express `opt opt` "clear" (`priority: null`),
  // so updateFeedback goes through the raw Candid actor.
  const raw = Actor.createActor<_SERVICE>(idlFactory, { agent, canisterId });

  return {
    mode: "canister",
    canisterId,

    whoami: () =>
      call(async () => {
        const me = await actor.whoami();
        return { principal: me.principal.toText(), isAdmin: me.isAdmin, isController: me.isController };
      }),
    hasAdmin: () => call(() => actor.hasAdmin()),
    claimAdmin: (code) => call(async () => void unwrap(await actor.claimAdmin(code))),
    writeSetupCode: () => call(async () => void unwrap(await actor.writeSetupCode())),
    listAdmins: () => call(async () => unwrap(await actor.listAdmins()).map((p) => p.toText())),
    addAdmin: (p) => call(async () => void unwrap(await actor.addAdmin(parsePrincipal(p)))),
    removeAdmin: (p) => call(async () => void unwrap(await actor.removeAdmin(parsePrincipal(p)))),

    listProjects: () => call(async () => unwrap(await actor.listProjects()).map(project)),
    createProject: (input) => call(async () => project(unwrap(await actor.createProject(input)))),
    updateProject: (id, input) =>
      call(async () => project(unwrap(await actor.updateProject(id, input), "Project"))),
    setProjectArchived: (id, archived) =>
      call(async () => project(unwrap(await actor.setProjectArchived(id, archived), "Project"))),
    rotateProjectKey: (id) => call(async () => project(unwrap(await actor.rotateProjectKey(id), "Project"))),
    resetLimits: (id) => call(async () => project(unwrap(await actor.resetLimits(id), "Project"))),
    deleteProject: (id) => call(async () => void unwrap(await actor.deleteProject(id), "Project")),

    listFeedback: (q) =>
      call(async () => {
        const r = unwrap(
          await actor.listFeedback({
            projectId: q.projectId ?? undefined,
            status: q.status ? toEnum<B.Status>(q.status) : undefined,
            kind: q.kind ? toEnum<B.Kind>(q.kind) : undefined,
            priority: q.priority ? toEnum<B.Priority>(q.priority) : undefined,
            tag: q.tag ?? undefined,
            search: q.search ?? undefined,
            unreadOnly: q.unreadOnly,
            openOnly: q.openOnly,
            closedOnly: q.closedOnly,
            sort: toEnum<B.SortOrder>(q.sort),
            offset: BigInt(q.offset),
            limit: BigInt(q.limit),
          }),
        );
        return { items: r.items.map(summary), total: n(r.total) };
      }),
    getFeedback: (id) => call(async () => feedback(unwrap(await actor.getFeedback(BigInt(id)), "Feedback"))),
    markRead: (id, read) => call(async () => void unwrap(await actor.markRead(BigInt(id), read), "Feedback")),
    updateFeedback: (id, patch) =>
      call(async () => {
        const v = <T extends string>(x: T) => ({ [x]: null }) as never;
        const r = await raw.updateFeedback(BigInt(id), {
          status: patch.status ? [v(patch.status)] : [],
          kind: patch.kind ? [v(patch.kind)] : [],
          tags: patch.tags ? [patch.tags] : [],
          priority: patch.priority === undefined ? [] : patch.priority === null ? [[]] : [[v(patch.priority)]],
        });
        if ("err" in r) {
          const code = Object.keys(r.err)[0] as AgoraErrorCode;
          const detail = (r.err as Record<string, unknown>)[code];
          throw AgoraError.from(code, typeof detail === "string" ? detail : "Feedback");
        }
        // Re-read through the wrapper to get the friendly shape.
        return feedback(unwrap(await actor.getFeedback(BigInt(id)), "Feedback"));
      }),
    bulkUpdate: (ids, patch) =>
      call(async () =>
        n(
          unwrap(
            await actor.bulkUpdate(
              ids.map((i) => BigInt(i)),
              { status: patch.status ? toEnum<B.Status>(patch.status) : undefined, read: patch.read },
            ),
          ),
        ),
      ),
    reply: (id, body) => call(async () => feedback(unwrap(await actor.reply(BigInt(id), body), "Feedback"))),
    addNote: (id, body) => call(async () => feedback(unwrap(await actor.addNote(BigInt(id), body), "Feedback"))),
    deleteNote: (id, noteId) =>
      call(async () => feedback(unwrap(await actor.deleteNote(BigInt(id), BigInt(noteId)), "Note"))),
    deleteFeedback: (id) => call(async () => void unwrap(await actor.deleteFeedback(BigInt(id)), "Feedback")),
    getStats: () =>
      call(async (): Promise<Stats> => {
        const s = unwrap(await actor.getStats());
        return {
          total: n(s.total),
          unread: n(s.unread),
          open: n(s.open),
          byStatus: record(s.byStatus, ["new", "planned", "inProgress", "done", "declined"] as const),
          byKind: record(s.byKind, ["bug", "feature", "question", "general"] as const),
          byProject: Object.fromEntries(s.byProject.map(([k, v]) => [k, n(v)])),
          daily: s.daily.map(n),
        };
      }),
  };
}
