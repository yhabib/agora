import * as RDialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import {
  Copy,
  FolderKanban,
  Inbox,
  Keyboard,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  Plus,
  Settings,
  Sun,
} from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { keys, useMe, useProjects, useStats } from "../api/queries";
import { cn } from "../lib/cn";
import { copyText } from "../lib/clipboard";
import { useHotkeys } from "../lib/hotkeys";
import { IS_MOCK } from "../lib/ic";
import { useApi, useSession } from "../lib/session";
import { useTheme, type ThemePref } from "../lib/theme";
import { useMediaQuery } from "../lib/useDebounced";
import { ProjectDot } from "./domain";
import { Logo, LogoMark } from "./Logo";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { IconButton, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger, Tooltip } from "./ui";

interface ShellCtx {
  openShortcuts: () => void;
  openMobileNav: () => void;
}
const Ctx = createContext<ShellCtx>({ openShortcuts: () => {}, openMobileNav: () => {} });
export const useShell = () => useContext(Ctx);

export function AppShell() {
  const [shortcuts, setShortcuts] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const wide = useMediaQuery("(min-width: 1180px)");

  // Close the drawer whenever navigation happens.
  const [lastPath, setLastPath] = useState(location.pathname + location.search);
  if (lastPath !== location.pathname + location.search) {
    setLastPath(location.pathname + location.search);
    if (drawer) setDrawer(false);
  }

  useHotkeys({
    "?": () => setShortcuts((v) => !v),
    "g i": () => navigate("/"),
    "g o": () => navigate("/"),
    "g p": () => navigate("/projects"),
    "g s": () => navigate("/settings"),
  });

  return (
    <Ctx.Provider value={{ openShortcuts: () => setShortcuts(true), openMobileNav: () => setDrawer(true) }}>
      {/* The two columns fill the screen to its edges. Only their content stays in the safe area. */}
      <div className="flex h-dvh overflow-hidden">
        <aside className={cn("box-content hidden shrink-0 flex-col border-r border-line bg-bg pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:flex", wide ? "w-[195px]" : "w-[63px]")}>
          <Sidebar rail={!wide} />
        </aside>
        <RDialog.Root open={drawer} onOpenChange={setDrawer}>
          <RDialog.Portal>
            <RDialog.Overlay className="anim-fade fixed inset-0 z-40 bg-black/30 md:hidden dark:bg-black/60" />
            <RDialog.Content onOpenAutoFocus={(e) => e.preventDefault()} className="anim-drawer fixed inset-y-0 left-0 z-50 flex w-[272px] max-w-[85vw] flex-col border-r border-line bg-bg pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-lg md:hidden">
              <RDialog.Title className="sr-only">Navigation</RDialog.Title>
              <RDialog.Description className="sr-only">Main navigation</RDialog.Description>
              <Sidebar />
            </RDialog.Content>
          </RDialog.Portal>
        </RDialog.Root>
        <main className="flex min-w-0 flex-1 flex-col bg-surface pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] max-md:pl-[env(safe-area-inset-left)]">
          <Outlet />
        </main>
      </div>
      <TabCount />
      <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </Ctx.Provider>
  );
}

/** Shows how many threads need you in the title of the tab, and on the icon of the installed app. */
function TabCount() {
  const api = useApi();
  // A tab in the background shows the count too, so this query does not stop there.
  const n = useQuery({ queryKey: keys.stats, queryFn: () => api.getStats(), refetchInterval: 60_000, refetchIntervalInBackground: true }).data?.unread ?? 0;
  useEffect(() => {
    const show = (count: number) => {
      document.title = count ? `(${count}) Agora` : "Agora";
      // 0 removes the badge. A browser can refuse it.
      navigator.setAppBadge?.(count).catch(() => {});
    };
    show(n);
    return () => show(0);
  }, [n]);
  return null;
}

/** Top bar for pages on small screens (sidebar hidden). */
export function MobileBar({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const { openMobileNav } = useShell();
  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-2 md:hidden">
      <IconButton label="Open navigation" onClick={openMobileNav} className="-mx-1.5 max-md:size-11">
        <MenuIcon className="size-4" />
      </IconButton>
      <div className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</div>
      {children}
    </div>
  );
}

function Count({ n, rail }: { n: number | undefined; rail?: boolean }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        "font-[650] text-signal-text tabular-nums",
        rail ? "absolute -top-0.5 right-0 text-[10px] leading-3" : "ml-auto text-xs",
      )}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

const navItem =
  "relative flex shrink-0 items-center gap-2 rounded-lg text-sm font-medium transition-colors duration-100 hover:bg-hover hover:text-fg max-md:h-11";
const navWide = "h-[30px] px-2";
const navActive = "!bg-active !text-fg";

