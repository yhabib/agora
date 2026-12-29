import { StrictMode } from "react";
import { prerender } from "react-dom/static";
import { ThemeProvider } from "../lib/theme";
import { SignInPage } from "../signin/SignInPage";
import { Landing } from "./Landing";

/** For `scripts/check-demo.mjs`. */
export * from "./demo/model";
export { guide } from "./demo/guide";

export { llms } from "./content";

const nothing = () => {};

/** The markup for `dist/index.html`. It must be equal to the first render in the browser (`entry.tsx`, or `../signin/entry.tsx`). */
export async function render(): Promise<string> {
  // `prerender` waits for the lazy stage. Without a limit for the chunk size, the stage is in its place in the markup.
  // With the default limit, React puts a large part at the end of the page, and an inline script moves it.
  const { prelude } = await prerender(
    <StrictMode>
      <ThemeProvider>
        {__SITE_URL__ ? <Landing enterApp={nothing} warmApp={nothing} /> : <SignInPage enterApp={nothing} warmApp={nothing} />}
      </ThemeProvider>
    </StrictMode>,
    { progressiveChunkSize: Infinity },
  );
  return new Response(prelude).text();
}
