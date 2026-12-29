import { ArrowLeft, ChevronDown, ChevronUp, Hash, Info, Link2, Mail, MailOpen, MoreHorizontal, Trash2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { Feedback, Project } from "../../api/types";
import { copyText } from "../../lib/clipboard";
import { ProjectDot } from "../domain";
import { IconButton, Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Popover, PopoverAnchor, PopoverContent } from "../ui";

export function ThreadBar({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line pr-3 pl-2 text-sm text-fg-muted md:pl-5">
      <IconButton label="Back to list" tooltip="Back (Esc)" onClick={onClose} className="max-md:size-11 md:hidden">
        <ArrowLeft className="size-4" />
      </IconButton>
      {children}
    </div>
  );
}

export function ThreadHeader({
  f,
  project,
  neighbours,
  details,
  onClose,
  onNavigate,
  onSetRead,
  onDelete,
}: {
  f: Feedback;
  project: Project | undefined;
  neighbours: { prev: number | null; next: number | null };
  /** The details rail as a popover. Null if the rail is on screen. */
  details: ReactNode;
  onClose: () => void;
  onNavigate: (id: number) => void;
  onSetRead: (read: boolean) => void;
  onDelete: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  // The popover opens after the menu is closed. An earlier open loses the focus and closes.
  const openingDetails = useRef(false);

  return (
    <ThreadBar onClose={onClose}>
      <ProjectDot color={project?.color} />
      <span className="truncate">{project?.name ?? f.projectId}</span>
      <span className="shrink-0 font-mono text-xs">#{f.id}</span>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <IconButton
          label="Previous"
          tooltip="Previous ([)"
          disabled={neighbours.prev === null}
          onClick={() => neighbours.prev !== null && onNavigate(neighbours.prev)}
          className="max-md:size-11"
        >
          <ChevronUp className="size-4" />
        </IconButton>
        <IconButton
          label="Next"
          tooltip="Next (])"
          disabled={neighbours.next === null}
          onClick={() => neighbours.next !== null && onNavigate(neighbours.next)}
          className="max-md:size-11"
        >
          <ChevronDown className="size-4" />
        </IconButton>
        <Popover open={showDetails} onOpenChange={setShowDetails}>
          <Menu>
            <PopoverAnchor asChild>
              <span className="flex">
                <MenuTrigger asChild>
                  <IconButton label="More actions" tooltip={false} className="max-md:size-11">
                    <MoreHorizontal className="size-4" />
                  </IconButton>
                </MenuTrigger>
              </span>
            </PopoverAnchor>
            <MenuContent
              align="end"
              onCloseAutoFocus={(e) => {
                if (!openingDetails.current) return;
                openingDetails.current = false;
                e.preventDefault();
                setShowDetails(true);
              }}
            >
              <MenuItem
                icon={f.unread ? <MailOpen className="size-3.5" /> : <Mail className="size-3.5" />}
                shortcut={f.unread ? "E" : "U"}
                onSelect={() => onSetRead(f.unread)}
              >
                {f.unread ? "Mark handled" : "Mark as needs you"}
              </MenuItem>
              {details && (
                <MenuItem
                  icon={<Info className="size-3.5" />}
                  onSelect={() => {
                    openingDetails.current = true;
                  }}
                >
                  Details
                </MenuItem>
              )}
              <MenuItem
                icon={<Link2 className="size-3.5" />}
                onSelect={() => void copyText(`${window.location.origin}/inbox/${f.id}`, "Link copied")}
              >
                Copy link
              </MenuItem>
              <MenuItem icon={<Hash className="size-3.5" />} onSelect={() => void copyText(String(f.id), "ID copied")}>
                Copy ID
              </MenuItem>
              <MenuSeparator />
              <MenuItem danger icon={<Trash2 className="size-3.5" />} onSelect={onDelete}>
                Delete…
              </MenuItem>
            </MenuContent>
          </Menu>
          {details && (
            <PopoverContent align="end" className="max-h-[min(70vh,var(--radix-popover-content-available-height))] w-64 overflow-y-auto p-4">
              {details}
            </PopoverContent>
          )}
        </Popover>
      </div>
    </ThreadBar>
  );
}
