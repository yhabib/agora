import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type ThemePref = "system" | "light" | "dark";
const KEY = "agora.theme";

interface ThemeCtx {
  theme: ThemePref;
  resolved: "light" | "dark";
  setTheme: (t: ThemePref) => void;
}
const Ctx = createContext<ThemeCtx | null>(null);

function read(): ThemePref {
  try {
    // `?theme=` applies to this page load only, as in `public/theme-init.js`.
    const forced = new URLSearchParams(window.location.search).get("theme");
    const v = forced === "light" || forced === "dark" ? forced : localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

const mq = () => window.matchMedia("(prefers-color-scheme: dark)");

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePref>(read);
  const [systemDark, setSystemDark] = useState(() => typeof window !== "undefined" && mq().matches);

  useEffect(() => {
    const m = mq();
    const on = () => setSystemDark(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const resolved = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    const root = document.documentElement;
    // Suppress transitions during the swap so colors don't animate.
    root.classList.add("no-transitions");
    root.classList.toggle("dark", resolved === "dark");
    const id = requestAnimationFrame(() => root.classList.remove("no-transitions"));
    return () => cancelAnimationFrame(id);
  }, [resolved]);

  const setTheme = useCallback((t: ThemePref) => {
    setThemeState(t);
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* private mode */
    }
  }, []);

  return <Ctx.Provider value={{ theme, resolved, setTheme }}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTheme outside ThemeProvider");
  return v;
}
