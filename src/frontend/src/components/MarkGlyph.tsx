/** The glyph of the edge mark: the entry point of Agora in the client apps. */
export function MarkGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden>
      <path d="M6.5 15.5V12a5.5 5.5 0 0 1 11 0v3.5" />
      <circle cx="12" cy="17.6" r="2.3" fill="currentColor" stroke="none" />
    </svg>
  );
}
