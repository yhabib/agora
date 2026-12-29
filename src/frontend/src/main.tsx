import "@fontsource-variable/inter";
import "./index.css";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LoadError, Splash } from "./components/Splash";
import { currentPath, IS_MOCK, mockSignedOut, setSessionFlag, startView } from "./lib/boot";

const container = document.getElementById("root")!;

const loadApp = () => import("./App");

/** Starts the app in this document. `front` is the root that it replaces. */
async function openApp(front?: Root) {
  document.documentElement.dataset.view = "app";
  document.title = "Agora";
  front?.unmount();
  const root = createRoot(container);
  root.render(<Splash />);
  try {
    const { App } = await loadApp();
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch {
    // After a deploy, a page that is still open asks for files that do not exist. A document load gets the new files.
    if (front) window.location.assign("/");
    else root.render(<LoadError />);
  }
}

/** The page for a device that did not sign in before: the landing page, or a small sign-in page. */
async function openFront() {
  try {
    const { start } = await (__SITE_URL__ ? import("./landing/entry") : import("./signin/entry"));
    let entered = false;
    const front = start(container, {
      warmApp: () => void loadApp().catch(() => {}),
      enterApp: () => {
        if (entered) return;
        entered = true;
        setSessionFlag();
        if (currentPath() === "/about") window.history.replaceState(null, "", "/");
        void openApp(front);
      },
    });
  } catch {
    createRoot(container).render(<LoadError />);
  }
}

// Mock mode has no Internet Identity, so its session state selects the view at `/`.
if (IS_MOCK && currentPath() === "/") document.documentElement.dataset.view = mockSignedOut() ? "landing" : "app";

// Only the landing page has `/about`.
if (!__SITE_URL__ && currentPath() === "/about") window.location.replace("/");
else if (startView() === "landing") void openFront();
else void openApp();
