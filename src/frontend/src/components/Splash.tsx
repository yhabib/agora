import { LogoMark } from "./Logo";

/** Shows while a view or a session loads. */
export function Splash() {
  return (
    <div className="flex h-full items-center justify-center">
      <LogoMark className="size-8 animate-pulse" />
    </div>
  );
}

/** Shows if the code of the app does not load, for example after a deploy or with no network. */
export function LoadError() {
  return (
    <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
      <LogoMark className="size-8" />
      <p className="text-sm text-fg-muted">Couldn't load Agora.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="press h-8 rounded-lg bg-accent px-3 text-sm font-medium text-accent-fg hover:bg-accent-hover"
      >
        Retry
      </button>
    </div>
  );
}
