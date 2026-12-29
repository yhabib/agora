import { Logo } from "../components/Logo";
import { REPO } from "../lib/links";
import { useTheme, type ThemePref } from "../lib/theme";
import { ContactSlot } from "./ContactSlot";
import { Container, TEXT_LINK } from "./controls";
import { useMounted } from "./useSignIn";

export function Footer() {
  const mounted = useMounted();
  return (
    <footer className="mt-14 border-t border-line py-6 md:mt-18 md:py-8 lg:mt-24">
      <Container className="flex flex-col gap-4 text-[13px] md:gap-3 leading-5 text-fg-subtle md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:flex-nowrap md:gap-x-3 md:whitespace-nowrap lg:gap-x-4">
          <Logo />
          All your users, one inbox.
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 md:flex-nowrap md:gap-x-3 md:whitespace-nowrap lg:gap-x-4">
          <ContactSlot />
          <a href={REPO} className={`${TEXT_LINK} max-md:py-3`}>
            GitHub
          </a>
          <a href="/llms.txt" className={`${TEXT_LINK} max-md:py-3`}>
            llms.txt
          </a>
          Runs on the Internet Computer.
          {/* The server render does not know the theme. The box keeps the place of the control. */}
          <div className="h-8 w-[196px] max-md:h-12">{mounted && <ThemeControl />}</div>
        </div>
      </Container>
    </footer>
  );
}

const THEMES: Array<{ value: ThemePref; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function ThemeControl() {
  const { theme, setTheme } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 rounded-lg bg-surface-2 p-0.5">
      {THEMES.map(({ value, label }) => (
        <label key={value} className="relative">
          <input
            type="radio"
            name="theme"
            value={value}
            checked={theme === value}
            onChange={() => setTheme(value)}
            className="peer absolute inset-0 size-full opacity-0"
          />
          <span className="flex h-7 items-center justify-center rounded-md text-xs font-medium text-fg-muted peer-checked:bg-surface peer-checked:text-fg peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-ring max-md:h-11">
            {label}
          </span>
        </label>
      ))}
    </div>
  );
}
