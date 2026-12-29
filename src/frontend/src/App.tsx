import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router";
import { Toaster, toast } from "sonner";
import { errorMessage } from "./api/types";
import { AppShell } from "./components/AppShell";
import { TooltipProvider } from "./components/ui";
import { SessionProvider } from "./lib/session";
import { ThemeProvider, useTheme } from "./lib/theme";
import { useMediaQuery } from "./lib/useDebounced";
import { Gate } from "./pages/Gate";
import { InboxPage } from "./pages/Inbox";
import { NotFound } from "./pages/NotFound";
import { ProjectDetailPage } from "./pages/ProjectDetail";
import { ProjectsPage } from "./pages/Projects";
import { SettingsPage } from "./pages/Settings";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, err) => count < 2 && !/permission|not found|isn't/i.test(errorMessage(err)),
      refetchOnWindowFocus: true,
    },
  },
  // Every failed mutation surfaces as a toast with a human-readable message.
  mutationCache: new MutationCache({
    onError: (err, _vars, _ctx, mutation) => {
      if (mutation.meta?.silent) return;
      toast.error(errorMessage(err));
    },
  }),
  queryCache: new QueryCache({
    onError: (err, query) => {
      // Background refetch failures for data already on screen: tell the user once.
      if (query.state.data !== undefined) toast.error(errorMessage(err), { id: "refetch-error" });
    },
  }),
});

// Below the top bar, which holds the back button.
const PHONE_OFFSET = { top: "calc(env(safe-area-inset-top) + 56px)" };
// Above the account button and the bulk bar.
const OFFSET = { bottom: 68 };

/** A toast never covers the composer: it shows over the list, or at the top on a phone. */
function ThemedToaster() {
  const { resolved } = useTheme();
  const phone = useMediaQuery("(max-width: 767px)");
  return (
    <Toaster
      theme={resolved}
      position={phone ? "top-center" : "bottom-left"}
      offset={phone ? PHONE_OFFSET : OFFSET}
      mobileOffset={PHONE_OFFSET}
      gap={8}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-xl !border !border-line !bg-surface !text-fg !shadow-lg !font-sans !text-sm !py-3 !px-3.5",
          description: "!text-fg-muted",
          actionButton: "!bg-accent !text-accent-fg !rounded-md !font-medium",
        },
      }}
    />
  );
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={400} skipDelayDuration={300}>
          <SessionProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<Gate />}>
                  <Route element={<AppShell />}>
                    <Route index element={<InboxPage />} />
                    <Route path="inbox/:id?" element={<InboxPage />} />
                    <Route path="projects" element={<ProjectsPage />} />
                    <Route path="projects/:projectId" element={<ProjectDetailPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Route>
              </Routes>
            </BrowserRouter>
          </SessionProvider>
        </TooltipProvider>
        <ThemedToaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
