import type { AgoraMessage } from "./types.js";
import type { AgoraWidgetLabels, WidgetHost } from "./widget.js";

/** Shows a new reply next to the entry point, one time for each reply. */
export function createReplies(host: WidgetHost, labels: AgoraWidgetLabels, teamName: string) {
  const { storage, namespace } = host.store;
  const key = `agora:${namespace}:peek`;
  const canShow = () => !host.isOpen && !host.appHidden && !host.destroyed && !!host.launcher?.isFree;

  /** The newest unread reply, if it did not show before. `forget` counts it as shown. */
  async function unseen(forget = false) {
    let newest: { id: number; message: AgoraMessage } | undefined;
    for (const receipt of host.receipts) {
      for (const message of host.cache.get(receipt.id)?.messages ?? []) {
        if (message.author !== "team" || message.createdAt <= receipt.lastSeenAt) continue;
        if (!newest || message.createdAt > newest.message.createdAt) newest = { id: receipt.id, message };
      }
    }
    if (!newest) return undefined;
    // Message ids are unique in one thread only, so the last one shown is kept for each thread.
    let shown: Record<string, number> = {};
    try {
      shown = { ...JSON.parse((await storage.getItem(key)) || "{}") };
    } catch {
      /* A bad value only shows a note again. */
    }
    const { id, message } = newest;
    if (host.destroyed || (shown[id] ?? 0) >= message.id) return undefined;
    if (forget || canShow()) {
      try {
        await storage.setItem(key, JSON.stringify({ ...shown, [id]: message.id }));
      } catch {
        /* Full storage: the note still shows. */
      }
    }
    return newest;
  }

  return {
    async announce(): Promise<void> {
      if (host.isOpen || !host.unread || host.appHidden) return;
      const reply = await unseen();
      if (!reply || host.isOpen || host.appHidden) return;
      // The person hid the edge mark: a new reply shows it again.
      if (host.isHidden()) host.hide(false);
      if (!canShow()) return;
      host.launcher!.dismiss();
      host.launcher!.announce(reply.id, reply.message, labels.replied.replace("{team}", () => teamName));
      host.setState("reply");
    },
    /** The person knows the replies that wait now. */
    forget: () => void unseen(true),
  };
}
