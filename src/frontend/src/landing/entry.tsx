import { StrictMode } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { ThemeProvider } from "../lib/theme";
import { loadStage } from "./Hero";
import { Landing } from "./Landing";
import type { AppActions } from "./useSignIn";

export function start(container: HTMLElement, actions: AppActions): Root {
  const page = (
    <StrictMode>
      <ThemeProvider>
        <Landing {...actions} />
      </ThemeProvider>
    </StrictMode>
  );
  // The dev server and the mock build have no server render.
  let root: Root;
  if (container.firstElementChild) root = hydrateRoot(container, page);
  else {
    root = createRoot(container);
    root.render(page);
  }
  // The stage is the first thing on the page, so its chunk does not wait for the first render.
  void loadStage();
  return root;
}
