/** `VITE_MOCK=1`: in-memory data, no Internet Identity. */
export const IS_MOCK = import.meta.env.VITE_MOCK === "1";

/** In mock mode, "1" means that the session is signed out. */
export const MOCK_SIGNED_OUT = "agora.mock.signedOut";

/** "1" means that this device signed in before. It only selects a view, so it is not a credential. */
const SESSION_FLAG = "agora.session";

export type View = "landing" | "app";

/** The view that `public/theme-init.js` selected before the first paint. */
export function startView(): View {
  return document.documentElement.dataset.view === "landing" ? "landing" : "app";
}

/** The path without a slash at the end. */
export function currentPath(): string {
  return window.location.pathname.replace(/\/+$/, "") || "/";
}

export function mockSignedOut(): boolean {
  try {
    return sessionStorage.getItem(MOCK_SIGNED_OUT) === "1";
  } catch {
    return false;
  }
}

export function hasSessionFlag(): boolean {
  try {
    return localStorage.getItem(SESSION_FLAG) === "1";
  } catch {
    return false;
  }
}

export function setSessionFlag(): void {
  try {
    localStorage.setItem(SESSION_FLAG, "1");
  } catch {
    /* private mode */
  }
}

export function clearSessionFlag(): void {
  try {
    localStorage.removeItem(SESSION_FLAG);
  } catch {
    /* private mode */
  }
}