function NavItem({
  to,
  active,
  label,
  icon,
  rail,
  count,
  note,
}: {
  to: string;
  active: boolean;
  label: string;
  icon: ReactNode;
  rail: boolean;
  count?: number;
  /** Shows at the right in place of the count. */
  note?: string;
}) {
  const link = (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      aria-label={rail ? [label, count ? `${count} need you` : note].filter(Boolean).join(", ") : undefined}
      className={cn(navItem, "text-fg-muted", rail ? "size-10 justify-center px-0" : navWide, active && navActive)}
    >
      <span className="flex size-4 shrink-0 items-center justify-center">{icon}</span>
      {!rail && <span className="truncate">{label}</span>}
      {!rail && note ? <span className="ml-auto text-xs font-normal text-fg-subtle">{note}</span> : <Count n={count} rail={rail} />}
    </Link>
  );
  return rail ? (
    <Tooltip content={note ? `${label} (${note})` : label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

function Sidebar({ rail = false }: { rail?: boolean }) {
  const stats = useStats();
  const projects = useProjects();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const onInbox = pathname === "/" || pathname.startsWith("/inbox");
  const activeProject = onInbox ? params.get("project") : null;
  const sorted = [...(projects.data ?? [])].sort((a, b) => Number(a.archived) - Number(b.archived));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex h-14 shrink-0 items-center", rail ? "justify-center" : "justify-between px-4")}>
        {rail ? <LogoMark /> : <Logo />}
        {!rail && IS_MOCK && (
          <Tooltip content="In-memory demo data (VITE_MOCK=1)">
            <span className="rounded-md border border-note-line bg-note px-1.5 text-[10px] leading-4 font-semibold text-note-fg">
              MOCK
            </span>
          </Tooltip>
        )}
      </div>
      <nav className={cn("flex flex-1 flex-col gap-0.5 overflow-y-auto pb-4", rail ? "items-center" : "px-2")} aria-label="Main">
        <NavItem to="/" rail={rail} label="Inbox" icon={<Inbox className="size-4" />} count={stats.data?.unread} active={onInbox && !activeProject} />

        {rail ? (
          <>
            <span aria-hidden className="my-2 h-px w-6 shrink-0 bg-line" />
            <NavItem to="/projects" rail label="Projects" icon={<FolderKanban className="size-4" />} active={pathname === "/projects"} />
          </>
        ) : (
          <div className="mt-4 flex shrink-0 items-center justify-between pr-1 pl-2">
            <Link
              to="/projects"
              className={cn("rounded text-xs transition-colors hover:text-fg max-md:py-3", pathname === "/projects" ? "text-fg" : "text-fg-subtle")}
            >
              Projects
            </Link>
            <IconButton label="New project" size="xs" className="max-md:size-11" onClick={() => navigate("/projects?new=1")}>
              <Plus className="size-3.5" />
            </IconButton>
          </div>
        )}
        {projects.isPending &&
          [0, 1, 2].map((i) => (
            <div key={i} className="flex h-[30px] shrink-0 items-center gap-2 px-2">
              <div className="skeleton size-2 rounded-full" />
              {!rail && <div className="skeleton h-3 w-24" />}
            </div>
          ))}
        {sorted.map((p) => (
          <NavItem
            key={p.id}
            to={`/?project=${encodeURIComponent(p.id)}`}
            rail={rail}
            label={p.name}
            icon={<ProjectDot color={p.color} className={p.archived ? "opacity-50" : undefined} />}
            count={p.archived ? undefined : p.unreadCount}
            note={p.archived ? "archived" : undefined}
            active={activeProject === p.id || pathname === `/projects/${p.id}`}
          />
        ))}
        {!rail && projects.isSuccess && sorted.length === 0 && (
          <Link to="/projects?new=1" className={cn(navItem, navWide, "text-fg-subtle")}>
            <Plus className="size-4" />
            Create a project
          </Link>
        )}

        <span aria-hidden className={cn("shrink-0", rail ? "my-2 h-px w-6 bg-line" : "h-4")} />
        <NavItem to="/settings" rail={rail} label="Settings" icon={<Settings className="size-4" />} active={pathname === "/settings"} />
      </nav>
      <UserMenu rail={rail} />
    </div>
  );
}

const THEMES: Array<{ value: ThemePref; label: string; Icon: typeof Sun }> = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
];

function UserMenu({ rail }: { rail: boolean }) {
  const me = useMe();
  const { signOut } = useSession();
  const { theme, setTheme } = useTheme();
  const { openShortcuts } = useShell();
  const principal = me.data?.principal ?? "";
  const short = principal ? `${principal.slice(0, 5)}…${principal.slice(-3)}` : "…";

  return (
    <div className="flex items-center border-t border-line p-2">
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            aria-label="Account"
            className={cn(
              "flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg text-left transition-colors duration-100 hover:bg-hover data-[state=open]:bg-hover max-md:h-11",
              rail ? "justify-center px-0" : "px-2",
            )}
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[10px] font-[650] text-fg-muted">
              {principal.slice(0, 2).toUpperCase() || "··"}
            </span>
            {!rail && <span className="min-w-0 flex-1 truncate text-xs text-fg-muted">{short}</span>}
          </button>
        </MenuTrigger>
        <MenuContent side="top" className="w-60">
          <MenuLabel>Signed in as</MenuLabel>
          <div className="px-2 pb-1.5 font-mono text-[11px] leading-4 break-all text-fg-muted">{principal}</div>
          <MenuItem icon={<Copy className="size-3.5" />} onSelect={() => void copyText(principal, "Principal copied")}>
            Copy principal
          </MenuItem>
          <MenuSeparator />
          <MenuLabel>Theme</MenuLabel>
          {THEMES.map(({ value, label, Icon }) => (
            <MenuItem
              key={value}
              icon={<Icon className="size-3.5" />}
              onSelect={() => setTheme(value)}
              shortcut={theme === value ? "✓" : undefined}
            >
              {label}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem icon={<Keyboard className="size-3.5" />} onSelect={openShortcuts} shortcut="?">
            Keyboard shortcuts
          </MenuItem>
          <MenuItem icon={<LogOut className="size-3.5" />} onSelect={() => void signOut()}>
            Sign out
          </MenuItem>
        </MenuContent>
      </Menu>
    </div>
  );
}
