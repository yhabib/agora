import { StrictMode } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import type { AppActions } from "../landing/useSignIn";
import { ThemeProvider } from "../lib/theme";
import { SignInPage } from "./SignInPage";

export function start(container: HTMLElement, actions: AppActions): Root {
  const page = (
    <StrictMode>
      <ThemeProvider>
        <SignInPage {...actions} />
      </ThemeProvider>
    </StrictMode>
  );
  // The dev server and the mock build have no server render.
  if (container.firstElementChild) return hydrateRoot(container, page);
  const root = createRoot(container);
  root.render(page);
  return root;
}
