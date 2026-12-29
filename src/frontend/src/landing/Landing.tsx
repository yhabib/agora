import { AgentsSection } from "./AgentsSection";
import { AppsSection } from "./AppsSection";
import { Container } from "./controls";
import { FactsSection } from "./FactsSection";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { InboxSection } from "./InboxSection";
import { NoticeBar } from "./NoticeBar";
import { useReturning, useSignIn, type AppActions } from "./useSignIn";

/** The public page. `docs/DESIGN.md` has its rules. */
export function Landing(actions: AppActions) {
  const session = useSignIn(actions);
  const returning = useReturning();

  return (
    <div data-landing className="min-h-full bg-bg text-fg">
      <a
        href="#content"
        className="fixed top-2 left-2 z-40 flex h-11 -translate-y-16 items-center rounded-lg bg-accent px-4 text-base font-medium text-accent-fg focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <Header session={session} returning={returning} />
      <NoticeBar session={session} />
      <main id="content">
        <Container className="flex flex-col gap-8 md:gap-12 lg:gap-16">
          <Hero />
          <AgentsSection />
          <InboxSection />
          <AppsSection />
          <FactsSection session={session} returning={returning} />
        </Container>
      </main>
      <Footer />
    </div>
  );
}
