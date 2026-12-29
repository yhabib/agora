import { isMac } from "./thread/Composer";
import { Dialog, Kbd } from "./ui";

const MOD = isMac ? "⌘" : "Ctrl";

const GROUPS: Array<{ title: string; items: Array<[string, string[]]> }> = [
  {
    title: "Inbox",
    items: [
      ["Next / previous", ["j", "k"]],
      ["Open", ["Enter"]],
      ["Previous / next thread", ["[", "]"]],
      ["Close / clear selection", ["Esc"]],
      ["Select", ["x"]],
      ["Search", ["/"]],
      ["Filter", ["f"]],
      ["Mark handled", ["e"]],
      ["Mark as needs you", ["u"]],
      ["Reply", ["r"]],
      ["Add note", ["n"]],
      ["Set status", ["1", "–", "5"]],
    ],
  },
  {
    title: "Compose",
    items: [
      ["Send reply / save note", [MOD, "Enter"]],
      ["Send and close", [MOD, "⇧", "Enter"]],
      ["Leave the editor", ["Esc"]],
    ],
  },
  {
    title: "Navigation",
    items: [
      ["Go to Inbox", ["g", "i"]],
      ["Go to Projects", ["g", "p"]],
      ["Go to Settings", ["g", "s"]],
      ["Show shortcuts", ["?"]],
    ],
  },
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts" width="max-w-lg">
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g.title} className={g.title === "Inbox" ? "sm:row-span-2" : ""}>
            <h3 className="mb-2 text-xs font-medium text-fg-subtle">{g.title}</h3>
            <ul className="space-y-1.5">
              {g.items.map(([label, keys]) => (
                <li key={label} className="flex items-center justify-between gap-3 text-sm text-fg-muted">
                  <span>{label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {keys.map((k, i) =>
                      k === "–" ? (
                        <span key={i} className="text-fg-subtle">–</span>
                      ) : (
                        <Kbd key={i}>{k}</Kbd>
                      ),
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
